#!/usr/bin/env python3
"""Deploys services/nord-host (:8134) using `.env` configuration."""
from common import deploy_service, load_dotenv, require_cfg

if __name__ == "__main__":
    cfg = load_dotenv()
    require_cfg(cfg, ["HOMEDROID_PASS"])
    deploy_service(
        dep_id="nord-host-metrics",
        name="Nord Host Metrics",
        port=8134,
        runtime="python",
        src_rel="services/nord-host",
        start_cmd="exec /usr/bin/python3 -u /srv/nord-host-metrics/nord_host_service.py",
        env={
            "HD_URL": f"http://127.0.0.1:{cfg.get('HOMEDROID_PORT', '8800')}",
            "HD_PASS": cfg["HOMEDROID_PASS"],
        },
    )
