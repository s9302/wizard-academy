# See ../preview.sh: writes a pack with just the models asked for. "~chair()"
# is the chair as it's drawn from afar.
import importlib
import os
import sys
import time

here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, here)
from lib import pack, shapes

args = sys.argv[sys.argv.index("--") + 1 :]
module = importlib.import_module(args[0].removesuffix(".py"))
pack.reset()
t = time.time()
done = []
for expr in args[2:]:
    shade = float(os.environ.get("DIST", 0.8)), int(os.environ.get("AO", 32))
    m = pack.arrays(eval(expr.lstrip("~"), vars(module)), *shade)
    if expr[0] == "~":
        shapes.far(True)
        m = pack.distant(eval(expr[1:], vars(module)), *shade, m)
        shapes.far(False)
    m["name"] = f"{len(done)}-{m['name'].rstrip('~')}"
    print(f"{m['name']}: {len(m['pos'])} corners, {len(m['idx'])} triangles, {m['pos'].min(0).round(2)} to {m['pos'].max(0).round(2)}")
    done.append(m)
pack.write(args[1], done)
print(f"{time.time() - t:.1f} s")
