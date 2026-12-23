"""Answers for a photo whose plant is already known (the user picked it, or Pl@ntNet named it).

Most wrong answers on real field photos named the wrong *plant*. Once the plant is known, only that plant's
diseases are compared, which removes that whole kind of mistake.

``models/field_head.npz`` holds small extra layers that re-read the disease model's 1280 features. They are trained by
``tools/train_field_head.py`` on openly licensed real field photos plus lab photos; the disease model is unchanged.

* A disease layer each for tomato, potato and bell pepper. (For chilli and rice it did not help on unseen sources.)
* One healthy layer for all five plants, so that a healthy leaf is rarely called diseased.

First answer right on 3,767 independent field photos, plant known, each source judged by layers that never saw it:
43.2% with the model alone, 54.5% with the layers; healthy leaves 58% -> 84%. See README.md for each plant.
"""

import hashlib
import threading

import numpy as np

import classifier

FIELD_HEAD_FILE = classifier.MODELS_DIR / "field_head.npz"
# Share of the field layer in the final answer; the disease model has the rest.
FIELD_WEIGHT = 0.7
# The plants a user can pick, as the crop part of the treatments.json labels.
CROPS = ("Chilli", "Pepper,_bell", "Potato", "Rice", "Tomato")
# Plants the field layer helps on independent field photos. Chilli and rice use the disease model alone.
FIELD_CROPS = ("Pepper,_bell", "Potato", "Tomato")

# The healthy layer, per plant: its share next to the scores above, and how many times likelier than disease a healthy
# leaf is taken to be. Set so healthy leaves are rarely called diseased (see backend/README.md for what that costs).
HEALTHY_MIX = {"Potato": (0.5, 3.0)}
HEALTHY_MIX_OTHERS = (0.3, 2.0)

_lock = threading.Lock()
_heads = None


def model_id():
    """Fingerprint of the disease model file: the field layer only fits the model it was trained on."""
    return hashlib.sha256(classifier.DISEASE_MODEL_FILE.read_bytes()).hexdigest()


def _load():
    """{crop: (weights, bias, labels)}, plus {"healthy": (weights, bias)}; empty when the file is missing or belongs to
    another disease model (then the disease model answers alone)."""
    global _heads
    if _heads is None:
        with _lock:
            if _heads is None:
                heads = {}
                if FIELD_HEAD_FILE.exists():
                    with np.load(FIELD_HEAD_FILE) as data:
                        fits = str(data["model_id"]) == model_id()
                        if fits and "healthy|w" in data:
                            heads["healthy"] = (data["healthy|w"], float(data["healthy|b"]))
                        for crop in FIELD_CROPS:
                            if fits and f"{crop}|w" in data:
                                heads[crop] = (data[f"{crop}|w"], data[f"{crop}|b"], [str(x) for x in data[f"{crop}|labels"]])
                _heads = heads
    return _heads


def _softmax(x):
    e = np.exp(x - x.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)


def _weigh_healthy(scores, features, labels, crops):
    """Asks the healthy layer "healthy or not?" and moves the scores towards its answer; the order of the diseases stays."""
    layer = _load().get("healthy")
    healthy = np.array([label.endswith("___healthy") for label in labels])
    if layer is None or features is None or not 0 < scores[healthy].sum() < scores.sum():
        return scores
    share, odds = HEALTHY_MIX.get(crops[0], HEALTHY_MIX_OTHERS) if len(crops) == 1 else HEALTHY_MIX_OTHERS
    total = scores.sum()
    said = 1.0 / (1.0 + np.exp(-float(features.mean(axis=0) @ layer[0] + layer[1])))
    p = (1.0 - share) * scores[healthy].sum() / total + share * said
    p = odds * p / (odds * p + 1.0 - p)
    return total * np.where(healthy, p * scores / scores[healthy].sum(), (1.0 - p) * scores / scores[~healthy].sum())


def rank(probs, features, labels, crops):
    """Best guesses among ``crops``: a list of ``(label, confidence)``, most likely first.

    ``probs`` and ``features`` are the disease model's outputs, one row per view of the photo; ``labels`` are the
    treatments.json labels in the model's output order.
    """
    crop_of = [label.split("___", 1)[0] for label in labels]
    keep = np.array([c in crops for c in crop_of])
    mean = np.asarray(probs, dtype=np.float64).mean(axis=0)
    mass = float(mean[keep].sum())
    scores = np.where(keep, mean, 0.0) / max(mass, 1e-9)

    head = _load().get(crops[0]) if len(crops) == 1 else None
    f = None
    if features is not None:
        f = np.asarray(features, dtype=np.float64)
        f = f / (np.linalg.norm(f, axis=1, keepdims=True) + 1e-12)
    if head is not None and f is not None:
        weights, bias, head_labels = head
        field = _softmax(f @ weights.T + bias).mean(axis=0)
        scores = scores * (1.0 - FIELD_WEIGHT)
        for label, p in zip(head_labels, field):
            scores[labels.index(label)] += FIELD_WEIGHT * float(p)
    else:
        # No field layer: be less sure when the model itself saw another plant (it was right far less often then).
        scores = scores * np.sqrt(mass)

    scores = _weigh_healthy(scores, f, labels, crops)
    order = [i for i in np.argsort(scores)[::-1] if keep[i]]
    return [(labels[i], round(float(min(max(scores[i], 0.0), 1.0)), 4)) for i in order]
