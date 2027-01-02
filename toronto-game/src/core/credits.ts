import { GAME_URL } from "./share";

/** Map attribution. Addresses are shown as plain text because the game has no external links. */
export const SHORT_CREDIT = "© OpenStreetMap contributors";
export const DATA_PATH = "/map-data.json";

export const CREDITS: { title: string; lines: string[] }[] = [
  { title: "Streets, parks, water, highways, and railways", lines: [
    "© OpenStreetMap contributors.",
    "Contains information from OpenStreetMap, which is made available here under the Open Database License (ODbL).",
    "openstreetmap.org/copyright",
  ] },
  { title: "Downtown building shapes and heights", lines: [
    "Contains information licensed under the Open Government Licence – Toronto.",
    "City of Toronto 3D Massing (2025), provided for illustrative purposes only. The City of Toronto does not endorse this game.",
    "open.toronto.ca/open-data-licence",
  ] },
  { title: "Richmond Hill and Whitby buildings", lines: [
    "© OpenStreetMap contributors, Overture Maps Foundation.",
    "Global ML Building Footprints. Licensed by Microsoft under the Open Database License.",
    "docs.overturemaps.org/attribution",
  ] },
  { title: "Using this map data", lines: [
    "The map was simplified, scaled down to about one fifth of real size, and edited for play. The stretch between downtown Whitby and Port Whitby is shortened, and some houses and buildings were added to fill gaps.",
    "The game's map data is available free under the Open Database License (ODbL) 1.0. You may copy, share, and adapt it if you credit the sources and share adapted data under the same license.",
    "opendatacommons.org/licenses/odbl/1-0",
    `Data file: ${GAME_URL.replace("https://", "").replace(/\/$/, "")}${DATA_PATH}`,
  ] },
  { title: "About the places", lines: [
    "Streets and neighbourhoods are real. Shops, brands, venues, and characters in the game are made up.",
  ] },
];
