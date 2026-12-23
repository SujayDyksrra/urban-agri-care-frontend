"""Train models/field_head.npz: the extra layers used when the plant is known (field_head.py).

    pip install scikit-learn
    python tools/train_field_head.py PLANTDOC_DIR PLANTVILLAGE_COLOR_DIR FIELD_VIEWS.npz \\
        --lab CLEAN_VAL.npz PHONE_STYLE_VAL.npz --test CLEAN_TEST.npz PHONE_STYLE_TEST.npz

PLANTDOC_DIR is a clone of https://github.com/pratikkayal/PlantDoc-Dataset (CC BY 4.0). PLANTVILLAGE_COLOR_DIR is
raw/color of https://github.com/spMohanty/PlantVillage-Dataset; 40 photos per class are used, so clean photos keep
working.

CLEAN_VAL.npz and PHONE_STYLE_VAL.npz hold this model's outputs for its own validation photos (feats, classes; the test files
also probs, names). They keep the layers right on clean photos and teach the "is this a field photo?" layer the difference.

FIELD_VIEWS.npz holds this model's outputs for more field photos: probs [n, 3, classes], features [n, 3, 1280],
model_labels, source, class_order, model_sha256. The disease layers train on EXTRA_SOURCES and the
healthy layer on HEALTHY_SOURCES (all CC BY 4.0 or CC0). EXTRA_SOURCES add the healthy potato leaves
PlantDoc lacks; without them the layer calls healthy potato leaves diseased.
Every other source in it is only for testing, PlantWild included (its licence does not allow training on it here).

It prints how often the first answer is right on those photos, judging each source with a layer that never saw it, then
trains and writes the file. Run it again after swapping in a new disease model: the features change with it.
"""

import argparse
import hashlib
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import classifier  # noqa: E402
import field_head  # noqa: E402

PLANTDOC = {
    "Bell_pepper leaf": "Pepper,_bell___healthy", "Bell_pepper leaf spot": "Pepper,_bell___Bacterial_spot",
    "Potato leaf early blight": "Potato___Early_blight", "Potato leaf late blight": "Potato___Late_blight",
    "Tomato Early blight leaf": "Tomato___Early_blight", "Tomato Septoria leaf spot": "Tomato___Septoria_leaf_spot",
    "Tomato leaf": "Tomato___healthy", "Tomato leaf bacterial spot": "Tomato___Bacterial_spot",
    "Tomato leaf late blight": "Tomato___Late_blight", "Tomato leaf mosaic virus": "Tomato___Tomato_mosaic_virus",
    "Tomato leaf yellow virus": "Tomato___Tomato_Yellow_Leaf_Curl_Virus", "Tomato mold leaf": "Tomato___Leaf_Mold",
    "Tomato two spotted spider mites leaf": "Tomato___Spider_mites Two-spotted_spider_mite",
}
# Irish Potato Imagery Dataset, Mbeya, Tanzania (zenodo.org/records/8286529) and Sanchez-Sanchez et al., Peru
# (data.mendeley.com/datasets/kh8xjh2zyh).
EXTRA_SOURCES = ("zen_potato_tz", "hf_potato_peru")
# The healthy layer learns from these too (CC BY 4.0 or CC0). Sources with another licence are only for testing.
HEALTHY_SOURCES = EXTRA_SOURCES + ("hf_chilli_chilcv", "hf_chilli_cold", "zen_chilli_cercospora", "zen_chilli_hawassa", "hf_rice_bd",
                                   "zen_paddy", "hf_tomato_abudhabi", "hf_tomato_spidermite", "hf_tomato_westjava")
PHOTO = {".jpg", ".jpeg", ".png"}
SCALE = 10.0  # features have length 1; scaled up so the regularisation is not too strong


def collect(plantdoc, plantvillage):
    items = []
    for split in ("train", "test"):
        for name, label in PLANTDOC.items():
            folder = plantdoc / split / name
            items += [(p, label, True) for p in sorted(folder.glob("*")) if p.suffix.lower() in PHOTO]
    rng = random.Random(1)
    for folder in sorted(plantvillage.iterdir()):
        if folder.name.split("___")[0] in ("Tomato", "Potato", "Pepper,_bell"):
            photos = sorted(p for p in folder.glob("*") if p.suffix.lower() in PHOTO)
            items += [(p, folder.name, False) for p in rng.sample(photos, min(40, len(photos)))]
    return items


def fit(features, labels, field):
    from sklearn.linear_model import LogisticRegression

    views = features.shape[1]
    model = LogisticRegression(C=0.1, max_iter=300, class_weight="balanced")
    model.fit(features.reshape(-1, features.shape[-1]) * SCALE, np.repeat(labels, views),
              sample_weight=np.repeat(np.where(field, 1.0, 0.5), views))
    w, b = model.coef_ * SCALE, model.intercept_
    if len(model.classes_) == 2:  # Two classes: one row in scikit-learn; written out as two for the softmax.
        w, b = np.vstack([-w / 2, w / 2]), np.concatenate([-b / 2, b / 2])
    return w.astype(np.float32), b.astype(np.float32), list(model.classes_)


def fit_healthy(base, views, use):
    """One "healthy or not?" layer for all five plants, on the average of a photo's views."""
    from sklearn.linear_model import LogisticRegression

    features = np.concatenate([base["features"], views["features"][use]]).mean(axis=1)
    healthy = [str(label).endswith("___healthy") for label in np.concatenate([base["labels"], views["labels"][use]])]
    model = LogisticRegression(C=0.1, max_iter=300, class_weight="balanced")
    model.fit(features * SCALE, healthy, sample_weight=np.concatenate([np.where(base["field"], 1.0, 0.5), np.ones(use.sum())]))
    return (model.coef_[0] * SCALE).astype(np.float32), float(model.intercept_[0])


def fit_field(base, views, use):
    """Is this a real field photo, or a clean or lab-style one?"""
    from sklearn.linear_model import LogisticRegression

    features = np.concatenate([base["features"], views["features"][use]]).mean(axis=1)
    is_field = np.concatenate([base["field"], np.ones(use.sum(), bool)])
    model = LogisticRegression(C=0.1, max_iter=300, class_weight="balanced").fit(features * SCALE, is_field)
    return (model.coef_[0] * SCALE).astype(np.float32), float(model.intercept_[0])


def load_lab(paths, most=4000):
    """Clean and phone-style validation photos (feats, classes), which the disease model did not train on: at most ``most``."""
    feats, labels = [], []
    for path in paths:
        data = np.load(path, allow_pickle=False)
        f = data["feats"].astype(np.float32)
        feats.append(f / np.linalg.norm(f, axis=2, keepdims=True))
        labels += [classifier.MODEL_TO_TREATMENT_LABEL[str(n)] for n in data["classes"]]
    pick = np.random.default_rng(0).permutation(len(labels))[:most]
    return np.concatenate(feats)[pick], np.array(labels)[pick]


def load_views(path, names):
    """The model's outputs for field photos, with classes in this app's order and labels in this app's names."""
    data = np.load(path, allow_pickle=False)
    order = [str(n) for n in data["class_order"]]
    ours = [classifier.MODEL_TO_TREATMENT_LABEL[n] for n in order]
    if str(data["model_sha256"]) != hashlib.sha256(classifier.DISEASE_MODEL_FILE.read_bytes()).hexdigest():
        raise SystemExit("FIELD_VIEWS.npz was made with another disease model. Make it again with this one.")
    feats = data["features"].astype(np.float32)
    labels = np.array([classifier.MODEL_TO_TREATMENT_LABEL[str(n)] for n in data["model_labels"]])
    return {
        "probs": data["probs"][:, :, [ours.index(n) for n in names]],
        "features": feats / np.linalg.norm(feats, axis=2, keepdims=True),
        "labels": labels,
        "crops": crop_of(labels),
        "field": np.ones(len(labels), bool),
        "source": data["source"].astype(str),
    }


def crop_of(labels):
    return np.array([label.split("___")[0] for label in labels])


def fit_crop(crop, base, views, use):
    """The disease layer of one plant: PlantDoc and PlantVillage photos, plus the photos of ``views`` marked in ``use``."""
    mine, extra = base["crops"] == crop, use & (views["crops"] == crop) & np.isin(views["source"], EXTRA_SOURCES)
    return fit(*(np.concatenate([base[k][mine], views[k][extra]]) for k in ("features", "labels", "field")))


def report(name, answers, truth, mine):
    """Prints how often the first answer is right, and what the app says outright: healthy, a disease, or "To confirm"."""
    label, sure = np.array([a[0] for a in answers]), np.array([a[1] for a in answers]) >= 0.6
    right = label == truth
    healthy, well = (np.array([x.endswith("___healthy") for x in y]) for y in (label, truth))
    print(f"  {name}: right {right[mine].mean():.1%}, healthy {right[mine & well].mean():.1%}, disease {right[mine & ~well].mean():.1%} | "
          f"healthy leaf stated healthy {(healthy & sure)[mine & well].mean():.1%}, to confirm {(~sure)[mine & well].mean():.1%}, "
          f"diseased {(~healthy & sure)[mine & well].mean():.1%} | sick leaf stated healthy {(healthy & sure)[mine & ~well].mean():.1%}, "
          f"to confirm {(~sure)[mine & ~well].mean():.1%} | stated answers right {right[mine & sure].mean():.1%}")


def test_lab(path, heads, names):
    """The same report for a labelled set of clean or phone-style photos that nothing here was trained on."""
    data = np.load(path, allow_pickle=False)
    ours = [classifier.MODEL_TO_TREATMENT_LABEL[str(n)] for n in data["names"]]
    truth = np.array([classifier.MODEL_TO_TREATMENT_LABEL[str(n)] for n in data["classes"]])
    probs = data["probs"][:, :, [ours.index(n) for n in names]]
    print(Path(path).name, len(truth), "photos")
    for name, used in (("model alone", {}), ("with layers", heads)):
        field_head._heads = used
        report(name, [field_head.rank(p, f, names, [c])[0] for p, f, c in zip(probs, data["feats"], crop_of(truth))],
               truth, np.ones(len(truth), bool))


def test_heads(views, base, names):
    """First answers right on every field photo, plant known. Photos from a source are judged by layers trained without it."""
    plain, mixed = [np.empty(len(views["labels"]), dtype=object) for _ in range(2)]
    for source in np.unique(views["source"]):
        here = views["source"] == source
        heads = {"healthy": fit_healthy(base, views, ~here & np.isin(views["source"], HEALTHY_SOURCES)),
                 "field": fit_field(base, views, ~here & np.isin(views["source"], HEALTHY_SOURCES))}
        for crop in np.intersect1d(field_head.FIELD_CROPS, views["crops"][here]):
            heads[crop] = fit_crop(crop, base, views, ~here)
        for used, answers in (({}, plain), (heads, mixed)):
            field_head._heads = used
            for i in np.nonzero(here)[0]:
                answers[i] = field_head.rank(views["probs"][i], views["features"][i], names, [views["crops"][i]])[0]
    truth = views["labels"]
    for crop in (*field_head.CROPS, "All"):
        mine = np.ones(len(truth), bool) if crop == "All" else views["crops"] == crop
        print(crop, mine.sum(), "photos")
        for name, answers in (("model alone", plain), ("with layers", mixed)):
            report(name, answers, truth, mine)
    return plain, mixed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("plantdoc", type=Path)
    ap.add_argument("plantvillage", type=Path)
    ap.add_argument("views", type=Path)
    ap.add_argument("--lab", type=Path, nargs="+", required=True, help="clean and phone-style validation photos (.npz)")
    ap.add_argument("--test", type=Path, nargs="*", default=[], help="clean and phone-style test photos (.npz)")
    args = ap.parse_args()

    names = [classifier.MODEL_TO_TREATMENT_LABEL[n] for n in classifier._load_models()["disease_names"]]
    views = load_views(args.views, names)
    feats, labels, field = [], [], []
    for path, label, is_field in collect(args.plantdoc, args.plantvillage):
        with Image.open(path) as image:
            image = ImageOps.exif_transpose(image).convert("RGB")
        f = classifier.run_views(image)[1]
        feats.append(f / np.linalg.norm(f, axis=1, keepdims=True))
        labels.append(label)
        field.append(is_field)
    lab_feats, lab_labels = load_lab(args.lab)
    labels = np.concatenate([labels, lab_labels])
    base = {"features": np.concatenate([feats, lab_feats]), "labels": labels, "crops": crop_of(labels),
            "field": np.concatenate([field, np.zeros(len(lab_labels), bool)])}
    test_heads(views, base, names)

    everything = np.ones(len(views["labels"]), bool)
    out = {"model_id": np.array(field_head.model_id())}
    out["healthy|w"], out["healthy|b"] = fit_healthy(base, views, np.isin(views["source"], HEALTHY_SOURCES))
    out["field|w"], out["field|b"] = fit_field(base, views, np.isin(views["source"], HEALTHY_SOURCES))
    for crop in field_head.FIELD_CROPS:
        out[f"{crop}|w"], out[f"{crop}|b"], out[f"{crop}|labels"] = fit_crop(crop, base, views, everything)
    heads = {crop: (out[f"{crop}|w"], out[f"{crop}|b"], out[f"{crop}|labels"]) for crop in field_head.FIELD_CROPS}
    for path in args.test:
        test_lab(path, heads | {name: (out[f"{name}|w"], out[f"{name}|b"]) for name in ("healthy", "field")}, names)
    np.savez_compressed(field_head.FIELD_HEAD_FILE, **out)
    print("wrote", field_head.FIELD_HEAD_FILE)


if __name__ == "__main__":
    main()
