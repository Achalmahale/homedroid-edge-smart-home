#!/usr/bin/env python3
"""
Repository security & integrity verifier.
1. Scans every file using structural secret/PII detectors (no real literals stored here).
2. Loads optional local-only regexes from `.audit_patterns` (gitignored) if present.
3. Compiles all Python files without leaving `__pycache__` behind.
"""
import os
import py_compile
import re
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PATTERNS = [
    ("JWT Token", re.compile(r"eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}")),
    ("Private Key PEM", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("VoiceMonkey Hardcoded Token", re.compile(r'"token"\s*:\s*"(?!(?:YOUR_|REPLACE_))[A-Za-z0-9-]{16,}"')),
    ("Direct Google Sheet URL", re.compile(r"docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]{15,}")),
    ("Hardcoded Env Secret Default", re.compile(r'os\.environ\.get\(\s*"(?:HD_PASS|HA_TOKEN|ALLOWED_HA_USER_ID)"\s*,\s*"[^"]{4,}"')),
    ("Non-Example Private LAN IP", re.compile(r"\b192\.168\.(?!1\.(?:1|69|100|113|120|203|226)\b)\d{1,3}\.\d{1,3}\b")),
    ("Non-Placeholder MAC Address", re.compile(r"\b(?!(?:00:){5}00\b|AA-BB-CC-DD-EE-FF\b)(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b")),
    ("Mobile App Notify Entity", re.compile(r"mobile_app_(?!your_phone\b|phone\b)[a-z0-9_]+")),
]

SKIP_DIRS = {".git", "__pycache__", "node_modules", "build", "bundles", "downloads"}
SKIP_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".onnx", ".wasm", ".apk", ".keystore"}


def load_extra_patterns():
    extras = []
    cfg_p = os.path.join(ROOT, ".audit_patterns")
    if os.path.isfile(cfg_p):
        with open(cfg_p, "r", encoding="utf-8") as f:
            for line in f:
                s = line.strip()
                if s and not s.startswith("#"):
                    extras.append(("Custom Local Pattern", re.compile(s, re.I)))
    return extras


def scan_repo():
    rules = PATTERNS + load_extra_patterns()
    findings = []
    py_files = []
    checked = 0

    for dp, dns, fns in os.walk(ROOT):
        dns[:] = [d for d in dns if d not in SKIP_DIRS]
        for fn in fns:
            p = os.path.join(dp, fn)
            rel = os.path.relpath(p, ROOT).replace("\\", "/")
            ext = os.path.splitext(fn)[1].lower()
            if ext in SKIP_EXTS:
                continue
            checked += 1
            if ext == ".py":
                py_files.append(p)
            txt = open(p, "r", encoding="utf-8", errors="replace").read()
            if rel == "scripts/verify_no_secrets.py":
                continue
            for lineno, line in enumerate(txt.splitlines(), 1):
                for label, pat in rules:
                    if pat.search(line):
                        findings.append(f"{rel}:{lineno}: [{label}] {line.strip()[:120]}")

    py_errs = []
    with tempfile.TemporaryDirectory() as tmpd:
        for pf in sorted(py_files):
            try:
                py_compile.compile(pf, cfile=os.path.join(tmpd, os.path.basename(pf) + "c"), doraise=True)
            except py_compile.PyCompileError as exc:
                py_errs.append(f"{os.path.relpath(pf, ROOT)}: {exc}")

    print(f"Scanned {checked} repository files | Compiled {len(py_files)} Python files")
    if findings:
        print("SECRET AUDIT FAILED:")
        for item in findings:
            print(" ", item)
    if py_errs:
        print("PYTHON SYNTAX FAILED:")
        for err in py_errs:
            print(" ", err)
    if findings or py_errs:
        sys.exit(1)
    print("VERIFY_NO_SECRETS_OK: 0 leaked secrets/PII found and all Python files compile cleanly.")


if __name__ == "__main__":
    scan_repo()
