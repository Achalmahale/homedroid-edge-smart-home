#!/usr/bin/env python3
"""Deploys services/solar-bescom (:8129) using `.env` configuration."""
from common import deploy_service, load_dotenv, require_cfg

if __name__ == "__main__":
    cfg = load_dotenv()
    require_cfg(cfg, ["HA_TOKEN"])
    deploy_service(
        dep_id="solar-bescom",
        name="Solar BESCOM",
        port=8129,
        runtime="python",
        src_rel="services/solar-bescom",
        build_cmd=(
            "apk info -e poppler-utils font-liberation font-dejavu tesseract-ocr tesseract-ocr-data-eng "
            "py3-pillow py3-openpyxl mosquitto-clients >/dev/null || "
            "apk add --no-cache poppler-utils font-liberation font-dejavu tesseract-ocr tesseract-ocr-data-eng "
            "py3-pillow py3-openpyxl mosquitto-clients"
        ),
        start_cmd="exec /usr/bin/python3 -u /srv/solar-bescom/bescom_service.py",
        env={
            "HA_BASE": cfg.get("HA_URL", "http://127.0.0.1:8123"),
            "HA_TOKEN": cfg["HA_TOKEN"],
            "HA_NOTIFY_SERVICE": cfg.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone"),
        },
        health_path="/healthz",
    )
