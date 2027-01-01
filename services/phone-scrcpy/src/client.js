import { ScrcpyVideoCodecId } from "@yume-chan/scrcpy";
import { TinyH264Decoder } from "@yume-chan/scrcpy-decoder-tinyh264";
import { BitmapVideoFrameRenderer, WebCodecsVideoDecoder } from "@yume-chan/scrcpy-decoder-webcodecs";

const stage = document.getElementById("stage");
const statusBadge = document.getElementById("statusText");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMsg = document.getElementById("overlayMsg");
const retryBtn = document.getElementById("retryBtn");
const textInput = document.getElementById("textInput");
const sendTextBtn = document.getElementById("sendTextBtn");

let ws = null;
let decoder = null;
let writer = null;
let canvas = null;
let videoWidth = 1080;
let videoHeight = 2400;
let hasConfigured = false;
let screenOff = false;

function setStatus(text, ok = false) {
  statusBadge.textContent = text;
  statusBadge.dataset.ok = ok ? "1" : "0";
}

function showOverlay(title, msg) {
  overlayTitle.textContent = title;
  overlayMsg.textContent = msg;
  overlay.classList.add("open");
}

function hideOverlay() {
  overlay.classList.remove("open");
}

function createDecoder() {
  if (decoder) {
    try {
      writer?.releaseLock();
    } catch {}
    try {
      decoder.dispose();
    } catch {}
  }
  stage.innerHTML = "";
  hasConfigured = false;

  if (WebCodecsVideoDecoder.isSupported) {
    const renderer = new BitmapVideoFrameRenderer();
    canvas = renderer.canvas;
    decoder = new WebCodecsVideoDecoder({ codec: ScrcpyVideoCodecId.H264, renderer });
    setStatus("WebCodecs Ready", true);
  } else {
    decoder = new TinyH264Decoder();
    canvas = decoder.renderer;
    setStatus("TinyH264 WASM Ready", true);
  }

  canvas.className = "phone-canvas";
  stage.appendChild(canvas);

  decoder.sizeChanged(({ width, height }) => {
    if (width > 0 && height > 0) {
      videoWidth = width;
      videoHeight = height;
    }
  });

  writer = decoder.writable.getWriter();
  bindCanvasEvents(canvas);
}

function sendControl(obj) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(obj));
  }
}

function canvasCoords(ev, c) {
  const rect = c.getBoundingClientRect();
  const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / (rect.width || 1)));
  const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / (rect.height || 1)));
  return {
    x: nx * videoWidth,
    y: ny * videoHeight,
  };
}

function bindCanvasEvents(c) {
  let activePtr = null;

  c.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    c.setPointerCapture(ev.pointerId);
    activePtr = ev.pointerId;
    const { x, y } = canvasCoords(ev, c);
    sendControl({ cmd: "touch", action: 0, pointerId: -2, x, y, width: videoWidth, height: videoHeight });
  });

  c.addEventListener("pointermove", (ev) => {
    if (activePtr !== ev.pointerId) return;
    ev.preventDefault();
    const { x, y } = canvasCoords(ev, c);
    sendControl({ cmd: "touch", action: 2, pointerId: -2, x, y, width: videoWidth, height: videoHeight });
  });

  const endPtr = (ev, actionCode) => {
    if (activePtr !== ev.pointerId) return;
    activePtr = null;
    try {
      c.releasePointerCapture(ev.pointerId);
    } catch {}
    const { x, y } = canvasCoords(ev, c);
    sendControl({ cmd: "touch", action: actionCode, pointerId: -2, x, y, width: videoWidth, height: videoHeight });
  };

  c.addEventListener("pointerup", (ev) => endPtr(ev, 1));
  c.addEventListener("pointercancel", (ev) => endPtr(ev, 3));

  c.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const { x, y } = canvasCoords(ev, c);
      const dx = ev.deltaX === 0 ? 0 : Math.sign(-ev.deltaX) * 0.5;
      const dy = ev.deltaY === 0 ? 0 : Math.sign(-ev.deltaY) * 0.5;
      sendControl({ cmd: "scroll", x, y, width: videoWidth, height: videoHeight, dx, dy });
    },
    { passive: false }
  );
}

function connectWs() {
  if (ws) {
    try {
      ws.close();
    } catch {}
  }
  createDecoder();

  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const ticket = new URLSearchParams(location.search).get("ticket");
  const wsQuery = ticket ? `?ticket=${encodeURIComponent(ticket)}` : "";
  ws = new WebSocket(`${proto}//${location.host}/ws${wsQuery}`);
  ws.binaryType = "arraybuffer";

  ws.onopen = () => {
    setStatus("Connecting ADB...", false);
  };

  ws.onmessage = async (ev) => {
    if (typeof ev.data === "string") {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "meta" && msg.width && msg.height) {
          videoWidth = msg.width;
          videoHeight = msg.height;
        } else if (msg.type === "status") {
          if (msg.state === "streaming") {
            hideOverlay();
            setStatus(`Live · ${WebCodecsVideoDecoder.isSupported ? "WebCodecs" : "WASM H.264"}`, true);
          } else {
            setStatus(msg.state === "unauthorized" ? "Authorize ADB" : "Waiting for ADB", false);
            showOverlay(
              msg.state === "unauthorized" ? "Authorize USB Debugging on Phone" : "Phone ADB Needed",
              msg.message || "Connecting..."
            );
          }
        }
      } catch {}
      return;
    }

    const bytes = new Uint8Array(ev.data);
    if (bytes.byteLength < 2) return;
    const flags = bytes[0];
    const isData = (flags & 1) === 1;
    const keyframe = (flags & 2) === 2;
    const payload = bytes.subarray(1);

    if (!isData) {
      hasConfigured = true;
      hideOverlay();
      setStatus(`Live · ${WebCodecsVideoDecoder.isSupported ? "WebCodecs" : "TinyH264"}`, true);
      try {
        await writer.write({ type: "configuration", data: payload });
      } catch (e) {
        console.warn("Config decode error:", e);
      }
    } else if (hasConfigured) {
      try {
        await writer.write({ type: "data", keyframe, data: payload });
      } catch {}
    }
  };

  ws.onclose = () => {
    setStatus("Disconnected", false);
    showOverlay("Stream Disconnected", "Click Reconnect to resume phone mirroring.");
  };
}

document.querySelectorAll("[data-key]").forEach((btn) => {
  btn.addEventListener("click", () => {
    sendControl({ cmd: "key", keyCode: parseInt(btn.dataset.key, 10) });
  });
});

document.getElementById("wakeBtn")?.addEventListener("click", () => sendControl({ cmd: "backOrScreenOn" }));
document.getElementById("notifBtn")?.addEventListener("click", () => sendControl({ cmd: "notifications" }));
document.getElementById("rotateBtn")?.addEventListener("click", () => sendControl({ cmd: "rotate" }));
document.getElementById("screenToggleBtn")?.addEventListener("click", (ev) => {
  screenOff = !screenOff;
  ev.currentTarget.textContent = screenOff ? "Screen On" : "Screen Off";
  sendControl({ cmd: "screenPower", mode: screenOff ? 0 : 2 });
});

sendTextBtn?.addEventListener("click", () => {
  const txt = textInput.value;
  if (!txt) return;
  sendControl({ cmd: "text", text: txt });
  textInput.value = "";
});

textInput?.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") {
    ev.preventDefault();
    sendTextBtn.click();
  } else if (ev.key === "Backspace" && !textInput.value) {
    sendControl({ cmd: "key", keyCode: 67 });
  }
});

retryBtn?.addEventListener("click", () => {
  if (ws && ws.readyState === 1) {
    sendControl({ cmd: "reconnect" });
  } else {
    connectWs();
  }
});

connectWs();
