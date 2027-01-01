#!/usr/bin/env python3
"""Deploys services/phone-scrcpy (:8128) using `.env` configuration."""
from common import deploy_service, load_dotenv, require_cfg

BUILD_CMD = (
    "apk info -e android-tools-adb esbuild npm >/dev/null || apk add --no-cache android-tools-adb esbuild npm; "
    "cd /srv/phone-scrcpy && "
    "if [ ! -d node_modules/@yume-chan/scrcpy ]; then npm install --no-audit --no-fund; fi && "
    "[ -f node_modules/@yume-chan/fetch-scrcpy-server/server.bin ] || npx @yume-chan/fetch-scrcpy-server 3.3.3 && "
    "esbuild src/client.js --bundle --format=esm --outfile=public/client.bundle.js && "
    "esbuild node_modules/@yume-chan/scrcpy-decoder-tinyh264/esm/worker.js --bundle --format=esm --outfile=public/worker.js"
)

if __name__ == "__main__":
    cfg = load_dotenv()
    require_cfg(cfg, ["HA_WS_URL"])
    deploy_service(
        dep_id="phone-scrcpy",
        name="Phone Scrcpy",
        port=8128,
        runtime="node",
        src_rel="services/phone-scrcpy",
        build_cmd=BUILD_CMD,
        start_cmd="exec node /srv/phone-scrcpy/server.mjs",
        env={
            "HA_WS_URL": cfg.get("HA_WS_URL", "ws://127.0.0.1:8123/api/websocket"),
            "ALLOWED_HA_USER_ID": cfg.get("HA_OWNER_USER_ID", ""),
            "HOME_TITLE": cfg.get("HOME_TITLE", "My Smart Home"),
        },
        health_path="/healthz",
    )
