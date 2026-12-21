# G6 object study — local candidate, not an accepted world
Comparison inputs: pristine R5 browser path at `.project/evidence/g5/path-r5` (threshold, cross, desk, tablet); Cycle crops both taken off the packed R3 master, same camera/light/sampling in every variant.

| Seen object | G5 issue / disposition |
|---|---|
| Plywood desk, pedestal, frame | Pale uniform wood and repetitive end layers make the stage look miniature. Furnishing/material lane owns it; this module assumes desktop at Z 0.775 m. |
| Mesh chair | Readable upholstered silhouette, potential dotted aliasing at threshold. Preserve; furniture lane owns fabric. |
| Pen display, stand, nib and LCD | Strong silhouettes and believable physical contact. Keep geometry, map, names and interactive transform unchanged. No cosmetic plate over the drawing surface. |
| Color monitor | Quiet secondary narrative screen. Existing calibrated LCD stays. Heavy but credible pedestal: do not swap a stable monitor stand for an untested support. |
| Edit keyboard/mouse | Uniform block keys, placeholder rectangles, mouse cut at outer edge. Replace with coherent 65% legends and stepped cap profile, separated wheel/tactile clicks, bring onto one supported felt pad. |
| Jog bank | Existing jog knurl already holds up under scrutiny. Keep as dominant analog control. |
| Lamp | Existing physical precision credible; pale glare slab visible from entry. Lamp/light lane owns glare. |
| Books, folders, notebook | Existing books have individual readable spines with original graphics; fitted folder is strong. Keep. |
| Wall proof rail | Original printed character/motion sheets and real clip wire stronger than generic wall art. Keep. |
| Loose writing supplies | CC0 metal cup and actual pencils hold up on close viewing. Keep instead of surrounding with faux blocks. |
| Pen case / ink bottle | Offset lid appears unsupported, green tray and dark truncated ink bottle read as coarse models; replace with one clamped working board, with real pencil and source CUT 07 exposure note. |
| Registration tools, papers, drafting triangle | Several unrelated isolated flat lays. Remove duplicate small registration bar and low-tack scrap; keep primary storyboard, near-edge test proof and existing triangle (required runtime optical calibration). |
| Tea | Preserve the modeled hand-thrown shape/handle, remove high-frequency dotted stain that reads orange pixels in WebGL. |
| Program / contacts | Neither face, paper block nor anchor is touched. Candidate materials/props are not extra affordances. |
| Wiring | Existing fixed loom and rear desk route retained; no new visible cables across the active tablet. |

Reference mechanism, not asset copying: [Wacom Cintiq Pro](https://www.wacom.com/en-us/products/wacom-cintiq-pro-overview) separates tilt display, control surface and workspace; [Keychron K3](https://www.keychron.com/products/keychron-k3-wireless-mechanical-keyboard) is an actual low-profile assembly with coherent cap sizes and legend hierarchy. Poly Haven [Stationery Supplies](https://polyhaven.com/a/stationery_supplies) and [Binder Notebook](https://polyhaven.com/a/binder_notebook) are the sole third-party model keeps; local official archives already verified. Briefly screened [tevy office desk CC0](https://tevy.dev/models/office-desk) and [Poly Pizza office set](https://poly.pizza/l/NPrvr2Hr2D/credits); neither showed sufficient close-up product detail to supplant these authored parts. No new license or paid resource. The three felt maps are original seed-907 micro-fibres regenerated with `felt.py`.

### Integrate in an isolated master
Run after existing `props.build()`, table top .775 m and unchanged `furniture._Part` interface:
```py
from g6_desk import build
new = build('b')
```
Does not touch HIT/GFX, cameras, glass, walls, desk, UI or lights. Candidate prop receivers remain analytical, as in G5. DESK_ply_17 must be rebaked with the integrated scene to make its contact shadows match; do not promote the preview overlay itself to production. New root prefix `G6_desk_` and extras section `props`. The two-GLB isolated `overlay.py` leaves the old binary buffer byte-for-byte unchanged, checks no replaced node is a manifest receiver, and suppresses two G5-only merged groups where all source members were removed; a few old pencil/ink fragments packed with unrelated G5 objects can still exist in the study, not in fresh assembly. It is not a request to modify the live baseline.

A = compact skewed tray; B = broad nearly-square clamped working sheet. Keyboard, mouse and felt are identical controls in both, so cycle/browser comparisons isolate the paper station composition.

### Review outcome
B shows the whole in-use sheet/clamp more clearly than the skewed compact A in the source macro. Browser A/B pass actual entry → desk → tablet → back (1440 and 390, no page errors); B's tablet-screen ROI is exactly unchanged vs G5 at 1440, with 1,057 changed pixels confined to the far-left outside x=0–11. The G5 and B 390 tablet PNGs are byte-identical. Browser comparison is explicitly a draft: the original UV1 shadow outlines remain below moved/removed props. This cannot ship without a new desktop bake.

Optional camera-E affordance correction: after the original props and B, `from contacts_layout import apply; apply()`. The true contact card (including bevelled paper block) and marker move together to [0.514, 0.925, 0.787]; the independent cut registration proof and its clip trade into the old card's right-hand area; the program and pen display remain fixed. A revised original printed title fills the usable card width. R5 preview adjusts exactly the 372 vertices associated with the card's bound page block in the batched uncolored pages mesh; verifies no partially selected triangle. Fresh source modifies this block as an object, not via selecting a shared mesh. 390 E screenshot and native touchscreen test with no gaze: real picker owner `PROP_contacts_printed_face` x353.002 y553.843; tapping opens the contacts dialog; baseline returned no contact target.
