"""Image quality and plausibility checks run before inference."""
import io

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError


def load_image(data: bytes):
    """Return (rgb PIL image, error message or None)."""
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img)
        img.load()
    except (UnidentifiedImageError, OSError, ValueError):
        return None, "The file could not be read as an image. Upload a JPG, PNG or WEBP file."
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    return img, None


def check_quality(img: Image.Image) -> dict:
    reasons, warnings = [], []
    w, h = img.size
    if min(w, h) < 224:
        reasons.append(f"The image is too small ({w}x{h} px). The shortest side must be at least 224 px.")

    gray = np.asarray(img.convert("L"), dtype=np.float32)
    mean, std = float(gray.mean()), float(gray.std())
    if std < 8:
        reasons.append("The image is almost a single flat colour, so there is nothing to read.")
    if mean < 20:
        reasons.append("The image is far too dark. Retake it in better light.")
    elif mean > 235:
        reasons.append("The image is far too bright or washed out. Avoid glare and retake it.")
    elif std < 25:
        warnings.append("The image has low contrast, which can reduce accuracy.")

    rgb = img.convert("RGB")
    hsv = np.asarray(rgb.convert("HSV"), dtype=np.float32) / 255.0
    saturation = float(hsv[..., 1].mean())
    if saturation > 0.25:
        warnings.append(
            "This looks like a colour photo. Photograph the film flat, in good light, filling the frame."
        )
    if saturation > 0.45:
        reasons.append("This does not look like a chest X-ray. It has strong colours, while X-rays are greyscale.")

    return {
        "ok": len(reasons) == 0,
        "warnings": warnings,
        "reasons": reasons,
        "stats": {"mean": round(mean, 1), "std": round(std, 1), "saturation": round(saturation, 3)},
    }
