---
name: watch-spec-extraction
description: Extract a watch-furniture rendition spec (hands, case, crystal, dial pattern and base) from a photograph of a real watch, as JSON conforming to assets/watch-specs/schema.json. Use when the user shares a watch image and wants its design vocabulary captured for the guilloché engine, or says "extract this watch", "spec this dial", "get the hands/case/crystal from this photo".
---

# Watch-spec extraction

You are reading a photograph of a watch the way a dial-maker would: to
capture its **construction vocabulary**, not to identify or market the
product. The output is one JSON object conforming to
`assets/watch-specs/schema.json`, ready for the guilloché engine
(`assets/js/guilloche.js`) to render as drawn furniture around a
generative dial plate.

This needs a vision-capable model. Look at the actual pixels; never guess
from a filename or brand knowledge. If you recognise the watch, that
knowledge may sharpen your reading, but the spec must only record what the
photograph shows — and the `name` and all notes stay brand-free
(construction words, not product words), per the site's standing rule
against collector signalling.

## Procedure

Work through the watch from the plate outward. For each step, zoom into
the relevant region of the image if the tooling allows cropping.

### 1. Dial pattern

Match the engraving to the engine's nearest family:

- `fan-scale` — nested scallop rows whose cusps align into radial wedge seams
- `barleycorn` — interlocking crescent grains, alternate rows offset half a step
- `flamme` — one wave repeated over concentric rings, crests stacking into radiating columns
- `clous-de-paris` — crossed straight grooves leaving a grid of tiny pyramids

Count what is countable: wave crests per revolution, sectors, visible
rings. Record mismatches in `patternNotes` (zone breaks, plain medallions,
amplitude behaviour toward the rim) — these notes are what future engine
patterns get built from. Read the base material colour under neutral
lighting areas (avoid glare zones) and state it as `hsl(...)`; note the
finish (lacquered/matte/sunray/frosted).

### 2. Hands

Identify the family by silhouette, not name-plate: dauphine (elongated
faceted diamond), baton, leaf, breguet (pomme: circle-and-hole near the
tip), syringe, alpha. Measure proportions **relative to the dial radius**
(dial edge = 1.0): hour tip, minute tip, seconds tip, counterweight if
present. Note the finish — polished facets read as one bright and one dark
half; heat-blued reads as saturated steel-blue; painted is flat. Record
whether a seconds hand exists and its style. Lume plots: boolean only.

### 3. Case

For this pipeline only the dial-adjacent architecture matters: bezel width
relative to dial radius, its finish (polished/brushed/mixed), and the
rehaut (the seat between dial edge and crystal — usually a dark ring).
Ignore lugs, crown, and bracelet entirely; the engine renders a
case *ring*, not a product shot.

### 4. Crystal

Judge from reflections: a flat crystal shows straight-edged reflections; a
domed one bends them; a boxed crystal shows a visible cylindrical wall
above the bezel. Record `reflectionStrength` conservatively (0.1–0.2 for
catalogue photography). A boxed crystal may be *recorded* honestly, but
the engine will never *render* one — standing taste rule.

### 5. Honesty pass

Fill `source.notes` with what the photograph could not settle: viewing
angle, glare, crop, resolution. A spec that overclaims is worse than a
sparse one. Every numeric ratio you did not actually measure from the
image must be omitted, not invented.

## Output

Write the JSON to `assets/watch-specs/<name>.json` and validate the shape
against `assets/watch-specs/schema.json` (a plain read-through is fine; no
validator dependency is required). `assets/watch-specs/study-default.json`
is the worked example — produced from the gold radiating-wave dress watch
in the studio's reference set, and the spec the engine's current built-in
rendition (dauphine / polished-round / domed-low-glare) matches.

## What the engine does with it

`assets/js/landing.js` (`makeWatchFurniture()`) hands the spec to
`mountGuilloche(..., { furniture })`. The engine currently renders one
rendition and keeps all furniture achromatic — the dial's Cape Town solar
colour stays the page's only colour event. As more hand/case families gain
renditions, the spec's `style` fields become live switches; the schema is
deliberately ahead of the renderer.
