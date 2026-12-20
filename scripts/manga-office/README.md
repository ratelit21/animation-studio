Local author-built office; all positions are metres/Y-up in `src/manga-layout.json`.

From the project root (the checked-in assets are ready to build; prepare-runtime is only for refreshing authoring inputs):

```sh
node scripts/manga-office/check-ink.mjs
node scripts/manga-office/check-assets.mjs
node scripts/manga-office/check-camera.mjs
npm run build
npm run preview -- --port 4182 --strictPort
```

In another terminal, **outside the restricted sandbox**:

```sh
node scripts/manga-office/check-runtime.cjs
sh scripts/manga-office/run-blender.sh
```

The first command is headless only; defaults to `http://127.0.0.1:4182/`.
`OFFICE_URL` overrides that URL. Screenshots: `/tmp/atelier-manga-office/runtime-check/`.
A browser launch failure does not count as a passed check.

Blender outputs `public/assets/manga-office/{office-shell.glb,office-manifest.json}`,
`/tmp/atelier-manga-office/build/office-preview.blend`, and four PNGs in
`/tmp/atelier-manga-office/renders/` (entry/middle/desk 1440, entry 390).
It uses CPU Cycles and 4 threads. Nothing is published.

Incoming props: `/tmp/atelier-manga-office/incoming/{chair,lamp,plant}.glb`, each
with `{name}.license.json` containing `license: CC0` and `source`. Missing props
use authored geometry. The plant uses only variant `calathea_orbifolia_01_b`.
Compressed chair works in Three with local Meshopt/Basis; Blender uses authored
fallback unless an uncompressed `chair-blender.glb` is supplied. The original
1024×1536 PNG is used only on the interactive pen display, never in the room.

If Blender exports to a staging directory, install only its validated shell with:
`python3 scripts/manga-office/import-blender.py /path/to/staging`, then rebuild.
