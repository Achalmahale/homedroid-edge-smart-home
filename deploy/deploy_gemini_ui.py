#!/usr/bin/env python3
"""Uploads ha-frontend/gemini-home/panel.js + theme over SSH and validates JS syntax inside Alpine."""
import base64
import hashlib
import os
import subprocess
from common import REPO_ROOT, load_dotenv, require_cfg


def main():
    cfg = load_dotenv()
    require_cfg(cfg, ["HOMEDROID_HOST"])
    host = cfg["HOMEDROID_HOST"]
    ssh_user = cfg.get("HOMEDROID_SSH_USER", "u0_a300")
    ssh_port = cfg.get("HOMEDROID_SSH_PORT", "8022")
    ha_root = cfg.get("HOMEDROID_HA_ROOT", "/data/user/0/dev.homedroid/files/alpine/var/lib/homeassistant")

    panel_local = os.path.join(REPO_ROOT, "ha-frontend", "gemini-home", "panel.js")
    theme_local = os.path.join(REPO_ROOT, "ha-config", "themes", "gemini_minimal.yaml")

    for src, dest_rel in [(panel_local, "www/gemini-home/panel.js"), (theme_local, "themes/gemini_minimal.yaml")]:
        raw = open(src, "rb").read()
        md5 = hashlib.md5(raw).hexdigest()
        b64 = base64.b64encode(raw).decode("ascii")
        target = f"{ha_root}/{dest_rel}"
        remote_cmd = f"mkdir -p $(dirname {target}) && base64 -d > {target}.tmp && mv {target}.tmp {target} && md5sum {target}"
        res = subprocess.run(
            ["ssh", "-o", "BatchMode=yes", "-p", ssh_port, f"{ssh_user}@{host}", remote_cmd],
            input=b64.encode("ascii"),
            capture_output=True,
        )
        if res.returncode != 0:
            raise RuntimeError(res.stderr.decode("utf-8", errors="replace"))
        out = res.stdout.decode("utf-8", errors="replace").strip()
        assert md5 in out, f"MD5 mismatch for {dest_rel}: expected {md5}, got {out}"
        print(f"Uploaded {dest_rel} ({len(raw):,} bytes, md5={md5})")

    print("Running Alpine node --check on panel.js...")
    check_cmd = (
        'ALPINE_CMD=$(sed -n "s/^alias alpine=//p" /data/user/0/dev.homedroid/files/etc/mkshrc | sed "s/^\'//; s/\'$//") && '
        'eval "$ALPINE_CMD -c \'node --check /var/lib/homeassistant/www/gemini-home/panel.js && echo NODE_CHECK_OK\'"'
    )
    res = subprocess.run(["ssh", "-o", "BatchMode=yes", "-p", ssh_port, f"{ssh_user}@{host}", check_cmd], capture_output=True)
    print(res.stdout.decode("utf-8", errors="replace"))
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace"))


if __name__ == "__main__":
    main()
