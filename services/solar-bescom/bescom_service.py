#!/usr/bin/env python3
"""
HomeDroid BESCOM Bill OCR/PDF Ingest, Shared Excel Logger & Alexa Speech Bridge (:8129).
Runs inside Alpine (/srv/solar-bescom) with poppler-utils, tesseract-ocr, openpyxl & Pillow.
"""
import base64
import csv
import glob
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

for _sp in sorted(glob.glob("/usr/lib/python3*/site-packages")):
    if _sp not in sys.path:
        sys.path.append(_sp)

import openpyxl

IST = timezone(timedelta(hours=5, minutes=30))

PORT = int(os.environ.get("PORT", "8129"))
HA_BASE = os.environ.get("HA_BASE", "http://127.0.0.1:8123")
HA_TOKEN = os.environ.get("HA_TOKEN", "")
HA_NOTIFY_SERVICE = os.environ.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone").split(".", 1)[-1]

DATA_DIR = "/var/lib/homeassistant"
UPLOAD_DIR = f"{DATA_DIR}/bescom_uploads"
BILLS_JSON = f"{DATA_DIR}/bescom_bills.json"
EXCEL_PATH = f"{DATA_DIR}/solar_shared_log.xlsx"
MIRROR_EXCEL_PATH = "/mnt/homedroid/solar_shared_log.xlsx"
ALEXA_CFG_JSON = f"{DATA_DIR}/alexa_excel_config.json"

os.makedirs(UPLOAD_DIR, exist_ok=True)
state_lock = threading.Lock()


def ha_api(method, path, payload=None, timeout=10):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Authorization": f"Bearer {HA_TOKEN}"}
    if payload is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{HA_BASE}{path}", data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        return resp.status, json.loads(raw) if raw.strip().startswith(("{", "[")) else raw


def mqtt_pub_retained(topic, payload_obj):
    try:
        subprocess.run(
            [
                "mosquitto_pub",
                "-h", "127.0.0.1",
                "-p", "1883",
                "-r",
                "-t", topic,
                "-m", json.dumps(payload_obj, ensure_ascii=False),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=5,
        )
    except Exception:
        pass


def load_json_file(path, default):
    try:
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
    except Exception:
        pass
    return default


def save_json_file(path, data):
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    os.replace(tmp, path)


def _to_float(s, default=None):
    if s is None:
        return default
    cleaned = str(s).replace(",", "").replace("₹", "").replace("Rs", "").strip()
    m = re.search(r"-?\d+(?:\.\d+)?", cleaned)
    if not m:
        return default
    try:
        return float(m.group(0))
    except ValueError:
        return default


def extract_text_from_file(file_path, filename=""):
    ext = os.path.splitext(filename or file_path)[1].lower()
    if ext == ".pdf":
        text = ""
        try:
            res = subprocess.run(
                ["pdftotext", "-layout", file_path, "-"],
                capture_output=True,
                text=True,
                timeout=25,
            )
            text = (res.stdout or "").strip()
        except Exception:
            text = ""
        if len(text) >= 120:
            return text, "pdf-text"
        # Fallback to OCR via pdftoppm + tesseract for scanned BESCOM PDFs
        with tempfile.TemporaryDirectory() as tmpd:
            subprocess.run(
                ["pdftoppm", "-png", "-r", "220", file_path, os.path.join(tmpd, "page")],
                capture_output=True,
                timeout=45,
            )
            ocr_pages = []
            for img in sorted(glob.glob(os.path.join(tmpd, "page-*.png"))):
                r = subprocess.run(
                    ["tesseract", img, "stdout", "-l", "eng", "--psm", "6"],
                    capture_output=True,
                    text=True,
                    timeout=45,
                )
                ocr_pages.append(r.stdout or "")
            return "\n".join(ocr_pages).strip(), "tesseract-ocr-pdf"
    else:
        proc_path = file_path
        tmp_png = None
        try:
            from PIL import Image, ImageOps
            with Image.open(file_path) as im:
                im = ImageOps.exif_transpose(im).convert("L")
                tmp_png = f"{file_path}.ocr.png"
                im.save(tmp_png, "PNG")
                proc_path = tmp_png
        except Exception:
            proc_path = file_path
        try:
            r = subprocess.run(
                ["tesseract", proc_path, "stdout", "-l", "eng", "--psm", "6"],
                capture_output=True,
                text=True,
                timeout=45,
            )
            return (r.stdout or "").strip(), "tesseract-ocr-image"
        finally:
            if tmp_png and os.path.exists(tmp_png):
                try:
                    os.remove(tmp_png)
                except Exception:
                    pass


def parse_bescom_text(text, filename="", method="pdf-text"):
    """Parse both BESCOM SRTPV net-metering PDFs and standard 1LT1/LT2A BESCOM domestic bills."""
    flat = re.sub(r"[ \t]+", " ", text)
    ocr_flat = re.sub(r"\s+", " ", re.sub(r"[|\[\]]+", " ", text))
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    is_srtpv_bill = bool(
        re.search(r"Bi-?Directional|SRTPV\s+Electricity\s+Generation|Net\s+Export|PPA", flat, re.I)
    )

    # Identifiers & Metadata
    bill_id_m = re.search(r"(?:BILL_ID|Bill No\.?)[:\s]*(\d{8,16})", flat, re.I)
    rr_m = re.search(r"\b(W\d[A-Z0-9]{4,10})\b", flat)
    acc_m = re.search(r"(?:Account ID(?:\s*/\s*Connection ID)?|Connection ID)\s*[:\s]*(\d{8,12})", flat, re.I)
    rr_row_m = re.search(r"\(?W\d[A-Z0-9]{4,10}\)?\s+(\d{8,12})\s+(\d{8,16})", flat)
    bill_id = bill_id_m.group(1) if bill_id_m else (rr_row_m.group(2) if rr_row_m else "")
    account_id = acc_m.group(1) if acc_m else (rr_row_m.group(1) if rr_row_m else "")
    tariff_m = re.search(r"Tariff\s+([0-9A-Z]+)", flat, re.I)
    month_m = re.search(r"\b([A-Z]{3}-20\d{2})\b", flat)
    period_m = re.search(
        r"(\d{2}-(?:[A-Z]{3}|\d{2})-20\d{2})\s*(?:to|-)\s*(?:\r?\n[^\n]{0,40}?)?(\d{2}-(?:[A-Z]{3}|\d{2})-20\d{2})",
        text,
        re.I,
    )
    read_dt_m = re.search(r"Reading Date\s+(\d{2}-[A-Z]{3}-20\d{2})", flat, re.I)

    ppa_m = re.search(r"(\d+\.\d+)\s+(\d+\.\d+)\s*\n.*?Rate as per PPA|Rate as per PPA[\s\S]{0,120}?(\d+\.\d+)\s+(\d+\.\d+)", text, re.I)
    ppa_rate = None
    if ppa_m:
        nums = [g for g in ppa_m.groups() if g is not None]
        if nums:
            ppa_rate = _to_float(nums[-1])
    if ppa_rate is None:
        m_ppa2 = re.search(r"at\s+Rs\.?\s*(\d+(?:\.\d+)?)\s+per\s+KWH", flat, re.I)
        if m_ppa2 and is_srtpv_bill:
            ppa_rate = _to_float(m_ppa2.group(1))

    cap_m = re.search(r"Solar installed capacity in kW\s+(\d+(?:\.\d+)?)", flat, re.I)
    sanc_m = re.search(r"Sanctioned Load(?:\s*\(KW\)| in kW)\s+(\d+(?:\.\d+)?)", flat, re.I)
    fixed_m = re.search(r"Fixed charges:\s*[\d.]+\s*KW\s*at\s*Rs\.?\s*[\d.,]+\s*per\s*kW\s+([\d,]+(?:\.\d+)?)", flat, re.I)
    rebate_m = re.search(r"SRTPV-Rebate:.*?(-?[\d,]+(?:\.\d+)?)\s*$", "\n".join(lines), re.I | re.M)
    net_pay_m = re.search(r"Net Payable Amount(?:\(CB After Adjustment\))?\s+([\d,]+(?:\.\d+)?)", flat, re.I)
    srtpv_bal_m = re.search(r"Net Amount payable to Consumer\s*\(SRTPV\)\s*(-?[\d,]+(?:\.\d+)?)", flat, re.I)
    ppa_credit_m = re.search(
        r"Gross Amount Payable to Consumer[^\n]*?\b([\d,]+\.\d{2})\s*(?:\n[\s\S]{0,80}?at Rs|$)",
        text,
        re.I,
    ) or re.search(
        r"Gross Amount Payable to Consumer[\s\S]{0,140}?\bat Rs\.?\s*[\d.]+\s*per\s*KWH\s+([\d,]+(?:\.\d+)?)",
        text,
        re.I,
    )
    energy_chg_m = re.search(r"Energy Charges.*?at\s*Rs\.?\s*([\d.]+)\s*per\s*KWH\s+([\d,]+(?:\.\d+)?)", flat, re.I)

    out = {
        "bill_type": "srtpv" if is_srtpv_bill else "domestic",
        "filename": filename,
        "method": method,
        "bill_id": bill_id,
        "rr_no": rr_m.group(1) if rr_m else "",
        "account_id": account_id,
        "tariff": tariff_m.group(1) if tariff_m else "1LT1",
        "bill_month": month_m.group(1).upper() if month_m else "",
        "billing_period": f"{period_m.group(1)} to {period_m.group(2)}" if period_m else "",
        "reading_date": read_dt_m.group(1) if read_dt_m else "",
        "sanctioned_load_kw": _to_float(sanc_m.group(1)) if sanc_m else 3.0,
        "solar_capacity_kw": _to_float(cap_m.group(1)) if cap_m else 3.0,
        "ppa_rate": ppa_rate,
        "import_rate": _to_float(energy_chg_m.group(1)) if energy_chg_m else None,
        "fixed_charges_inr": _to_float(fixed_m.group(1)) if fixed_m else None,
        "srtpv_rebate_inr": _to_float(rebate_m.group(1)) if rebate_m else None,
        "energy_charges_inr": _to_float(energy_chg_m.group(2)) if energy_chg_m else None,
        "ppa_credit_inr": _to_float(ppa_credit_m.group(1)) if ppa_credit_m else None,
        "net_payable_inr": _to_float(net_pay_m.group(1)) if net_pay_m else 0.0,
        "srtpv_credit_balance_inr": _to_float(srtpv_bal_m.group(1)) if srtpv_bal_m else 0.0,
        "import_prev": None,
        "import_curr": None,
        "import_kwh": None,
        "export_prev": None,
        "export_curr": None,
        "export_kwh": None,
        "net_import_kwh": 0.0,
        "net_export_kwh": 0.0,
        "import_md_kw": None,
        "export_md_kw": None,
        "srtpv_prev": None,
        "srtpv_curr": None,
        "srtpv_kwh": None,
    }

    if is_srtpv_bill:
        # Bi-directional meter block (two columns: Import Export), including OCR table noise fallback
        m_pres = re.search(r"11\s+Present Reading\s+([\d.]+)\s+([\d.]+)", flat) or re.search(
            r"11\s+Present\s*Reading\s+([\d.]+)\s+([\d.]+)", ocr_flat, re.I
        )
        m_prev = (
            re.search(r"12\s+Previous Reading\s+([\d.]+)\s+([\d.]+)", flat)
            or re.search(r"(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*\n[^\n]{0,60}?12\s+Previous Reading", text)
            or re.search(r"12\s+Previous\s*Reading\s+([\d.]+)\s+([\d.]+)", ocr_flat, re.I)
        )
        m_diff = (
            re.search(r"(?:13\s+Difference\s*\([^)]*\)|15\s+Total Energy Import\s*/\s*Export[^)\n]*\)?)\s+([\d.]+)\s+([\d.]+)", flat)
            or re.search(r"Total\s+Energy\s+Import\s+Export\s+(?:\d{1,2}\s+[a-z()X\d\s]{0,18}?)\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)", ocr_flat, re.I)
            or re.search(r"13\s+Difference[^0-9]{0,20}(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)", ocr_flat, re.I)
        )
        m_md = re.search(r"19\s+Recorded MD in\s*kW\s+([\d.]+)\s+([\d.]+)", flat) or re.search(
            r"Recorded\s+MD\s+in\s*kW\s+([\d.]+)\s+([\d.]+)", ocr_flat, re.I
        )
        m_net = re.search(r"Net Import \(Consumption\)\s*/Export\s*:\s*([\d.]+)\s+([\d.]+)", flat) or re.search(
            r"Net\s+Import\s*\(?Consumption\)?[^0-9]{0,20}([\d.]+)\s+([\d.]+)", ocr_flat, re.I
        )
        if m_pres:
            out["import_curr"] = _to_float(m_pres.group(1))
            out["export_curr"] = _to_float(m_pres.group(2))
        if m_prev:
            out["import_prev"] = _to_float(m_prev.group(1))
            out["export_prev"] = _to_float(m_prev.group(2))
        if m_diff:
            out["import_kwh"] = _to_float(m_diff.group(1))
            out["export_kwh"] = _to_float(m_diff.group(2))
        elif out["import_curr"] is not None and out["import_prev"] is not None:
            out["import_kwh"] = round(max(0.0, out["import_curr"] - out["import_prev"]), 2)
            out["export_kwh"] = round(max(0.0, (out["export_curr"] or 0) - (out["export_prev"] or 0)), 2)
        if out["import_prev"] is None and out["import_curr"] is not None and out["import_kwh"] is not None:
            out["import_prev"] = round(max(0.0, out["import_curr"] - out["import_kwh"]), 2)
        if out["export_prev"] is None and out["export_curr"] is not None and out["export_kwh"] is not None:
            out["export_prev"] = round(max(0.0, out["export_curr"] - out["export_kwh"]), 2)
        if m_md:
            out["import_md_kw"] = _to_float(m_md.group(1))
            out["export_md_kw"] = _to_float(m_md.group(2))
        if m_net:
            out["net_import_kwh"] = _to_float(m_net.group(1), 0.0)
            out["net_export_kwh"] = _to_float(m_net.group(2), 0.0)
        else:
            m_pay = re.search(r"Payable by\s+(\d+(?:\.\d+)?)", flat, re.I)
            if m_pay:
                out["net_export_kwh"] = _to_float(m_pay.group(1), 0.0)

        # Section II. SRTPV Meter Details
        srtpv_sec = (
            re.search(r"II\.\s*SRTPV Meter Details:([\s\S]+)", text, re.I)
            or re.search(r"(?:SRTPV\s*Meter\s*(?:Details|Sl\s*No)|Power\s*Factor[\s\S]{0,60}?)(2\s*Present[\s\S]+)", ocr_flat, re.I)
        )
        if srtpv_sec:
            sblk = re.sub(r"\s+", " ", re.sub(r"[|\[\]]+", " ", srtpv_sec.group(1)))
            sp_c = re.search(r"Present\s*Read\w*\s+([\d.]+)", sblk, re.I)
            sp_p = re.search(r"Prev\w*\s*Read\w*\s+([\d.]+)", sblk, re.I)
            sp_g = (
                re.search(r"Total Solar Energy Generated\s*\([^)]*\)\s+([\d.]+)", sblk, re.I)
                or re.search(r"Difference\s*\([^)]*\)\s+([\d.]+)", sblk, re.I)
            )
            if sp_c:
                out["srtpv_curr"] = _to_float(sp_c.group(1))
            if sp_p:
                out["srtpv_prev"] = _to_float(sp_p.group(1))
            if sp_g:
                out["srtpv_kwh"] = _to_float(sp_g.group(1))
            if out["srtpv_curr"] is not None and out["srtpv_prev"] is not None and out["srtpv_curr"] >= out["srtpv_prev"]:
                calc_diff = round(out["srtpv_curr"] - out["srtpv_prev"], 2)
                if out["srtpv_kwh"] is None or (abs(out["srtpv_kwh"] - calc_diff) > 5 and calc_diff > 0):
                    out["srtpv_kwh"] = calc_diff
    else:
        # Pre-solar / Domestic bill (e.g. new_bill_report.pdf)
        m_dom_kwh = re.search(r"Energy Charges.*?For\s+([\d,.]+)\s*KWH", flat, re.I)
        for m_dm in re.finditer(
            r"Present Reading\s+\d{2}-[A-Z]{3}-20\d{2}\s+([\d.]+)[\s\S]{0,160}?Previous\s+Reading\s+\d{2}-[A-Z]{3}-20\d{2}\s+([\d.]+)[\s\S]{0,160}?Difference\s+([\d.]+)",
            flat,
            re.I,
        ):
            curr_v = _to_float(m_dm.group(1), 0.0)
            prev_v = _to_float(m_dm.group(2), 0.0)
            diff_v = _to_float(m_dm.group(3), 0.0)
            if (diff_v or 0) > 0 or (curr_v or 0) > 0:
                out["import_curr"] = curr_v
                out["import_prev"] = prev_v
                out["import_kwh"] = diff_v
                break
        if m_dom_kwh and out["import_kwh"] is None:
            out["import_kwh"] = _to_float(m_dom_kwh.group(1))
        if out["import_kwh"] is not None:
            out["net_import_kwh"] = out["import_kwh"]
        if not out["bill_month"] and period_m:
            out["bill_month"] = period_m.group(2)[-7:]

    # Derive Morning Usage only when SRTPV generation & export cover the same cycle (gen >= export)
    if (
        out["srtpv_kwh"] is not None
        and out["export_kwh"] is not None
        and out["srtpv_kwh"] >= out["export_kwh"]
    ):
        out["derived_morning_kwh"] = round(out["srtpv_kwh"] - out["export_kwh"], 2)

    out["sha256"] = hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()[:16]
    out["uploaded_at"] = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")
    return out


def publish_bills_ledger():
    bills = load_json_file(BILLS_JSON, [])
    latest = bills[0] if bills else None
    payload = {"count": len(bills), "latest_bill": latest, "bills": bills[:12]}
    mqtt_pub_retained("homedroid/solar/bescom_bills", payload)
    return payload


def apply_bill_to_ha(bill):
    """Push extracted bill meter values cleanly to Home Assistant input_number helpers."""
    updates = []
    if bill.get("import_kwh") is not None:
        updates.append(("input_number.bescom_night_import_kwh", bill["import_kwh"]))
    if bill.get("import_prev") is not None:
        updates.append(("input_number.bescom_meter_import_prev", bill["import_prev"]))
    if bill.get("import_curr") is not None:
        updates.append(("input_number.bescom_meter_import_curr", bill["import_curr"]))
    if bill.get("export_kwh") is not None:
        updates.append(("input_number.bescom_meter_export_kwh", bill["export_kwh"]))
    if bill.get("export_prev") is not None:
        updates.append(("input_number.bescom_meter_export_prev", bill["export_prev"]))
    if bill.get("export_curr") is not None:
        updates.append(("input_number.bescom_meter_export_curr", bill["export_curr"]))
    if bill.get("import_rate") is not None and bill["import_rate"] > 1.0:
        updates.append(("input_number.bescom_import_tariff", bill["import_rate"]))
    for eid, val in updates:
        try:
            ha_api("POST", "/api/services/input_number/set_value", {"entity_id": eid, "value": float(val)})
        except Exception:
            pass
    return [u[0] for u in updates]


# ---------------- Shared Excel + Alexa Out-Loud Engine ----------------
EXCEL_HEADERS = [
    "Timestamp",
    "Date",
    "Total Solar Gen Today (kWh)",
    "Amount Saved Today (INR)",
    "Total Yield (kWh)",
    "Month Gen (kWh)",
    "Night Import (kWh)",
    "Current Est Payback or Bill (INR)",
    "Notes",
]


def ensure_excel_exists():
    if not os.path.exists(EXCEL_PATH):
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "SolarLog"
        ws.append(EXCEL_HEADERS)
        wb.save(EXCEL_PATH)
    sync_excel_mirror()


def sync_excel_mirror():
    try:
        if os.path.exists("/mnt/homedroid") and os.path.exists(EXCEL_PATH):
            shutil.copy2(EXCEL_PATH, MIRROR_EXCEL_PATH)
    except Exception:
        pass


def read_excel_rows():
    ensure_excel_exists()
    wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True)
    ws = wb.active
    rows = []
    headers = []
    for idx, r in enumerate(ws.iter_rows(values_only=True)):
        vals = ["" if v is None else v for v in r]
        if idx == 0:
            headers = [str(x) for x in vals]
            continue
        if not any(str(x).strip() for x in vals):
            continue
        rows.append(dict(zip(headers, vals)))
    return rows


def append_ha_snapshot_to_excel(note="Snapshot"):
    _, states = ha_api("GET", "/api/states")
    by_id = {s["entity_id"]: s["state"] for s in states}

    def fnum(eid, fb=0.0):
        try:
            return float(by_id.get(eid, fb))
        except (TypeError, ValueError):
            return fb

    today_gen = round(fnum("sensor.solar_production_daily"), 2)
    saved_today = round(fnum("sensor.solar_cost_saved_today"), 2)
    total_yield = round(fnum("sensor.solar_production_total"), 1)
    month_gen = round(fnum("sensor.solar_monthly_generated"), 1)
    night_imp = round(fnum("input_number.bescom_night_import_kwh"), 1)
    payback = round(fnum("sensor.solar_monthly_payback_inr"), 2)
    imp_due = round(fnum("sensor.solar_monthly_import_payable_inr"), 2)
    cur_bill = payback if payback > 0 else -imp_due

    now_ist = datetime.now(IST)
    row_vals = [
        now_ist.strftime("%Y-%m-%d %H:%M:%S"),
        now_ist.strftime("%Y-%m-%d"),
        today_gen,
        saved_today,
        total_yield,
        month_gen,
        night_imp,
        cur_bill,
        note,
    ]
    ensure_excel_exists()
    wb = openpyxl.load_workbook(EXCEL_PATH)
    ws = wb.active
    ws.append(row_vals)
    wb.save(EXCEL_PATH)
    sync_excel_mirror()
    return dict(zip(EXCEL_HEADERS, row_vals))


def _is_plain_number(val):
    if val is None:
        return False
    s = str(val).replace(",", "").replace("₹", "").replace("Rs", "").strip()
    return bool(re.fullmatch(r"-?\d+(?:\.\d+)?", s))


def _looks_like_datetime(val):
    s = str(val or "").strip()
    return bool(re.match(r"^\d{4}[-/]\d{1,2}[-/]\d{1,2}", s) or re.match(r"^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}", s))


def _extract_speech_fields(row):
    if not isinstance(row, dict):
        return 0, 0, 0, 0
    gen = row.get("Total Solar Gen Today (kWh)") or row.get("Total Solar Gen")
    saved = row.get("Amount Saved Today (INR)") or row.get("Amount Saved")
    total_y = row.get("Total Yield (kWh)") or row.get("Total Yield")
    bill = row.get("Current Est Payback or Bill (INR)")
    if bill is None:
        bill = row.get("Current Billing")

    used_keys = set()
    for k, v in row.items():
        if v is None or str(v).strip() == "":
            continue
        kl = str(k).lower().strip()
        if gen is None and any(w in kl for w in ("gen", "prod", "solar")) and "month" not in kl and "yield" not in kl:
            gen = v
            used_keys.add(k)
        elif saved is None and any(w in kl for w in ("sav", "amount")) and "bill" not in kl:
            saved = v
            used_keys.add(k)
        elif total_y is None and any(w in kl for w in ("yield", "lifetime")):
            total_y = v
            used_keys.add(k)
        elif bill is None and any(w in kl for w in ("bill", "payback", "due")):
            bill = v
            used_keys.add(k)

    if any(x is None for x in (gen, saved, total_y, bill)):
        nums = [
            v
            for k, v in row.items()
            if k not in used_keys and not _looks_like_datetime(v) and _is_plain_number(v)
        ]
        # Positional fallback for full SolarLog layout (>= 7 numeric/val columns) or concise 4-col sheet
        if len(row) >= 8 and len(nums) >= 6:
            if gen is None:
                gen = nums[0]
            if saved is None:
                saved = nums[1]
            if total_y is None:
                total_y = nums[2]
            if bill is None:
                bill = nums[5]
        else:
            idx = 0
            if gen is None and idx < len(nums):
                gen = nums[idx]
                idx += 1
            if saved is None and idx < len(nums):
                saved = nums[idx]
                idx += 1
            if total_y is None and idx < len(nums):
                total_y = nums[idx]
                idx += 1
            if bill is None and idx < len(nums):
                bill = nums[idx]

    return (
        gen if gen is not None and str(gen).strip() != "" else 0,
        saved if saved is not None and str(saved).strip() != "" else 0,
        total_y if total_y is not None and str(total_y).strip() != "" else 0,
        _to_float(bill, 0.0) if bill is not None else 0.0,
    )


def row_to_speech(row):
    gen, saved, total_y, bill_val = _extract_speech_fields(row)
    bill_phrase = (
        f"current estimated monthly payback is {abs(bill_val):.0f} rupees"
        if bill_val >= 0
        else f"current estimated monthly net import charge is {abs(bill_val):.0f} rupees"
    )
    return (
        f"Solar update. Total solar generated today is {gen} kilowatt hours. "
        f"Total amount saved today is {saved} rupees. "
        f"Total lifetime yield is {total_y} kilowatt hours. "
        f"And {bill_phrase}."
    )


def _send_webhook(webhook, text):
    parsed = urllib.parse.urlparse(webhook)
    if "voicemonkey.io" in parsed.netloc.lower() and "/announce" in parsed.path.lower():
        qs = urllib.parse.parse_qs(parsed.query)
        token = (qs.get("token") or [""])[0]
        device = (qs.get("device") or [""])[0]
        if token and device and "{text}" not in webhook and "{speech}" not in webhook:
            base_url = f"{parsed.scheme}://{parsed.netloc}{parsed.path}"
            body = json.dumps({"token": token, "device": device, "speech": text}).encode("utf-8")
            req = urllib.request.Request(
                base_url,
                data=body,
                headers={"Content-Type": "application/json", "User-Agent": "HomeDroid-Solar/1.0"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                return f"vm_post:{resp.status}"

    enc = urllib.parse.quote(text)
    if "{speech}" in webhook:
        url = webhook.replace("{speech}", enc)
    elif "{text}" in webhook:
        url = webhook.replace("{text}", enc)
    elif "speech=" in webhook:
        url = re.sub(r"speech=[^&]*", f"speech={enc}", webhook)
    elif "text=" in webhook:
        url = re.sub(r"text=[^&]*", f"text={enc}", webhook)
    else:
        sep = "&" if "?" in webhook else "?"
        param = "speech" if "voicemonkey.io" in parsed.netloc.lower() else "text"
        url = f"{webhook}{sep}{param}={enc}"
    req = urllib.request.Request(url, headers={"User-Agent": "HomeDroid-Solar/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return f"webhook:{resp.status}"


def dispatch_alexa_speech(text, cfg):
    results = []
    rest_cmd = (cfg.get("alexa_rest_command") or "").strip()
    webhook = (cfg.get("alexa_webhook_url") or "").strip()

    rest_ok = False
    if rest_cmd:
        try:
            svc = rest_cmd.split(".", 1)[-1]
            ha_api("POST", f"/api/services/rest_command/{svc}", {"speech": text, "text": text}, timeout=15)
            results.append(f"rest_command.{svc}:ok")
            rest_ok = True
        except Exception as e:
            results.append(f"rest_command_err:{e}")

    # Fall back to direct Voice Monkey / webhook POST only if HA rest_command wasn't used or failed
    if webhook and not rest_ok:
        try:
            results.append(_send_webhook(webhook, text))
        except Exception as e:
            results.append(f"webhook_err:{e}")

    notify_ent = (cfg.get("alexa_notify_entity") or "").strip()
    if notify_ent:
        try:
            svc = notify_ent.split(".", 1)[-1]
            ha_api(
                "POST",
                f"/api/services/notify/{svc}",
                {"message": text, "data": {"type": "tts"}},
            )
            results.append(f"ha_notify:{svc}:ok")
        except Exception as e:
            results.append(f"ha_notify_err:{e}")

    if cfg.get("mobile_fallback", False):
        try:
            ha_api(
                "POST",
                f"/api/services/notify/{HA_NOTIFY_SERVICE}",
                {"title": "Solar Voice Announcement", "message": text},
            )
            results.append("mobile_push:ok")
        except Exception as e:
            results.append(f"mobile_err:{e}")

    if not results:
        results.append("no_alexa_target_configured")
    return ", ".join(results)


def normalize_sheet_csv_url(raw_url):
    u = (raw_url or "").strip()
    if not u:
        return ""
    m = re.search(r"docs\.google\.com/spreadsheets/d/([a-zA-Z0-9_-]+)", u)
    if not m:
        return u
    if ("/export" in u and "format=csv" in u) or ("/gviz/tq" in u and "out:csv" in u) or ("/pub" in u and "output=csv" in u):
        return u
    sheet_id = m.group(1)
    gid_m = re.search(r"(?:[?#&]|%23)gid=(\d+)", u)
    csv_url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv"
    if gid_m:
        csv_url += f"&gid={gid_m.group(1)}"
    return csv_url


def fetch_external_csv_rows(raw_url):
    csv_url = normalize_sheet_csv_url(raw_url)
    req = urllib.request.Request(csv_url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        ctype = (resp.headers.get("Content-Type") or "").lower()
        raw = resp.read().decode("utf-8-sig", errors="replace")
    stripped = raw.lstrip()
    if "text/html" in ctype or stripped[:15].lower().startswith("<!doctype") or stripped[:6].lower().startswith("<html"):
        raise ValueError("Sheet returned HTML (share as 'Anyone with the link' or check sheet ID)")
    if not stripped:
        return []
    raw_rows = [
        [c.strip() for c in r]
        for r in csv.reader(io.StringIO(raw))
        if any(c.strip() for c in r)
    ]
    if not raw_rows:
        return []
    first = [c for c in raw_rows[0] if c]
    has_header_kw = any(
        any(w in c.lower() for w in ("gen", "prod", "saved", "amount", "yield", "bill", "payback", "date", "time", "note", "import", "export", "solar", "kwh", "inr"))
        for c in first
    )
    non_num_alpha = sum(1 for c in first if re.search(r"[A-Za-z]", c) and not _looks_like_datetime(c))
    is_header = has_header_kw or (len(first) > 0 and non_num_alpha * 2 >= len(first))
    if is_header:
        headers = [c or f"col_{i}" for i, c in enumerate(raw_rows[0])]
        data_rows = raw_rows[1:]
    else:
        headers = [f"col_{i}" for i in range(max(len(r) for r in raw_rows))]
        data_rows = raw_rows
    return [dict(zip(headers, r)) for r in data_rows]


def publish_excel_alexa_bridge():
    rows = read_excel_rows()
    cfg = load_json_file(ALEXA_CFG_JSON, {})
    ext_raw_url = (cfg.get("sheet_csv_url") or "").strip()
    payload = {
        "excel_rows": len(rows),
        "recent_rows": rows[-8:][::-1],
        "alexa_webhook_configured": bool((cfg.get("alexa_webhook_url") or "").strip() or (cfg.get("alexa_rest_command") or "").strip()),
        "alexa_rest_command": cfg.get("alexa_rest_command", ""),
        "alexa_webhook_url": cfg.get("alexa_webhook_url", ""),
        "alexa_notify_entity": cfg.get("alexa_notify_entity", ""),
        "sheet_csv_url": ext_raw_url,
        "ext_sheet_csv_url": normalize_sheet_csv_url(ext_raw_url),
        "ext_sheet_rows": cfg.get("ext_sheet_rows", 0),
        "ext_sheet_status": cfg.get("ext_sheet_status", "Not configured" if not ext_raw_url else "Checking..."),
        "auto_log_enabled": bool(cfg.get("auto_log_enabled", False)),
        "auto_log_time_ist": cfg.get("auto_log_time_ist", "18:30"),
        "last_spoken_text": cfg.get("last_spoken_text", ""),
        "last_spoken_at": cfg.get("last_spoken_at", ""),
        "last_spoken_status": cfg.get("last_spoken_status", ""),
    }
    mqtt_pub_retained("homedroid/solar/alexa_excel", payload)
    return payload


def sync_external_sheet(cfg, trigger_on_new=True):
    ext_url = (cfg.get("sheet_csv_url") or "").strip()
    if not ext_url:
        return False
    changed = False
    now_ist = datetime.now(IST)
    try:
        ext_rows = fetch_external_csv_rows(ext_url)
        norm_url = normalize_sheet_csv_url(ext_url)
        new_status = f"Connected ({len(ext_rows)} data row{'s' if len(ext_rows) != 1 else ''})"
        if cfg.get("ext_sheet_csv_url") != norm_url or cfg.get("ext_sheet_rows") != len(ext_rows) or cfg.get("ext_sheet_status") != new_status:
            cfg["ext_sheet_csv_url"] = norm_url
            cfg["ext_sheet_rows"] = len(ext_rows)
            cfg["ext_sheet_status"] = new_status
            changed = True

        ext_prev = cfg.get("last_ext_count")
        if ext_prev is None or len(ext_rows) < int(ext_prev):
            cfg["last_ext_count"] = len(ext_rows)
            cfg["last_ext_sig"] = json.dumps(ext_rows[-1], sort_keys=True) if ext_rows else ""
            changed = True
        elif trigger_on_new and len(ext_rows) > int(ext_prev):
            latest = ext_rows[-1]
            speech = row_to_speech(latest)
            res = dispatch_alexa_speech(speech, cfg)
            cfg["last_ext_count"] = len(ext_rows)
            cfg["last_ext_sig"] = json.dumps(latest, sort_keys=True)
            cfg["last_spoken_text"] = speech
            cfg["last_spoken_at"] = now_ist.strftime("%Y-%m-%d %H:%M:%S IST")
            cfg["last_spoken_status"] = f"google_sheet_row_{len(ext_rows)} -> {res}"
            changed = True
    except Exception as e:
        err_status = f"Sheet error: {e}"
        if cfg.get("ext_sheet_status") != err_status:
            cfg["ext_sheet_status"] = err_status
            changed = True
    return changed


def watcher_loop():
    ensure_excel_exists()
    cfg = load_json_file(ALEXA_CFG_JSON, {})
    dirty = False
    if "last_excel_count" not in cfg:
        cfg["last_excel_count"] = len(read_excel_rows())
        dirty = True
    if not (cfg.get("alexa_rest_command") or "").strip():
        cfg["alexa_rest_command"] = "vm_announce_living_room_echo"
        dirty = True
    if sync_external_sheet(cfg, trigger_on_new=False):
        dirty = True
    if dirty:
        save_json_file(ALEXA_CFG_JSON, cfg)
    publish_bills_ledger()
    publish_excel_alexa_bridge()

    last_auto_date = None
    while True:
        try:
            with state_lock:
                cfg = load_json_file(ALEXA_CFG_JSON, {})
                now_ist = datetime.now(IST)

                # Optional scheduled daily Excel row append (once/day at auto_log_time_ist)
                if cfg.get("auto_log_enabled"):
                    target_hm = cfg.get("auto_log_time_ist", "18:30")
                    today_s = now_ist.strftime("%Y-%m-%d")
                    if now_ist.strftime("%H:%M") >= target_hm and cfg.get("last_auto_log_date") != today_s and last_auto_date != today_s:
                        try:
                            append_ha_snapshot_to_excel(note="Daily Auto Log")
                            cfg["last_auto_log_date"] = today_s
                            last_auto_date = today_s
                            save_json_file(ALEXA_CFG_JSON, cfg)
                        except Exception:
                            pass

                # Watch local Excel file for newly appended lines
                local_rows = read_excel_rows()
                prev_cnt = int(cfg.get("last_excel_count", len(local_rows)))
                if len(local_rows) > prev_cnt:
                    latest = local_rows[-1]
                    speech = row_to_speech(latest)
                    res = dispatch_alexa_speech(speech, cfg)
                    cfg["last_excel_count"] = len(local_rows)
                    cfg["last_spoken_text"] = speech
                    cfg["last_spoken_at"] = now_ist.strftime("%Y-%m-%d %H:%M:%S IST")
                    cfg["last_spoken_status"] = f"excel_row_{len(local_rows)} -> {res}"
                    save_json_file(ALEXA_CFG_JSON, cfg)
                    publish_excel_alexa_bridge()
                elif len(local_rows) < prev_cnt:
                    cfg["last_excel_count"] = len(local_rows)
                    save_json_file(ALEXA_CFG_JSON, cfg)

                # Watch optional external Shared Sheet / Google Sheets CSV URL
                if sync_external_sheet(cfg, trigger_on_new=True):
                    save_json_file(ALEXA_CFG_JSON, cfg)
                    publish_excel_alexa_bridge()
        except Exception:
            pass
        time.sleep(20)


class BescomHandler(BaseHTTPRequestHandler):
    def _cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors_headers()
        self.end_headers()

    def log_message(self, format, *args):
        return

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/healthz":
            self._send_json(200, {"ok": True, "service": "solar-bescom", "port": PORT})
            return
        if path == "/api/bills":
            self._send_json(200, publish_bills_ledger())
            return
        if path == "/api/alexa/status":
            self._send_json(200, publish_excel_alexa_bridge())
            return
        if path == "/api/excel/download":
            ensure_excel_exists()
            with open(EXCEL_PATH, "rb") as f:
                data = f.read()
            self.send_response(200)
            self._cors_headers()
            self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            self.send_header("Content-Disposition", 'attachment; filename="solar_shared_log.xlsx"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/excel/summary.csv":
            rows = read_excel_rows()
            out = io.StringIO()
            w = csv.DictWriter(out, fieldnames=EXCEL_HEADERS)
            w.writeheader()
            for r in rows:
                w.writerow({k: r.get(k, "") for k in EXCEL_HEADERS})
            data = out.getvalue().encode("utf-8")
            self.send_response(200)
            self._cors_headers()
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        self._send_json(404, {"error": "Not found"})

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/bills/upload":
            try:
                body = self._read_json_body()
                filename = os.path.basename(body.get("filename") or "bescom_bill.pdf")
                raw_bytes = base64.b64decode(body["data_b64"])
                apply_ha = bool(body.get("apply_to_ha", False))
                ts_tag = datetime.now(IST).strftime("%Y%m%d_%H%M%S")
                saved_path = os.path.join(UPLOAD_DIR, f"{ts_tag}_{filename}")
                with open(saved_path, "wb") as wf:
                    wf.write(raw_bytes)

                text, method = extract_text_from_file(saved_path, filename)
                parsed_bill = parse_bescom_text(text, filename=filename, method=method)
                parsed_bill["stored_file"] = os.path.basename(saved_path)

                with state_lock:
                    bills = load_json_file(BILLS_JSON, [])
                    bills = [b for b in bills if b.get("sha256") != parsed_bill["sha256"]]
                    bills.insert(0, parsed_bill)
                    save_json_file(BILLS_JSON, bills)
                    ledger = publish_bills_ledger()

                applied = apply_bill_to_ha(parsed_bill) if apply_ha else []
                self._send_json(200, {"ok": True, "bill": parsed_bill, "applied_entities": applied, "ledger": ledger})
            except Exception as e:
                self._send_json(400, {"ok": False, "error": str(e)})
            return

        if path.startswith("/api/bills/") and path.endswith("/apply"):
            sha = path.split("/")[3]
            bills = load_json_file(BILLS_JSON, [])
            bill = next((b for b in bills if b.get("sha256") == sha), None)
            if not bill:
                self._send_json(404, {"ok": False, "error": "Bill not found"})
                return
            applied = apply_bill_to_ha(bill)
            self._send_json(200, {"ok": True, "applied_entities": applied, "bill": bill})
            return

        if path == "/api/alexa/config":
            try:
                body = self._read_json_body()
                with state_lock:
                    cfg = load_json_file(ALEXA_CFG_JSON, {})
                    for k in ("alexa_rest_command", "alexa_webhook_url", "alexa_notify_entity", "sheet_csv_url", "auto_log_enabled", "auto_log_time_ist", "mobile_fallback"):
                        if k in body:
                            cfg[k] = body[k]
                    if "sheet_csv_url" in body:
                        cfg.pop("last_ext_count", None)
                        cfg.pop("ext_sheet_rows", None)
                        cfg.pop("ext_sheet_status", None)
                        if not (cfg.get("sheet_csv_url") or "").strip():
                            cfg["ext_sheet_csv_url"] = ""
                            cfg["ext_sheet_status"] = "Not configured"
                        else:
                            sync_external_sheet(cfg, trigger_on_new=False)
                    save_json_file(ALEXA_CFG_JSON, cfg)
                    status = publish_excel_alexa_bridge()
                self._send_json(200, {"ok": True, "status": status})
            except Exception as e:
                self._send_json(400, {"ok": False, "error": str(e)})
            return

        if path == "/api/excel/append":
            try:
                body = self._read_json_body() if int(self.headers.get("Content-Length", "0") or 0) > 0 else {}
                dry_run = bool(body.get("dry_run", False))
                with state_lock:
                    row = append_ha_snapshot_to_excel(note=body.get("note", "Manual Log"))
                    cfg = load_json_file(ALEXA_CFG_JSON, {})
                    speech = row_to_speech(row)
                    res = "dry_run" if dry_run else dispatch_alexa_speech(speech, cfg)
                    cfg["last_excel_count"] = len(read_excel_rows())
                    if not dry_run:
                        cfg["last_spoken_text"] = speech
                        cfg["last_spoken_at"] = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")
                        cfg["last_spoken_status"] = f"manual_append -> {res}"
                    save_json_file(ALEXA_CFG_JSON, cfg)
                    status = publish_excel_alexa_bridge()
                self._send_json(200, {"ok": True, "row": row, "speech": speech, "dispatch": res, "status": status})
            except Exception as e:
                self._send_json(500, {"ok": False, "error": str(e)})
            return

        if path == "/api/excel/upload":
            try:
                body = self._read_json_body()
                raw_bytes = base64.b64decode(body["data_b64"])
                with state_lock:
                    with open(EXCEL_PATH, "wb") as wf:
                        wf.write(raw_bytes)
                    sync_excel_mirror()
                    rows = read_excel_rows()
                    cfg = load_json_file(ALEXA_CFG_JSON, {})
                    speech = row_to_speech(rows[-1]) if rows else ""
                    res = dispatch_alexa_speech(speech, cfg) if speech else "empty_excel"
                    cfg["last_excel_count"] = len(rows)
                    if speech:
                        cfg["last_spoken_text"] = speech
                        cfg["last_spoken_at"] = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")
                        cfg["last_spoken_status"] = f"excel_upload -> {res}"
                    save_json_file(ALEXA_CFG_JSON, cfg)
                    status = publish_excel_alexa_bridge()
                self._send_json(200, {"ok": True, "rows": len(rows), "speech": speech, "status": status})
            except Exception as e:
                self._send_json(400, {"ok": False, "error": str(e)})
            return

        if path == "/api/alexa/speak":
            try:
                body = self._read_json_body() if int(self.headers.get("Content-Length", "0") or 0) > 0 else {}
                dry_run = bool(body.get("dry_run", False))
                with state_lock:
                    rows = read_excel_rows()
                    if not rows:
                        rows = [append_ha_snapshot_to_excel(note="Speak Snapshot")]
                    cfg = load_json_file(ALEXA_CFG_JSON, {})
                    speech = (body.get("text") or body.get("speech") or "").strip() or row_to_speech(rows[-1])
                    res = "dry_run" if dry_run else dispatch_alexa_speech(speech, cfg)
                    if not dry_run:
                        cfg["last_spoken_text"] = speech
                        cfg["last_spoken_at"] = datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")
                        cfg["last_spoken_status"] = f"test_speak -> {res}"
                        save_json_file(ALEXA_CFG_JSON, cfg)
                    status = publish_excel_alexa_bridge()
                self._send_json(200, {"ok": True, "speech": speech, "dispatch": res, "status": status})
            except Exception as e:
                self._send_json(500, {"ok": False, "error": str(e)})
            return

        self._send_json(404, {"error": "Not found"})

    def do_DELETE(self):
        path = urllib.parse.urlparse(self.path).path
        if path.startswith("/api/bills/"):
            sha = path.split("/")[3]
            with state_lock:
                bills = load_json_file(BILLS_JSON, [])
                bills = [b for b in bills if b.get("sha256") != sha]
                save_json_file(BILLS_JSON, bills)
                ledger = publish_bills_ledger()
            self._send_json(200, {"ok": True, "ledger": ledger})
            return
        self._send_json(404, {"error": "Not found"})


def main():
    threading.Thread(target=watcher_loop, daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), BescomHandler)
    print(f"[{datetime.now(IST)}] HomeDroid BESCOM OCR & Alexa Excel Service listening on :{PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
