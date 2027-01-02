// Downloads raw OpenStreetMap extracts through the Overpass API. Run offline, never from the game.
// Usage: node scripts/map/fetch.mjs [cacheDir]
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AREAS, REGION_BOX } from "./config.mjs";

const dir = process.argv[2] ?? ".map-cache";
mkdirSync(dir, { recursive: true });
const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];

async function get(name, query) {
  const file = join(dir, `${name}.json`);
  if (existsSync(file)) return;
  for (let i = 0; i < 6; i++) {
    const url = SERVERS[i % SERVERS.length];
    try {
      const res = await fetch(url, { method: "POST", headers: { "User-Agent": "toronto-dreams-map-prep/1.0", "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(`[out:json][timeout:180];${query}`), signal: AbortSignal.timeout(200000) });
      const text = await res.text();
      const json = JSON.parse(text);
      if (json.remark) throw new Error(json.remark);
      writeFileSync(file, text);
      console.log(name, json.elements.length, "elements");
      return;
    } catch (e) { console.log(name, url, String(e).slice(0, 120)); await new Promise((r) => setTimeout(r, 5000)); }
  }
  throw new Error(`Could not fetch ${name}`);
}

for (const a of AREAS) {
  const b = `(${a.box.join(",")})`;
  await get(a.id, `(
    way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|motorway_link|trunk_link|primary_link)$"]${b};
    way[building]${b}; relation[building][type=multipolygon]${b};
    way["building:part"]${b};
    way[leisure~"^(park|garden|pitch|playground)$"]${b}; relation[leisure=park]${b};
    way[landuse~"^(grass|forest|recreation_ground|village_green)$"]${b};
    way[natural~"^(water|wood|scrub|beach|sand|coastline|grassland)$"]${b}; relation[natural~"^(water|wood|beach)$"]${b};
    way[waterway=riverbank]${b}; way[man_made~"^(pier|breakwater|lighthouse|tower)$"]${b};
    way[place=square]${b}; relation[place=square]${b}; relation[highway=pedestrian]${b};
    way[railway~"^(rail|tram)$"]${b};
    node[railway=station]${b};
  );out geom qt;`);
}
const r = `(${REGION_BOX.join(",")})`;
await get("region", `(
  way[highway=motorway][ref~"401|404"]${r};
  way[highway=motorway][name~"Gardiner|Don Valley"]${r};
  relation[route=train][network~"GO"]${r};
);out geom(${REGION_BOX.join(",")});`);
