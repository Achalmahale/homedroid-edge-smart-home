#!/usr/bin/env python3
"""Deploys services/solar-sungrow (:8126) after verifying local artifacts (`gosungrow`, `index_bg.wasm`, `bridge_priv.pem`)."""
import os
from common import REPO_ROOT, deploy_service, load_dotenv, require_cfg

if __name__ == "__main__":
    cfg = load_dotenv()
    require_cfg(cfg, ["HA_TOKEN"])
    src = os.path.join(REPO_ROOT, "services", "solar-sungrow")
    needed = ["gosungrow", "index_bg.wasm", "bridge_priv.pem", "bridge_pub.txt"]
    missing = [f for f in needed if not os.path.isfile(os.path.join(src, f))]
    if missing:
        raise FileNotFoundError(
            f"Missing runtime file(s) in services/solar-sungrow: {', '.join(missing)}. "
            "See services/solar-sungrow/README.md for local generation/download instructions."
        )
    deploy_service(
        dep_id="solar-sungrow",
        name="Solar GoSungrow",
        port=8126,
        runtime="python",
        src_rel="services/solar-sungrow",
        start_cmd="exec python3 -u /srv/solar-sungrow/solar_scheduler.py",
        env={
            "HA_BASE": cfg.get("HA_URL", "http://127.0.0.1:8123"),
            "HA_TOKEN": cfg["HA_TOKEN"],
            "HA_NOTIFY_SERVICE": cfg.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone"),
            "HOME_TITLE": cfg.get("HOME_TITLE", "My Smart Home"),
        },
        health_path="/status",
    )
