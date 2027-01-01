#!/usr/bin/env python3
"""Deploys services/fc27-packetloss (:8125) using `.env` configuration."""
from common import deploy_service, load_dotenv, require_cfg

if __name__ == "__main__":
    cfg = load_dotenv()
    require_cfg(cfg, ["HA_TOKEN"])
    deploy_service(
        dep_id="fc27-packetloss",
        name="FC27 PacketLoss",
        port=8125,
        runtime="python",
        src_rel="services/fc27-packetloss",
        start_cmd="exec python3 -u /srv/fc27-packetloss/fc27_packet_loss_daemon.py",
        env={
            "HA_URL": cfg.get("HA_URL", "http://127.0.0.1:8123"),
            "HA_TOKEN": cfg["HA_TOKEN"],
            "HA_NOTIFY_SERVICE": cfg.get("HA_NOTIFY_SERVICE", "mobile_app_your_phone"),
            "PS5_MAC": cfg.get("PS5_MAC", "AA-BB-CC-DD-EE-FF"),
        },
    )
