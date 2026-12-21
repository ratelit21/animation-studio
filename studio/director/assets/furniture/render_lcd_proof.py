"""Render actual current assembly in the furniture proof area without saving a .blend."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
wrapper=Path(__file__).resolve()
source=wrapper.parents[2]/'assemble.py'
code=source.read_text().replace("E=ROOT/'.project/evidence/g2'; OUT=ROOT/'.project/build'","E=Path("+repr(str(wrapper.parent/'lcd-proof'))+"); OUT=E")
assert "lcd-proof" in code
ctx={'__name__':'__main__','__file__':str(source)}
exec(compile(code,str(source),'exec'),ctx)
