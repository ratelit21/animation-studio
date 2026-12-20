#!/bin/sh
set -eu
PROJECT_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
python3 "$PROJECT_ROOT/scripts/manga-office/prepare-runtime.py"
exec /tmp/atelier-research-v4/blender-mount/Blender.app/Contents/MacOS/Blender \
  --background --factory-startup --threads 4 \
  --python "$PROJECT_ROOT/scripts/manga-office/office_scene.py" -- \
  --out "$PROJECT_ROOT/public/assets/manga-office" \
  --incoming /tmp/atelier-manga-office/incoming --render --samples 48
