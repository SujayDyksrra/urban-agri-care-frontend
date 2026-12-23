# Urban Agri-Care Backend

## Leaf diagnosis models (`models/`)

| File | What it is |
|---|---|
| `disease_classifier.tflite` + `disease_class_names.json` | MobileNetV2, 26 leaf classes (chilli, pepper, potato, rice, tomato), v4. Two outputs: class probabilities and the feature vector used by the open-set check. |
| `crop_classifier.tflite` + `crop_names.json` | Which crop the leaf is from (5 classes); reported in `details.crop`. |
| `field_head.npz` | Small extra layers for a known plant (diseases, and healthy or not), trained on real field photos (`field_head.py`, below). |
| `gate_classifier.tflite` + `gate_names.json` | Is this a supported leaf, another plant's leaf, or not a leaf at all? |
| `decision.json` | Thresholds for the checks, all chosen on validation photos, and which checks are on. |

## How a scan works

The app sends the photo first, then asks "Which plant is this?", then asks for the diagnosis.

| Request | What it does |
|---|---|
| `POST /photo-check?source=camera\|gallery` | `ok`, `not_leaf` or `retake` with one `problem` (`too_dark`, `too_bright`, `blurry`, `leaf_too_small`). A gallery photo is never `retake`. The app asks for a retake at most twice, then uses the photo as it is. |
| `POST /diagnose?source=…&crop=…&force=…` | `crop` is `Tomato`, `Chilli`, `Pepper,_bell`, `Potato`, `Rice` or `unknown`. A named plant is compared only with its own diseases and always gets an answer. For `unknown`, Pl@ntNet and the model work it out; if they can't, the answer is a 422 with `reason: which_plant` and `likely_crops`. `force=true` gives the best guess anyway. |
| `POST /frame-check` | One live camera frame: `ready`, `not_leaf` or `problem`. Runs only on this server, so it uses no Pl@ntNet quota. |
| `POST /identify?organ=leaf\|flower\|fruit\|bark\|auto` | Names any plant with Pl@ntNet from `file` and up to four more photos (`more`), with example photos and their credits. Never a diagnosis. |

Without `crop`, `/diagnose` keeps the older strict behaviour described below, for installed builds that do not ask the question.

### Known plant and the field head

With a known plant, three views of the photo are averaged and only that plant's classes are compared. `field_head.npz` then adds
a disease layer for tomato, potato and bell pepper (weight 0.7) and a healthy-or-not layer for all five plants. A third layer
judges whether the photo is a field photo; on clean or lab-style photos the disease model's own answer stands. All are logistic
layers on the model's features, trained by `tools/train_field_head.py`. Retrain them whenever `disease_classifier.tflite`
changes; for any other model file they are ignored.

First answer right with the plant given. Real photos: 4,364 from 15 open sources, each source judged by layers that never saw it.
Clean and phone-style: the project's own test sets, which nothing here was trained on. "Before" is the disease model alone.

| Photos | Right, before | Right, now | Healthy leaves right, before | now | Diseased leaves right, before | now |
|---|---|---|---|---|---|---|
| Tomato, real | 26.5% | 41.8% | 16.0% | 88.7% | 28.4% | 33.2% |
| Potato, real | 61.0% | 73.3% | 94.1% | 95.9% | 24.1% | 48.1% |
| Bell pepper, real | 84.1% | 92.7% | 82.8% | 91.9% | 86.5% | 94.2% |
| Chilli, real | 53.9% | 64.0% | 42.8% | 74.1% | 61.8% | 56.9% |
| Rice, real | 48.3% | 49.4% | 64.6% | 69.4% | 42.0% | 41.6% |
| All real photos | 40.7% | 51.5% | 55.4% | 83.5% | 35.2% | 39.4% |
| Clean test (5,634) | 98.3% | 98.3% | 98.9% | 99.2% | 98.2% | 98.1% |
| Phone-style test (2,029) | 81.9% | 81.4% | 88.2% | 90.6% | 80.4% | 79.3% |

Limits: on real photos about 1 in 6 healthy leaves is still called diseased (rice: 31%), and 13% of diseased leaves are called healthy (8% with
the model alone), most often on potato (30%). Tomato spider mites and target spot are almost never found. On real photos, answers with 60% confidence or more
are right 69% of the time. The mixing settings were chosen on these same real photos, so expect slightly lower numbers on new
ones. Bell pepper has only 151 photos.

Field photos used for training (CC BY 4.0 unless noted). PlantWild and four small sources are used for testing only.

- Potato: Irish Potato Imagery Dataset, Tanzania (zenodo.org/records/8286529); Sanchez-Sanchez, Minguillo-Rubio & Arcila-Diaz, Peru
  (data.mendeley.com/datasets/kh8xjh2zyh).
- Chilli: M, K. & Seethapathy, P., Chilli Leaf Curl Virus Dataset (doi.org/10.6084/m9.figshare.32820110); COLD, Karnataka
  (data.mendeley.com/datasets/tf9dtfz9m6/2); Cercospora Leaf Spot in Chili Pepper (zenodo.org/records/13272039); hot pepper leaves,
  Ethiopia (zenodo.org/records/17087046).
- Rice: Masud et al., IoT-RiceMobileNet (zenodo.org/records/21140529); Paddy Disease w/ Non Rice Feature (zenodo.org/records/15465369).
- Tomato: Shafay, M., AD Dataset (doi.org/10.6084/m9.figshare.31145998.v2); tomatica, West Java
  (huggingface.co/datasets/tomatica/tomato-leaf-disease); Nieuwenhuizen, Kool & Hemming, spider mite damage, CC0
  (data.4tu.nl/datasets/2f504942-4d23-462f-a3a9-ded817017bbb/1).

PlantDoc: Singh et al., 2020, https://github.com/pratikkayal/PlantDoc-Dataset, licence CC BY 4.0.

## Older route: `/diagnose` without `crop`

`/diagnose` checks each photo in this order and answers HTTP 422 with a plain message when it turns it away:

1. Gate: "This doesn't look like a plant leaf…" or "This leaf isn't one of the plants we support…".
2. Open-set check: the photo is too far from every leaf class the model knows → "This leaf isn't one of the plants we support…".
3. Confidence below the threshold → "We're not sure about this photo. Please retake it…".

### Leaves of other plants: name only

When a photo is turned away as "not one of the plants we support" (steps 1 and 2), the backend asks
[Pl@ntNet](https://my.plantnet.org) which plant it is (`plant_id.py`) and the 422 answer says so, for example
"This looks like a Mango leaf (Mangifera indica)…", with the name in a `plant` field. The app shows only the
name: no diagnosis, care, saving or journal. If Pl@ntNet says it is not a plant, the answer is "This doesn't
look like a plant leaf". If it names one of our own crops, the answer is the "please retake" message. Photos of
the 26 classes never reach Pl@ntNet, and no model or threshold changed.

Set `PLANTNET_API_KEY` (free key from https://my.plantnet.org/settings/api-key, 500 identifications a day; leave
"expose my API key" off). Without it, or if Pl@ntNet fails or the day's quota is used up, the old message is
shown. `IDENTIFY_OTHER_LEAVES=0` turns the feature off.

### Heatmap: where the model looked (Grad-CAM)

A successful `/diagnose` answer has a `heatmap` field (`heatmap.py`): `image` is the photo as a JPEG data URL with the
areas that drove the answer coloured (blue = little, red = most), `grid` is the 7x7 map in 0..1, `method` is
`grad-cam`. The model's head is global average pooling + one Dense layer, so Grad-CAM's weights are exactly that
layer's weights for the class and no gradients or TensorFlow are needed: a second LiteRT interpreter on the same
`disease_classifier.tflite` keeps the last feature map (`out_relu`, 7x7x1280). It runs after the diagnosis, so the
answer, the model and the thresholds are unchanged; if it fails, `heatmap` is `null`. About 25 ms and ~50 MB more
memory. `HEATMAP=0` turns it off.

### Severity: how much of the leaf is affected

A successful `/diagnose` answer for a disease has a `severity` field (`severity.py`): `affected_percent` is the share of
the leaf that looks diseased (yellow, brown or dark tissue inside the leaf, found by colour in HSV; grey backgrounds
are left out), and `level` is `mild` (< 10%), `moderate` (10-25%) or `severe` (25% and more). Healthy labels get
`null`. It is image processing, not a model, and never changes the diagnosis. On 15 PlantVillage photos per class,
healthy leaves measured a median 2-6% and diseased ones 9-25%. The app puts severity-specific first steps on top of
the care plan and checks severe plants daily (mild: every 3 days); `/ask-ai` takes optional `severity` and
`affected_percent` and tells the AI. About 70 ms. `SEVERITY=0` turns it off.

Set `USE_LEAF_CHECKS=0` to switch the three checks off (the model then always answers).

Test results on the 5,634 held-back test photos (run through this backend's own code, `tools/evaluate_model.py`):
95.9% answered, 99.0% of those correct; 4.2% asked to retake or turned away.
Leaves of plants the model never saw (grape, soybean, squash): 87.8% turned away. Everyday objects (Caltech-101): 99.4% turned away.

Tests: `python -m pytest tests -q` (set `TEST_LEAF_DIR` to a folder of class sub-folders to also check real photos).

### New: explanation, second opinion, live scan and leaf chat

* `/diagnose` also returns `explanation` (`explain.py`: where the model looked, how spread out, how much of that is leaf
  and damaged tissue, and its colour; the app turns these into sentences in English or BM) and `top_predictions` (the model's
  best 3 guesses). `EXPLANATION=0` turns the explanation off.
* When the model is not sure (below the 0.45 threshold) the 422 answer keeps the same `detail` and adds `second_opinion`:
  the two best guesses, so the app can show them side by side and suggest the next photo.
* `POST /diagnose/live` (multipart `file`): a quick answer for the live camera, always HTTP 200 for a readable photo, with
  `status` = `ok` / `not_sure` / `unsupported` / `not_leaf` / `retake`. No heatmap, severity or Pl@ntNet call. Kept for installed builds; the app now uses `/frame-check`.
* `POST /leaf-chat` (`label`, `question`, optional `confidence`, `severity`, `affected_percent`, `care_guidance`, `history`,
  `language`): answers questions about one scan from that scan and its treatments.json record. Questions about fruit, harvest,
  eating or cooking, or about anything other than the leaf, are refused politely (`leaf_topic.py`, without calling the AI
  when the words already make it clear); the AI is told to answer `OFF_TOPIC` for anything else off-topic.

### Never guess: the answer policy (`answer_policy.json`)

A disease answer is only given when all of these pass; otherwise the photo gets a 422 "please retake" with `reason`
(`low_confidence`, `crop_disagrees` or `plant_mismatch`), `retake_tips` (codes from `retake.py`: too dark, blurry, leaf too
small…) and, for low confidence, the two best guesses (`second_opinion`):

1. The gate and open-set checks (unchanged): not a leaf → "not a leaf"; another plant's leaf → Pl@ntNet names it.
2. `min_confidence` (0.75): on held-back PlantVillage-style test photos, 99.8% of answers above it are right and ~14% are asked to retake.
3. `require_crop_agreement` + `min_crop_confidence` (0.8): the separate crop model must name the same plant.
4. `verify_crop_with_plantnet`: Pl@ntNet must not name a different plant (another of our crops → retake, naming it;
   another plant → its name only; not a plant → "not a leaf"). `capsicum_needs_plantnet`: chilli and bell pepper answers are
   only given when Pl@ntNet confirms the plant, because in tests real tomato, potato and pepper photos were mostly read as chilli.

The policy sits next to `main.py`, not in `models/`, so swapping in a retrained model keeps it. After a new model, re-measure
with `python tools/calibrate_answer_policy.py <labelled photo folder> [--map map.json]` and edit the numbers (read on every scan).

Measured on 1,098 real-world PlantDoc photos of our tomato, potato and bell pepper classes (`tools/calibrate_answer_policy.py`):
the current model is right on only ~9% of the real photos it would answer with the old 0.45 threshold, so on real photos
the policy mostly asks to retake (about 2 in 3) or names the plant. Wrong answers drop from about 1 in 3 photos (old 0.45
threshold) to about 1 in 11 with the confidence and crop checks, and to about 3 in 1,000 once chilli answers need Pl@ntNet
(almost all remaining misreads were "chilli"). Better real-world accuracy needs the retrained model.
