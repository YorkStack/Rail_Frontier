"""Several specs in one Blender process: blender --background --factory-startup --python tools/blender/import_batch.py -- <raw-directory> [--no-sheet] <spec.json>..."""
import runpy, sys, traceback
from pathlib import Path

rest = sys.argv[sys.argv.index('--') + 1:]; flags = [a for a in rest if a.startswith('--')]; raw, *specs = [a for a in rest if not a.startswith('--')]; head = sys.argv[:sys.argv.index('--') + 1]
for spec in specs:
    sys.argv = [*head, spec, raw, *flags]
    try: runpy.run_path(str(Path(__file__).with_name('import_generated_asset.py')), run_name='__main__')
    except Exception: print('RF_FAILED', spec); traceback.print_exc()
