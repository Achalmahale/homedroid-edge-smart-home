# Solar GoSungrow + WASM Protocol Bridge

Bridges upstream `GoSungrow` through a local Node.js WASM AES-CTR + RSA-2048 sidecar (`isolar_bridge.mjs` on `:18130`) supervised by `solar_scheduler.py` (`:8126`).

## Why These Binary Artifacts Are Not Committed
- `bridge_priv.pem` / `bridge_pub.txt`: Locally generated RSA-2048 keypair used solely to re-encrypt IPC payloads between the GoSungrow binary and `127.0.0.1:18130`.
- `gosungrow`: Compiled ARM64 `GoSungrow` binary.
- `index_bg.wasm`: WebAssembly bundle used for local AES-CTR payload framing.

## Generate Local Bridge Keypair
Run inside `services/solar-sungrow/` (both `*.pem` and `*.txt` keys are gitignored):

```sh
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out bridge_priv.pem
openssl rsa -pubout -in bridge_priv.pem -outform DER | openssl base64 -A > bridge_pub.txt
```
