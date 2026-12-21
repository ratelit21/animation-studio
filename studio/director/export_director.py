"""Headless production export from an approved .blend; no browser/publish actions."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from prepare_export import open_export_copy, prepare_director_export, write_prepared_bundle


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def main(argv):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--master', required=True, type=Path)
    p.add_argument('--plan', required=True, type=Path)
    p.add_argument('--output', required=True, type=Path)
    p.add_argument('--approved-master-sha256', required=True,
                   help='Hash of the specific G2-approved file; synthetic hash for neutral invocation only')
    p.add_argument('--samples', type=int, default=48)
    p.add_argument('--prepare-only', action='store_true', help='Only write report, no bake or GLB')
    args = p.parse_args(argv)
    if not bpy.app.background:
        p.error('headless Blender required')
    source = args.master.resolve(strict=True)
    out = args.output.resolve()
    if source.suffix != '.blend' or out.exists() or out == source or args.samples < 1:
        p.error('Use a .blend, a fresh output directory and positive sample count')
    if sha(source) != args.approved_master_sha256:
        p.error('The file is not the exact hash supplied for approval')
    plan = json.loads(args.plan.read_text())
    atlas = plan['atlases']
    if not atlas or any(not a.get('include') for a in atlas):
        p.error('Every production atlas must have a nonempty explicit include list')
    temp = source.with_name(f'.{source.stem}-export-{uuid.uuid4().hex}.blend')
    open_export_copy(source, temp)
    try:
        if sha(temp) != args.approved_master_sha256:
            raise RuntimeError('Master changed during copy')
        report, bake_plan = prepare_director_export(atlas, **plan.get('prepare', {}))
        report['inputSha256'] = args.approved_master_sha256
        report['exactReceiverPlan'] = atlas
        absent = set(plan.get('must_export', [])) - set(report['glbSelection'])
        if absent:
            raise RuntimeError(f'Required GLB node is missing: {sorted(absent)}')
        if args.prepare_only:
            out.mkdir(parents=True, exist_ok=False)
            (out/'export-preparation.json').write_text(json.dumps(report, indent=2)+'\n')
        else:
            write_prepared_bundle(out, report, bake_plan, samples=args.samples,
                                  tone_mapping_exposure=plan.get('tone_mapping_exposure',1))
        if sha(source) != args.approved_master_sha256:
            raise RuntimeError('Master changed while export was running; do not use bundle')
    finally:
        temp.unlink(missing_ok=True)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
