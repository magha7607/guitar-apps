// Extracts downtown footprints and heights from the City of Toronto 3D Massing shapefile.
// Download https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/387b2e3b-2a76-4199-8b3b-0b7d22e2ec10/resource/667237d6-4d3c-4cf3-8cb7-e91c48d59375/download/3dmassingshapefile_2025_wgs84.zip
// The 2025 release is used because the 2026 shapefile splits buildings into mesh fragments.
// Usage: node scripts/map/massing.mjs <unzipped dir> [cacheDir]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AREAS } from "./config.mjs";

const [src, dir = ".map-cache"] = process.argv.slice(2);
const file = (ext) => readFileSync(join(src, readdirSync(src).find((f) => f.endsWith(ext))));
const shp = file(".shp"), dbf = file(".dbf");
const [S, W, N, E] = AREAS[0].box;

const count = dbf.readUInt32LE(4), head = dbf.readUInt16LE(8), len = dbf.readUInt16LE(10);
const fields = {};
for (let o = 32, at = 1; dbf[o] !== 13; o += 32) {
  const w = dbf[o + 16];
  fields[dbf.toString("latin1", o, o + 11).replace(/\0.*$/, "")] = [at, at + w];
  at += w;
}
const R = 6378137;
const lon = (x) => (x / R) * (180 / Math.PI), lat = (y) => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI);

const out = [];
for (let i = 0, o = 100; i < count && o < shp.length; i++) {
  const size = shp.readInt32BE(o + 4) * 2, rec = o + 8;
  o = rec + size;
  const get = (k) => dbf.toString("latin1", head + i * len + fields[k][0], head + i * len + fields[k][1]).trim();
  if (shp.readInt32LE(rec) === 0) continue;
  const lo = lon(shp.readDoubleLE(rec + 4)), la = lat(shp.readDoubleLE(rec + 12));
  if (la < S || la > N || lo < W || lo > E) continue;
  const parts = shp.readInt32LE(rec + 36), pts = shp.readInt32LE(rec + 40), base = rec + 44 + parts * 4;
  for (let p = 0; p < parts; p++) {
    const a = shp.readInt32LE(rec + 44 + p * 4), b = p + 1 < parts ? shp.readInt32LE(rec + 48 + p * 4) : pts;
    const ring = [];
    let area = 0;
    for (let k = a; k < b; k++) {
      const x = shp.readDoubleLE(base + k * 16), y = shp.readDoubleLE(base + k * 16 + 8);
      if (k > a) area += (x - shp.readDoubleLE(base + k * 16 - 16)) * (y + shp.readDoubleLE(base + k * 16 - 8));
      ring.push([+lat(y).toFixed(6), +lon(x).toFixed(6)]);
    }
    if (area > 0) out.push({ h: +get("AVG_HEIGHT") || +get("MAX_HEIGHT"), ring }); // outer rings are clockwise
  }
}
writeFileSync(join(dir, "massing.json"), JSON.stringify(out));
console.log(out.length, "massing footprints");
