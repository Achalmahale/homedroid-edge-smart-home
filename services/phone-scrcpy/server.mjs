/**
 * HomeDroid Web Scrcpy Bridge Server (:8128)
 * - Uses HomeDroid Alpine `/usr/bin/adb` server + `@yume-chan/adb-scrcpy` (Scrcpy v3.3.3)
 * - Connects over loopback ADB (`127.0.0.1:5555`) to stream H.264 Baseline frames over WebSocket
 * - Shares one scrcpy session across viewers and stops cleanly when all viewers disconnect
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { AdbServerClient } from "@yume-chan/adb";
import { AdbScrcpyClient, AdbScrcpyOptions3_3_3 } from "@yume-chan/adb-scrcpy";
import { AdbServerNodeTcpConnector } from "@yume-chan/adb-server-node-tcp";
import { BIN as SCRCPY_BIN, VERSION as SCRCPY_VERSION } from "@yume-chan/fetch-scrcpy-server";
import {
  AndroidAvcLevel,
  AndroidAvcProfile,
  AndroidKeyEventAction,
  AndroidMotionEventAction,
  AndroidScreenPowerMode,
  ScrcpyCodecOptions,
  ScrcpyPointerId,
} from "@yume-chan/scrcpy";
import { Consumable, ReadableStream } from "@yume-chan/stream-extra";
import WebSocket, { WebSocketServer } from "ws";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = parseInt(process.env.PORT || "8128", 10);
const TARGET_ADDR = process.env.ADB_TARGET || "127.0.0.1:5555";
const REMOTE_SERVER_PATH = "/data/local/tmp/scrcpy-server-homedroid.jar";
const HA_WS_URL = process.env.HA_WS_URL || "ws://127.0.0.1:8123/api/websocket";
const ALLOWED_HA_USER_ID = process.env.ALLOWED_HA_USER_ID || "";
const SESSION_TTL_MS = 12 * 3600 * 1000;
const SESSION_SECRET = crypto.randomBytes(32);

function makeTicket(uid = ALLOWED_HA_USER_ID || "owner") {
  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(10).toString("hex");
  const payload = `${uid}.${exp}.${nonce}`;
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifyTicket(rawTicket) {
  if (!rawTicket || typeof rawTicket !== "string") return false;
  const parts = rawTicket.split(".");
  if (parts.length !== 4) return false;
  const [uid, expStr, nonce, sig] = parts;
  if (!uid || (ALLOWED_HA_USER_ID && uid !== ALLOWED_HA_USER_ID)) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const payload = `${uid}.${expStr}.${nonce}`;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"));
  } catch {
    return false;
  }
}

function extractTicket(req, urlObj) {
  const qTicket = urlObj?.searchParams?.get("ticket");
  if (qTicket) return qTicket;
  const authHdr = String(req.headers?.authorization || "");
  if (authHdr.startsWith("Bearer ")) return authHdr.slice(7).trim();
  const cookies = String(req.headers?.cookie || "").split(";");
  for (const c of cookies) {
    const idx = c.indexOf("=");
    if (idx > 0 && c.slice(0, idx).trim() === "scrcpy_session") {
      return decodeURIComponent(c.slice(idx + 1).trim());
    }
  }
  return "";
}

function verifyHaOwnerToken(token) {
  return new Promise((resolve) => {
    if (!token || typeof token !== "string" || token.length < 20) {
      resolve(false);
      return;
    }
    let done = false;
    const finish = (uidOrNull) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { haWs.close(); } catch {}
      resolve(uidOrNull || null);
    };
    const haWs = new WebSocket(HA_WS_URL);
    const timer = setTimeout(() => finish(null), 4500);
    haWs.on("error", () => finish(null));
    haWs.on("close", () => finish(null));
    haWs.on("message", (buf) => {
      try {
        const msg = JSON.parse(buf.toString("utf8"));
        if (msg.type === "auth_required") {
          haWs.send(JSON.stringify({ type: "auth", access_token: token }));
        } else if (msg.type === "auth_ok") {
          haWs.send(JSON.stringify({ id: 1, type: "auth/current_user" }));
        } else if (msg.type === "auth_invalid") {
          finish(null);
        } else if (msg.id === 1 && msg.type === "result") {
          const u = msg.result;
          const ok = Boolean(msg.success && u?.id && u.is_owner === true && (!ALLOWED_HA_USER_ID || u.id === ALLOWED_HA_USER_ID));
          finish(ok ? u.id : null);
        }
      } catch {
        finish(null);
      }
    });
  });
}

const ADB_ENV = { ...process.env, HOME: "/root" };
const connector = new AdbServerNodeTcpConnector({ host: "127.0.0.1", port: 5037 });
const adbServer = new AdbServerClient(connector);

let activeSession = null;
let startingPromise = null;
let stopGraceTimer = null;
const viewers = new Set();

function log(...args) {
  console.log(`[${new Date().toISOString()}]`, ...args);
}

async function runAdb(args, timeout = 8000) {
  return execFileAsync("/usr/bin/adb", args, { env: ADB_ENV, timeout });
}

async function ensureLoopbackDevice(forceReconnect = false) {
  try {
    await runAdb(["start-server"], 8000);
  } catch (e) {
    log("adb start-server note:", e.message);
  }

  let devices = [];
  try {
    devices = await adbServer.getDevices();
  } catch {
    devices = [];
  }

  let target = devices.find((d) => d.serial === TARGET_ADDR);
  if (forceReconnect && target && target.state !== "device") {
    try {
      await runAdb(["disconnect", TARGET_ADDR], 5000);
    } catch {}
    target = null;
  }
  if (!target || target.state === "offline") {
    try {
      await runAdb(["connect", TARGET_ADDR], 6000);
      devices = await adbServer.getDevices();
      target = devices.find((d) => d.serial === TARGET_ADDR);
    } catch (e) {
      log("adb connect note:", e.message);
    }
  }

  if (!target) {
    return {
      ok: false,
      state: "disconnected",
      message: "TCP ADB is offline. Connect USB once and run: adb tcpip 5555",
    };
  }
  if (target.state === "unauthorized") {
    return {
      ok: false,
      state: "unauthorized",
      message: "Tap 'Always allow from this computer' -> Allow on the phone screen.",
    };
  }
  if (target.state !== "device") {
    return {
      ok: false,
      state: target.state,
      message: `ADB device state is '${target.state}'. Re-run: adb tcpip 5555`,
    };
  }
  return { ok: true, state: "device", device: target };
}

function broadcastJson(obj) {
  const txt = JSON.stringify(obj);
  for (const ws of viewers) {
    if (ws.readyState === 1) ws.send(txt);
  }
}

function broadcastPacket(packet) {
  let flags = packet.type === "data" ? 1 : 0;
  if (packet.type === "data" && packet.keyframe) flags |= 2;
  const payload = packet.data instanceof Uint8Array ? packet.data : new Uint8Array(packet.data);
  const frame = Buffer.allocUnsafe(1 + payload.byteLength);
  frame[0] = flags;
  frame.set(payload, 1);

  for (const ws of viewers) {
    if (ws.readyState === 1 && ws.bufferedAmount < 4 * 1024 * 1024) {
      ws.send(frame, { binary: true });
    }
  }
}

async function stopSession() {
  if (stopGraceTimer) {
    clearTimeout(stopGraceTimer);
    stopGraceTimer = null;
  }
  const sess = activeSession;
  activeSession = null;
  if (!sess) return;
  log("Closing idle scrcpy session...");
  try {
    await sess.client?.close();
  } catch {}
  try {
    await sess.adb?.close();
  } catch {}
}

async function startSession(forceReconnect = false) {
  if (activeSession) return { session: activeSession };
  if (startingPromise) return startingPromise;

  startingPromise = (async () => {
    const probe = await ensureLoopbackDevice(forceReconnect);
    if (!probe.ok) {
      return { error: probe };
    }

    log(`Starting scrcpy v${SCRCPY_VERSION} on ${probe.device.serial}...`);
    const adb = await adbServer.createAdb({ transportId: probe.device.transportId });

    // Check if scrcpy-server jar on /data/local/tmp already matches expected size
    const binBytes = fs.readFileSync(fileURLToPath(SCRCPY_BIN));
    let needPush = true;
    try {
      const { stdout } = await runAdb(["-s", TARGET_ADDR, "shell", `stat -c %s ${REMOTE_SERVER_PATH} 2>/dev/null || echo 0`], 5000);
      if (parseInt(stdout.trim(), 10) === binBytes.byteLength) {
        needPush = false;
      }
    } catch {}

    if (needPush) {
      log(`Pushing scrcpy-server (${binBytes.byteLength} bytes) to ${REMOTE_SERVER_PATH}...`);
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new Consumable(new Uint8Array(binBytes)));
          controller.close();
        },
      });
      await AdbScrcpyClient.pushServer(adb, stream, REMOTE_SERVER_PATH);
    }

    const options = new AdbScrcpyOptions3_3_3({
      video: true,
      audio: false,
      control: true,
      maxSize: 960,
      videoBitRate: 2_500_000,
      maxFps: 30,
      tunnelForward: true,
      powerOn: true,
      stayAwake: false,
      videoCodec: "h264",
      videoCodecOptions: new ScrcpyCodecOptions({
        profile: AndroidAvcProfile.Baseline,
        level: AndroidAvcLevel.Level4,
      }),
    });

    const client = await AdbScrcpyClient.start(adb, REMOTE_SERVER_PATH, options);
    const sess = {
      adb,
      client,
      width: 0,
      height: 0,
      lastConfig: null,
    };
    activeSession = sess;

    (async () => {
      const outReader = client.output.getReader();
      try {
        while (true) {
          const { value, done } = await outReader.read();
          if (done) break;
          if (value && value.trim()) log("[scrcpy-srv]", value.trim());
        }
      } catch {} finally {
        try { outReader.releaseLock(); } catch {}
      }
    })();

    const videoStream = await client.videoStream;
    sess.width = videoStream.width || 0;
    sess.height = videoStream.height || 0;

    videoStream.sizeChanged(({ width, height }) => {
      sess.width = width;
      sess.height = height;
      broadcastJson({ type: "meta", width, height });
    });

    (async () => {
      const reader = videoStream.stream.getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value.type === "configuration") {
            sess.lastConfig = value;
          }
          broadcastPacket(value);
        }
      } catch (e) {
        log("Video pump ended:", e.message);
      } finally {
        reader.releaseLock();
        if (activeSession === sess) {
          await stopSession();
          broadcastJson({ type: "status", state: "restarting", message: "Stream closed, reconnecting..." });
        }
      }
    })();

    client.exited.catch((e) => {
      log("scrcpy client exited:", e.message);
    });

    return { session: sess };
  })();

  try {
    return await startingPromise;
  } finally {
    startingPromise = null;
  }
}

async function handleControl(msg) {
  const sess = activeSession;
  const ctrl = sess?.client?.controller;
  if (!ctrl) return;

  try {
    switch (msg.cmd) {
      case "touch": {
        const w = msg.width || sess.width || 1080;
        const h = msg.height || sess.height || 2400;
        const isUp = msg.action === AndroidMotionEventAction.Up || msg.action === AndroidMotionEventAction.Cancel;
        const rawPtr = BigInt(msg.pointerId ?? -2);
        const pointerId = BigInt.asUintN(64, rawPtr);
        await ctrl.injectTouch({
          action: msg.action,
          pointerId,
          pointerX: Math.max(0, Math.min(w, Math.round(msg.x))),
          pointerY: Math.max(0, Math.min(h, Math.round(msg.y))),
          videoWidth: w,
          videoHeight: h,
          pressure: isUp ? 0 : 1,
          actionButton: msg.action === AndroidMotionEventAction.Down || msg.action === AndroidMotionEventAction.Up ? 1 : 0,
          buttons: isUp ? 0 : 1,
        });
        break;
      }
      case "scroll": {
        const w = msg.width || sess.width || 1080;
        const h = msg.height || sess.height || 2400;
        await ctrl.injectScroll({
          pointerX: Math.max(0, Math.min(w, Math.round(msg.x))),
          pointerY: Math.max(0, Math.min(h, Math.round(msg.y))),
          videoWidth: w,
          videoHeight: h,
          scrollX: Math.max(-1, Math.min(1, Number(msg.dx) || 0)),
          scrollY: Math.max(-1, Math.min(1, Number(msg.dy) || 0)),
          buttons: 0,
        });
        break;
      }
      case "key": {
        const code = Number(msg.keyCode);
        if (!Number.isFinite(code)) break;
        await ctrl.injectKeyCode({ action: AndroidKeyEventAction.Down, keyCode: code, repeat: 0, metaState: 0 });
        await ctrl.injectKeyCode({ action: AndroidKeyEventAction.Up, keyCode: code, repeat: 0, metaState: 0 });
        break;
      }
      case "text": {
        if (typeof msg.text === "string" && msg.text.length > 0) {
          await ctrl.injectText(msg.text);
        }
        break;
      }
      case "backOrScreenOn": {
        await ctrl.backOrScreenOn(AndroidKeyEventAction.Down);
        await ctrl.backOrScreenOn(AndroidKeyEventAction.Up);
        break;
      }
      case "screenPower": {
        const mode = msg.mode === 0 ? AndroidScreenPowerMode.Off : AndroidScreenPowerMode.Normal;
        await ctrl.setScreenPowerMode(mode);
        break;
      }
      case "notifications":
        await ctrl.expandNotificationPanel();
        break;
      case "rotate":
        await ctrl.rotateDevice();
        break;
      case "resetVideo":
        await ctrl.resetVideo();
        break;
    }
  } catch (e) {
    log("Control error:", msg.cmd, e.message);
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

const DENIED_HTML = `<!doctype html><html><body style="margin:0;background:#0b0f18;color:#f3f4f6;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:24px;">
  <div>
    <h2 style="margin:0 0 8px;color:#f87171;">Access Restricted</h2>
    <p style="margin:0;color:#9ca3af;max-width:380px;">Remote access to the server phone is restricted to the Home Assistant owner account (My Smart Home). Open the Phone tab from Home Assistant.</p>
  </div>
</body></html>`;

const httpServer = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  const urlPath = urlObj.pathname;

  if (urlPath === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "phone-scrcpy", auth: "ha_owner_only" }));
    return;
  }

  // Exchange live HA owner token -> signed HttpOnly cookie + ticket redirect
  const haToken = urlObj.searchParams.get("ha_token");
  if (haToken && req.method === "GET") {
    const validUid = await verifyHaOwnerToken(haToken);
    if (!validUid) {
      res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
      res.end(DENIED_HTML);
      return;
    }
    const ticket = makeTicket(validUid);
    res.writeHead(302, {
      Location: `${urlPath}?ticket=${encodeURIComponent(ticket)}`,
      "Set-Cookie": `scrcpy_session=${encodeURIComponent(ticket)}; Path=/; HttpOnly; SameSite=Lax`,
      "Cache-Control": "no-store",
    });
    res.end();
    return;
  }

  const reqTicket = extractTicket(req, urlObj);
  const authorized = urlPath === "/worker.js" || verifyTicket(reqTicket);
  if (!authorized) {
    if (urlPath === "/" || urlPath === "/index.html") {
      res.writeHead(403, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(DENIED_HTML);
    } else {
      res.writeHead(403, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ error: "Forbidden: HA owner authorization required" }));
    }
    return;
  }

  if (urlPath === "/status") {
    const probe = activeSession ? { ok: true, state: "device" } : await ensureLoopbackDevice();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        service: "phone-scrcpy",
        adbState: probe.state,
        message: probe.message || "Connected",
        screenActive: Boolean(activeSession),
        width: activeSession?.width || 0,
        height: activeSession?.height || 0,
        viewers: viewers.size,
      })
    );
    return;
  }

  if (urlPath === "/adb/reconnect" && req.method === "POST") {
    await stopSession();
    const probe = await ensureLoopbackDevice(true);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ adbState: probe.state, message: probe.message || "Connected" }));
    return;
  }

  const fileRel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const fullPath = path.normalize(path.join(PUBLIC_DIR, fileRel));
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = path.extname(fullPath);
  if (fileRel === "index.html" && reqTicket) {
    const html = fs
      .readFileSync(fullPath, "utf8")
      .replace('src="/client.bundle.js"', `src="/client.bundle.js?ticket=${encodeURIComponent(reqTicket)}"`);
    res.writeHead(200, { "Content-Type": MIME[".html"], "Cache-Control": "no-store" });
    res.end(html);
    return;
  }

  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  fs.createReadStream(fullPath).pipe(res);
});

async function deliverSessionStart(ws, started) {
  if (ws.readyState !== 1) return;
  if (started.error) {
    ws.send(JSON.stringify({ type: "status", state: started.error.state, message: started.error.message }));
    return;
  }
  const s = started.session;
  if (!s) return;
  ws.send(JSON.stringify({ type: "status", state: "streaming", message: "Connected" }));
  if (s.width && s.height) {
    ws.send(JSON.stringify({ type: "meta", width: s.width, height: s.height }));
  }
  if (s.lastConfig) {
    const cfg = s.lastConfig;
    const buf = Buffer.allocUnsafe(1 + cfg.data.byteLength);
    buf[0] = 0;
    buf.set(cfg.data, 1);
    ws.send(buf, { binary: true });
    await s.client.controller?.resetVideo().catch(() => {});
  }
}

const wss = new WebSocketServer({
  server: httpServer,
  path: "/ws",
  verifyClient: ({ req }, done) => {
    try {
      const urlObj = new URL(req.url || "/ws", `http://${req.headers.host || "127.0.0.1"}`);
      const ok = verifyTicket(extractTicket(req, urlObj));
      if (!ok) log("Blocked unauthorized Scrcpy WS attempt from", req.socket?.remoteAddress || "unknown");
      done(ok, ok ? undefined : 403, ok ? undefined : "Forbidden");
    } catch {
      done(false, 403, "Forbidden");
    }
  },
});

wss.on("connection", async (ws) => {
  viewers.add(ws);
  if (stopGraceTimer) {
    clearTimeout(stopGraceTimer);
    stopGraceTimer = null;
  }

  ws.on("message", async (raw, isBinary) => {
    if (isBinary) return;
    try {
      const msg = JSON.parse(raw.toString("utf8"));
      if (msg.cmd === "reconnect") {
        await stopSession();
        const res = await startSession(true);
        await deliverSessionStart(ws, res);
        return;
      }
      await handleControl(msg);
    } catch {}
  });

  ws.on("close", () => {
    viewers.delete(ws);
    if (viewers.size === 0 && activeSession && !stopGraceTimer) {
      stopGraceTimer = setTimeout(() => {
        if (viewers.size === 0) stopSession();
      }, 8000);
    }
  });

  const started = await startSession();
  await deliverSessionStart(ws, started);
});

httpServer.listen(PORT, "0.0.0.0", () => {
  log(`phone-scrcpy bridge listening on :${PORT} (target ${TARGET_ADDR})`);
});
