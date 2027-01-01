# HomeDroid Edge Smart Home

A locally hosted, multi-service Smart Home platform running end-to-end on a **repurposed Android smartphone** (OnePlus Nord running HomeDroid + Alpine Linux + Home Assistant + Mosquitto MQTT + 8 edge microservices). Built to unify **rooftop solar PV**, **utility net-metering**, **AI CCTV computer vision**, **OBD2 car telematics**, **gaming packet-loss diagnostics**, **local Tuya devices**, **robot vacuum mapping**, and **voice/mobile alerting** completely on the local LAN.

---

## Architecture

```mermaid
flowchart LR
    Phone["Android Edge Server (OnePlus Nord · HomeDroid)"]
    OBD_APK["Android Bluetooth Bridge APK (:8131)"]
    Alpine["Alpine Linux Edge Container"]
    MQTT["Mosquitto MQTT Broker (:1883)"]
    HA["Home Assistant Core (:8123)"]
    UI["Custom Web Panel (panel.js · Tunet + Origami)"]

    Car["Car ELM327 OBD2 (Bluetooth SPP/GATT)"] -->|BT| OBD_APK
    OBD_APK -->|HTTP| Dzire["dzire-obd (:8132)"]
    CCTV["RTSP IP Camera"] -->|RTSP| Vision["cctv-vision (:8133 · YOLOv8n + Rain)"]
    Inverter["Sungrow PV Cloud / Bridge"] -->|AES-CTR/WASM| Solar["solar-sungrow (:8126 / :18130)"]
    Bills["BESCOM PDFs & Google Sheets"] --> Bescom["solar-bescom (:8129 · Tesseract OCR)"]
    Router["TP-Link Router + PS5"] --> FC27["fc27-packetloss (:8125)"]
    Phone --> Nord["nord-host (:8134 · CPU/GPU/Batt/Storage)"]
    Phone -->|ADB Loopback| Scrcpy["phone-scrcpy (:8128 · H.264 WS)"]

    Dzire --> MQTT
    Vision --> MQTT
    Solar --> MQTT
    Bescom --> MQTT
    FC27 --> MQTT
    Nord --> MQTT
    MQTT --> HA
    HA --> UI
    Scrcpy -. Owner Only .-> UI
```

---

## Integrated Subsystems

| Component | Port | Tech Stack | Purpose |
| :--- | :--- | :--- | :--- |
| **Custom HA Dashboard** (`ha-frontend/gemini-home/panel.js`) | `8123` | Vanilla Web Components, SVG charts, CSS variables | Adaptive Desktop (`Tunet`) & Mobile (`Origami`) dashboard with dark/light modes and live interactive controls |
| **CCTV Edge Vision** (`services/cctv-vision`) | `8133` | Python, `ffmpeg`, `onnxruntime` (YOLOv8n), OpenCV | Real-time RTSP proxy, human/animal passage counting, animal snapshot auto-capture, Re-ID loitering screenshots, & static-shadow-filtered rain detection + Alexa alerts |
| **OBD2 Telematics APK + Service** (`android/homedroid-obd`, `services/dzire-obd`) | `8131` / `8132` | Android Java (zero-Gradle BT SPP/GATT) + Python | Reads live ELM327 PIDs (`010C`, `010D`, `0105`, `0131`, battery voltage, DTCs) and logs trip & odometer distance on arrival home |
| **Solar Sungrow Protocol Bridge** (`services/solar-sungrow`) | `8126` / `18130` | Node.js WebAssembly + RSA-2048 + GoSungrow | Translates legacy GoSungrow IPC into iSolarCloud AES-CTR requests with clean CAPTCHA/auth backoff (never bypasses verification) |
| **BESCOM Tariff, OCR & Alexa Bridge** (`services/solar-bescom`) | `8129` | Python, `tesseract-ocr`, `poppler`, `openpyxl` | Parses monthly PDF/image utility bills, calculates net-metering slabs, syncs Excel/Google Sheets, and triggers daily Alexa summaries |
| **PS5 Latency & Packet Loss** (`services/fc27-packetloss`) | `8125` | Python UDP/ICMP + Router presence | Probes DNS/game-path loss & jitter only while the console is online on Wi-Fi, with instant phone alerts |
| **Android Host Metrics** (`services/nord-host`) | `8134` | Python + Linux `sysfs` (`kgsl`, `thermal_zone*`) | Publishes edge server battery, CPU load & thermals, Adreno GPU utilization & temp, RAM, and storage via MQTT Discovery |
| **Web Scrcpy Remote Console** (`services/phone-scrcpy`) | `8128` | Node.js, `@yume-chan/scrcpy`, WebSockets | Owner-authenticated browser phone mirroring & touch/key control |
| **Local Smart Home Config** (`ha-config`) | — | Home Assistant YAML, Jinja2 macros, Local Tuya | Self-consumption Jinja macros, custom Tuya Local profiles (4-gang switches, Orient AeroSlim BLDC fan, Coredy R400 vacuum), and VoiceMonkey Alexa automations |

---

## Security & Secret Hygiene

Every password, API token, Home Assistant JWT, VoiceMonkey payload, private RSA key, keystore, MAC address, and private LAN IP has been removed and replaced by environment variables or Home Assistant `!secret` references:

- **`.env.example`** -> Copy to `.env` for all deployment scripts & runtime env variables.
- **`ha-config/secrets.yaml.example`** -> Copy to `ha-config/secrets.yaml` on your Home Assistant host.
- **Automated Leak Audit** -> Run anytime before pushing to GitHub:
  ```sh
  python scripts/verify_no_secrets.py
  ```

---

## Quick Start

1. **Configure Environment & HA Secrets**
   ```sh
   cp .env.example .env
   cp ha-config/secrets.yaml.example ha-config/secrets.yaml
   # Edit both files with your local IPs, Home Assistant Long-Lived Token, RTSP URL, and device IDs
   ```

2. **Prepare Optional Model / Bridge Artifacts**
   - See [services/cctv-vision/README.md](services/cctv-vision/README.md) for placing `yolov8n.onnx`.
   - See [services/solar-sungrow/README.md](services/solar-sungrow/README.md) for generating your local RSA bridge keypair (`bridge_priv.pem`).
   - See [android/homedroid-obd/build.sh.example](android/homedroid-obd/build.sh.example) to compile & sign the Bluetooth OBD2 bridge APK.

3. **Verify Zero Leaked Secrets**
   ```sh
   python scripts/verify_no_secrets.py
   ```

4. **Deploy Services to Your Edge Host**
   ```sh
   python deploy/deploy_nord_host.py
   python deploy/deploy_cctv.py
   python deploy/deploy_dzire_obd.py
   python deploy/deploy_fc27.py
   python deploy/deploy_solar_bescom.py
   python deploy/deploy_scrcpy.py
   python deploy/deploy_gemini_ui.py
   ```
