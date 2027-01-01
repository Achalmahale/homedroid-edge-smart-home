#!/usr/bin/env python3
"""Deploys services/cctv-vision (:8133) using `.env` configuration."""
from common import deploy_service, load_dotenv, require_cfg

if __name__ == "__main__":
    cfg = load_dotenv()
    require_cfg(cfg, ["HA_TOKEN", "CCTV_RTSP_SUB"])
    deploy_service(
        dep_id="cctv-vision",
        name="CCTV Vision",
        port=8133,
        runtime="python",
        src_rel="services/cctv-vision",
        build_cmd=(
            "apk info -e ffmpeg py3-opencv py3-onnxruntime py3-numpy mosquitto-clients >/dev/null || "
            "apk add --no-cache ffmpeg py3-opencv py3-onnxruntime py3-numpy mosquitto-clients"
        ),
        start_cmd="exec /usr/bin/python3 -u /srv/cctv-vision/cctv_vision_service.py",
        env={
            "HA_URL": cfg.get("HA_URL", "http://127.0.0.1:8123"),
            "HA_TOKEN": cfg["HA_TOKEN"],
            "HA_NOTIFY_SERVICE": cfg.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone"),
            "CCTV_RTSP_SUB": cfg["CCTV_RTSP_SUB"],
            "CCTV_RTSP_MAIN": cfg.get("CCTV_RTSP_MAIN", cfg["CCTV_RTSP_SUB"]),
            "ORT_LOGGING_LEVEL": "3",
        },
    )
