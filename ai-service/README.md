---
title: SeenaScan AI
sdk: docker
app_port: 7860
pinned: false
---

# SeenaScan AI service

FastAPI service that analyses a chest X-ray: image quality checks, 18 findings (torchxrayvision DenseNet-121), a TB score from a trained linear head, and a Grad-CAM heatmap.

Endpoints: `GET /health`, `GET /metrics`, `POST /analyze` (multipart `file`, header `X-Service-Key`).

Set the `SERVICE_KEY` secret to the same value as the API's `AI_SERVICE_KEY`.
