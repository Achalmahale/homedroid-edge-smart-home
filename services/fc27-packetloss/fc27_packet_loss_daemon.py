#!/usr/bin/env python3
"""
PS5-Gated FC27 Packet Loss & OpenPacketLoss Proxy Daemon for HomeDroid (:8125).

Behavior:
  1. Watches Home Assistant's TP-Link Archer C64 integration (polling every 5 min)
     for PS5 MAC AA-BB-CC-DD-EE-FF (`state == "home"`), capturing its live IP.
  2. ONLY while the PS5 is ON / connected to Wi-Fi (`home`), runs the continuous
     10-second FC27 UDP DNS (8.8.8.8:53 / 1.1.1.1:53) + ICMP keepalive/prober and
     publishes live telemetry + HA notifications (`notify.<your_phone>`).
  3. When PS5 is offline (`not_home` or absent), stops active network probing and
     holds HA FC27 entities cleanly in Standby (`monitoring_active: False`).
  4. Keeps the OpenPacketLoss Reverse Proxy + `/status` + `/healthz` + `/check`
     endpoints available on :8125.
"""

from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
import re
import socket
import struct
import subprocess
import threading
import time
import urllib.error
import urllib.request

IST = timezone(timedelta(hours=5, minutes=30))

HA_URL = os.environ.get("HA_URL", "http://127.0.0.1:8123").rstrip("/")
HA_TOKEN = os.environ.get("HA_TOKEN", "")
HA_NOTIFY_SERVICE = os.environ.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone").split(".", 1)[-1]

PS5_MAC_DISPLAY = os.environ.get("PS5_MAC", "AA-BB-CC-DD-EE-FF")
PS5_MAC_NORM = re.sub(r"[^0-9a-f]", "", PS5_MAC_DISPLAY.lower())
CHECK_INTERVAL_SECONDS = int(os.environ.get("PS5_CHECK_INTERVAL_SECONDS", "300"))
HA_POLL_SECONDS = int(os.environ.get("HA_POLL_SECONDS", "20"))
PROBE_INTERVAL_SECONDS = int(os.environ.get("PROBE_INTERVAL_SECONDS", "10"))
PROXY_PORT = int(os.environ.get("PORT", "8125"))

ALERT_LOSS_THRESHOLD = 1.5
ALERT_COOLDOWN_SECONDS = 300

# Standard DNS query for example.com (A record)
DNS_QUERY_SUFFIX = b"\x01\x00\x00\x01\x00\x00\x00\x00\x00\x00\x07example\x03com\x00\x00\x01\x00\x01"

wake_event = threading.Event()
force_router_refresh = False
state_lock = threading.Lock()
status_info = {
    "service": "fc27-packetloss",
    "ps5_mac": PS5_MAC_DISPLAY,
    "ps5_entity_id": None,
    "ps5_connected": False,
    "ps5_ip": None,
    "ps5_connection": None,
    "ps5_band": None,
    "monitoring_active": False,
    "check_interval_seconds": CHECK_INTERVAL_SECONDS,
    "probe_interval_seconds": PROBE_INTERVAL_SECONDS,
    "icmp_permitted": None,
    "probe_mode": None,
    "packet_loss_percent": 0.0,
    "latency_ms": 0.0,
    "jitter_ms": 0.0,
    "readiness": "Initializing...",
    "last_ha_check": None,
    "last_probe": None,
}


def norm_mac(val):
    return re.sub(r"[^0-9a-f]", "", str(val or "").lower())


def ha_request(method, path, payload=None, timeout=6):
    headers = {"Authorization": f"Bearer {HA_TOKEN}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(f"{HA_URL}{path}", data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        return json.loads(raw) if raw.lstrip().startswith(("{", "[")) else raw


# ==============================================================================
# 1. OpenPacketLoss Reverse Proxy & Status Endpoints (Port 8125)
# ==============================================================================
class OpenPacketLossProxy(BaseHTTPRequestHandler):
    def _send_json(self, code, obj):
        body = json.dumps(obj, indent=2).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS, HEAD")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/healthz", "/status"):
            with state_lock:
                snap = dict(status_info)
            snap["status"] = "ok"
            self._send_json(200, snap)
            return

        if path == "/check":
            self._trigger_check()
            return

        try:
            target_url = "https://openpacketloss.com" + self.path
            req = urllib.request.Request(
                target_url,
                headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
                },
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                content = resp.read()
                content_type = resp.headers.get("Content-Type", "text/html; charset=utf-8")

                if "text/html" in content_type:
                    html = content.decode("utf-8", errors="replace")
                    injected = """
                    <base href="https://openpacketloss.com/">
                    <script>
                        window.SERVER_CONFIG = { baseUrl: "https://openpacketloss.com" };

                        function runTestForever() {
                            try {
                                var overlay = document.getElementById('start-overlay');
                                if (overlay && overlay.offsetParent !== null) {
                                    overlay.click();
                                }
                                var btn = document.getElementById('btn-test');
                                if (btn && !btn.classList.contains('running')) {
                                    var t = btn.innerText || btn.textContent || "";
                                    if (t.includes('Start') || t.includes('Restart') || t.includes('Again')) {
                                        btn.click();
                                    }
                                }
                            } catch(e) {}
                        }

                        window.addEventListener('DOMContentLoaded', function() {
                            setTimeout(runTestForever, 1500);
                            setInterval(runTestForever, 4000);
                        });
                        window.addEventListener('load', function() {
                            setTimeout(runTestForever, 1000);
                        });
                    </script>
                    """
                    if "<head>" in html:
                        html = html.replace("<head>", f"<head>{injected}")
                    content = html.encode("utf-8")

                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(content)))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(content)
        except Exception as e:
            self.send_response(500)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(f"Proxy GET Error: {e}".encode("utf-8"))

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path == "/check":
            self._trigger_check()
            return

        try:
            content_length = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(content_length) if content_length > 0 else None

            target_url = "https://openpacketloss.com" + self.path
            req = urllib.request.Request(
                target_url,
                data=body,
                headers={
                    "Content-Type": self.headers.get("Content-Type", "application/json"),
                    "User-Agent": "Mozilla/5.0",
                },
                method="POST",
            )
            try:
                resp = urllib.request.urlopen(req, timeout=12)
                resp_data = resp.read()
                status = resp.status
                content_type = resp.headers.get("Content-Type", "application/json")
            except urllib.error.HTTPError as e:
                resp_data = e.read()
                status = e.code
                content_type = e.headers.get("Content-Type", "application/json")

            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(resp_data)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(resp_data)
        except Exception as e:
            self.send_response(500)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(f"Proxy POST Error: {e}".encode("utf-8"))

    def _trigger_check(self):
        global force_router_refresh
        with state_lock:
            force_router_refresh = True
        wake_event.set()
        with state_lock:
            snap = dict(status_info)
        snap["check_scheduled"] = True
        self._send_json(200, snap)

    def log_message(self, format, *args):
        return


def start_proxy_server():
    try:
        server = HTTPServer(("0.0.0.0", PROXY_PORT), OpenPacketLossProxy)
        print(f"[{datetime.now(IST)}] Full OpenPacketLoss Proxy running on port {PROXY_PORT}", flush=True)
        server.serve_forever()
    except Exception as e:
        print(f"[{datetime.now(IST)}] Proxy server error: {e}", flush=True)


# ==============================================================================
# 2. Proot-Safe UDP + Optional ICMP Packet Loss Prober
# ==============================================================================
def probe_udp(host="8.8.8.8", port=53, count=10, timeout=1.0, interval=0.12):
    rtts = []
    lost = 0
    base_tx = int(time.time() * 10) & 0x7FFF

    for i in range(count):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(timeout)
        txid = struct.pack("!H", (base_tx + i) & 0xFFFF)
        pkt = txid + DNS_QUERY_SUFFIX
        t0 = time.perf_counter()
        try:
            sock.sendto(pkt, (host, port))
            data, _ = sock.recvfrom(512)
            t1 = time.perf_counter()
            if len(data) >= 2 and data[:2] == txid:
                rtts.append((t1 - t0) * 1000.0)
            else:
                lost += 1
        except Exception:
            lost += 1
        finally:
            sock.close()
        if i < count - 1:
            time.sleep(interval)

    loss_pct = (lost / count) * 100.0
    if rtts:
        avg_rtt = sum(rtts) / len(rtts)
        diffs = [abs(rtts[idx] - rtts[idx - 1]) for idx in range(1, len(rtts))]
        jitter = (sum(diffs) / len(diffs)) if diffs else 0.0
    else:
        avg_rtt = 999.0
        jitter = 999.0

    return round(loss_pct, 1), round(avg_rtt, 1), round(jitter, 1)


def probe_icmp_if_allowed(target="8.8.8.8", count=8):
    for pbin in ("/system/bin/ping", "ping"):
        try:
            res = subprocess.run(
                [pbin, "-c", str(count), "-i", "0.2", "-W", "1", target],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                timeout=10,
            )
            out = res.stdout + "\n" + res.stderr
            low = out.lower()
            if "operation not permitted" in low or "permission denied" in low or "can't create" in low:
                continue
            loss_m = re.search(r"(\d+(?:\.\d+)?)%\s*packet loss", out)
            if not loss_m:
                continue
            loss = float(loss_m.group(1))
            rtt_m = re.search(
                r"(?:rtt|round-trip)\s+min/avg/max/(?:mdev|stddev)\s*=\s*([0-9.]+)/([0-9.]+)/([0-9.]+)/([0-9.]+)",
                out,
            )
            if rtt_m:
                return True, round(loss, 1), round(float(rtt_m.group(2)), 1), round(float(rtt_m.group(4)), 1)
            return True, round(loss, 1), 999.0 if loss >= 100 else 0.0, 0.0
        except Exception:
            continue
    return False, 0.0, 0.0, 0.0


def run_network_check(icmp_ok=False):
    loss_1, avg_1, jit_1 = probe_udp("8.8.8.8", 53, count=10)
    if loss_1 > 0.0 or avg_1 >= 70.0:
        loss_2, avg_2, jit_2 = probe_udp("1.1.1.1", 53, count=10)
        loss = round((loss_1 + loss_2) / 2.0, 1) if (loss_1 < 100.0 or loss_2 < 100.0) else 100.0
        if loss_1 > 0.0 and loss_2 > 0.0:
            loss = max(loss_1, loss_2)
        valid_avgs = [x for x in (avg_1, avg_2) if x < 900.0]
        avg_ping = round(sum(valid_avgs) / len(valid_avgs), 1) if valid_avgs else 999.0
        jitter = round(max(jit_1 if jit_1 < 900 else 0.0, jit_2 if jit_2 < 900 else 0.0), 1)
        return loss, avg_ping, jitter, "udp_dual"

    if icmp_ok:
        ok_i, loss_i, avg_i, jit_i = probe_icmp_if_allowed("8.8.8.8", count=5)
        if ok_i and loss_i > 0.0:
            return max(loss_1, loss_i), round((avg_1 + avg_i) / 2.0, 1), round(max(jit_1, jit_i), 1), "udp+icmp"

    return loss_1, avg_1, jit_1, "udp_dns"


# ==============================================================================
# 3. Home Assistant PS5 Presence & Sensor Updates
# ==============================================================================
def refresh_ha_tplink_coordinator():
    try:
        ha_request("POST", "/api/services/homeassistant/update_entity", {
            "entity_id": "sensor.living_room_tp_link_router_total_clients"
        }, timeout=10)
    except Exception:
        pass


def check_ps5_in_ha():
    """Find PS5 MAC AA-BB-CC-DD-EE-FF via HA TP-Link router device_tracker entities."""
    try:
        states = ha_request("GET", "/api/states", timeout=6)
    except Exception:
        return None  # Unknown / HA restarting

    matched = None
    for st in states:
        eid = st.get("entity_id", "")
        if not eid.startswith("device_tracker."):
            continue
        attrs = st.get("attributes") or {}
        if attrs.get("source_type") != "router" and "tplink" not in eid:
            # Still match if mac explicitly matches F4641213CF6A
            if PS5_MAC_NORM not in (norm_mac(attrs.get("mac")), norm_mac(attrs.get("mac_address"))):
                continue
        mac_n = norm_mac(attrs.get("mac") or attrs.get("mac_address") or attrs.get("source_mac"))
        if mac_n == PS5_MAC_NORM:
            if matched is None or st.get("state") == "home":
                matched = st
            if st.get("state") == "home":
                break

    if not matched:
        return {
            "connected": False,
            "entity_id": None,
            "ip": None,
            "connection": None,
            "band": None,
        }

    attrs = matched.get("attributes") or {}
    return {
        "connected": matched.get("state") == "home",
        "entity_id": matched.get("entity_id"),
        "ip": attrs.get("ip") or attrs.get("ip_address") or None,
        "connection": attrs.get("connection"),
        "band": attrs.get("band"),
    }


def update_ha_entity(entity_id, state, attributes):
    try:
        ha_request("POST", f"/api/states/{entity_id}", {"state": str(state), "attributes": attributes}, timeout=5)
    except Exception:
        pass


def publish_fc27_states(loss, avg_ping, jitter, readiness, status_color, warning_state, mode, now_str, ps5_ctx, active):
    base_meta = {
        "ps5_mac": PS5_MAC_DISPLAY,
        "ps5_connected": bool(ps5_ctx.get("connected")),
        "ps5_ip": ps5_ctx.get("ip"),
        "ps5_entity_id": ps5_ctx.get("entity_id"),
        "monitoring_active": active,
        "last_tested": now_str,
    }
    update_ha_entity(
        "sensor.fc27_packet_loss",
        f"{loss:.1f}",
        {
            "unit_of_measurement": "%",
            "friendly_name": "FC27 Network Packet Loss",
            "icon": "mdi:network-strength-4-alert",
            "probe_mode": mode,
            "status_color": status_color,
            **base_meta,
        },
    )
    update_ha_entity(
        "sensor.fc27_ping_latency",
        f"{avg_ping:.1f}",
        {
            "unit_of_measurement": "ms",
            "friendly_name": "FC27 Ping Latency",
            "icon": "mdi:speedometer",
            **base_meta,
        },
    )
    update_ha_entity(
        "sensor.fc27_jitter",
        f"{jitter:.1f}",
        {
            "unit_of_measurement": "ms",
            "friendly_name": "FC27 Network Jitter",
            "icon": "mdi:pulse",
            **base_meta,
        },
    )
    update_ha_entity(
        "sensor.fc27_gaming_readiness",
        readiness,
        {
            "friendly_name": "FC27 Match Readiness",
            "icon": "mdi:gamepad-variant",
            "status_color": status_color,
            "packet_loss_percent": loss,
            "latency_ms": avg_ping,
            "jitter_ms": jitter,
            "probe_mode": mode,
            **base_meta,
        },
    )
    update_ha_entity(
        "binary_sensor.fc27_high_packet_loss",
        warning_state,
        {
            "friendly_name": "FC27 High Packet Loss Warning",
            "device_class": "problem",
            "packet_loss_percent": loss,
            **base_meta,
        },
    )


def send_ha_notification(title, message, is_warning=True):
    for endpoint, payload in (
        (
            f"/api/services/notify/{HA_NOTIFY_SERVICE}",
            {
                "title": title,
                "message": message,
                "data": {
                    "tag": "fc27_packet_loss",
                    "color": "#ef4444" if is_warning else "#10b981",
                    "notification_icon": "mdi:gamepad-variant",
                },
            },
        ),
        (
            "/api/services/persistent_notification/create",
            {"title": title, "message": message, "notification_id": "fc27_packet_loss_alert"},
        ),
    ):
        try:
            ha_request("POST", endpoint, payload, timeout=5)
        except Exception:
            pass


def dismiss_persistent_notification():
    try:
        ha_request("POST", "/api/services/persistent_notification/dismiss", {
            "notification_id": "fc27_packet_loss_alert"
        }, timeout=5)
    except Exception:
        pass


def monitor_loop():
    global force_router_refresh
    print(
        f"[{datetime.now(IST)}] HomeDroid FC27 Packet Loss Monitor started "
        f"(PS5 MAC {PS5_MAC_DISPLAY} via HA TP-Link every {CHECK_INTERVAL_SECONDS}s + OpenPacketLoss Proxy :{PROXY_PORT}).",
        flush=True,
    )
    icmp_ok, _, _, _ = probe_icmp_if_allowed("8.8.8.8", count=2)
    print(f"[{datetime.now(IST)}] ICMP /system/bin/ping permitted in this container: {icmp_ok} (UDP probe active)", flush=True)

    last_alert_time = 0.0
    in_alert_state = False
    consecutive_clean_checks = 0
    was_connected = None
    last_standby_publish_ts = 0.0
    last_ps5_check_ts = 0.0
    cached_ps5 = {"connected": False, "entity_id": None, "ip": None, "connection": None, "band": None}

    while True:
        try:
            now_ts = time.time()
            now_ist = datetime.now(IST)
            now_str = now_ist.strftime("%Y-%m-%d %H:%M:%S")

            with state_lock:
                do_refresh = force_router_refresh
                force_router_refresh = False

            if do_refresh:
                refresh_ha_tplink_coordinator()
                time.sleep(2)

            if do_refresh or (now_ts - last_ps5_check_ts >= HA_POLL_SECONDS):
                last_ps5_check_ts = now_ts
                res = check_ps5_in_ha()
                if res is not None:
                    cached_ps5 = res

            ps5_connected = bool(cached_ps5.get("connected"))
            if ps5_connected != was_connected:
                if ps5_connected:
                    print(
                        f"[{now_ist}] PS5 ({PS5_MAC_DISPLAY}) connected at {cached_ps5.get('ip')} "
                        f"[{cached_ps5.get('entity_id')}]. Starting FC27 UDP/ICMP packet loss test!",
                        flush=True,
                    )
                else:
                    print(
                        f"[{now_ist}] PS5 ({PS5_MAC_DISPLAY}) offline / not connected to Wi-Fi. "
                        "Entering standby (zero probes).",
                        flush=True,
                    )
                    if in_alert_state:
                        dismiss_persistent_notification()
                        in_alert_state = False
                        consecutive_clean_checks = 0
                was_connected = ps5_connected
                last_standby_publish_ts = 0.0

            if ps5_connected:
                loss, avg_ping, jitter, mode = run_network_check(icmp_ok=icmp_ok)
                if loss >= ALERT_LOSS_THRESHOLD or avg_ping >= 100.0:
                    readiness = f"DO NOT PLAY FC27 ({loss:.1f}% Loss)"
                    status_color = "#ef4444"
                    warning_state = "on"
                elif loss > 0.0 or jitter >= 15.0 or avg_ping >= 65.0:
                    readiness = f"CAUTION: JITTER ({loss:.1f}% Loss, {jitter:.1f}ms)"
                    status_color = "#f59e0b"
                    warning_state = "off"
                else:
                    readiness = f"OPTIMAL FOR FC27 (0% Loss, {avg_ping:.0f}ms)"
                    status_color = "#10b981"
                    warning_state = "off"

                publish_fc27_states(
                    loss, avg_ping, jitter, readiness, status_color, warning_state,
                    mode, now_str, cached_ps5, active=True,
                )

                if loss >= ALERT_LOSS_THRESHOLD:
                    consecutive_clean_checks = 0
                    if (not in_alert_state) or (now_ts - last_alert_time > ALERT_COOLDOWN_SECONDS):
                        print(f"[{datetime.now(IST)}] HIGH PACKET LOSS: {loss}% (Ping: {avg_ping}ms). Sending FC27 alert!", flush=True)
                        send_ha_notification(
                            title="⚠️ FC27 Warning: High Packet Loss!",
                            message=f"Current packet loss is {loss:.1f}% with {avg_ping:.1f}ms latency (Jitter: {jitter:.1f}ms). Do NOT start an FC27 match right now!",
                            is_warning=True,
                        )
                        last_alert_time = now_ts
                        in_alert_state = True
                elif in_alert_state:
                    consecutive_clean_checks += 1
                    if consecutive_clean_checks >= 3:
                        print(f"[{datetime.now(IST)}] Connection recovered to {loss}% loss. Sending restored alert.", flush=True)
                        send_ha_notification(
                            title="🟢 FC27 Network Restored",
                            message=f"Packet loss is back to {loss:.1f}% (Ping: {avg_ping:.1f}ms, Jitter: {jitter:.1f}ms). Safe to play FC27!",
                            is_warning=False,
                        )
                        dismiss_persistent_notification()
                        in_alert_state = False
                        consecutive_clean_checks = 0

                with state_lock:
                    status_info.update({
                        "ps5_entity_id": cached_ps5.get("entity_id"),
                        "ps5_connected": True,
                        "ps5_ip": cached_ps5.get("ip"),
                        "ps5_connection": cached_ps5.get("connection"),
                        "ps5_band": cached_ps5.get("band"),
                        "monitoring_active": True,
                        "icmp_permitted": icmp_ok,
                        "probe_mode": mode,
                        "packet_loss_percent": loss,
                        "latency_ms": avg_ping,
                        "jitter_ms": jitter,
                        "readiness": readiness,
                        "last_ha_check": now_ist.isoformat(),
                        "last_probe": now_ist.isoformat(),
                    })
                sleep_s = PROBE_INTERVAL_SECONDS
            else:
                if (now_ts - last_standby_publish_ts) >= CHECK_INTERVAL_SECONDS:
                    publish_fc27_states(
                        0.0, 0.0, 0.0, "PS5 Offline (Standby)", "#64748b", "off",
                        "standby", now_str, cached_ps5, active=False,
                    )
                    last_standby_publish_ts = now_ts

                with state_lock:
                    status_info.update({
                        "ps5_entity_id": cached_ps5.get("entity_id"),
                        "ps5_connected": False,
                        "ps5_ip": cached_ps5.get("ip"),
                        "ps5_connection": cached_ps5.get("connection"),
                        "ps5_band": cached_ps5.get("band"),
                        "monitoring_active": False,
                        "icmp_permitted": icmp_ok,
                        "probe_mode": "standby",
                        "packet_loss_percent": 0.0,
                        "latency_ms": 0.0,
                        "jitter_ms": 0.0,
                        "readiness": "PS5 Offline (Standby)",
                        "last_ha_check": now_ist.isoformat(),
                    })
                sleep_s = HA_POLL_SECONDS
        except Exception as e:
            print(f"[{datetime.now(IST)}] Monitor loop exception: {e}", flush=True)
            sleep_s = HA_POLL_SECONDS

        wake_event.wait(timeout=sleep_s)
        wake_event.clear()


if __name__ == "__main__":
    threading.Thread(target=start_proxy_server, daemon=True).start()
    monitor_loop()
