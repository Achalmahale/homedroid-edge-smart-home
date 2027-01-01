#!/usr/bin/env python3
"""Deploys services/dzire-obd (:8132) using `.env` configuration."""
from common import deploy_service, load_dotenv

if __name__ == "__main__":
    cfg = load_dotenv()
    deploy_service(
        dep_id="dzire-obd2",
        name="Dzire OBD2",
        port=8132,
        runtime="python",
        src_rel="services/dzire-obd",
        start_cmd="exec python3 -u /srv/dzire-obd2/dzire_obd_service.py",
        env={
            "CAR_OBD_MAC": cfg.get("CAR_OBD_MAC", "00:00:00:00:00:00"),
            "OBD_ANCHOR_KM": cfg.get("OBD_ANCHOR_KM", "0"),
            "OBD_ANCHOR_ECU_KM": cfg.get("OBD_ANCHOR_ECU_KM", "0"),
        },
    )
