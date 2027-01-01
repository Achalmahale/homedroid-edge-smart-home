#!/usr/bin/env python3
"""
Shared `.env` loader, bundle builder, and HomeDroid REST uploader for `deploy/*.py`.
Eliminates hardcoded secrets and duplicated deployment boilerplate across services.
"""
import io
import json
import os
import sys
import tarfile
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUNDLES_DIR = os.path.join(REPO_ROOT, "bundles")


def load_dotenv(env_path=None):
    """Loads key=value pairs from `.env` into a dict merged with os.environ."""
    cfg = dict(os.environ)
    path = env_path or os.path.join(REPO_ROOT, ".env")
    if not os.path.isfile(path):
        return cfg
    with open(path, "r", encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            cfg.setdefault(k, v)
    return cfg


def require_cfg(cfg, keys):
    missing = [k for k in keys if not str(cfg.get(k) or "").strip()]
    if missing:
        raise RuntimeError(
            f"Missing required config variable(s): {', '.join(missing)}. "
            "Copy `.env.example` to `.env` and set your local values first."
        )


def hd_api(cfg, method, path, body=None, content_type="application/json", timeout=240):
    require_cfg(cfg, ["HOMEDROID_HOST", "HOMEDROID_PASS"])
    host = cfg["HOMEDROID_HOST"]
    port = cfg.get("HOMEDROID_PORT", "8800")
    headers = {"Authorization": f"Bearer {cfg['HOMEDROID_PASS']}"}
    data = None
    if body is not None:
        if isinstance(body, (dict, list)):
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        else:
            data = body
            headers["Content-Type"] = content_type
    req = urllib.request.Request(f"http://{host}:{port}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw) if raw.strip().startswith(("{", "[")) else raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        return e.code, json.loads(raw) if raw.strip().startswith(("{", "[")) else raw


def _add_dir_to_tar(tf, src_root, rel_prefix=""):
    for fname in sorted(os.listdir(src_root)):
        if fname in ("__pycache__", "node_modules", "bundles") or fname.endswith((".pyc", ".pem")):
            continue
        fpath = os.path.join(src_root, fname)
        arcname = f"{rel_prefix}/{fname}".lstrip("/") if rel_prefix else fname
        if os.path.isdir(fpath):
            _add_dir_to_tar(tf, fpath, arcname)
        elif os.path.isfile(fpath):
            raw = open(fpath, "rb").read()
            if fname.endswith((".py", ".sh", ".json", ".txt", ".mjs", ".js", ".html", ".yaml")):
                raw = raw.replace(b"\r\n", b"\n")
            ti = tarfile.TarInfo(name=arcname)
            ti.size = len(raw)
            ti.mode = 0o755 if fname.endswith((".py", ".sh")) else 0o644
            ti.mtime = int(time.time())
            tf.addfile(ti, io.BytesIO(raw))


def deploy_service(dep_id, name, port, runtime, src_rel, start_cmd, build_cmd="", env=None, health_path="/status"):
    cfg = load_dotenv()
    require_cfg(cfg, ["HOMEDROID_HOST", "HOMEDROID_PASS"])
    src_dir = os.path.join(REPO_ROOT, src_rel)
    bundle_path = os.path.join(BUNDLES_DIR, f"{dep_id}.tar.gz")
    os.makedirs(BUNDLES_DIR, exist_ok=True)

    print(f"[1/3] Building bundles/{dep_id}.tar.gz...")
    with tarfile.open(bundle_path, "w:gz") as tf:
        _add_dir_to_tar(tf, src_dir)
    print(f"  -> Built {bundle_path} ({os.path.getsize(bundle_path):,} bytes)")

    print(f"[2/3] Configuring HomeDroid deploy '{dep_id}' (:{port})...")
    _, existing = hd_api(cfg, "GET", "/api/deploys")
    ids = {d.get("id") for d in existing} if isinstance(existing, list) else set()
    settings = {
        "name": name,
        "port": port,
        "runtime": runtime,
        "build": build_cmd,
        "start": start_cmd,
        "env": env or {},
    }
    if dep_id not in ids:
        c, r = hd_api(cfg, "POST", "/api/deploys", {"id": dep_id, **settings, "autoDeploy": False, "source": "upload"})
        print("  -> create:", c, r)
    else:
        c, r = hd_api(cfg, "POST", f"/api/deploys/{dep_id}/settings", settings)
        print("  -> settings:", c, r)

    print(f"[3/3] Uploading bundle & verifying :{port}{health_path}...")
    with open(bundle_path, "rb") as f:
        c, r = hd_api(cfg, "POST", f"/api/deploys/{dep_id}/upload?wait=1", f.read(), content_type="application/gzip", timeout=300)
    assert c == 200, f"Upload failed ({c}): {r}"

    host = cfg["HOMEDROID_HOST"]
    for _ in range(25):
        try:
            with urllib.request.urlopen(f"http://{host}:{port}{health_path}", timeout=5) as resp:
                print(f"  -> :{port}{health_path}:", resp.read().decode("utf-8", errors="replace")[:500])
                return
        except Exception:
            time.sleep(2)
    raise RuntimeError(f"Timed out waiting for :{port}{health_path}")
