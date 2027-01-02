import type { Camera, Garage, ThermoMode, Thermostat } from "../../shared/types";
import type { StoredMedia } from "../store";

export interface LiveSession {
  /** Upstream session id. Stays on the server. */
  upstream: string;
  sdp: string;
  expiresAt: number;
}

export interface CameraProvider {
  snapshot(id: string, fresh: boolean): Promise<StoredMedia>;
  startLive(id: string, sdp: string): Promise<LiveSession>;
  stopLive(id: string, upstream: string): Promise<void>;
}

export interface ClimateProvider {
  setMode(id: string, mode: ThermoMode): Promise<void>;
  setTemp(id: string, heat?: number, cool?: number): Promise<void>;
  setEco(id: string, on: boolean): Promise<void>;
}

export interface NestProvider extends ClimateProvider, CameraProvider {
  load(): Promise<{ thermostats: Thermostat[]; cameras: Camera[] }>;
}

export interface RingProvider extends CameraProvider {
  load(): Promise<Camera[]>;
  setLight(id: string, on: boolean): Promise<void>;
  setSiren(id: string, on: boolean): Promise<void>;
}

export interface TapStatus {
  name: string;
  online: boolean;
  on: boolean;
  battery: number | null;
  batteryState: string | null;
  workState: string | null;
  lastRunSeconds: number | null;
  deviceTimer: boolean;
}

export interface WaterProvider {
  load(): Promise<TapStatus>;
  /** Open the valve. Resolves with a warning if only the device's own timer failed. */
  open(minutes: number): Promise<string | void>;
  close(): Promise<void>;
}

export interface GarageProvider {
  load(): Promise<Garage>;
  move(action: "open" | "close" | "stop"): Promise<void>;
  setLight(on: boolean): Promise<void>;
}
