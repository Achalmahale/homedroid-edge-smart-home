import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";

const nodeRequire = createRequire(import.meta.url);

const BASE_DIR = path.dirname(new URL(import.meta.url).pathname);
const PORT = Number(process.env.ISOLAR_BRIDGE_PORT || "18130");
const UPSTREAM = process.env.ISOLAR_UPSTREAM || "https://gateway.isolarcloud.in";
const ORIGIN = process.env.ISOLAR_ORIGIN || "https://web3.isolarcloud.in";
const VC = process.env.ISOLAR_VC || "2026120901";
const WASM_PATH = process.env.ISOLAR_WASM || path.join(BASE_DIR, "index_bg.wasm");
const PRIV_KEY_PATH = process.env.ISOLAR_BRIDGE_KEY || path.join(BASE_DIR, "bridge_priv.pem");
const DID_PATH = process.env.ISOLAR_DID_FILE || "/root/.GoSungrow/bridge_did.txt";

const privPem = fs.readFileSync(PRIV_KEY_PATH, "utf8");
const wasmBytes = fs.readFileSync(WASM_PATH);

function loadOrCreateDid() {
  try {
    if (fs.existsSync(DID_PATH)) {
      const existing = fs.readFileSync(DID_PATH, "utf8").trim();
      if (/^[0-9a-f]{32}$/i.test(existing)) return existing;
    }
  } catch {}
  const did = crypto.randomUUID().replaceAll("-", "");
  try {
    fs.mkdirSync(path.dirname(DID_PATH), { recursive: true });
    fs.writeFileSync(DID_PATH, did + "\n", { mode: 0o600 });
  } catch {}
  return did;
}

const PERSISTENT_DID = loadOrCreateDid();

let G;
let Ai = null;
let Mi = null;
let Ki = 0;
const Ii = Array(1024).fill(undefined);
Ii.push(undefined, null, true, false);
let Li = Ii.length;

function Di(e) {
  if (Li === Ii.length) Ii.push(Ii.length + 1);
  const t = Li;
  Li = Ii[t];
  Ii[t] = e;
  return t;
}
function Oi(e) { if (e >= 1028) { Ii[e] = Li; Li = e; } }
function Pi(e) { return Ii[e]; }
function Bi(e) { const t = Pi(e); Oi(e); return t; }
function Ni() { if (Mi === null || Mi.byteLength === 0) Mi = new Uint8Array(G.memory.buffer); return Mi; }
function W() {
  if (Ai === null || Ai.buffer.detached === true || (Ai.buffer.detached === undefined && Ai.buffer !== G.memory.buffer)) {
    Ai = new DataView(G.memory.buffer);
  }
  return Ai;
}
const Vi = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
Vi.decode();
const Gi = new TextEncoder();
function ji(e, t) { return Vi.decode(Ni().subarray(e >>> 0, (e >>> 0) + t)); }
function ki(e, t) { return Ni().subarray(e >>> 0, (e >>> 0) + t); }
function zi(e, malloc) {
  const n = Gi.encode(e);
  const r = malloc(n.length, 1) >>> 0;
  Ni().subarray(r, r + n.length).set(n);
  Ki = n.length;
  return r;
}
function Fi(fn, args) {
  try { return fn.apply(this, args); }
  catch (e) { G.__wbindgen_exn_store(Di(e)); }
}

const imports = {
  "./index_bg.js": {
    __wbg___wbindgen_is_function_3c846841762788c1: (e) => typeof Pi(e) === "function",
    __wbg___wbindgen_is_object_781bc9f159099513: (e) => { const t = Pi(e); return typeof t === "object" && !!t; },
    __wbg___wbindgen_is_string_7ef6b97b02428fae: (e) => typeof Pi(e) === "string",
    __wbg___wbindgen_is_undefined_52709e72fb9f179c: (e) => Pi(e) === undefined,
    __wbg___wbindgen_throw_6ddd609b62940d55: (e, t) => { throw new Error(ji(e, t)); },
    __wbg_call_2d781c1f4d5c0ef8: function() { return Fi((e, t, n) => Di(Pi(e).call(Pi(t), Pi(n))), arguments); },
    __wbg_crypto_38df2bab126b63dc: (e) => Di(Pi(e).crypto),
    __wbg_getRandomValues_c44a50d8cfdaebeb: function() { return Fi((e, t) => { Pi(e).getRandomValues(Pi(t)); }, arguments); },
    __wbg_length_ea16607d7b61445b: (e) => Pi(e).length,
    __wbg_msCrypto_bd5a034af96bcba6: (e) => Di(Pi(e).msCrypto),
    __wbg_new_a70fbab9066b301f: () => Di([]),
    __wbg_new_with_length_825018a1616e9e55: (e) => Di(new Uint8Array(e >>> 0)),
    __wbg_node_84ea875411254db1: (e) => Di(Pi(e).node),
    __wbg_process_44c7a14e11e9f69e: (e) => Di(Pi(e).process),
    __wbg_prototypesetcall_d62e5099504357e6: (e, t, n) => { Uint8Array.prototype.set.call(ki(e, t), Pi(n)); },
    __wbg_push_e87b0e732085a946: (e, t) => Pi(e).push(Pi(t)),
    __wbg_randomFillSync_6c25eac9869eb53c: function() { return Fi((e, t) => { Pi(e).randomFillSync(Bi(t)); }, arguments); },
    __wbg_require_b4edbdcf3e2a1ef0: function() { return Fi(() => Di(nodeRequire), arguments); },
    __wbg_static_accessor_GLOBAL_8adb955bd33fac2f: () => Di(global),
    __wbg_static_accessor_GLOBAL_THIS_ad356e0db91c7913: () => Di(globalThis),
    __wbg_static_accessor_SELF_f207c857566db248: () => 0,
    __wbg_static_accessor_WINDOW_bb9f1ba69d61b386: () => 0,
    __wbg_subarray_a068d24e39478a8a: (e, t, n) => Di(Pi(e).subarray(t >>> 0, n >>> 0)),
    __wbg_versions_276b2795b1c6a219: (e) => Di(Pi(e).versions),
    __wbindgen_cast_0000000000000001: (e, t) => Di(ki(e, t)),
    __wbindgen_cast_0000000000000002: (e, t) => Di(ji(e, t)),
    __wbindgen_object_clone_ref: (e) => Di(Pi(e)),
    __wbindgen_object_drop_ref: (e) => { Bi(e); },
  }
};

const { instance } = await WebAssembly.instantiate(wasmBytes, imports);
G = instance.exports;

const call1 = (fn, a) => {
  let t, n;
  try {
    const p = G.__wbindgen_add_to_stack_pointer(-16);
    fn(p, a);
    t = W().getInt32(p, true);
    n = W().getInt32(p + 4, true);
    return ji(t, n);
  } finally {
    G.__wbindgen_add_to_stack_pointer(16);
    G.__wbindgen_free(t, n, 1);
  }
};
const call2i = (fn, i, s) => {
  let n, r;
  try {
    const o = G.__wbindgen_add_to_stack_pointer(-16);
    const p = zi(s, G.__wbindgen_malloc);
    fn(o, i, p, Ki);
    n = W().getInt32(o, true);
    r = W().getInt32(o + 4, true);
    return ji(n, r);
  } finally {
    G.__wbindgen_add_to_stack_pointer(16);
    G.__wbindgen_free(n, r, 1);
  }
};
const call2s = (fn, a, b) => {
  let n, r;
  try {
    const o = G.__wbindgen_add_to_stack_pointer(-16);
    const p1 = zi(a, G.__wbindgen_malloc), c1 = Ki;
    const p2 = zi(b, G.__wbindgen_malloc), c2 = Ki;
    fn(o, p1, c1, p2, c2);
    n = W().getInt32(o, true);
    r = W().getInt32(o + 4, true);
    return ji(n, r);
  } finally {
    G.__wbindgen_add_to_stack_pointer(16);
    G.__wbindgen_free(n, r, 1);
  }
};

const APP_KEY = call1(G.isolarcloudconfig_get_app_key, 2);
const ACCESS_KEY = call1(G.isolarcloudconfig_get_access_key, 2);

function ecbDecHex(hexStr, key) {
  const dc = crypto.createDecipheriv("aes-256-ecb", Buffer.from(key, "utf8"), null);
  return Buffer.concat([dc.update(Buffer.from(hexStr.trim(), "hex")), dc.final()]).toString("utf8");
}
function ecbEncHex(plainStr, key) {
  const ec = crypto.createCipheriv("aes-256-ecb", Buffer.from(key, "utf8"), null);
  return Buffer.concat([ec.update(Buffer.from(plainStr, "utf8")), ec.final()]).toString("hex");
}

let lastUpstreamResult = null;

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && (req.url === "/health" || req.url === "/")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, upstream: UPSTREAM, vc: VC, appKey: APP_KEY, did: PERSISTENT_DID, last: lastUpstreamResult }));
    return;
  }
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rawBody = Buffer.concat(chunks).toString("utf8").trim();
    const encSecretKey = req.headers["x-random-secret-key"];
    if (!encSecretKey || !rawBody) {
      res.writeHead(400);
      res.end("missing encrypted payload");
      return;
    }
    const rkey = crypto.privateDecrypt(
      { key: privPem, padding: crypto.constants.RSA_PKCS1_PADDING },
      Buffer.from(String(encSecretKey), "base64")
    ).toString("utf8");

    const reqObj = JSON.parse(ecbDecHex(rawBody, rkey));
    reqObj.appkey = APP_KEY;
    reqObj.sys_code = 200;
    const tok = String(reqObj.token || "").trim();

    const upHeaders = {
      "accept": "application/json, text/plain, */*",
      "accept-language": "en-US,en;q=0.9",
      "content-type": "text/plain;charset=UTF-8",
      "origin": ORIGIN,
      "referer": ORIGIN + "/",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
      "sys_code": "200",
      "_pl": "js",
      "_did": PERSISTENT_DID,
      "_global_new_web": "1",
      "_vc": VC,
      "_browser_brand": "chrome",
      "_browser_version": "132.0.0.0",
      "x-client-tz": "GMT%2B5.5",
      "x-sign-code": "0",
      "sg_encryption_mode": "aes_ctr",
      "x-access-key": ACCESS_KEY,
      "x-random-secret-key": call2i(G.encrypt_hex, 2, rkey),
    };
    if (tok && tok.includes("_")) {
      upHeaders["x-limit-obj"] = call2i(G.encrypt_hex, 2, tok.split("_")[0]);
    }

    const ctrBody = call2s(G.aes_ctr_encrypt_hex_16_iv, rkey, JSON.stringify(reqObj));
    const upResp = await fetch(UPSTREAM + req.url, { method: "POST", headers: upHeaders, body: ctrBody });
    const upText = await upResp.text();
    let plainResp = upText;
    try {
      const dec = call2s(G.aes_ctr_decrypt_hex_with_iv_encoded, rkey, upText);
      if (dec) plainResp = dec;
    } catch {}
    try {
      const pj = JSON.parse(plainResp);
      lastUpstreamResult = {
        path: req.url,
        code: pj.result_code ?? upResp.status,
        msg: pj.result_msg ?? "",
        at: new Date().toISOString(),
      };
    } catch {}

    const reEnc = ecbEncHex(plainResp, rkey);
    res.writeHead(upResp.status, { "Content-Type": "application/json;charset=UTF-8" });
    res.end(reEnc);
  } catch (err) {
    console.error("[BRIDGE ERR]", err);
    res.writeHead(502);
    res.end(String(err));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[iSolarBridge READY] 127.0.0.1:${PORT} -> ${UPSTREAM} (vc=${VC} mode=aes_ctr did=${PERSISTENT_DID.slice(0, 8)}...)`);
});
