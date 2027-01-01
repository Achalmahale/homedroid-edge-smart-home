# Front Gate CCTV Vision & AI Service

Runs lightweight ONNXRuntime (`yolov8n.onnx`) + OpenCV + `ffmpeg` inside the Alpine Linux environment on port `8133`.

## Features
- **RTSP-to-MJPEG & Snapshot Proxy**: Low-latency live view (`/stream.mjpg`, `/snapshot.jpg`) with optional bounding-box overlay (`?overlay=1`).
- **Passing Humans & Animals Tracker**: Running EMA background subtraction + YOLOv8n (`onnxruntime`) filters static fence/gate artifacts while counting people and animals.
- **Animal Auto-Capture**: Immediately stamps and stores a bounding-box photo (`animal_YYYYMMDD_HHMMSS_<label>.jpg`) whenever any animal is confirmed.
- **Loitering Re-ID & Screenshots**: Tracks torso HSV histograms to detect persistent dwell times (`>=45s` configurable), saving snapshots and sending mobile notifications without Alexa spam.
- **Visual Rain Streak Detector**: Filters thin vertical rain streaks across static-gradient-masked grid zones while ignoring flickering tree shadows, announcing on Alexa via VoiceMonkey (`rest_command`).

## Setup
1. Place `yolov8n.onnx` inside `services/cctv-vision/models/yolov8n.onnx` (ignored by git):
   ```sh
   mkdir -p models
   # Export via ultralytics (`yolo export model=yolov8n.pt format=onnx imgsz=640`)
   # or download a standard YOLOv8n ONNX build into models/yolov8n.onnx
   ```
2. Configure `CCTV_RTSP_SUB`, `CCTV_RTSP_MAIN`, `HA_TOKEN`, and `HA_NOTIFY_SERVICE` in `.env`.
3. Run `python deploy/deploy_cctv.py`.
