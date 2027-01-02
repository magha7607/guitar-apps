"""Downloads building footprints and heights for the suburbs from Overture Maps. Needs `pip install duckdb`.
Usage: python3 scripts/map/overture.py [cacheDir]
Only OpenStreetMap and Microsoft ML footprints are kept, so everything stays under the ODbL. Names are never read."""
import json, os, struct, sys
from collections import Counter
import duckdb

RELEASE = "2026-12-16.0"
BOXES = {"ridge": (43.868, -79.452, 43.884, -79.424), "whitby": (43.846, -78.952, 43.886, -78.926)}
KEEP = {"OpenStreetMap", "Microsoft ML Buildings"}
out_dir = sys.argv[1] if len(sys.argv) > 1 else ".map-cache"
os.makedirs(out_dir, exist_ok=True)

def rings(b):
    """Outer rings of a WKB (multi)polygon."""
    def poly(o):
        e = "<" if b[o] == 1 else ">"
        n = struct.unpack_from(e + "I", b, o + 5)[0]; o += 9; outer = []
        for i in range(n):
            m = struct.unpack_from(e + "I", b, o)[0]; o += 4
            v = struct.unpack_from(e + "d" * (2 * m), b, o); o += 16 * m
            if i == 0: outer = [[round(v[k + 1], 6), round(v[k], 6)] for k in range(0, 2 * m, 2)]
        return outer, o
    e = "<" if b[0] == 1 else ">"
    kind = struct.unpack_from(e + "I", b, 1)[0]
    if kind == 3: return [poly(0)[0]]
    if kind != 6: return []
    res, o = [], 9
    for _ in range(struct.unpack_from(e + "I", b, 5)[0]):
        r, o = poly(o); res.append(r)
    return res

c = duckdb.connect()
c.sql("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
for name, (s, w, n, e) in BOXES.items():
    rows = c.execute(f"""select height, num_floors, [x.dataset for x in sources], ST_AsWKB(geometry)
      from read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building/*', hive_partitioning=1)
      where bbox.xmin>{w} and bbox.xmax<{e} and bbox.ymin>{s} and bbox.ymax<{n}""").fetchall()
    print(name, Counter(d for r in rows for d in r[2]))
    out = [{"h": h, "lv": lv, "ring": ring} for h, lv, src, g in rows if set(src) <= KEEP for ring in rings(bytes(g))]
    json.dump(out, open(os.path.join(out_dir, f"overture-{name}.json"), "w"))
    print(name, len(out))
