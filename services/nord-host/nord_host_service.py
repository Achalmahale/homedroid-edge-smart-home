#!/usr/bin/env python3
"""
HomeDroid OnePlus Nord Server Metrics Service (:8134).
Reads live battery, CPU usage/temp, Adreno GPU usage/temp, RAM, and storage from
HomeDroid (:8800/api/status) and Linux sysfs (/sys/class/thermal, /sys/class/kgsl)
and publishes native Home Assistant MQTT Discovery + retained telemetry.
"""
from datetime import datetime, timedelta, timezone
import glob
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request

IST = timezone(timedelta(hours=5, minutes=30))

PORT = int(os.environ.get("PORT", "8134"))
HD_URL = os.environ.get("HD_URL", "http://127.0.0.1:8800")
HD_PASS = os.environ.get("HD_PASS", "")
POLL_SEC = int(os.environ.get("POLL_SEC", "10"))
TOPIC_STATE = "homedroid/host/nord/state"

state_lock = threading.Lock()
discovery_sent = False

host_state = {
    "model": "OnePlus AC2001",
    "android": "12",
    "battery_pct": None,
    "battery_state": "Unknown",
    "battery_temp_c": None,
    "charging": False,
    "cpu_usage_pct": None,
    "cpu_temp_c": None,
    "gpu_usage_pct": None,
    "gpu_temp_c": None,
    "storage_used_pct": None,
    "storage_free_gb": None,
    "storage_used_gb": None,
    "storage_total_gb": None,
    "ram_used_pct": None,
    "ram_used_gb": None,
    "ram_total_gb": None,
    "uptime_s": None,
    "rx_kbps": None,
    "tx_kbps": None,
    "loadavg": "",
    "thermal_state": "normal",
    "last_update": None,
    "last_error": "",
}


def now_str():
    return datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")


def is_port_open(host="127.0.0.1", port=1883, timeout=1.0):
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def mqtt_pub(topic, payload, retain=True):
    if not is_port_open("127.0.0.1", 1883):
        return False
    msg = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)
    try:
        args = ["mosquitto_pub", "-h", "127.0.0.1", "-p", "1883"]
        if retain:
            args.append("-r")
        args.extend(["-t", topic, "-m", msg])
        res = subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=5)
        return res.returncode == 0
    except Exception:
        return False


def publish_mqtt_discovery():
    global discovery_sent
    if not is_port_open("127.0.0.1", 1883):
        return False
    dev = {
        "identifiers": ["oneplus_nord_server_host"],
        "name": "OnePlus Nord Server (AC2001)",
        "manufacturer": "OnePlus",
        "model": "Nord (AC2001) · HomeDroid Host",
    }
    specs = [
        ("battery_level", "OnePlus Nord Battery", "nord_battery_level", "battery_pct", "%", "battery", "measurement", "mdi:cellphone-charging", True),
        ("battery_state", "OnePlus Nord Battery State", "nord_battery_state", "battery_state", None, None, None, "mdi:battery-charging-outline", False),
        ("battery_temp", "OnePlus Nord Battery Temp", "nord_battery_temperature", "battery_temp_c", "°C", "temperature", "measurement", "mdi:thermometer", False),
        ("cpu_usage", "OnePlus Nord CPU Usage", "nord_cpu_usage", "cpu_usage_pct", "%", None, "measurement", "mdi:cpu-64-bit", False),
        ("cpu_temp", "OnePlus Nord CPU Temp", "nord_cpu_temperature", "cpu_temp_c", "°C", "temperature", "measurement", "mdi:chip", False),
        ("gpu_usage", "OnePlus Nord GPU Usage", "nord_gpu_usage", "gpu_usage_pct", "%", None, "measurement", "mdi:expansion-card", False),
        ("gpu_temp", "OnePlus Nord GPU Temp", "nord_gpu_temperature", "gpu_temp_c", "°C", "temperature", "measurement", "mdi:thermometer-lines", False),
        ("storage_pct", "OnePlus Nord Storage Used", "nord_storage_used_percent", "storage_used_pct", "%", None, "measurement", "mdi:harddisk", False),
        ("storage_free", "OnePlus Nord Storage Free", "nord_storage_free_gb", "storage_free_gb", "GB", "data_size", "measurement", "mdi:sd", False),
        ("ram_pct", "OnePlus Nord RAM Used", "nord_ram_used_percent", "ram_used_pct", "%", None, "measurement", "mdi:memory", False),
    ]
    ok_all = True
    for key, name, eid_slug, field, unit, dclass, sclass, icon, with_attrs in specs:
        cfg = {
            "name": name,
            "unique_id": eid_slug,
            "default_entity_id": f"sensor.{eid_slug}",
            "state_topic": TOPIC_STATE,
            "value_template": f"{{{{ value_json.{field} if (value_json.{field} is defined and value_json.{field} is not none) else None }}}}",
            "icon": icon,
            "device": dev,
        }
        if unit:
            cfg["unit_of_measurement"] = unit
        if dclass:
            cfg["device_class"] = dclass
        if sclass:
            cfg["state_class"] = sclass
        if with_attrs:
            cfg["json_attributes_topic"] = TOPIC_STATE
        ok_all = mqtt_pub(f"homeassistant/sensor/nord_host/{key}/config", cfg, retain=True) and ok_all
    discovery_sent = ok_all
    return ok_all


def read_thermal_zones():
    cpu_vals = []
    gpu_vals = []
    batt_vals = []
    for zp in glob.glob("/sys/class/thermal/thermal_zone*"):
        try:
            with open(os.path.join(zp, "type"), "r", encoding="utf-8") as ft:
                ztype = ft.read().strip().lower()
            with open(os.path.join(zp, "temp"), "r", encoding="utf-8") as fv:
                raw = float(fv.read().strip())
            c = raw / 1000.0 if raw > 500 else raw
            if c < -20 or c > 125:
                continue
            if ztype.startswith(("cpu-", "cpuss-")) and "max-step" not in ztype:
                cpu_vals.append(c)
            elif ztype.startswith(("gpuss-", "gpu-")) and "max-step" not in ztype:
                gpu_vals.append(c)
            elif ztype == "battery":
                batt_vals.append(c)
        except Exception:
            continue
    return (
        round(max(cpu_vals), 1) if cpu_vals else None,
        round(max(gpu_vals), 1) if gpu_vals else None,
        round(batt_vals[0], 1) if batt_vals else None,
    )


def read_gpu_busy():
    try:
        with open("/sys/class/kgsl/kgsl-3d0/gpubusy", "r", encoding="utf-8") as f:
            parts = f.read().strip().split()
        if len(parts) >= 2:
            busy = float(parts[0])
            total = float(parts[1])
            if total <= 0:
                return 0.0
            return round(min(100.0, max(0.0, (busy / total) * 100.0)), 1)
    except Exception:
        pass
    return None


def read_loadavg():
    try:
        with open("/proc/loadavg", "r", encoding="utf-8") as f:
            return " ".join(f.read().strip().split()[:3])
    except Exception:
        return ""


def read_hd_status():
    req = urllib.request.Request(
        f"{HD_URL}/api/status",
        headers={"Authorization": f"Bearer {HD_PASS}"},
        method="GET",
    )
    with urllib.request.urlopen(req, timeout=5) as r:
        return json.loads(r.read().decode("utf-8", errors="replace"))


def collect_once():
    cpu_t, gpu_t, sys_batt_t = read_thermal_zones()
    gpu_pct = read_gpu_busy()
    lavg = read_loadavg()
    ts = now_str()

    hd_err = ""
    hd = None
    try:
        hd = read_hd_status()
    except Exception as exc:
        hd_err = str(exc)

    with state_lock:
        if hd:
            host_state["model"] = hd.get("model") or "OnePlus AC2001"
            host_state["android"] = str(hd.get("android") or "12")
            batt = hd.get("battery")
            charging = bool(hd.get("charging"))
            if batt is not None:
                host_state["battery_pct"] = int(round(float(batt)))
                host_state["charging"] = charging
                host_state["battery_state"] = "Full" if (charging and host_state["battery_pct"] >= 100) else ("Charging" if charging else "Discharging")
            btemp = hd.get("batteryTemp")
            if btemp is not None:
                host_state["battery_temp_c"] = round(float(btemp), 1)
            elif sys_batt_t is not None:
                host_state["battery_temp_c"] = sys_batt_t

            st_tot = float(hd.get("storageTotalMb") or 0)
            st_free = float(hd.get("storageFreeMb") or 0)
            if st_tot > 0:
                host_state["storage_total_gb"] = round(st_tot / 1024.0, 1)
                host_state["storage_free_gb"] = round(st_free / 1024.0, 1)
                host_state["storage_used_gb"] = round((st_tot - st_free) / 1024.0, 1)
                host_state["storage_used_pct"] = round(((st_tot - st_free) / st_tot) * 100.0, 1)

            ram_tot = float(hd.get("ramTotalMb") or 0)
            ram_free = float(hd.get("ramFreeMb") or 0)
            if ram_tot > 0:
                host_state["ram_total_gb"] = round(ram_tot / 1024.0, 1)
                host_state["ram_used_gb"] = round((ram_tot - ram_free) / 1024.0, 1)
                host_state["ram_used_pct"] = round(((ram_tot - ram_free) / ram_tot) * 100.0, 1)

            if hd.get("uptime") is not None:
                host_state["uptime_s"] = int(hd["uptime"])

            mt = hd.get("metrics") or {}
            if mt.get("cpu") is not None:
                host_state["cpu_usage_pct"] = round(float(mt["cpu"]), 1)
            if mt.get("rxBps") is not None:
                host_state["rx_kbps"] = round(float(mt["rxBps"]) / 1024.0, 1)
            if mt.get("txBps") is not None:
                host_state["tx_kbps"] = round(float(mt["txBps"]) / 1024.0, 1)
            if mt.get("thermal"):
                host_state["thermal_state"] = str(mt["thermal"])
        elif sys_batt_t is not None:
            host_state["battery_temp_c"] = sys_batt_t

        if cpu_t is not None:
            host_state["cpu_temp_c"] = cpu_t
        if gpu_t is not None:
            host_state["gpu_temp_c"] = gpu_t
        if gpu_pct is not None:
            host_state["gpu_usage_pct"] = gpu_pct
        if lavg:
            host_state["loadavg"] = lavg
        host_state["last_update"] = ts
        host_state["last_error"] = hd_err
        snap = dict(host_state)

    mqtt_pub(TOPIC_STATE, snap, retain=True)
    if not discovery_sent:
        publish_mqtt_discovery()
    return snap


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, code, obj):
        body = json.dumps(obj, indent=2, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_GET(self):
        p = self.path.split("?", 1)[0]
        if p in ("/status", "/healthz", "/"):
            with state_lock:
                snap = dict(host_state)
            self._send_json(200, snap)
        elif p == "/check":
            self._send_json(200, collect_once())
        else:
            self._send_json(404, {"error": "not_found"})

    def do_POST(self):
        p = self.path.split("?", 1)[0]
        if p == "/check":
            self._send_json(200, collect_once())
        else:
            self._send_json(404, {"error": "not_found"})

    def log_message(self, format, *args):
        return


class CleanHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    collect_once()
    srv = CleanHTTPServer(("0.0.0.0", PORT), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    print(f"[{now_str()}] Nord Host Metrics service listening on :{PORT}", flush=True)

    def handle_exit(signum, frame):
        sys.exit(0)

    signal.signal(signal.SIGTERM, handle_exit)
    signal.signal(signal.SIGINT, handle_exit)

    while True:
        time.sleep(POLL_SEC)
        collect_once()


if __name__ == "__main__":
    main()
