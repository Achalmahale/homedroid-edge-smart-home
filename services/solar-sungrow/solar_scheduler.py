#!/usr/bin/env python3
"""
HomeDroid Solar & GoSungrow Scheduler Daemon (05:30 - 19:30 IST).
Runs supervised inside HomeDroid's Alpine environment (/srv/solar-sungrow).
- Translates legacy GoSungrow AES-ECB requests through the local WASM AES-CTR bridge (127.0.0.1:18130)
  so current iSolarCloud protocol headers (_vc, appkey, x-access-key, aes_ctr) stay valid.
- Pauses cleanly on iSolarCloud E903 / verification challenges or auth failures (never hammers
  or attempts to bypass CAPTCHA gates) and notifies Home Assistant with a one-tap /retry hook.
- Sanitizes MQTT discovery payloads (energy state_class: measurement -> total_increasing) and
  resets cached daily kWh when crossing a calendar day without fresh sync data.
- Exposes health/status/retry HTTP endpoint on 0.0.0.0:8126.
"""
import glob
import json
import os
import re
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

IST = timezone(timedelta(hours=5, minutes=30))

GOSUNGROW_DIR = "/srv/solar-sungrow"
GOSUNGROW_ORIG = "/srv/solar-sungrow/gosungrow"
GOSUNGROW_BRIDGE_BIN = "/tmp/gosungrow_bridge"
BRIDGE_MJS = "/srv/solar-sungrow/isolar_bridge.mjs"
BRIDGE_WASM = "/srv/solar-sungrow/index_bg.wasm"
BRIDGE_PRIV = "/srv/solar-sungrow/bridge_priv.pem"
BRIDGE_PUB = "/srv/solar-sungrow/bridge_pub.txt"
BRIDGE_PORT = 18130

OLD_GOSUNGROW_RSA_PUB = (
    b"MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCkecphb6vgsBx4LJknKKes-eyj7-"
    b"RKQ3fikF5B67EObZ3t4moFZyMGuuJPiadYdaxvRqtxyblIlVM7omAasROtKRhtgKwwRxo"
    b"2a6878qBhTgUVlsqugpI_7ZC9RmO2Rpmr8WzDeAapGANfHN5bVr7G7GYGwIrjvyxMrAVit_oM4wIDAQAB"
)

CONFIG_JSON_PATH = "/root/.GoSungrow/config.json"
APP_SERVICE_LOGIN_PATHS = [
    "/root/.GoSungrow/AppService_login.json",
    "/srv/solar-sungrow/.GoSungrow/AppService_login.json",
]
HA_LOG_PATH = "/var/lib/homeassistant/home-assistant.log"
HA_BASE = os.environ.get("HA_BASE", "http://127.0.0.1:8123")
HA_TOKEN = os.environ.get("HA_TOKEN", "")
HA_NOTIFY_SERVICE = os.environ.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone").split(".", 1)[-1]
HEALTH_PORT = int(os.environ.get("PORT", "8126"))

state_lock = threading.Lock()
wake_event = threading.Event()
retry_requested_flag = False

status_info = {
    "service": "solar-sungrow",
    "window": "05:30 - 19:30 IST",
    "in_solar_window": False,
    "gosungrow_running": False,
    "gosungrow_pid": None,
    "mqtt_ready": False,
    "bridge_ready": False,
    "protocol_mode": "aes_ctr_wasm_bridge",
    "auth_blocked": False,
    "verification_required": False,
    "verification_url": "https://web3.isolarcloud.in/",
    "backoff_until": None,
    "last_check": None,
    "last_action": "starting",
    "last_output_tail": "",
}


def ha_call_service(domain, service, data):
    try:
        req = urllib.request.Request(
            f"{HA_BASE}/api/services/{domain}/{service}",
            data=json.dumps(data).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {HA_TOKEN}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=4) as r:
            r.read()
        return True
    except Exception:
        return False


def publish_ha_verification_alert(reason_text):
    ha_call_service(
        "persistent_notification",
        "create",
        {
            "notification_id": "isolarcloud_verification_required",
            "title": "☀️ iSolarCloud Verification Required (E903)",
            "message": (
                f"{reason_text}\n\n"
                "Open https://web3.isolarcloud.in/ (or the iSolarCloud app), sign in with your account to clear verification, "
                "then click **Retry Solar Sync** on the My Smart Home dashboard."
            ),
        },
    )
    ha_call_service(
        "notify",
        HA_NOTIFY_SERVICE,
        {
            "title": "☀️ iSolarCloud Verification Needed",
            "message": "iSolarCloud asked for human verification (E903). Sign in once on web3.isolarcloud.in, then tap Retry Solar Sync.",
            "data": {"color": "#f59e0b", "notification_icon": "mdi:solar-power-variant-outline"},
        },
    )


def clear_ha_verification_alert():
    ha_call_service(
        "persistent_notification",
        "dismiss",
        {"notification_id": "isolarcloud_verification_required"},
    )


class StatusHandler(BaseHTTPRequestHandler):
    def _send_json(self, code, obj):
        payload = json.dumps(obj, indent=2).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path.split("?")[0] == "/retry":
            self._handle_retry()
            return
        with state_lock:
            snap = dict(status_info)
        self._send_json(200, snap)

    def do_POST(self):
        if self.path.split("?")[0] == "/retry":
            self._handle_retry()
            return
        self._send_json(404, {"error": "not_found"})

    def _handle_retry(self):
        global retry_requested_flag
        with state_lock:
            retry_requested_flag = True
            status_info["last_action"] = "manual_retry_requested"
        clear_ha_verification_alert()
        wake_event.set()
        with state_lock:
            snap = dict(status_info)
        snap["retry_scheduled"] = True
        self._send_json(200, snap)

    def log_message(self, format, *args):
        return


def start_health_server():
    server = HTTPServer(("0.0.0.0", HEALTH_PORT), StatusHandler)
    print(f"[{datetime.now(IST)}] Solar health endpoint listening on :{HEALTH_PORT}", flush=True)
    server.serve_forever()


def is_port_open(host="127.0.0.1", port=1883, timeout=1.5):
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def bridge_assets_ready():
    return all(
        os.path.exists(p)
        for p in (GOSUNGROW_ORIG, BRIDGE_MJS, BRIDGE_WASM, BRIDGE_PRIV, BRIDGE_PUB)
    )


def ensure_patched_binary():
    """Create /tmp/gosungrow_bridge pointing RSA pubkey to our local loopback WASM bridge."""
    if not bridge_assets_ready():
        return GOSUNGROW_ORIG, False
    with open(BRIDGE_PUB, "rb") as f:
        new_pub = f.read().strip()
    if len(new_pub) != len(OLD_GOSUNGROW_RSA_PUB):
        return GOSUNGROW_ORIG, False

    need_write = not os.path.exists(GOSUNGROW_BRIDGE_BIN)
    if not need_write:
        try:
            orig_st = os.stat(GOSUNGROW_ORIG)
            br_st = os.stat(GOSUNGROW_BRIDGE_BIN)
            if br_st.st_size != orig_st.st_size or br_st.st_mtime < orig_st.st_mtime:
                need_write = True
        except OSError:
            need_write = True

    if need_write:
        with open(GOSUNGROW_ORIG, "rb") as rf:
            raw = rf.read()
        if OLD_GOSUNGROW_RSA_PUB not in raw:
            return GOSUNGROW_ORIG, False
        patched = raw.replace(OLD_GOSUNGROW_RSA_PUB, new_pub, 1)
        tmp_path = f"{GOSUNGROW_BRIDGE_BIN}.tmp"
        with open(tmp_path, "wb") as wf:
            wf.write(patched)
        os.chmod(tmp_path, 0o755)
        os.replace(tmp_path, GOSUNGROW_BRIDGE_BIN)
        print(f"[{datetime.now(IST)}] Built {GOSUNGROW_BRIDGE_BIN} for loopback WASM AES-CTR bridge", flush=True)
    return GOSUNGROW_BRIDGE_BIN, True


def publish_status_topic(status_dict):
    if not is_port_open("127.0.0.1", 1883):
        return
    try:
        subprocess.run(
            [
                "mosquitto_pub",
                "-h", "127.0.0.1",
                "-p", "1883",
                "-r",
                "-t", "homedroid/solar/status",
                "-m", json.dumps(status_dict, ensure_ascii=False),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=5,
        )
    except Exception:
        pass


_last_sanitized_ts = 0.0


def sanitize_mqtt_energy_discovery(force=False):
    """Fix retained GoSungrow energy discovery payloads advertising state_class=measurement."""
    global _last_sanitized_ts
    now_ts = time.time()
    if not force and (now_ts - _last_sanitized_ts) < 600:
        return
    if not is_port_open("127.0.0.1", 1883):
        return
    _last_sanitized_ts = now_ts
    try:
        res = subprocess.run(
            ["mosquitto_sub", "-h", "127.0.0.1", "-p", "1883", "-t", "homeassistant/sensor/GoSungrow/+/config", "-v", "-W", "2"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        fixed = 0
        for line in (res.stdout or "").splitlines():
            topic, _, msg = line.partition(" ")
            if not topic.endswith("/config") or not msg.strip():
                continue
            try:
                cfg = json.loads(msg)
            except Exception:
                continue
            if cfg.get("device_class") == "energy" and cfg.get("state_class") == "measurement":
                cfg["state_class"] = "total_increasing"
                subprocess.run(
                    ["mosquitto_pub", "-h", "127.0.0.1", "-p", "1883", "-r", "-t", topic, "-m", json.dumps(cfg, ensure_ascii=False)],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=4,
                )
                fixed += 1
        if fixed:
            print(f"[{datetime.now(IST)}] Sanitized {fixed} GoSungrow MQTT discovery topic(s) (measurement -> total_increasing)", flush=True)
    except Exception:
        pass


def set_solar_zero_power():
    """Publish 0.0 W to MQTT broker when outside the 05:30 - 19:30 IST generation window."""
    if not is_port_open("127.0.0.1", 1883):
        return
    try:
        for topic in (
            "homeassistant/sensor/Roof/sungrow_gosungrow_curr_power/state",
            "homeassistant/sensor/GoSungrow/GoSungrow-getPsList-devices-YOUR_PLANT_ID-other_information_total_active_power_of_pv/state",
        ):
            subprocess.run(
                ["mosquitto_pub", "-h", "127.0.0.1", "-p", "1883", "-t", topic, "-m", "0.0"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=5,
            )
    except Exception:
        pass


_last_published_cache_sig = None


def _latest_json_file(pattern):
    paths = glob.glob(pattern)
    if not paths:
        return None, 0.0
    best = max(paths, key=lambda p: os.path.getmtime(p))
    return best, os.path.getmtime(best)


def _num_field(obj, key, scale=1.0):
    if not isinstance(obj, dict):
        return None
    val = obj.get(key)
    if isinstance(val, dict):
        val = val.get("value")
    if val is None or val in ("--", "", "null", "None"):
        return None
    try:
        return float(val) * scale
    except (TypeError, ValueError):
        return None


def publish_cached_ps_metrics(force=False):
    """Read local GoSungrow cache JSONs and retain plant summary on MQTT (never carry yesterday's daily kWh into today)."""
    global _last_published_cache_sig
    if not is_port_open("127.0.0.1", 1883):
        return

    now_ist = datetime.now(IST)
    today_ist_str = now_ist.strftime("%Y-%m-%d")

    detail_path, detail_mt = _latest_json_file("/root/.GoSungrow/cache/AppService_getPsDetailWithPsType-*.json")
    pslist_path, pslist_mt = _latest_json_file("/root/.GoSungrow/cache/AppService_getPsList-*.json")
    devlist_path, devlist_mt = _latest_json_file("/root/.GoSungrow/cache/AppService_getDeviceList-*.json")
    sig = f"v3:{today_ist_str}:{detail_mt:.3f}:{pslist_mt:.3f}:{devlist_mt:.3f}"
    if not force and sig == _last_published_cache_sig:
        return
    if not detail_path and not pslist_path:
        return

    detail = {}
    if detail_path:
        try:
            with open(detail_path, "r", encoding="utf-8") as f:
                detail = json.load(f).get("result_data") or {}
        except Exception:
            detail = {}

    ps0 = {}
    if pslist_path:
        try:
            with open(pslist_path, "r", encoding="utf-8") as f:
                plist = (json.load(f).get("result_data") or {}).get("pageList") or []
                if plist:
                    ps0 = plist[0]
        except Exception:
            ps0 = {}

    inv_dev = {}
    if devlist_path:
        try:
            with open(devlist_path, "r", encoding="utf-8") as f:
                dlist = (json.load(f).get("result_data") or {}).get("pageList") or []
                for item in dlist:
                    if item.get("device_type") == 1 or "inverter" in str(item.get("type_name", "")).lower():
                        inv_dev = item
                        break
        except Exception:
            inv_dev = {}

    last_update = str(ps0.get("device_status_update_time") or detail.get("recore_create_time") or "--")
    is_today_data = last_update[:10] == today_ist_str

    today_kwh = _num_field(detail, "today_energy_virgin", 0.001)
    if today_kwh is None:
        today_kwh = _num_field(detail, "p83022_map", 1.0)
    if today_kwh is None:
        today_kwh = _num_field(ps0, "today_energy", 1.0)
    if not is_today_data:
        today_kwh = 0.0

    month_kwh = _num_field(detail, "month_energy_virgin", 0.001)
    total_kwh = _num_field(detail, "total_energy_virgin", 0.001)
    if total_kwh is None:
        total_kwh = _num_field(ps0, "total_energy", 1000.0)

    capacity_kw = _num_field(detail, "design_capacity", 1.0) or _num_field(ps0, "design_capacity", 1.0) or 3.0
    day_eq_hours = _num_field(ps0, "equivalent_hour", 1.0) if is_today_data else 0.0
    if day_eq_hours is None and today_kwh is not None and capacity_kw > 0:
        day_eq_hours = round(today_kwh / capacity_kw, 2)

    month_eq_hours = round(month_kwh / capacity_kw, 1) if (month_kwh is not None and capacity_kw > 0) else None
    co2_kg = _num_field(ps0, "co2_reduce_total", 1.0)
    if co2_kg is None:
        co2_kg = _num_field(detail, "co2_reduce_total", 1000.0)
    tree_reduce = _num_field(detail, "tree_reduce_total", 1.0)

    cur_year = str(now_ist.year)
    build_year = str(ps0.get("build_date") or detail.get("install_date") or cur_year)[:4]
    year_kwh = None
    if total_kwh is not None:
        if build_year == cur_year:
            year_kwh = round(total_kwh, 1)
        else:
            base_path = "/root/.GoSungrow/year_baselines.json"
            baselines = {}
            try:
                if os.path.exists(base_path):
                    with open(base_path, "r", encoding="utf-8") as f:
                        baselines = json.load(f) or {}
            except Exception:
                baselines = {}
            if cur_year not in baselines:
                baselines[cur_year] = round(total_kwh - (today_kwh or 0.0), 1)
                try:
                    with open(base_path, "w", encoding="utf-8") as f:
                        json.dump(baselines, f, indent=2)
                except Exception:
                    pass
            year_kwh = round(max(0.0, total_kwh - float(baselines.get(cur_year, 0.0))), 1)

    coal_kg = _num_field(detail, "coal_reduce_total", 1.0)
    so2_kg = _num_field(detail, "so2_reduce_total", 1.0)
    km_reduce = _num_field(detail, "meter_reduce_total", 1.0)
    run_days = detail.get("run_days") or 0
    today_income_inr = _num_field(detail, "today_income", 1.0) if is_today_data else 0.0
    month_income_inr = _num_field(detail, "month_income", 1.0)
    total_income_inr = _num_field(detail, "total_income", 1.0) or _num_field(ps0, "total_income", 1.0)
    install_date = str(ps0.get("safe_start_date") or detail.get("install_date") or "")[:10]

    payload = {
        "today_kwh": round(today_kwh, 2) if today_kwh is not None else 0.0,
        "month_kwh": round(month_kwh, 2) if month_kwh is not None else 0.0,
        "year_kwh": year_kwh if year_kwh is not None else 0.0,
        "total_kwh": round(total_kwh, 1) if total_kwh is not None else 0.0,
        "day_eq_hours": round(day_eq_hours, 2) if day_eq_hours is not None else 0.0,
        "month_eq_hours": month_eq_hours if month_eq_hours is not None else 0.0,
        "co2_reduce_kg": round(co2_kg, 1) if co2_kg is not None else 0.0,
        "tree_reduce": round(tree_reduce, 1) if tree_reduce is not None else 0.0,
        "coal_reduce_kg": round(coal_kg, 1) if coal_kg is not None else 0.0,
        "so2_reduce_kg": round(so2_kg, 2) if so2_kg is not None else 0.0,
        "km_reduce": round(km_reduce, 0) if km_reduce is not None else 0.0,
        "run_days": int(run_days) if isinstance(run_days, (int, float)) else 0,
        "install_date": install_date or "--",
        "capacity_kwp": round(capacity_kw, 1),
        "inverter_model": str(inv_dev.get("device_model") or "SG3.0RS-L2-S"),
        "inverter_sn": str(inv_dev.get("device_pro_sn") or inv_dev.get("sn") or "--"),
        "today_income_inr": round(today_income_inr, 2) if today_income_inr is not None else 0.0,
        "month_income_inr": round(month_income_inr, 2) if month_income_inr is not None else 0.0,
        "total_income_inr": round(total_income_inr, 2) if total_income_inr is not None else 0.0,
        "last_update": last_update,
    }
    try:
        subprocess.run(
            [
                "mosquitto_pub",
                "-h", "127.0.0.1",
                "-p", "1883",
                "-r",
                "-t", "homedroid/solar/cached_metrics",
                "-m", json.dumps(payload, ensure_ascii=False),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=5,
        )
        _last_published_cache_sig = sig
    except Exception:
        pass


_last_ha_trim_ts = 0.0


def check_ha_log_hygiene():
    """Prevent Home Assistant text log from ever growing beyond 20 MB."""
    global _last_ha_trim_ts
    now_ts = time.time()
    if now_ts - _last_ha_trim_ts < 300:
        return
    try:
        if os.path.exists(HA_LOG_PATH) and os.path.getsize(HA_LOG_PATH) > 20 * 1024 * 1024:
            _last_ha_trim_ts = now_ts
            print(f"[{datetime.now(IST)}] Trimming large home-assistant.log...", flush=True)
            with open(HA_LOG_PATH, "r+", encoding="utf-8", errors="replace") as f:
                lines = f.readlines()[-1000:]
                f.seek(0)
                f.writelines(lines)
                f.truncate()
    except Exception:
        pass


def reader_thread(pipe, ring_buf):
    try:
        for line in iter(pipe.readline, ""):
            if not line:
                break
            sys.stdout.write(line)
            sys.stdout.flush()
            ring_buf.append(line.rstrip())
            if len(ring_buf) > 40:
                ring_buf.pop(0)
    except Exception:
        pass


def is_verification_required(output_text):
    low = output_text.lower()
    return "abnormal network environment" in low or "e903" in low or "e901" in low


def is_auth_failure(output_text):
    low = output_text.lower()
    markers = (
        "account or password wrong",
        "account has been locked",
        "empty api password",
        "empty api username",
        "login failed",
        "retrieve password",
    )
    return any(m in low for m in markers)


def get_auth_files_mtime():
    def mtime(p):
        try:
            return os.stat(p).st_mtime
        except OSError:
            return 0.0

    return (mtime(CONFIG_JSON_PATH), mtime(APP_SERVICE_LOGIN_PATHS[0]))


def compute_backoff_seconds(output_text, consecutive_failures):
    low = output_text.lower()
    m = re.search(r"unlocked\s+(\d+)\s+minutes?\s+later", low)
    if m:
        return (int(m.group(1)) + 5) * 60
    schedule = [60, 180, 600, 1800, 3600]
    idx = min(max(0, consecutive_failures - 1), len(schedule) - 1)
    return schedule[idx]


def main():
    global retry_requested_flag
    threading.Thread(target=start_health_server, daemon=True).start()
    print(f"[{datetime.now(IST)}] HomeDroid Solar Scheduler started (05:30 - 19:30 IST, WASM AES-CTR bridge).", flush=True)

    bridge_proc = None
    gosungrow_proc = None
    gosungrow_start_ts = 0.0
    child_output = []
    night_zero_sent = False
    consecutive_failures = 0
    backoff_until_ts = 0.0
    auth_blocked = False
    verification_required = False
    auth_blocked_mtime = None
    cleared_stale_alert = False
    last_published_status_sig = None

    def terminate_proc(proc):
        if proc is not None and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=4)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass

    def handle_exit(signum, frame):
        terminate_proc(gosungrow_proc)
        terminate_proc(bridge_proc)
        sys.exit(0)

    signal.signal(signal.SIGTERM, handle_exit)
    signal.signal(signal.SIGINT, handle_exit)

    while True:
        now_ts = time.time()
        now_ist = datetime.now(IST)
        start_time = now_ist.replace(hour=5, minute=30, second=0, microsecond=0)
        stop_time = now_ist.replace(hour=19, minute=30, second=0, microsecond=0)
        in_window = start_time <= now_ist < stop_time
        mqtt_ready = is_port_open("127.0.0.1", 1883)
        action = "idle"

        # Supervise loopback WASM AES-CTR translator
        patched_bin, use_bridge = ensure_patched_binary()
        if in_window and use_bridge:
            if bridge_proc is None or bridge_proc.poll() is not None:
                benv = os.environ.copy()
                benv["ISOLAR_BRIDGE_PORT"] = str(BRIDGE_PORT)
                benv["ISOLAR_ORIGIN"] = "https://web3.isolarcloud.in"
                benv["ISOLAR_UPSTREAM"] = "https://gateway.isolarcloud.in"
                bridge_proc = subprocess.Popen(
                    ["node", BRIDGE_MJS],
                    cwd=GOSUNGROW_DIR,
                    env=benv,
                    stdout=sys.stdout,
                    stderr=subprocess.STDOUT,
                )
                for _ in range(15):
                    if is_port_open("127.0.0.1", BRIDGE_PORT, timeout=0.3):
                        break
                    time.sleep(0.2)
        elif not in_window and bridge_proc is not None:
            terminate_proc(bridge_proc)
            bridge_proc = None

        bridge_ready = is_port_open("127.0.0.1", BRIDGE_PORT) if use_bridge else False

        with state_lock:
            manual_retry = retry_requested_flag
            retry_requested_flag = False

        if manual_retry or (auth_blocked and get_auth_files_mtime() != auth_blocked_mtime):
            auth_blocked = False
            verification_required = False
            auth_blocked_mtime = None
            consecutive_failures = 0
            backoff_until_ts = 0.0
            cleared_stale_alert = False
            print(f"[{now_ist}] Resuming GoSungrow sync ({'manual /retry' if manual_retry else 'updated credentials'}).", flush=True)

        if in_window:
            night_zero_sent = False

            if gosungrow_proc is not None and gosungrow_proc.poll() is not None:
                rc = gosungrow_proc.returncode
                uptime = now_ts - gosungrow_start_ts
                out_str = "\n".join(child_output)
                gosungrow_proc = None

                if is_verification_required(out_str):
                    auth_blocked = True
                    verification_required = True
                    auth_blocked_mtime = get_auth_files_mtime()
                    backoff_until_ts = 0.0
                    print(
                        f"[{now_ist}] iSolarCloud requested verification (E903: Abnormal network environment). "
                        f"Pausing automatic retries until verified on web3.isolarcloud.in and /retry triggered.",
                        flush=True,
                    )
                    publish_ha_verification_alert("iSolarCloud returned E903 (Abnormal network environment).")
                elif is_auth_failure(out_str):
                    auth_blocked = True
                    verification_required = False
                    auth_blocked_mtime = get_auth_files_mtime()
                    backoff_until_ts = 0.0
                    print(
                        f"[{now_ist}] GoSungrow authentication failed (rc={rc}). Pausing retries until credentials update.",
                        flush=True,
                    )
                else:
                    if uptime > 120:
                        consecutive_failures = 0
                        delay = 20
                    else:
                        consecutive_failures += 1
                        delay = compute_backoff_seconds(out_str, consecutive_failures)
                    backoff_until_ts = now_ts + delay
                    unlock_ist = datetime.fromtimestamp(backoff_until_ts, IST).strftime("%H:%M:%S")
                    print(
                        f"[{now_ist}] GoSungrow exited (rc={rc}, uptime={uptime:.0f}s, failures={consecutive_failures}). "
                        f"Backing off for {delay}s (until {unlock_ist} IST).",
                        flush=True,
                    )

            if gosungrow_proc is None:
                if verification_required:
                    action = "verification_required_e903"
                elif auth_blocked:
                    action = "auth_error_manual_relogin_required"
                elif now_ts < backoff_until_ts:
                    action = f"backoff_until_{datetime.fromtimestamp(backoff_until_ts, IST).strftime('%H:%M:%S')}"
                elif not os.path.exists(patched_bin):
                    action = "waiting_for_gosungrow_binary"
                elif not mqtt_ready:
                    action = "waiting_for_mosquitto_1883"
                elif use_bridge and not bridge_ready:
                    action = "waiting_for_aes_ctr_bridge"
                else:
                    cmd = [patched_bin]
                    if use_bridge:
                        cmd.extend(["--host", f"http://127.0.0.1:{BRIDGE_PORT}"])
                    cmd.extend(["mqtt", "run"])
                    print(f"[{now_ist}] Inside solar window (05:30-19:30 IST). Launching GoSungrow MQTT ({'AES-CTR bridge' if use_bridge else 'direct'})...", flush=True)
                    env = os.environ.copy()
                    env["HOME"] = "/root"
                    child_output.clear()
                    gosungrow_proc = subprocess.Popen(
                        cmd,
                        cwd=GOSUNGROW_DIR,
                        env=env,
                        stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT,
                        text=True,
                        bufsize=1,
                    )
                    gosungrow_start_ts = now_ts
                    threading.Thread(target=reader_thread, args=(gosungrow_proc.stdout, child_output), daemon=True).start()
                    action = "started_gosungrow"
            else:
                if (now_ts - gosungrow_start_ts) > 120:
                    consecutive_failures = 0
                    if not cleared_stale_alert:
                        clear_ha_verification_alert()
                        cleared_stale_alert = True
                action = "running_gosungrow"
        else:
            consecutive_failures = 0
            backoff_until_ts = 0.0
            if gosungrow_proc is not None and gosungrow_proc.poll() is None:
                print(f"[{now_ist}] Outside solar window ({now_ist.strftime('%H:%M')} IST). Stopping GoSungrow...", flush=True)
                terminate_proc(gosungrow_proc)
                gosungrow_proc = None
                set_solar_zero_power()
                night_zero_sent = True
                action = "stopped_gosungrow_night"
            else:
                if not night_zero_sent and mqtt_ready:
                    set_solar_zero_power()
                    night_zero_sent = True
                action = "night_standby_zero_api_calls"

        publish_cached_ps_metrics()
        sanitize_mqtt_energy_discovery()
        check_ha_log_hygiene()

        bridge_status_obj = {
            "state": "verification_required_e903" if verification_required else ("auth_blocked" if auth_blocked else action),
            "verification_required": verification_required,
            "auth_blocked": auth_blocked,
            "verification_url": "https://web3.isolarcloud.in/",
            "bridge_ready": bridge_ready,
            "protocol_mode": "aes_ctr_wasm_bridge" if use_bridge else "direct",
            "in_solar_window": in_window,
            "gosungrow_running": gosungrow_proc is not None and gosungrow_proc.poll() is None,
            "checked_at": now_ist.isoformat(),
        }
        status_sig = json.dumps({k: v for k, v in bridge_status_obj.items() if k != "checked_at"}, sort_keys=True)
        if status_sig != last_published_status_sig and mqtt_ready:
            publish_status_topic(bridge_status_obj)
            last_published_status_sig = status_sig

        with state_lock:
            status_info.update({
                "in_solar_window": in_window,
                "gosungrow_running": gosungrow_proc is not None and gosungrow_proc.poll() is None,
                "gosungrow_pid": gosungrow_proc.pid if (gosungrow_proc and gosungrow_proc.poll() is None) else None,
                "mqtt_ready": mqtt_ready,
                "bridge_ready": bridge_ready,
                "protocol_mode": "aes_ctr_wasm_bridge" if use_bridge else "direct",
                "auth_blocked": auth_blocked,
                "verification_required": verification_required,
                "backoff_until": datetime.fromtimestamp(backoff_until_ts, IST).isoformat() if backoff_until_ts > now_ts else None,
                "last_check": now_ist.isoformat(),
                "last_action": action,
                "last_output_tail": " | ".join(child_output[-5:]),
            })

        wake_event.wait(timeout=20)
        wake_event.clear()


if __name__ == "__main__":
    main()
