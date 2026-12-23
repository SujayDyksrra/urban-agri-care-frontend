"""What to change in the next photo, when the app asks for a retake instead of guessing.

:func:`retake_tips` looks at the photo (brightness, sharpness, how much of it is leaf) and at why the model
would not answer, and returns short tip codes, most useful first. The app words them in English or Bahasa
Melayu; :data:`TIP_TEXT` is the English wording for older app builds and for the API docs.
"""

import io

import numpy as np
from PIL import Image, ImageFilter, ImageOps

import severity

TIP_TEXT = {
    "too_dark": "The photo is too dark. Move into daylight or turn on a light (no flash).",
    "too_bright": "The photo is too bright or washed out. Step out of direct sun or shade the leaf.",
    "blurry": "The photo is blurry. Hold the phone still and tap the leaf to focus.",
    "leaf_too_small": "The leaf is too small in the photo. Move closer so one leaf fills most of the frame.",
    "one_leaf_plain_background": "Photograph one leaf on a plain background (a sheet of paper or your hand) so nothing else confuses the AI.",
    "show_whole_leaf": "Show the whole leaf, with its edge and tip, so the plant type is clear.",
    "closest_spots": "Photograph the side of the leaf with the clearest spots, close up.",
}


# Fine detail in the sharpest parts of the photo. Sharp field photos measure 3 or more; with a 6-pixel blur about 90% fall below.
BLUR_BELOW = 1.5
# Share of the photo that is leaf.
SMALL_LEAF_BELOW = 0.1


def sharpness(image_bytes):
    """Fine detail in the six sharpest of 36 tiles, so a softly blurred background does not count against a sharp leaf."""
    with Image.open(io.BytesIO(image_bytes)) as image:
        grey = ImageOps.exif_transpose(image).convert("L")
    grey.thumbnail((512, 512))
    a = np.asarray(grey, dtype=np.float32)
    detail = np.abs(a - np.asarray(grey.filter(ImageFilter.GaussianBlur(1.2)), dtype=np.float32))
    h, w = max(1, a.shape[0] // 6), max(1, a.shape[1] // 6)
    tiles = sorted(float(detail[y:y + h, x:x + w].mean())
                   for y in range(0, a.shape[0] - h + 1, h) for x in range(0, a.shape[1] - w + 1, w))
    return float(np.mean(tiles[-6:]))


def photo_problem(image_bytes):
    """The one fault worth another camera photo (a FIXABLE code), or None when the photo is good enough."""
    return next((tip for tip in photo_tips(image_bytes) if tip in FIXABLE), None)


def photo_tips(image_bytes):
    """Tips about the photo itself: too dark, too bright, blurry or the leaf too small."""
    tips = []
    try:
        with Image.open(io.BytesIO(image_bytes)) as image:
            photo = ImageOps.exif_transpose(image).convert("L")
        photo.thumbnail((256, 256))
        grey = np.asarray(photo, dtype=np.float32)
        masks = severity.leaf_masks(image_bytes)
        # Judge the light on the leaf itself when one is found: a leaf on white paper or black cloth is a good photo.
        light = float(grey.mean())
        burnt = float((grey > 250).mean())
        if masks is not None:
            leaf = masks["value"][masks["leaf"]]
            light, burnt = float(leaf.mean()) * 215, float((leaf > 0.995).mean())
        if light < 60:
            tips.append("too_dark")
        elif light > 208 or burnt > 0.25:
            tips.append("too_bright")
        if sharpness(image_bytes) < BLUR_BELOW:
            tips.append("blurry")
        if masks is None or float(masks["leaf"].mean()) < SMALL_LEAF_BELOW:
            tips.append("leaf_too_small")
    except Exception:  # Tips are a help only; never fail the answer.
        return []
    return tips


# Faults that are worth another camera photo, because a person can fix them. Anything else gets an answer.
FIXABLE = ("too_dark", "too_bright", "blurry", "leaf_too_small")
PROBLEM_TEXT = {
    "too_dark": "This photo is too dark to read the leaf.",
    "too_bright": "This photo is too bright to read the leaf.",
    "blurry": "This photo is blurry.",
    "leaf_too_small": "The leaf is too small in this photo.",
}


def retake_tips(image_bytes, reason="low_confidence"):
    """Tip codes for a retake, most useful first (at most 3)."""
    tips = photo_tips(image_bytes)
    if reason in ("crop_disagrees", "plant_mismatch"):
        tips.append("show_whole_leaf")
    tips += ["one_leaf_plain_background", "closest_spots"]
    seen = []
    for tip in tips:
        if tip not in seen:
            seen.append(tip)
    return seen[:3]
