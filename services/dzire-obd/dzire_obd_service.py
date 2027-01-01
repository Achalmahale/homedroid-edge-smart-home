#!/usr/bin/env python3
"""
HomeDroid Maruti Suzuki Dzire (2018) OBD2 Service (:8132).
Reads live ELM327 BLE/SPP data from the Android Bluetooth Bridge (127.0.0.1:8131)
and publishes native Home Assistant MQTT Discovery + retained vehicle telemetry.
"""
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

IST = timezone(timedelta(hours=5, minutes=30))

BRIDGE_URL = os.environ.get("OBD_BRIDGE_URL", "http://127.0.0.1:8131")
PORT = int(os.environ.get("PORT", "8132"))
CAR_MAC = os.environ.get("CAR_OBD_MAC", os.environ.get("DZIRE_OBD_MAC", "00:00:00:00:00:00"))
STATE_FILE = "/var/lib/homeassistant/dzire_obd_state.json"
ODOMETER_FILE = "/var/lib/homeassistant/dzire_odometer.json"
DEFAULT_ANCHOR_ODOMETER_KM = int(os.environ.get("OBD_ANCHOR_KM", "0"))
DEFAULT_ANCHOR_ECU_KM = int(os.environ.get("OBD_ANCHOR_ECU_KM", "0"))

TOPIC_STATE = "homedroid/car/dzire/state"
TOPIC_STATUS = "homedroid/car/dzire/status"

POLL_ONLINE_SEC = 8
POLL_OFFLINE_SEC = 10

state_lock = threading.Lock()
wake_event = threading.Event()
discovery_sent = False

odometer_ledger = {
    "odometer_km": DEFAULT_ANCHOR_ODOMETER_KM,
    "last_ecu_dist_km": DEFAULT_ANCHOR_ECU_KM,
    "baseline_odometer_km": DEFAULT_ANCHOR_ODOMETER_KM,
    "baseline_ecu_dist_km": DEFAULT_ANCHOR_ECU_KM,
    "baseline_set_at": "2027-01-01 13:08:33 IST",
    "last_trip_km": 0,
    "last_trip_at": None,
    "away_since": None,
    "daily_km": {},
    "trips": [],
}

vehicle_state = {
    "connected": False,
    "ecu_awake": False,
    "status": "Initializing...",
    "transport_mode": "none",
    "mac": CAR_MAC,
    "last_seen": None,
    "last_poll": None,
    "last_error": "",
    "adapter_version": "",
    "protocol": "",
    "odometer_km": DEFAULT_ANCHOR_ODOMETER_KM,
    "today_km": 0,
    "week_km": 0,
    "month_km": 0,
    "last_trip_km": 0,
    "last_trip_at": None,
    "trips": [],
    "daily_history": [],
    "baseline_odometer_km": DEFAULT_ANCHOR_ODOMETER_KM,
    "baseline_ecu_dist_km": DEFAULT_ANCHOR_ECU_KM,
    "battery_v": None,
    "ecu_voltage_v": None,
    "rpm": None,
    "speed_kmh": None,
    "coolant_temp_c": None,
    "engine_load_pct": None,
    "throttle_pct": None,
    "intake_air_c": None,
    "intake_map_kpa": None,
    "fuel_level_pct": None,
    "runtime_s": None,
    "dist_since_clear_km": DEFAULT_ANCHOR_ECU_KM,
    "dist_with_mil_km": None,
    "mil_on": False,
    "dtc_count": 0,
    "dtcs": [],
    "supported_0100": "",
    "supported_0120": "",
    "raw": {},
}


def _recompute_distance_metrics_locked(now_dt=None):
    now_dt = now_dt or datetime.now(IST)
    today_str = now_dt.strftime("%Y-%m-%d")
    month_pfx = now_dt.strftime("%Y-%m-")
    week_dates = {(now_dt - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(7)}

    daily = odometer_ledger.get("daily_km") or {}
    today_km = int(daily.get(today_str, 0) or 0)
    week_km = sum(int(daily.get(d, 0) or 0) for d in week_dates)
    month_km = sum(int(v or 0) for k, v in daily.items() if k.startswith(month_pfx))

    daily_hist = [
        {"date": k, "km": int(v or 0)}
        for k, v in sorted(daily.items(), reverse=True)[:30]
    ]

    vehicle_state["odometer_km"] = int(odometer_ledger.get("odometer_km", DEFAULT_ANCHOR_ODOMETER_KM))
    vehicle_state["today_km"] = today_km
    vehicle_state["week_km"] = week_km
    vehicle_state["month_km"] = month_km
    vehicle_state["last_trip_km"] = int(odometer_ledger.get("last_trip_km", 0) or 0)
    vehicle_state["last_trip_at"] = odometer_ledger.get("last_trip_at")
    vehicle_state["trips"] = (odometer_ledger.get("trips") or [])[:15]
    vehicle_state["daily_history"] = daily_hist
    vehicle_state["baseline_odometer_km"] = int(odometer_ledger.get("baseline_odometer_km", DEFAULT_ANCHOR_ODOMETER_KM))
    vehicle_state["baseline_ecu_dist_km"] = int(odometer_ledger.get("baseline_ecu_dist_km", DEFAULT_ANCHOR_ECU_KM))


def load_saved_state():
    try:
        if os.path.exists(ODOMETER_FILE):
            with open(ODOMETER_FILE, "r", encoding="utf-8") as f:
                saved_odo = json.load(f)
            if isinstance(saved_odo, dict):
                with state_lock:
                    for k in odometer_ledger:
                        if k in saved_odo:
                            odometer_ledger[k] = saved_odo[k]
        if os.path.exists(STATE_FILE):
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                saved = json.load(f)
            if isinstance(saved, dict):
                with state_lock:
                    for k, v in saved.items():
                        if k in vehicle_state and k not in ("connected", "ecu_awake"):
                            vehicle_state[k] = v
                    vehicle_state["connected"] = False
                    vehicle_state["ecu_awake"] = False
                    if vehicle_state.get("last_seen"):
                        vehicle_state["status"] = "Cached (Waiting for Car)"
        with state_lock:
            _recompute_distance_metrics_locked()
            if not os.path.exists(ODOMETER_FILE):
                save_odometer_ledger_locked()
    except Exception as exc:
        print(f"[dzire-obd] load_saved_state failed: {exc}", file=sys.stderr, flush=True)


def save_state(snap):
    try:
        os.makedirs(os.path.dirname(STATE_FILE), exist_ok=True)
        tmp = f"{STATE_FILE}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(snap, f, indent=2, ensure_ascii=False)
        os.replace(tmp, STATE_FILE)
    except Exception as exc:
        print(f"[dzire-obd] save_state failed: {exc}", file=sys.stderr, flush=True)


def save_odometer_ledger_locked():
    try:
        os.makedirs(os.path.dirname(ODOMETER_FILE), exist_ok=True)
        tmp = f"{ODOMETER_FILE}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(odometer_ledger, f, indent=2, ensure_ascii=False)
        os.replace(tmp, ODOMETER_FILE)
    except Exception as exc:
        print(f"[dzire-obd] save_odometer failed: {exc}", file=sys.stderr, flush=True)


def is_port_open(host="127.0.0.1", port=1883, timeout=1.2):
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


def publish_mqtt_discovery(include_fuel=False):
    global discovery_sent
    if not is_port_open("127.0.0.1", 1883):
        return False
    dev = {
        "identifiers": ["dzire_2018_obd"],
        "name": "Maruti Suzuki Dzire (2018)",
        "manufacturer": "Maruti Suzuki",
        "model": "Dzire 2018 · ELM327 OBD2",
    }

    configs = [
        ("binary_sensor", "connected", {
            "name": "OBD2 Connected",
            "unique_id": "dzire_obd_connected",
            "default_entity_id": "binary_sensor.dzire_obd_connected",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ 'ON' if value_json.connected else 'OFF' }}",
            "device_class": "connectivity",
            "json_attributes_topic": TOPIC_STATE,
            "device": dev,
        }),
        ("sensor", "odometer", {
            "name": "Odometer",
            "unique_id": "dzire_odometer",
            "default_entity_id": "sensor.dzire_odometer",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.odometer_km if (value_json.odometer_km is defined and value_json.odometer_km is not none) else None }}",
            "unit_of_measurement": "km",
            "device_class": "distance",
            "state_class": "total_increasing",
            "json_attributes_topic": TOPIC_STATE,
            "icon": "mdi:counter",
            "device": dev,
        }),
        ("sensor", "today_distance", {
            "name": "Today Distance",
            "unique_id": "dzire_today_distance",
            "default_entity_id": "sensor.dzire_today_distance",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.today_km if (value_json.today_km is defined and value_json.today_km is not none) else None }}",
            "unit_of_measurement": "km",
            "device_class": "distance",
            "state_class": "total_increasing",
            "icon": "mdi:map-marker-distance",
            "device": dev,
        }),
        ("sensor", "month_distance", {
            "name": "Month Distance",
            "unique_id": "dzire_month_distance",
            "default_entity_id": "sensor.dzire_month_distance",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.month_km if (value_json.month_km is defined and value_json.month_km is not none) else None }}",
            "unit_of_measurement": "km",
            "device_class": "distance",
            "state_class": "measurement",
            "icon": "mdi:calendar-month",
            "device": dev,
        }),
        ("sensor", "last_trip_distance", {
            "name": "Last Trip Distance",
            "unique_id": "dzire_last_trip_distance",
            "default_entity_id": "sensor.dzire_last_trip_distance",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.last_trip_km if (value_json.last_trip_km is defined and value_json.last_trip_km is not none) else None }}",
            "unit_of_measurement": "km",
            "device_class": "distance",
            "state_class": "measurement",
            "icon": "mdi:road-variant",
            "device": dev,
        }),
        ("sensor", "status", {
            "name": "OBD2 Status",
            "unique_id": "dzire_obd_status",
            "default_entity_id": "sensor.dzire_status",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.status | default('Offline') }}",
            "json_attributes_topic": TOPIC_STATE,
            "icon": "mdi:car-connected",
            "device": dev,
        }),
        ("sensor", "battery_v", {
            "name": "Battery Voltage",
            "unique_id": "dzire_battery_voltage",
            "default_entity_id": "sensor.dzire_battery_voltage",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.battery_v if value_json.battery_v is not none else (value_json.ecu_voltage_v if value_json.ecu_voltage_v is not none else None) }}",
            "unit_of_measurement": "V",
            "device_class": "voltage",
            "state_class": "measurement",
            "icon": "mdi:car-battery",
            "device": dev,
        }),
        ("sensor", "rpm", {
            "name": "Engine RPM",
            "unique_id": "dzire_engine_rpm",
            "default_entity_id": "sensor.dzire_engine_rpm",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.rpm if value_json.rpm is not none else None }}",
            "unit_of_measurement": "rpm",
            "state_class": "measurement",
            "icon": "mdi:gauge",
            "device": dev,
        }),
        ("sensor", "speed", {
            "name": "Vehicle Speed",
            "unique_id": "dzire_speed",
            "default_entity_id": "sensor.dzire_speed",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.speed_kmh if value_json.speed_kmh is not none else None }}",
            "unit_of_measurement": "km/h",
            "device_class": "speed",
            "state_class": "measurement",
            "icon": "mdi:speedometer",
            "device": dev,
        }),
        ("sensor", "coolant", {
            "name": "Coolant Temperature",
            "unique_id": "dzire_coolant_temperature",
            "default_entity_id": "sensor.dzire_coolant_temperature",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.coolant_temp_c if value_json.coolant_temp_c is not none else None }}",
            "unit_of_measurement": "°C",
            "device_class": "temperature",
            "state_class": "measurement",
            "icon": "mdi:coolant-temperature",
            "device": dev,
        }),
        ("sensor", "engine_load", {
            "name": "Engine Load",
            "unique_id": "dzire_engine_load",
            "default_entity_id": "sensor.dzire_engine_load",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.engine_load_pct if value_json.engine_load_pct is not none else None }}",
            "unit_of_measurement": "%",
            "state_class": "measurement",
            "icon": "mdi:engine",
            "device": dev,
        }),
        ("sensor", "throttle", {
            "name": "Throttle Position",
            "unique_id": "dzire_throttle_position",
            "default_entity_id": "sensor.dzire_throttle_position",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.throttle_pct if value_json.throttle_pct is not none else None }}",
            "unit_of_measurement": "%",
            "state_class": "measurement",
            "icon": "mdi:car-cruise-control",
            "device": dev,
        }),
        ("sensor", "intake_air", {
            "name": "Intake Air Temperature",
            "unique_id": "dzire_intake_air_temperature",
            "default_entity_id": "sensor.dzire_intake_air_temperature",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.intake_air_c if value_json.intake_air_c is not none else None }}",
            "unit_of_measurement": "°C",
            "device_class": "temperature",
            "state_class": "measurement",
            "icon": "mdi:thermometer",
            "device": dev,
        }),
        ("sensor", "runtime", {
            "name": "Engine Runtime",
            "unique_id": "dzire_engine_runtime",
            "default_entity_id": "sensor.dzire_engine_runtime",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.runtime_s if value_json.runtime_s is not none else None }}",
            "unit_of_measurement": "s",
            "device_class": "duration",
            "state_class": "measurement",
            "icon": "mdi:timer-outline",
            "device": dev,
        }),
        ("sensor", "dtc_count", {
            "name": "Fault Codes (DTC)",
            "unique_id": "dzire_dtc_count",
            "default_entity_id": "sensor.dzire_dtc_count",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.dtc_count | default(0) }}",
            "state_class": "measurement",
            "icon": "mdi:alert-circle-check-outline",
            "device": dev,
        }),
    ]
    if include_fuel:
        configs.append(("sensor", "fuel_level", {
            "name": "Fuel Level",
            "unique_id": "dzire_fuel_level",
            "default_entity_id": "sensor.dzire_fuel_level",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.fuel_level_pct if value_json.fuel_level_pct is not none else None }}",
            "unit_of_measurement": "%",
            "state_class": "measurement",
            "icon": "mdi:gas-station",
            "device": dev,
        }))

    ok_all = True
    for comp, key, cfg in configs:
        ok = mqtt_pub(f"homeassistant/{comp}/dzire_obd/{key}/config", cfg, retain=True)
        ok_all = ok_all and ok
    discovery_sent = ok_all
    return ok_all


def bridge_get(path, timeout=14):
    req = urllib.request.Request(f"{BRIDGE_URL}{path}", method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, json.loads(r.read().decode("utf-8", errors="replace"))


def _record_trip_locked(now_dt, now_str, delta, new_odo, ecu_km):
    today_str = now_dt.strftime("%Y-%m-%d")
    now_epoch = int(now_dt.timestamp())
    daily = odometer_ledger.setdefault("daily_km", {})
    daily[today_str] = int(daily.get(today_str, 0) or 0) + delta

    trips = odometer_ledger.setdefault("trips", [])
    was_away = bool(odometer_ledger.get("away_since"))
    recent_same = bool(trips and (now_epoch - int(trips[0].get("ts_epoch", 0) or 0) <= 900) and not was_away)

    if recent_same:
        trips[0]["delta_km"] = int(trips[0].get("delta_km", 0) or 0) + delta
        trips[0]["odometer_km"] = new_odo
        trips[0]["ecu_dist_km"] = ecu_km
        trips[0]["ts"] = now_str
        trips[0]["date"] = today_str
        trips[0]["ts_epoch"] = now_epoch
    else:
        trips.insert(0, {
            "ts": now_str,
            "date": today_str,
            "ts_epoch": now_epoch,
            "delta_km": delta,
            "odometer_km": new_odo,
            "ecu_dist_km": ecu_km,
        })
        odometer_ledger["trips"] = trips[:100]

    odometer_ledger["last_trip_km"] = int(odometer_ledger["trips"][0]["delta_km"])
    odometer_ledger["last_trip_at"] = now_str


def _process_ecu_distance_locked(now_dt, now_str, ecu_dist):
    if ecu_dist is None:
        return
    new_ecu = int(ecu_dist)
    prev_ecu = int(odometer_ledger.get("last_ecu_dist_km", DEFAULT_ANCHOR_ECU_KM))
    cur_odo = int(odometer_ledger.get("odometer_km", DEFAULT_ANCHOR_ODOMETER_KM))
    changed = False

    if new_ecu > prev_ecu:
        delta = new_ecu - prev_ecu
        new_odo = cur_odo + delta
        odometer_ledger["odometer_km"] = new_odo
        odometer_ledger["last_ecu_dist_km"] = new_ecu
        _record_trip_locked(now_dt, now_str, delta, new_odo, new_ecu)
        odometer_ledger["away_since"] = None
        changed = True
    elif new_ecu < prev_ecu:
        # DTCs cleared (0131 reset to 0); preserve odometer without subtracting
        delta = max(0, new_ecu)
        new_odo = cur_odo + delta
        odometer_ledger["odometer_km"] = new_odo
        odometer_ledger["last_ecu_dist_km"] = new_ecu
        odometer_ledger["baseline_odometer_km"] = new_odo
        odometer_ledger["baseline_ecu_dist_km"] = new_ecu
        odometer_ledger["baseline_set_at"] = now_str
        if delta > 0:
            _record_trip_locked(now_dt, now_str, delta, new_odo, new_ecu)
        odometer_ledger["away_since"] = None
        changed = True
    elif odometer_ledger.get("away_since") is not None:
        odometer_ledger["away_since"] = None
        changed = True

    if changed:
        save_odometer_ledger_locked()


def calibrate_odometer(target_km):
    now_dt = datetime.now(IST)
    now_str = now_dt.strftime("%Y-%m-%d %H:%M:%S IST")
    with state_lock:
        odo_val = int(round(float(target_km)))
        ecu_ref = vehicle_state.get("dist_since_clear_km")
        if ecu_ref is None:
            ecu_ref = odometer_ledger.get("last_ecu_dist_km", DEFAULT_ANCHOR_ECU_KM)
        ecu_ref = int(ecu_ref)

        odometer_ledger["odometer_km"] = odo_val
        odometer_ledger["last_ecu_dist_km"] = ecu_ref
        odometer_ledger["baseline_odometer_km"] = odo_val
        odometer_ledger["baseline_ecu_dist_km"] = ecu_ref
        odometer_ledger["baseline_set_at"] = now_str
        save_odometer_ledger_locked()
        _recompute_distance_metrics_locked(now_dt)
        snap = dict(vehicle_state)

    if not discovery_sent:
        publish_mqtt_discovery(include_fuel=False)
    mqtt_pub(TOPIC_STATE, snap, retain=True)
    save_state(snap)
    return snap


def run_poll_once():
    now_dt = datetime.now(IST)
    now_str = now_dt.strftime("%Y-%m-%d %H:%M:%S IST")
    try:
        _, res = bridge_get(f"/poll?mac={CAR_MAC}", timeout=18)
    except Exception as exc:
        with state_lock:
            vehicle_state["connected"] = False
            vehicle_state["ecu_awake"] = False
            vehicle_state["last_poll"] = now_str
            vehicle_state["last_error"] = f"OBD Android bridge (:8131) unreachable: {exc}"
            vehicle_state["status"] = "Bridge Offline"
            if odometer_ledger.get("away_since") is None:
                odometer_ledger["away_since"] = now_str
                save_odometer_ledger_locked()
            _recompute_distance_metrics_locked(now_dt)
            snap = dict(vehicle_state)
        mqtt_pub(TOPIC_STATE, snap, retain=True)
        return snap

    ok = bool(res.get("ok"))
    ecu_awake = bool(res.get("ecu_awake"))
    st_info = res.get("status") or {}
    raw = res.get("raw") or {}
    dec = res.get("decoded") or {}

    with state_lock:
        vehicle_state["last_poll"] = now_str
        vehicle_state["transport_mode"] = st_info.get("transport_mode", "none")
        vehicle_state["mac"] = st_info.get("device_mac") or CAR_MAC

        if ok:
            vehicle_state["connected"] = True
            vehicle_state["ecu_awake"] = ecu_awake
            vehicle_state["last_seen"] = now_str
            vehicle_state["last_error"] = ""
            vehicle_state["adapter_version"] = raw.get("ATI") or vehicle_state["adapter_version"]
            vehicle_state["protocol"] = raw.get("ATDPN") or vehicle_state["protocol"]
            if raw.get("0100") and "4100" in raw.get("0100", ""):
                vehicle_state["supported_0100"] = raw.get("0100")
            if raw.get("0120") and "4120" in raw.get("0120", ""):
                vehicle_state["supported_0120"] = raw.get("0120")

            for key in (
                "battery_v", "ecu_voltage_v", "rpm", "speed_kmh", "coolant_temp_c",
                "engine_load_pct", "throttle_pct", "intake_air_c", "intake_map_kpa",
                "fuel_level_pct", "runtime_s", "dist_since_clear_km", "dist_with_mil_km",
                "mil_on", "dtc_count", "dtcs",
            ):
                if key in dec and dec[key] is not None:
                    vehicle_state[key] = dec[key]

            if dec.get("dist_since_clear_km") is not None:
                _process_ecu_distance_locked(now_dt, now_str, dec.get("dist_since_clear_km"))

            vehicle_state["raw"] = raw
            if ecu_awake:
                rpm_v = vehicle_state.get("rpm") or 0
                spd_v = vehicle_state.get("speed_kmh") or 0
                if spd_v > 0:
                    vehicle_state["status"] = f"Driving ({spd_v} km/h)"
                elif rpm_v > 200:
                    vehicle_state["status"] = f"Engine Running ({rpm_v} RPM)"
                else:
                    vehicle_state["status"] = "Ignition ON"
            else:
                vehicle_state["rpm"] = 0 if vehicle_state["rpm"] is not None else None
                vehicle_state["speed_kmh"] = 0 if vehicle_state["speed_kmh"] is not None else None
                vehicle_state["status"] = "OBD Awake (ECU Asleep)"
        else:
            vehicle_state["connected"] = False
            vehicle_state["ecu_awake"] = False
            vehicle_state["last_error"] = st_info.get("last_error") or res.get("error") or "Car off / out of BT range"
            if vehicle_state.get("rpm") is not None:
                vehicle_state["rpm"] = 0
            if vehicle_state.get("speed_kmh") is not None:
                vehicle_state["speed_kmh"] = 0
            vehicle_state["status"] = "Parked / Offline" if vehicle_state.get("last_seen") else "Waiting for Car"
            if odometer_ledger.get("away_since") is None:
                odometer_ledger["away_since"] = now_str
                save_odometer_ledger_locked()

        _recompute_distance_metrics_locked(now_dt)
        has_fuel = vehicle_state.get("fuel_level_pct") is not None
        snap = dict(vehicle_state)

    mqtt_pub(TOPIC_STATE, snap, retain=True)
    if not discovery_sent or has_fuel:
        publish_mqtt_discovery(include_fuel=has_fuel)
    save_state(snap)
    return snap


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, code, obj):
        body = json.dumps(obj, indent=2, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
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
                snap = dict(vehicle_state)
            self._send_json(200, snap)
        elif p == "/history":
            with state_lock:
                hist = json.loads(json.dumps(odometer_ledger))
            self._send_json(200, hist)
        elif p == "/check":
            snap = run_poll_once()
            self._send_json(200, snap)
        else:
            self._send_json(404, {"error": "not_found"})

    def do_POST(self):
        p = self.path.split("?", 1)[0]
        if p == "/check":
            snap = run_poll_once()
            self._send_json(200, snap)
        elif p == "/calibrate":
            try:
                clen = int(self.headers.get("Content-Length", "0") or 0)
                raw_b = self.rfile.read(clen) if clen > 0 else b"{}"
                payload = json.loads(raw_b.decode("utf-8", errors="replace"))
                val = float(payload.get("odometer_km"))
                if val < 0 or val > 999999:
                    self._send_json(400, {"error": "invalid_odometer_range"})
                    return
                snap = calibrate_odometer(val)
                self._send_json(200, snap)
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
        else:
            self._send_json(404, {"error": "not_found"})

    def log_message(self, format, *args):
        return


def main():
    load_saved_state()
    srv = HTTPServer(("0.0.0.0", PORT), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    print(f"[{datetime.now(IST)}] Dzire OBD2 service listening on :{PORT}", flush=True)

    def handle_exit(signum, frame):
        sys.exit(0)

    signal.signal(signal.SIGTERM, handle_exit)
    signal.signal(signal.SIGINT, handle_exit)

    while True:
        snap = run_poll_once()
        delay = POLL_ONLINE_SEC if snap.get("connected") else POLL_OFFLINE_SEC
        wake_event.wait(delay)
        wake_event.clear()


if __name__ == "__main__":
    main()
