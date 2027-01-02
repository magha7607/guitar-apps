import type { PhotoSpotId, StationId, Vec2 } from "./types";

// +z is north and -x is east, so the layout matches Three.js handedness.
export const LOC = {
  spawn: { x: -12, z: 4 },
  lila: { x: -16, z: 7 },
  mallDoor: { x: -48, z: 18 },
  cam: { x: -24, z: 16 },
  courier: { x: -44, z: 16 },
  needleLook: { x: 5, z: -16 },
  squareLook: { x: -22, z: 8 },
  pierLook: { x: 30, z: -34 },
  ridgeDrop: { x: -14, z: 172 },
  whitbyDrop: { x: -154, z: 102 },
  arenaDrop: { x: 34, z: 16 },
  arenaDoor: { x: 34, z: 18 },
  clueSquare: { x: -28, z: 18 },
  clueMall: { x: -54, z: 22 },
  clueNeedle: { x: 0, z: -24 },
  grove: { x: -20, z: 180 },
  downtownStation: { x: -5, z: -6 },
  ridgeStation: { x: -4, z: 156 },
  whitbyStation: { x: -136, z: 90 },
  scooter: { x: -18, z: 1 },
  car: { x: -12, z: 86 },
} as const satisfies Record<string, Vec2>;

export const PHOTO_SPOTS: {
  id: PhotoSpotId;
  x: number;
  z: number;
  lookX: number;
  lookZ: number;
  radius: number;
  title: string;
}[] = [
  {
    id: "needle",
    x: LOC.needleLook.x,
    z: LOC.needleLook.z,
    lookX: 5,
    lookZ: -30,
    radius: 3.2,
    title: "Sky Needle lookout",
  },
  {
    id: "square",
    x: LOC.squareLook.x,
    z: LOC.squareLook.z,
    lookX: -22,
    lookZ: 14,
    radius: 3.2,
    title: "Spark Square screens",
  },
  {
    id: "pier",
    x: LOC.pierLook.x,
    z: LOC.pierLook.z,
    lookX: 30,
    lookZ: -50,
    radius: 3.2,
    title: "West pier",
  },
];

/** Offset from a station centre to its arrival pad, on the east side. */
export const STATION_PAD_OFFSET_X = -5;

export const STATIONS: { id: StationId; name: string; x: number; z: number }[] = [
  { id: "downtown", name: "Downtown Lake Line", x: LOC.downtownStation.x, z: LOC.downtownStation.z },
  { id: "ridge", name: "Ridge Hill Lake Line", x: LOC.ridgeStation.x, z: LOC.ridgeStation.z },
  { id: "whitby", name: "Whitby Lake Line", x: LOC.whitbyStation.x, z: LOC.whitbyStation.z },
];

export const SPARKS: { id: string; x: number; z: number }[] = [
  { id: "s1", x: 18, z: 8 },
  { id: "s2", x: -36, z: -4 },
  { id: "s3", x: -8, z: 48 },
  { id: "s4", x: 42, z: -8 },
  { id: "s5", x: -70, z: 92 },
  { id: "s6", x: -10, z: 130 },
  { id: "s7", x: -148, z: 86 },
  { id: "s8", x: 8, z: -18 },
];
