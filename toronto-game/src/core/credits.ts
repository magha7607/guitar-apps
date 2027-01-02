import { GAME_URL } from "./share";

/** Map attribution. The Credits screen holds the game's only links. */
export const SHORT_CREDIT = "© OpenStreetMap contributors";
export const DATA_PATH = "/map-data.json";

export type CreditLink = { text: string; href: string };
export type CreditLine = string | (string | CreditLink)[];

const OSM = "https://www.openstreetmap.org/copyright";
const OGL = "https://open.toronto.ca/open-data-licence/";
const OVERTURE = "https://docs.overturemaps.org/attribution/";
const ODBL = "https://opendatacommons.org/licenses/odbl/1-0/";
const link = (href: string, text = href.replace(/^https:\/\/(www\.)?|\/$/g, "")): CreditLink => ({ text, href });

export const creditText = (l: CreditLine) => (typeof l === "string" ? l : l.map((p) => (typeof p === "string" ? p : p.text)).join(""));

export const CREDITS: { title: string; lines: CreditLine[] }[] = [
  { title: "Streets, parks, water, highways, and railways", lines: [
    "© OpenStreetMap contributors.",
    ["Contains information from ", link(OSM, "OpenStreetMap"), ", which is made available here under the ", link(ODBL, "Open Database License (ODbL)"), "."],
    [link(OSM)],
  ] },
  { title: "Downtown building shapes and heights", lines: [
    "Contains information licensed under the Open Government Licence – Toronto.",
    "City of Toronto 3D Massing (2025), provided for illustrative purposes only. The City of Toronto does not endorse this game.",
    [link(OGL)],
  ] },
  { title: "Richmond Hill and Whitby buildings", lines: [
    "© OpenStreetMap contributors, Overture Maps Foundation.",
    "Global ML Building Footprints. Licensed by Microsoft under the Open Database License.",
    [link(OVERTURE)],
  ] },
  { title: "Using this map data", lines: [
    "The map was simplified, scaled down to about one fifth of real size, and edited for play. The stretch between downtown Whitby and Port Whitby is shortened, and some houses and buildings were added to fill gaps.",
    "The game's map data is available free under the Open Database License (ODbL) 1.0. You may copy, share, and adapt it if you credit the sources and share adapted data under the same license.",
    [link(ODBL)],
    ["Data file: ", link(DATA_PATH, `${GAME_URL.replace("https://", "").replace(/\/$/, "")}${DATA_PATH}`)],
  ] },
  { title: "About the places", lines: [
    "Streets and neighbourhoods are real. Shops, brands, venues, and characters in the game are made up.",
  ] },
];
