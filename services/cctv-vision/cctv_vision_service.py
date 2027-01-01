#!/usr/bin/env python3
"""
HomeDroid CCTV Vision & Analytics Service (:8133).
- Streams live MJPEG & snapshots from RTSP (192.168.1.120 ch00_1 / ch00_0)
- Runs YOLOv8n (ONNXRuntime + OpenCV) to count passing humans & animals
- Tracks per-person dwell time with appearance Re-ID and sends mobile notification on loitering
- Detects visual rain streaks across static scene zones and triggers Alexa VoiceMonkey announcement
- Publishes MQTT Discovery + state telemetry to Home Assistant (127.0.0.1:1883)
"""
from collections import deque
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

import cv2
import numpy as np
import onnxruntime as ort

try:
    ort.set_default_logger_severity(3)
except Exception:
    pass

IST = timezone(timedelta(hours=5, minutes=30))

PORT = int(os.environ.get("PORT", "8133"))
RTSP_SUB = os.environ.get("CCTV_RTSP_SUB", "rtsp://192.168.1.120/live/ch00_1")
RTSP_MAIN = os.environ.get("CCTV_RTSP_MAIN", "rtsp://192.168.1.120/live/ch00_0")
HA_URL = os.environ.get("HA_URL", "http://127.0.0.1:8123")
HA_TOKEN = os.environ.get("HA_TOKEN", "")
HA_NOTIFY_SERVICE = os.environ.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone").split(".", 1)[-1]
MODEL_PATH = os.environ.get(
    "YOLO_MODEL_PATH",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "yolov8n.onnx"),
)

STATE_FILE = "/var/lib/homeassistant/cctv_vision_state.json"
ALERT_DIR = "/var/lib/homeassistant/www/cctv_alerts"
TOPIC_STATE = "homedroid/cctv/front_gate/state"

FRAME_W = 640
FRAME_H = 360
STREAM_FPS = 10

COCO_ANIMALS = {
    14: "bird",
    15: "cat",
    16: "dog",
    17: "horse",
    18: "sheep",
    19: "cow",
    20: "elephant",
    21: "bear",
    22: "zebra",
    23: "giraffe",
}
COCO_PERSON = 0

state_lock = threading.Lock()
frame_lock = threading.Lock()
frame_cond = threading.Condition(frame_lock)

latest_raw_bgr = None
latest_raw_jpg = None
latest_ann_jpg = None
latest_frame_seq = 0
mjpeg_viewers = 0

discovery_sent = False

vision_cfg = {
    "loiter_seconds": 45,
    "loiter_cooldown_seconds": 180,
    "rain_sensitivity": 55,  # 10..100 (higher = more sensitive)
    "rain_cooldown_seconds": 900,
    "alexa_rain_enabled": True,
    "loiter_notify_enabled": True,
}

ledger = {
    "date": datetime.now(IST).strftime("%Y-%m-%d"),
    "humans_today": 0,
    "animals_today": 0,
    "humans_total": 0,
    "animals_total": 0,
    "animal_breakdown": {},
    "rain_alerts_today": 0,
    "loiter_alerts_today": 0,
    "events": [],
    "last_rain_alert_epoch": 0,
    "last_loiter_alert_epoch": 0,
    "last_rain_alert_at": None,
    "last_loiter_alert_at": None,
    "loiter_shots": [],
    "cfg": dict(vision_cfg),
}

MAX_LOITER_SHOTS = 60
ALEXA_FALLBACK_CFG = "/var/lib/homeassistant/solar_data/alexa_excel_config.json"

status_state = {
    "online": False,
    "status": "Starting...",
    "camera_ip": "192.168.1.120",
    "rtsp_sub": RTSP_SUB,
    "rtsp_main": RTSP_MAIN,
    "model_loaded": False,
    "infer_ms": 0,
    "fps": 0.0,
    "humans_now": 0,
    "animals_now": 0,
    "humans_today": 0,
    "animals_today": 0,
    "humans_total": 0,
    "animals_total": 0,
    "animal_breakdown": {},
    "max_person_dwell_s": 0,
    "loitering_active": False,
    "rain_detected": False,
    "rain_score": 0.0,
    "rain_zones": 0,
    "rain_streaks": 0,
    "rain_alerts_today": 0,
    "loiter_alerts_today": 0,
    "last_rain_alert_at": None,
    "last_loiter_alert_at": None,
    "last_frame_at": None,
    "last_error": "",
    "active_tracks": [],
    "events": [],
    "loiter_shots": [],
    "cfg": dict(vision_cfg),
}


def now_ist():
    return datetime.now(IST)


def ts_str(dt=None):
    return (dt or now_ist()).strftime("%Y-%m-%d %H:%M:%S IST")


def load_ledger():
    try:
        if os.path.exists(STATE_FILE):
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                saved = json.load(f)
            if isinstance(saved, dict):
                with state_lock:
                    for k in ledger:
                        if k in saved and k != "cfg":
                            ledger[k] = saved[k]
                    if isinstance(saved.get("cfg"), dict):
                        for ck in vision_cfg:
                            if ck in saved["cfg"]:
                                vision_cfg[ck] = saved["cfg"][ck]
                        ledger["cfg"] = dict(vision_cfg)
                    _rollover_day_locked()
    except Exception as exc:
        print(f"[cctv-vision] load_ledger failed: {exc}", file=sys.stderr, flush=True)


def save_ledger_locked():
    try:
        os.makedirs(os.path.dirname(STATE_FILE), exist_ok=True)
        ledger["cfg"] = dict(vision_cfg)
        tmp = f"{STATE_FILE}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(ledger, f, indent=2, ensure_ascii=False)
        os.replace(tmp, STATE_FILE)
    except Exception as exc:
        print(f"[cctv-vision] save_ledger failed: {exc}", file=sys.stderr, flush=True)


def _rollover_day_locked(now_dt=None):
    today = (now_dt or now_ist()).strftime("%Y-%m-%d")
    if ledger.get("date") != today:
        ledger["date"] = today
        ledger["humans_today"] = 0
        ledger["animals_today"] = 0
        ledger["animal_breakdown"] = {}
        ledger["rain_alerts_today"] = 0
        ledger["loiter_alerts_today"] = 0
        save_ledger_locked()


def _push_event_locked(kind, text, extra=None):
    ev = {
        "ts": ts_str(),
        "kind": kind,
        "text": text,
    }
    if extra:
        ev.update(extra)
    events = ledger.setdefault("events", [])
    events.insert(0, ev)
    ledger["events"] = events[:40]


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
        "identifiers": ["front_gate_cctv_vision"],
        "name": "Front Gate CCTV (AI)",
        "manufacturer": "macro-video-soft",
        "model": "IPCamera 192.168.1.120",
    }
    configs = [
        ("sensor", "status", {
            "name": "CCTV Vision Status",
            "unique_id": "cctv_vision_status",
            "default_entity_id": "sensor.cctv_vision_status",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.status if (value_json.status is defined and value_json.status is not none) else 'Offline' }}",
            "json_attributes_topic": TOPIC_STATE,
            "icon": "mdi:cctv",
            "device": dev,
        }),
        ("sensor", "humans_today", {
            "name": "CCTV Humans Passed Today",
            "unique_id": "cctv_humans_today",
            "default_entity_id": "sensor.cctv_humans_today",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.humans_today if (value_json.humans_today is defined and value_json.humans_today is not none) else None }}",
            "state_class": "total_increasing",
            "icon": "mdi:walk",
            "device": dev,
        }),
        ("sensor", "animals_today", {
            "name": "CCTV Animals Passed Today",
            "unique_id": "cctv_animals_today",
            "default_entity_id": "sensor.cctv_animals_today",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.animals_today if (value_json.animals_today is defined and value_json.animals_today is not none) else None }}",
            "state_class": "total_increasing",
            "icon": "mdi:paw",
            "device": dev,
        }),
        ("sensor", "humans_now", {
            "name": "CCTV Humans In View",
            "unique_id": "cctv_humans_now",
            "default_entity_id": "sensor.cctv_humans_now",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.humans_now if (value_json.humans_now is defined and value_json.humans_now is not none) else None }}",
            "state_class": "measurement",
            "icon": "mdi:account-eye",
            "device": dev,
        }),
        ("sensor", "animals_now", {
            "name": "CCTV Animals In View",
            "unique_id": "cctv_animals_now",
            "default_entity_id": "sensor.cctv_animals_now",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.animals_now if (value_json.animals_now is defined and value_json.animals_now is not none) else None }}",
            "state_class": "measurement",
            "icon": "mdi:dog-side",
            "device": dev,
        }),
        ("sensor", "rain_score", {
            "name": "CCTV Rain Confidence",
            "unique_id": "cctv_rain_score",
            "default_entity_id": "sensor.cctv_rain_score",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ value_json.rain_score if (value_json.rain_score is defined and value_json.rain_score is not none) else None }}",
            "unit_of_measurement": "%",
            "state_class": "measurement",
            "icon": "mdi:weather-pouring",
            "device": dev,
        }),
        ("binary_sensor", "rain_detected", {
            "name": "CCTV Rain Detected",
            "unique_id": "cctv_rain_detected",
            "default_entity_id": "binary_sensor.cctv_rain_detected",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ 'ON' if value_json.rain_detected else 'OFF' }}",
            "device_class": "moisture",
            "icon": "mdi:weather-rainy",
            "device": dev,
        }),
        ("binary_sensor", "loitering", {
            "name": "CCTV Person Loitering",
            "unique_id": "cctv_loitering_alert",
            "default_entity_id": "binary_sensor.cctv_loitering_alert",
            "state_topic": TOPIC_STATE,
            "value_template": "{{ 'ON' if value_json.loitering_active else 'OFF' }}",
            "device_class": "occupancy",
            "icon": "mdi:account-alert",
            "device": dev,
        }),
    ]
    ok_all = True
    for comp, key, cfg in configs:
        ok = mqtt_pub(f"homeassistant/{comp}/front_cctv/{key}/config", cfg, retain=True)
        ok_all = ok_all and ok
    discovery_sent = ok_all
    return ok_all


def ha_call_service(domain, service, payload):
    if not HA_TOKEN:
        print(f"[cctv-vision] HA_TOKEN missing, skipped {domain}.{service}", file=sys.stderr, flush=True)
        return False, "HA_TOKEN missing"
    try:
        req = urllib.request.Request(
            f"{HA_URL}/api/services/{domain}/{service}",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {HA_TOKEN}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            return 200 <= resp.status < 300, f"HTTP {resp.status}"
    except Exception as exc:
        print(f"[cctv-vision] HA service {domain}.{service} failed: {exc}", file=sys.stderr, flush=True)
        return False, str(exc)


def save_alert_jpeg(filename, bgr_img):
    try:
        os.makedirs(ALERT_DIR, exist_ok=True)
        ok, enc = cv2.imencode(".jpg", bgr_img, [int(cv2.IMWRITE_JPEG_QUALITY), 86])
        if ok:
            path = os.path.join(ALERT_DIR, filename)
            with open(path, "wb") as f:
                f.write(enc.tobytes())
            return True
    except Exception as exc:
        print(f"[cctv-vision] save_alert_jpeg err: {exc}", file=sys.stderr, flush=True)
    return False


def _direct_voicemonkey_fallback(speech):
    try:
        if not os.path.exists(ALEXA_FALLBACK_CFG):
            return False, "no_fallback_cfg"
        with open(ALEXA_FALLBACK_CFG, "r", encoding="utf-8") as f:
            url = (json.load(f).get("alexa_webhook_url") or "").strip()
        if not url or "voicemonkey.io" not in url.lower():
            return False, "no_voicemonkey_url"
        import urllib.parse
        parsed = urllib.parse.urlparse(url)
        qs = urllib.parse.parse_qs(parsed.query)
        token = (qs.get("token") or [""])[0]
        device = (qs.get("device") or [""])[0]
        if not token or not device:
            return False, "incomplete_vm_params"
        base_url = f"{parsed.scheme}://{parsed.netloc}{parsed.path}"
        body = json.dumps({"token": token, "device": device, "speech": speech}).encode("utf-8")
        req = urllib.request.Request(
            base_url,
            data=body,
            headers={"Content-Type": "application/json", "User-Agent": "HomeDroid-CCTV/1.0"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            rtxt = resp.read().decode("utf-8", errors="replace")[:160]
            return 200 <= resp.status < 300, f"VM HTTP {resp.status} {rtxt}".strip()
    except Exception as exc:
        return False, f"vm_err:{exc}"


def trigger_rain_alexa(score, zones, bgr_img=None, is_test=False):
    if bgr_img is not None:
        save_alert_jpeg("latest_rain.jpg", bgr_img)
    speech = (
        "Test alert. Rain detection on the front gate CCTV camera is active."
        if is_test
        else "Attention. Rain has been detected on the front gate CCTV camera."
    )
    ok, msg = ha_call_service("rest_command", "vm_announce_living_room_echo", {"speech": speech, "text": speech})
    if not ok:
        fb_ok, fb_msg = _direct_voicemonkey_fallback(speech)
        if fb_ok:
            ok, msg = True, fb_msg
        else:
            msg = f"{msg} | fallback: {fb_msg}"
    now_epoch = int(time.time())
    with state_lock:
        if not is_test:
            ledger["last_rain_alert_epoch"] = now_epoch
            ledger["last_rain_alert_at"] = ts_str()
            ledger["rain_alerts_today"] = int(ledger.get("rain_alerts_today", 0)) + 1
        _push_event_locked(
            "rain_test" if is_test else "rain",
            f"Alexa announced rain (score {round(score)}%, {zones}/9 zones): {msg}",
            {"score": round(score, 1), "zones": zones, "alexa_ok": ok},
        )
        save_ledger_locked()
        status_state["rain_alerts_today"] = ledger.get("rain_alerts_today", 0)
        status_state["last_rain_alert_at"] = ledger.get("last_rain_alert_at")
        status_state["events"] = (ledger.get("events") or [])[:15]
        snap = dict(status_state)
    mqtt_pub(TOPIC_STATE, snap, retain=True)
    return ok, msg


def _stamp_snapshot_frame(bgr_img, tag_text, stamp_ts, bbox=None, box_color=(0, 200, 255), box_label=""):
    vis = bgr_img.copy()
    h, w = vis.shape[:2]
    if bbox is not None:
        x1, y1, x2, y2 = bbox
        cv2.rectangle(vis, (x1, y1), (x2, y2), box_color, 2)
        if box_label:
            cv2.rectangle(vis, (x1, max(0, y1 - 20)), (min(w, x1 + len(box_label) * 7 + 8), y1), box_color, -1)
            cv2.putText(vis, box_label, (x1 + 4, max(13, y1 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (15, 15, 15), 1, cv2.LINE_AA)
    cv2.rectangle(vis, (0, max(0, h - 24)), (w, h), (15, 20, 30), -1)
    cv2.putText(vis, f"{stamp_ts}  |  {tag_text}", (10, h - 7), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (235, 245, 255), 1, cv2.LINE_AA)
    return vis


def _append_shot_locked(shot_entry):
    shots = ledger.setdefault("loiter_shots", [])
    shots.insert(0, shot_entry)
    while len(shots) > MAX_LOITER_SHOTS:
        old = shots.pop()
        old_f = os.path.basename(str(old.get("file", "")))
        if old_f.endswith(".jpg") and (old_f.startswith("loiter_") or old_f.startswith("animal_")):
            try:
                os.remove(os.path.join(ALERT_DIR, old_f))
            except OSError:
                pass


def save_animal_snapshot(label, conf, track_id, bgr_img, bbox=None):
    if bgr_img is None:
        return None
    now_dt = now_ist()
    stamp_ts = ts_str(now_dt)
    safe_lbl = "".join(c for c in str(label or "animal").lower() if c.isalnum()) or "animal"
    fname = f"animal_{now_dt.strftime('%Y%m%d_%H%M%S')}_{safe_lbl}_{int(track_id or 0)}.jpg"
    conf_pct = int(round(float(conf or 0) * 100))
    stamped = _stamp_snapshot_frame(
        bgr_img,
        f"ANIMAL {safe_lbl.upper()} ({conf_pct}%) | TRACK #{int(track_id or 0)}",
        stamp_ts,
        bbox=bbox,
        box_color=(0, 210, 255),
        box_label=f"{safe_lbl} {conf_pct}%",
    )
    save_alert_jpeg("latest_animal.jpg", stamped)
    if not save_alert_jpeg(fname, stamped):
        return None
    shot_entry = {
        "kind": "animal",
        "label": safe_lbl,
        "conf": round(float(conf or 0), 3),
        "file": fname,
        "url": f"/local/cctv_alerts/{fname}",
        "http_url": f"/snapshots/{fname}",
        "ts": stamp_ts,
        "dwell_s": 0,
        "track_id": int(track_id or 0),
        "is_test": False,
    }
    with state_lock:
        _append_shot_locked(shot_entry)
        save_ledger_locked()
        status_state["loiter_shots"] = (ledger.get("loiter_shots") or [])[:16]
        snap = dict(status_state)
    mqtt_pub(TOPIC_STATE, snap, retain=True)
    return shot_entry


def trigger_loiter_notification(dwell_s, bgr_img=None, is_test=False, track_id=0):
    now_dt = now_ist()
    stamp_ts = ts_str(now_dt)
    fname = f"loiter_{'test_' if is_test else ''}{now_dt.strftime('%Y%m%d_%H%M%S')}_{int(dwell_s)}s.jpg"
    img_url = f"/local/cctv_alerts/{fname}"
    shot_entry = None

    if bgr_img is not None:
        tag = "TEST SNAPSHOT" if is_test else f"LOITER {int(dwell_s)}s | TRACK #{track_id}"
        stamped = _stamp_snapshot_frame(bgr_img, tag, stamp_ts)
        save_alert_jpeg("latest_loiter.jpg", stamped)
        if save_alert_jpeg(fname, stamped):
            shot_entry = {
                "kind": "test" if is_test else "loiter",
                "label": "test" if is_test else "person",
                "file": fname,
                "url": img_url,
                "http_url": f"/snapshots/{fname}",
                "ts": stamp_ts,
                "dwell_s": int(dwell_s),
                "track_id": int(track_id or 0),
                "is_test": bool(is_test),
            }
    else:
        img_url = "/local/cctv_alerts/latest_loiter.jpg"

    title = "Front Gate CCTV · Test Alert" if is_test else "Front Gate CCTV · Person Detected Long Time"
    msg = (
        "Test loitering notification (mobile only, no Alexa announcement)."
        if is_test
        else f"Same person detected near the front gate for {int(dwell_s)}s at {now_dt.strftime('%I:%M %p')}."
    )
    ok_mob, mob_msg = ha_call_service("notify", HA_NOTIFY_SERVICE, {
        "title": title,
        "message": msg,
        "data": {
            "image": img_url,
            "tag": "cctv_loiter",
            "ttl": 0,
            "priority": "high",
        },
    })
    ha_call_service("notify", "persistent_notification", {
        "title": title,
        "message": msg,
        "notification_id": "cctv_loiter_alert",
    })
    now_epoch = int(time.time())
    with state_lock:
        if shot_entry is not None:
            _append_shot_locked(shot_entry)
        if not is_test:
            ledger["last_loiter_alert_epoch"] = now_epoch
            ledger["last_loiter_alert_at"] = stamp_ts
            ledger["loiter_alerts_today"] = int(ledger.get("loiter_alerts_today", 0)) + 1
        _push_event_locked(
            "loiter_test" if is_test else "loiter",
            f"Saved screenshot {fname if shot_entry else '(none)'} · Mobile notify ({int(dwell_s)}s): {mob_msg}",
            {"dwell_s": int(dwell_s), "notify_ok": ok_mob, "shot": shot_entry["file"] if shot_entry else None},
        )
        save_ledger_locked()
        status_state["loiter_shots"] = (ledger.get("loiter_shots") or [])[:16]
        status_state["loiter_alerts_today"] = ledger.get("loiter_alerts_today", 0)
        status_state["last_loiter_alert_at"] = ledger.get("last_loiter_alert_at")
        status_state["events"] = (ledger.get("events") or [])[:15]
        snap = dict(status_state)
    mqtt_pub(TOPIC_STATE, snap, retain=True)
    return ok_mob, mob_msg


class YoloOnnxDetector:
    def __init__(self, model_path):
        self.sess = None
        self.input_name = None
        self.in_w = 640
        self.in_h = 640
        if os.path.exists(model_path):
            so = ort.SessionOptions()
            so.intra_op_num_threads = 2
            so.inter_op_num_threads = 1
            self.sess = ort.InferenceSession(model_path, sess_options=so, providers=["CPUExecutionProvider"])
            inp = self.sess.get_inputs()[0]
            self.input_name = inp.name
            if len(inp.shape) == 4:
                if isinstance(inp.shape[2], int):
                    self.in_h = inp.shape[2]
                if isinstance(inp.shape[3], int):
                    self.in_w = inp.shape[3]

    def detect(self, bgr_img):
        if self.sess is None:
            return []
        ih, iw = bgr_img.shape[:2]
        scale = min(self.in_w / iw, self.in_h / ih)
        nw, nh = int(round(iw * scale)), int(round(ih * scale))
        resized = cv2.resize(bgr_img, (nw, nh), interpolation=cv2.INTER_LINEAR)
        canvas = np.full((self.in_h, self.in_w, 3), 114, dtype=np.uint8)
        pad_x = (self.in_w - nw) // 2
        pad_y = (self.in_h - nh) // 2
        canvas[pad_y:pad_y + nh, pad_x:pad_x + nw] = resized

        rgb = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        blob = np.transpose(rgb, (2, 0, 1))[None, ...]

        preds = self.sess.run(None, {self.input_name: blob})[0]
        if preds.ndim == 3:
            preds = preds[0]
        if preds.shape[0] < preds.shape[1]:
            # (84, 8400) -> (8400, 84)
            preds = preds.T

        boxes_xywh = preds[:, :4].copy()
        # Handle YOLOv8 ONNX exports with normalized [0..1] coords as well as pixel [0..640] coords
        if boxes_xywh.size > 0 and float(np.max(boxes_xywh)) <= 2.0:
            boxes_xywh[:, 0] *= float(self.in_w)
            boxes_xywh[:, 1] *= float(self.in_h)
            boxes_xywh[:, 2] *= float(self.in_w)
            boxes_xywh[:, 3] *= float(self.in_h)
        scores_all = preds[:, 4:]
        class_ids = np.argmax(scores_all, axis=1)
        confidences = scores_all[np.arange(len(class_ids)), class_ids]

        target_mask = (
            ((class_ids == COCO_PERSON) & (confidences >= 0.42))
            | (np.isin(class_ids, list(COCO_ANIMALS.keys())) & (confidences >= 0.34))
        )
        if not np.any(target_mask):
            return []

        filt_boxes = boxes_xywh[target_mask]
        filt_confs = confidences[target_mask]
        filt_cls = class_ids[target_mask]

        xyxy = []
        nms_boxes = []
        nms_confs = []
        nms_cls = []
        for (cx, cy, w, h), c, cid in zip(filt_boxes, filt_confs, filt_cls):
            x1 = max(0, min(iw - 1, int(round(((cx - w * 0.5) - pad_x) / scale))))
            y1 = max(0, min(ih - 1, int(round(((cy - h * 0.5) - pad_y) / scale))))
            x2 = max(0, min(iw - 1, int(round(((cx + w * 0.5) - pad_x) / scale))))
            y2 = max(0, min(ih - 1, int(round(((cy + h * 0.5) - pad_y) / scale))))
            bw = max(1, x2 - x1)
            bh = max(1, y2 - y1)
            if bw * bh > iw * ih * 0.72:
                continue
            # Iron gate finials are ~12x25px; humans on this driveway/street are >=34px tall
            if int(cid) == COCO_PERSON:
                if bh < 34 or bw < 14 or (bw * bh) < 650 or (bh / float(bw)) > 4.8:
                    continue
            else:
                if bh < 14 or bw < 12 or (bw * bh) < 220:
                    continue
            xyxy.append((x1, y1, x2, y2))
            nms_boxes.append([x1, y1, bw, bh])
            nms_confs.append(float(c))
            nms_cls.append(int(cid))

        if not nms_boxes:
            return []
        idxs = cv2.dnn.NMSBoxes(nms_boxes, nms_confs, 0.34, 0.45)
        idx_list = np.array(idxs).flatten().tolist() if len(idxs) > 0 else []
        out = []
        for i in idx_list:
            cid = nms_cls[i]
            conf = nms_confs[i]
            kind = "human" if cid == COCO_PERSON else "animal"
            label = "person" if cid == COCO_PERSON else COCO_ANIMALS.get(cid, "animal")
            out.append({
                "kind": kind,
                "label": label,
                "conf": round(conf, 3),
                "bbox": xyxy[i],
            })
        return out


def compute_torso_hist(bgr_img, bbox):
    x1, y1, x2, y2 = bbox
    w, h = max(1, x2 - x1), max(1, y2 - y1)
    cx1 = max(0, int(x1 + w * 0.22))
    cx2 = min(bgr_img.shape[1], int(x2 - w * 0.22))
    cy1 = max(0, int(y1 + h * 0.16))
    cy2 = min(bgr_img.shape[0], int(y1 + h * 0.68))
    if cx2 <= cx1 + 2 or cy2 <= cy1 + 2:
        return None
    crop = cv2.cvtColor(bgr_img[cy1:cy2, cx1:cx2], cv2.COLOR_BGR2HSV)
    hist = cv2.calcHist([crop], [0, 1], None, [12, 8], [0, 180, 0, 256])
    cv2.normalize(hist, hist)
    return hist


def iou(a, b):
    ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
    ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
    iw, ih = max(0, ix2 - ix1), max(0, iy2 - iy1)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / max(1.0, float(ua))


def box_center(b):
    return ((b[0] + b[2]) * 0.5, (b[1] + b[3]) * 0.5)


class MultiObjectTracker:
    def __init__(self):
        self.next_id = 1
        self.tracks = {}  # id -> dict

    def update(self, detections, bgr_img, motion_mask, now_ts):
        new_passes = []
        # Flush stale tracks (> 12s for humans for Re-ID, > 4s for animals); count confirmed single-glimpse fast passes on exit
        for tid in list(self.tracks.keys()):
            t = self.tracks[tid]
            ttl = 12.0 if t["kind"] == "human" else 4.0
            if not t["counted"] and (now_ts - t["last_ts"]) > 2.2:
                if t["had_motion"] and t["conf"] >= (0.60 if t["kind"] == "human" else 0.48):
                    t["counted"] = True
                    new_passes.append(t)
            if now_ts - t["last_ts"] > ttl:
                del self.tracks[tid]

        used_tracks = set()
        used_dets = set()

        # Pass 1: IoU + generous horizontal-pass proximity match (recent <= 4.5s)
        pairs = []
        for di, det in enumerate(detections):
            dcx, dcy = box_center(det["bbox"])
            dw = max(20, det["bbox"][2] - det["bbox"][0])
            for tid, t in self.tracks.items():
                if t["kind"] != det["kind"] or (now_ts - t["last_ts"]) > 4.5:
                    continue
                ov = iou(det["bbox"], t["bbox"])
                tcx, tcy = box_center(t["bbox"])
                dist = math.hypot(dcx - tcx, dcy - tcy)
                max_jump = max(dw * 2.4, 115.0)
                if ov >= 0.15 or dist <= max_jump:
                    score = ov * 2.0 + max(0.0, 1.0 - dist / (max_jump + 40.0))
                    pairs.append((score, di, tid))
        pairs.sort(reverse=True)
        for _, di, tid in pairs:
            if di in used_dets or tid in used_tracks:
                continue
            self._attach(tid, detections[di], bgr_img, motion_mask, now_ts)
            used_dets.add(di)
            used_tracks.add(tid)

        # Pass 2: Appearance Re-ID for occluded/stationary same person (4.5s..12s)
        for di, det in enumerate(detections):
            if di in used_dets or det["kind"] != "human":
                continue
            d_hist = compute_torso_hist(bgr_img, det["bbox"])
            dcx, dcy = box_center(det["bbox"])
            best_tid = None
            best_sim = 0.60
            for tid, t in self.tracks.items():
                if tid in used_tracks or t["kind"] != "human":
                    continue
                tcx, tcy = box_center(t["bbox"])
                if math.hypot(dcx - tcx, dcy - tcy) > FRAME_W * 0.32:
                    continue
                if d_hist is not None and t.get("hist") is not None:
                    sim = float(cv2.compareHist(d_hist, t["hist"], cv2.HISTCMP_CORREL))
                    if sim > best_sim:
                        best_sim = sim
                        best_tid = tid
            if best_tid is not None:
                self._attach(best_tid, det, bgr_img, motion_mask, now_ts)
                used_dets.add(di)
                used_tracks.add(best_tid)

        # Create new tracks
        for di, det in enumerate(detections):
            if di in used_dets:
                continue
            tid = self.next_id
            self.next_id += 1
            hist = compute_torso_hist(bgr_img, det["bbox"]) if det["kind"] == "human" else None
            has_mot = self._has_motion(det["bbox"], motion_mask)
            cx, cy = box_center(det["bbox"])
            self.tracks[tid] = {
                "id": tid,
                "kind": det["kind"],
                "label": det["label"],
                "conf": det["conf"],
                "bbox": det["bbox"],
                "first_ts": now_ts,
                "last_ts": now_ts,
                "frames_seen": 1,
                "active_motion_frames": 1 if has_mot else 0,
                "counted": False,
                "animal_shot_saved": False,
                "loiter_alerted": False,
                "had_motion": has_mot,
                "hist": hist,
                "start_center": (cx, cy),
                "max_shift": 0.0,
                "best_conf": det["conf"],
                "best_bbox": det["bbox"],
                "best_bgr": bgr_img.copy() if bgr_img is not None else None,
            }

        # Evaluate counts & loitering
        active_list = []
        loiter_hit = None
        loiter_sec = float(vision_cfg.get("loiter_seconds", 45))

        for tid, t in self.tracks.items():
            if now_ts - t["last_ts"] > 2.2:
                continue
            dwell = now_ts - t["first_ts"]
            # Require physical travel (>=12px) OR repeated active foreground motion (>=2 detections) to reject static gate/spear artifacts
            has_evidence = (t["max_shift"] >= 12.0 and t["had_motion"]) or (t["active_motion_frames"] >= 2)
            if not t["counted"] and t["frames_seen"] >= 2 and has_evidence:
                t["counted"] = True
                new_passes.append(t)

            # Loitering additionally requires strong displacement or sustained high-confidence presence
            can_loiter = (
                t["kind"] == "human"
                and t["frames_seen"] >= 5
                and (t["max_shift"] >= 14.0 or (t["active_motion_frames"] >= 4 and t["conf"] >= 0.58))
            )
            if can_loiter and dwell >= loiter_sec and not t["loiter_alerted"]:
                loiter_hit = (tid, dwell, t)

            if has_evidence or (t["frames_seen"] >= 2 and t["conf"] >= 0.68):
                active_list.append({
                    "id": tid,
                    "kind": t["kind"],
                    "label": t["label"],
                    "conf": t["conf"],
                    "dwell_s": round(dwell, 1),
                    "bbox": list(t["bbox"]),
                })

        return active_list, new_passes, loiter_hit

    def _has_motion(self, bbox, motion_mask):
        if motion_mask is None:
            return False
        x1, y1, x2, y2 = bbox
        sub = motion_mask[y1:y2, x1:x2]
        if sub.size == 0:
            return False
        return float(np.count_nonzero(sub)) / float(sub.size) >= 0.06

    def _attach(self, tid, det, bgr_img, motion_mask, now_ts):
        t = self.tracks[tid]
        t["bbox"] = det["bbox"]
        t["conf"] = max(t["conf"] * 0.6 + det["conf"] * 0.4, det["conf"])
        t["label"] = det["label"] if det["conf"] >= 0.42 else t["label"]
        t["last_ts"] = now_ts
        t["frames_seen"] += 1
        if det["conf"] >= float(t.get("best_conf", 0)) and bgr_img is not None:
            t["best_conf"] = det["conf"]
            t["best_bbox"] = det["bbox"]
            t["best_bgr"] = bgr_img.copy()
        if self._has_motion(det["bbox"], motion_mask):
            t["had_motion"] = True
            t["active_motion_frames"] = int(t.get("active_motion_frames", 0)) + 1
        cx, cy = box_center(det["bbox"])
        scx, scy = t["start_center"]
        t["max_shift"] = max(t["max_shift"], math.hypot(cx - scx, cy - scy))
        if t["kind"] == "human":
            nh = compute_torso_hist(bgr_img, det["bbox"])
            if nh is not None:
                t["hist"] = nh if t.get("hist") is None else cv2.addWeighted(t["hist"], 0.7, nh, 0.3, 0.0)


class VisualRainDetector:
    """
    Detects falling thin vertical rain streaks from consecutive frames while masking out:
    - Camera OSD clock & REC overlay
    - Static high-gradient leaf shadow / gate edges that oscillate in wind at dusk/night
    - Active tracked moving humans/animals
    """
    def __init__(self):
        self.ring = deque(maxlen=3)
        self.vert_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, 6))
        self.edge_kernel = np.ones((3, 3), np.uint8)
        self.ema_score = 0.0
        self.confirm_sec = 0.0
        self.dry_sec = 0.0
        self.raining = False
        self.last_eval_ts = 0.0

    def step(self, gray, active_tracks, sensitivity=55, now_ts=None):
        now_ts = now_ts or time.time()
        self.ring.append(gray)
        if len(self.ring) < 3:
            return False, self.ema_score, 0, 0

        g0, g1, g2 = self.ring[0], self.ring[1], self.ring[2]
        dt = max(0.05, min(1.0, now_ts - self.last_eval_ts)) if self.last_eval_ts else 0.1
        self.last_eval_ts = now_ts

        # Ignore frame-wide AE jumps
        if abs(float(np.mean(g1)) - float(np.mean(g0))) > 6.5:
            return self.raining, round(self.ema_score, 1), 0, 0

        g0_i = g0.astype(np.int16)
        g1_i = g1.astype(np.int16)
        g2_i = g2.astype(np.int16)
        d_prev = g1_i - g0_i
        d_next = g1_i - g2_i
        # Positive brief pulse present ONLY on middle frame g1
        pulse = np.minimum(np.maximum(d_prev, 0), np.maximum(d_next, 0))

        # Horizontal thin-streak high-pass filter rejects broad flickering leaf shadows & headlights
        avg_lr = (np.roll(g1_i, 3, axis=1) + np.roll(g1_i, -3, axis=1)) // 2
        thin_hp = g1_i - avg_lr

        # Suppress static high-contrast tree/gate shadow edges where wind wobble creates false pulses
        grad0 = cv2.dilate(g0, self.edge_kernel) - cv2.erode(g0, self.edge_kernel)
        smooth_bg = grad0 <= 45

        px_thresh = max(8, int(23 - (sensitivity * 0.16)))
        thin_thresh = max(6, px_thresh - 4)
        mask = ((pulse > px_thresh) & (thin_hp >= thin_thresh) & smooth_bg).astype(np.uint8) * 255

        # Mask out OSD timestamp (top-right) & REC (bottom-right)
        mask[:38, :] = 0
        mask[322:, 555:] = 0

        # Mask out active humans/animals + 12px border
        for tr in active_tracks:
            x1, y1, x2, y2 = tr["bbox"]
            mask[max(0, y1 - 12):min(FRAME_H, y2 + 12), max(0, x1 - 12):min(FRAME_W, x2 + 12)] = 0

        opened = cv2.morphologyEx(mask, cv2.MORPH_OPEN, self.vert_kernel)
        num_labels, _, stats, centroids = cv2.connectedComponentsWithStats(opened, connectivity=8)

        streaks = 0
        zones = set()
        for i in range(1, num_labels):
            w = int(stats[i, cv2.CC_STAT_WIDTH])
            h = int(stats[i, cv2.CC_STAT_HEIGHT])
            area = int(stats[i, cv2.CC_STAT_AREA])
            if 5 <= area <= 140 and h >= 6 and w <= 4 and (h / max(1, w)) >= 2.2:
                streaks += 1
                zx = min(2, int(centroids[i][0] // (FRAME_W / 3.0)))
                zy = min(2, int(centroids[i][1] // (FRAME_H / 3.0)))
                zones.add((zx, zy))

        zone_count = len(zones)
        raw_inst = min(100.0, (streaks * 4.2) * (zone_count / 5.0)) if zone_count >= 3 else min(15.0, streaks * 1.1)
        self.ema_score = self.ema_score * 0.84 + raw_inst * 0.16

        min_zones = max(3, 5 - int(sensitivity / 45))  # 4 zones at sens=55
        trigger_thresh = max(24.0, 62.0 - sensitivity * 0.42)
        if self.ema_score >= trigger_thresh and zone_count >= min_zones:
            self.confirm_sec += dt
            self.dry_sec = 0.0
            if self.confirm_sec >= 8.5:
                self.raining = True
        else:
            self.confirm_sec = max(0.0, self.confirm_sec - dt * 1.2)
            self.dry_sec += dt
            if self.dry_sec >= 20.0:
                self.raining = False

        return self.raining, round(self.ema_score, 1), zone_count, streaks


def draw_overlay(bgr_img, tracks, rain_detected, rain_score):
    vis = bgr_img.copy()
    for tr in tracks:
        x1, y1, x2, y2 = tr["bbox"]
        is_human = tr["kind"] == "human"
        loit = is_human and tr["dwell_s"] >= vision_cfg.get("loiter_seconds", 45)
        col = (48, 69, 255) if loit else ((80, 220, 120) if is_human else (0, 200, 255))
        cv2.rectangle(vis, (x1, y1), (x2, y2), col, 2)
        tag = f"{tr['label']} #{tr['id']} {int(tr['dwell_s'])}s"
        cv2.rectangle(vis, (x1, max(0, y1 - 20)), (min(FRAME_W, x1 + len(tag) * 7 + 8), y1), col, -1)
        cv2.putText(vis, tag, (x1 + 4, max(13, y1 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (15, 15, 15), 1, cv2.LINE_AA)

    if rain_detected:
        cv2.rectangle(vis, (8, 8), (196, 34), (215, 120, 25), -1)
        cv2.putText(vis, f"RAIN DETECTED {int(rain_score)}%", (14, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
    return vis


def rtsp_reader_loop():
    global latest_raw_bgr, latest_raw_jpg, latest_ann_jpg, latest_frame_seq

    frame_bytes = FRAME_W * FRAME_H * 3
    last_jpg_ts = 0.0
    fps_count = 0
    fps_t0 = time.time()

    while True:
        cmd = [
            "ffmpeg",
            "-loglevel", "error",
            "-rtsp_transport", "tcp",
            "-fflags", "nobuffer",
            "-flags", "low_delay",
            "-i", RTSP_SUB,
            "-vf", f"fps={STREAM_FPS},scale={FRAME_W}:{FRAME_H}",
            "-f", "rawvideo",
            "-pix_fmt", "bgr24",
            "pipe:1",
        ]
        proc = None
        try:
            proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=frame_bytes * 2)
            while True:
                buf = bytearray()
                while len(buf) < frame_bytes:
                    chunk = proc.stdout.read(frame_bytes - len(buf))
                    if not chunk:
                        break
                    buf.extend(chunk)
                if len(buf) != frame_bytes:
                    break

                bgr = np.frombuffer(bytes(buf), dtype=np.uint8).reshape((FRAME_H, FRAME_W, 3)).copy()
                now_t = time.time()
                fps_count += 1
                if now_t - fps_t0 >= 2.0:
                    cur_fps = round(fps_count / (now_t - fps_t0), 1)
                    fps_count = 0
                    fps_t0 = now_t
                else:
                    cur_fps = None

                encode_now = (mjpeg_viewers > 0) or (now_t - last_jpg_ts >= 1.8)
                jpg_bytes = None
                if encode_now:
                    ok, enc = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                    if ok:
                        jpg_bytes = enc.tobytes()
                        last_jpg_ts = now_t

                with frame_cond:
                    latest_raw_bgr = bgr
                    if jpg_bytes is not None:
                        latest_raw_jpg = jpg_bytes
                    latest_frame_seq += 1
                    frame_cond.notify_all()

                with state_lock:
                    status_state["online"] = True
                    status_state["last_error"] = ""
                    status_state["last_frame_at"] = ts_str()
                    if cur_fps is not None:
                        status_state["fps"] = cur_fps
        except Exception as exc:
            with state_lock:
                status_state["online"] = False
                status_state["status"] = "Camera Offline"
                status_state["last_error"] = str(exc)
        finally:
            if proc is not None:
                try:
                    proc.kill()
                    proc.wait(timeout=2)
                except Exception:
                    pass
        with state_lock:
            status_state["online"] = False
            status_state["status"] = "Reconnecting RTSP..."
        time.sleep(3)


def vision_worker_loop():
    global latest_ann_jpg
    detector = YoloOnnxDetector(MODEL_PATH)
    with state_lock:
        status_state["model_loaded"] = detector.sess is not None

    tracker = MultiObjectTracker()
    rain_det = VisualRainDetector()

    bg_float = None
    small_ring = deque(maxlen=6)  # ~0.6s window at 10fps
    motion_kernel = np.ones((2, 2), np.uint8)
    last_yolo_ts = 0.0
    last_detections = []
    last_mqtt_ts = 0.0
    last_seq_seen = -1

    while True:
        with frame_cond:
            if latest_raw_bgr is None or latest_frame_seq == last_seq_seen:
                frame_cond.wait(timeout=0.5)
            bgr = latest_raw_bgr.copy() if latest_raw_bgr is not None else None
            seq = latest_frame_seq

        if bgr is None or seq == last_seq_seen:
            continue
        last_seq_seen = seq
        now_t = time.time()
        now_dt = now_ist()

        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        gray_small = cv2.resize(gray, (160, 90), interpolation=cv2.INTER_AREA)

        if bg_float is None:
            bg_float = gray_small.astype(np.float32)

        # Running foreground diff catches both slow/stopped visitors and walkers; short diff catches fast passers
        fg_diff = cv2.absdiff(gray_small, cv2.convertScaleAbs(bg_float))
        if len(small_ring) >= 3:
            sd_diff = cv2.absdiff(gray_small, small_ring[0])
            comb_diff = np.maximum(fg_diff, sd_diff)
        else:
            comb_diff = fg_diff
        small_ring.append(gray_small)

        comb_diff[:9, :] = 0      # exclude top timestamp OSD
        comb_diff[80:, 138:] = 0  # exclude bottom-right REC OSD
        _, m_small = cv2.threshold(comb_diff, 18, 255, cv2.THRESH_BINARY)
        m_small = cv2.morphologyEx(m_small, cv2.MORPH_OPEN, motion_kernel)
        motion_ratio = float(np.count_nonzero(m_small)) / float(m_small.size)
        motion_mask_full = cv2.resize(m_small, (FRAME_W, FRAME_H), interpolation=cv2.INTER_NEAREST)

        # Slowly adapt background (~15s time constant when clear, slower when scene active)
        alpha = 0.008 if motion_ratio > 0.02 else 0.02
        cv2.accumulateWeighted(gray_small.astype(np.float32), bg_float, alpha)

        has_tracks = any((now_t - t["last_ts"]) <= 4.5 for t in tracker.tracks.values())
        interval = 0.20 if (motion_ratio > 0.002 or has_tracks) else 0.90

        infer_ms = None
        if now_t - last_yolo_ts >= interval:
            t0 = time.time()
            last_detections = detector.detect(bgr)
            infer_ms = int(round((time.time() - t0) * 1000))
            last_yolo_ts = now_t
            active_tracks, new_passes, loiter_hit = tracker.update(last_detections, bgr, motion_mask_full, now_t)
        else:
            new_passes = []
            loiter_hit = None
            active_tracks = [
                {
                    "id": tid,
                    "kind": t["kind"],
                    "label": t["label"],
                    "conf": t["conf"],
                    "dwell_s": round(now_t - t["first_ts"], 1),
                    "bbox": list(t["bbox"]),
                }
                for tid, t in tracker.tracks.items()
                if now_t - t["last_ts"] <= 2.2
                and ((t["max_shift"] >= 12.0 and t["had_motion"]) or t["active_motion_frames"] >= 2)
            ]

        rain_now, rain_score, rain_zones, rain_streaks = rain_det.step(
            gray, active_tracks, sensitivity=int(vision_cfg.get("rain_sensitivity", 55)), now_ts=now_t
        )

        # Render overlay JPEG if live viewers or active events
        ann_bgr = draw_overlay(bgr, active_tracks, rain_now, rain_score)
        if mjpeg_viewers > 0 or new_passes or loiter_hit or (seq % 15 == 0):
            ok_j, enc_j = cv2.imencode(".jpg", ann_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
            if ok_j:
                with frame_lock:
                    latest_ann_jpg = enc_j.tobytes()

        animal_shot_jobs = []
        with state_lock:
            _rollover_day_locked(now_dt)
            for p in new_passes:
                if p["kind"] == "human":
                    ledger["humans_today"] = int(ledger.get("humans_today", 0)) + 1
                    ledger["humans_total"] = int(ledger.get("humans_total", 0)) + 1
                    _push_event_locked("human", f"Human passed gate (track #{p['id']})", {"conf": p["conf"]})
                else:
                    ledger["animals_today"] = int(ledger.get("animals_today", 0)) + 1
                    ledger["animals_total"] = int(ledger.get("animals_total", 0)) + 1
                    bd = ledger.setdefault("animal_breakdown", {})
                    bd[p["label"]] = int(bd.get(p["label"], 0)) + 1
                    _push_event_locked("animal", f"Animal ({p['label']}) passed gate - photo saved", {"label": p["label"], "conf": p["conf"]})
                    if not p.get("animal_shot_saved"):
                        p["animal_shot_saved"] = True
                        shot_img = p.get("best_bgr")
                        shot_box = p.get("best_bbox") or p.get("bbox")
                        animal_shot_jobs.append((p["label"], p.get("best_conf", p["conf"]), p["id"], shot_img.copy() if shot_img is not None else bgr.copy(), shot_box))
            if new_passes:
                save_ledger_locked()

            humans_now = sum(1 for t in active_tracks if t["kind"] == "human")
            animals_now = sum(1 for t in active_tracks if t["kind"] == "animal")
            max_dwell = max((t["dwell_s"] for t in active_tracks if t["kind"] == "human"), default=0.0)
            loitering_active = humans_now > 0 and max_dwell >= float(vision_cfg.get("loiter_seconds", 45))

            if rain_now:
                st_label = f"Rain Detected ({int(rain_score)}%)"
            elif loitering_active:
                st_label = f"Person Loitering ({int(max_dwell)}s)"
            elif humans_now > 0 or animals_now > 0:
                parts = []
                if humans_now:
                    parts.append(f"{humans_now} Human")
                if animals_now:
                    parts.append(f"{animals_now} Animal")
                st_label = " · ".join(parts)
            else:
                st_label = "Clear · Monitoring"

            status_state["status"] = st_label
            if infer_ms is not None:
                status_state["infer_ms"] = infer_ms
            status_state["humans_now"] = humans_now
            status_state["animals_now"] = animals_now
            status_state["humans_today"] = ledger["humans_today"]
            status_state["animals_today"] = ledger["animals_today"]
            status_state["humans_total"] = ledger["humans_total"]
            status_state["animals_total"] = ledger["animals_total"]
            status_state["animal_breakdown"] = dict(ledger.get("animal_breakdown") or {})
            status_state["max_person_dwell_s"] = int(round(max_dwell))
            status_state["loitering_active"] = loitering_active
            status_state["rain_detected"] = rain_now
            status_state["rain_score"] = rain_score
            status_state["rain_zones"] = rain_zones
            status_state["rain_streaks"] = rain_streaks
            status_state["rain_alerts_today"] = ledger.get("rain_alerts_today", 0)
            status_state["loiter_alerts_today"] = ledger.get("loiter_alerts_today", 0)
            status_state["last_rain_alert_at"] = ledger.get("last_rain_alert_at")
            status_state["last_loiter_alert_at"] = ledger.get("last_loiter_alert_at")
            status_state["active_tracks"] = active_tracks
            status_state["events"] = (ledger.get("events") or [])[:15]
            status_state["loiter_shots"] = (ledger.get("loiter_shots") or [])[:16]
            status_state["cfg"] = dict(vision_cfg)
            snap = dict(status_state)

            can_rain_alexa = (
                rain_now
                and rain_zones >= 4
                and vision_cfg.get("alexa_rain_enabled", True)
                and (int(now_t) - int(ledger.get("last_rain_alert_epoch", 0)) >= int(vision_cfg.get("rain_cooldown_seconds", 900)))
            )
            if can_rain_alexa:
                # Lock cooldown synchronously before launching async HTTP call to prevent burst duplicates
                ledger["last_rain_alert_epoch"] = int(now_t)
                save_ledger_locked()

            can_loiter_notify = False
            loit_dwell = 0.0
            loit_tid = 0
            if loiter_hit is not None and vision_cfg.get("loiter_notify_enabled", True):
                loit_tid, loit_dwell, loit_track = loiter_hit
                if int(now_t) - int(ledger.get("last_loiter_alert_epoch", 0)) >= int(vision_cfg.get("loiter_cooldown_seconds", 180)):
                    loit_track["loiter_alerted"] = True
                    ledger["last_loiter_alert_epoch"] = int(now_t)
                    save_ledger_locked()
                    can_loiter_notify = True

        for a_lbl, a_conf, a_tid, a_img, a_box in animal_shot_jobs:
            threading.Thread(
                target=save_animal_snapshot,
                args=(a_lbl, a_conf, a_tid, a_img, a_box),
                daemon=True,
            ).start()
        if can_rain_alexa:
            threading.Thread(
                target=trigger_rain_alexa,
                args=(rain_score, rain_zones, ann_bgr, False),
                daemon=True,
            ).start()
        if can_loiter_notify:
            threading.Thread(
                target=trigger_loiter_notification,
                args=(loit_dwell, ann_bgr, False, loit_tid),
                daemon=True,
            ).start()

        if not discovery_sent:
            publish_mqtt_discovery()
        if new_passes or can_rain_alexa or can_loiter_notify or (now_t - last_mqtt_ts >= 3.0):
            mqtt_pub(TOPIC_STATE, snap, retain=True)
            last_mqtt_ts = now_t


def grab_hd_snapshot():
    cmd = [
        "ffmpeg",
        "-loglevel", "error",
        "-rtsp_transport", "tcp",
        "-i", RTSP_MAIN,
        "-frames:v", "1",
        "-q:v", "2",
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "pipe:1",
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=8)
    return res.stdout if res.returncode == 0 and len(res.stdout) > 2000 else None


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _send_json(self, code, obj):
        body = json.dumps(obj, indent=2, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_jpg(self, jpg_bytes):
        if not jpg_bytes:
            self._send_json(503, {"error": "frame_not_ready"})
            return
        self.send_response(200)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Content-Length", str(len(jpg_bytes)))
        self.end_headers()
        self.wfile.write(jpg_bytes)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        global mjpeg_viewers
        path_only, _, qs = self.path.partition("?")
        overlay = "overlay=1" in qs

        if path_only in ("/status", "/healthz", "/"):
            with state_lock:
                snap = dict(status_state)
            self._send_json(200, snap)
        elif path_only == "/snapshot.jpg":
            if "hd=1" in qs:
                hd = grab_hd_snapshot()
                if hd:
                    self._send_jpg(hd)
                    return
            with frame_lock:
                jpg = latest_ann_jpg if (overlay and latest_ann_jpg) else latest_raw_jpg
            self._send_jpg(jpg)
        elif path_only == "/annotated.jpg":
            with frame_lock:
                jpg = latest_ann_jpg or latest_raw_jpg
            self._send_jpg(jpg)
        elif path_only == "/loiter-shots":
            with state_lock:
                shots = [
                    s for s in (ledger.get("loiter_shots") or [])
                    if os.path.isfile(os.path.join(ALERT_DIR, os.path.basename(str(s.get("file", "")))))
                ]
            self._send_json(200, {"shots": shots})
        elif path_only.startswith("/snapshots/"):
            fname = os.path.basename(path_only[len("/snapshots/"):])
            if not fname or ".." in fname or not fname.endswith(".jpg"):
                self._send_json(400, {"error": "invalid_filename"})
                return
            fpath = os.path.join(ALERT_DIR, fname)
            if not os.path.isfile(fpath):
                self._send_json(404, {"error": "not_found"})
                return
            with open(fpath, "rb") as f:
                self._send_jpg(f.read())
        elif path_only == "/stream.mjpg":
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
            self.end_headers()
            with frame_lock:
                mjpeg_viewers += 1
            last_sent_seq = -1
            try:
                while True:
                    with frame_cond:
                        if latest_frame_seq == last_sent_seq:
                            frame_cond.wait(timeout=1.5)
                        cur_seq = latest_frame_seq
                        jpg = latest_ann_jpg if (overlay and latest_ann_jpg) else latest_raw_jpg
                    if jpg and cur_seq != last_sent_seq:
                        last_sent_seq = cur_seq
                        hdr = (
                            f"--frame\r\n"
                            f"Content-Type: image/jpeg\r\n"
                            f"Content-Length: {len(jpg)}\r\n\r\n"
                        ).encode("ascii")
                        self.wfile.write(hdr)
                        self.wfile.write(jpg)
                        self.wfile.write(b"\r\n")
                        self.wfile.flush()
            except Exception:
                pass
            finally:
                with frame_lock:
                    mjpeg_viewers = max(0, mjpeg_viewers - 1)
        else:
            self._send_json(404, {"error": "not_found"})

    def do_POST(self):
        path_only = self.path.split("?", 1)[0]
        clen = int(self.headers.get("Content-Length", "0") or 0)
        raw_b = self.rfile.read(clen) if 0 < clen < 32768 else b"{}"
        try:
            body = json.loads(raw_b.decode("utf-8", errors="replace")) if raw_b else {}
        except Exception:
            body = {}

        if path_only == "/config":
            with state_lock:
                if "loiter_seconds" in body:
                    vision_cfg["loiter_seconds"] = max(10, min(600, int(body["loiter_seconds"])))
                if "rain_sensitivity" in body:
                    vision_cfg["rain_sensitivity"] = max(10, min(100, int(body["rain_sensitivity"])))
                if "alexa_rain_enabled" in body:
                    vision_cfg["alexa_rain_enabled"] = bool(body["alexa_rain_enabled"])
                if "loiter_notify_enabled" in body:
                    vision_cfg["loiter_notify_enabled"] = bool(body["loiter_notify_enabled"])
                save_ledger_locked()
                status_state["cfg"] = dict(vision_cfg)
                snap = dict(status_state)
            mqtt_pub(TOPIC_STATE, snap, retain=True)
            self._send_json(200, {"ok": True, "cfg": snap["cfg"]})
        elif path_only == "/reset-counts":
            with state_lock:
                ledger["humans_today"] = 0
                ledger["animals_today"] = 0
                ledger["animal_breakdown"] = {}
                ledger["rain_alerts_today"] = 0
                ledger["loiter_alerts_today"] = 0
                ledger["last_rain_alert_epoch"] = 0
                ledger["last_loiter_alert_epoch"] = 0
                ledger["last_rain_alert_at"] = None
                ledger["last_loiter_alert_at"] = None
                _push_event_locked("system", "Daily CCTV counters & alert cooldowns reset")
                save_ledger_locked()
                status_state["humans_today"] = 0
                status_state["animals_today"] = 0
                status_state["animal_breakdown"] = {}
                status_state["rain_alerts_today"] = 0
                status_state["loiter_alerts_today"] = 0
                status_state["last_rain_alert_at"] = None
                status_state["last_loiter_alert_at"] = None
                status_state["events"] = (ledger.get("events") or [])[:15]
                snap = dict(status_state)
            mqtt_pub(TOPIC_STATE, snap, retain=True)
            self._send_json(200, {"ok": True, "state": snap})
        elif path_only == "/test-rain-alexa":
            with frame_lock:
                bgr = latest_raw_bgr.copy() if latest_raw_bgr is not None else None
            ok, msg = trigger_rain_alexa(status_state.get("rain_score", 0), status_state.get("rain_zones", 0), bgr, is_test=True)
            self._send_json(200 if ok else 502, {"ok": ok, "message": msg})
        elif path_only == "/test-loiter-notify":
            with frame_lock:
                raw_b = latest_raw_bgr.copy() if latest_raw_bgr is not None else None
            ok, msg = trigger_loiter_notification(vision_cfg.get("loiter_seconds", 45), raw_b, is_test=True)
            self._send_json(200 if ok else 502, {"ok": ok, "message": msg})
        elif path_only == "/delete-loiter-shot":
            fname = os.path.basename(str(body.get("file", "")))
            if not fname.endswith(".jpg"):
                self._send_json(400, {"error": "invalid_filename"})
                return
            fpath = os.path.join(ALERT_DIR, fname)
            if os.path.isfile(fpath):
                try:
                    os.remove(fpath)
                except OSError:
                    pass
            with state_lock:
                ledger["loiter_shots"] = [s for s in (ledger.get("loiter_shots") or []) if s.get("file") != fname]
                save_ledger_locked()
                status_state["loiter_shots"] = (ledger.get("loiter_shots") or [])[:16]
                snap = dict(status_state)
            mqtt_pub(TOPIC_STATE, snap, retain=True)
            self._send_json(200, {"ok": True, "loiter_shots": snap["loiter_shots"]})
        elif path_only == "/clear-loiter-shots":
            with state_lock:
                for s in (ledger.get("loiter_shots") or []):
                    fn = os.path.basename(str(s.get("file", "")))
                    if fn.endswith(".jpg") and (fn.startswith("loiter_") or fn.startswith("animal_")):
                        try:
                            os.remove(os.path.join(ALERT_DIR, fn))
                        except OSError:
                            pass
                ledger["loiter_shots"] = []
                save_ledger_locked()
                status_state["loiter_shots"] = []
                snap = dict(status_state)
            mqtt_pub(TOPIC_STATE, snap, retain=True)
            self._send_json(200, {"ok": True})
        else:
            self._send_json(404, {"error": "not_found"})

    def log_message(self, format, *args):
        return


class CleanHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    load_ledger()
    if not os.path.exists(STATE_FILE):
        with state_lock:
            save_ledger_locked()
    with state_lock:
        status_state["humans_today"] = ledger.get("humans_today", 0)
        status_state["animals_today"] = ledger.get("animals_today", 0)
        status_state["humans_total"] = ledger.get("humans_total", 0)
        status_state["animals_total"] = ledger.get("animals_total", 0)
        status_state["animal_breakdown"] = dict(ledger.get("animal_breakdown") or {})
        status_state["rain_alerts_today"] = ledger.get("rain_alerts_today", 0)
        status_state["loiter_alerts_today"] = ledger.get("loiter_alerts_today", 0)
        status_state["last_rain_alert_at"] = ledger.get("last_rain_alert_at")
        status_state["last_loiter_alert_at"] = ledger.get("last_loiter_alert_at")
        status_state["events"] = (ledger.get("events") or [])[:15]
        status_state["loiter_shots"] = (ledger.get("loiter_shots") or [])[:16]
        status_state["cfg"] = dict(vision_cfg)
        init_snap = dict(status_state)
    mqtt_pub(TOPIC_STATE, init_snap, retain=True)
    publish_mqtt_discovery()
    srv = CleanHTTPServer(("0.0.0.0", PORT), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    threading.Thread(target=rtsp_reader_loop, daemon=True).start()
    threading.Thread(target=vision_worker_loop, daemon=True).start()
    print(f"[{ts_str()}] CCTV Vision service listening on :{PORT}", flush=True)

    def handle_exit(signum, frame):
        sys.exit(0)

    signal.signal(signal.SIGTERM, handle_exit)
    signal.signal(signal.SIGINT, handle_exit)

    while True:
        time.sleep(30)


if __name__ == "__main__":
    main()
