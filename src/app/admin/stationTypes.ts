import type { CafeRow } from "./types";

type CountColumn = Extract<keyof CafeRow, `${string}_count`>;
export type StationType = { label: string; key: CountColumn };

/** Every kind of station, and the café column that counts it. */
export const STATION_TYPES: StationType[] = [
  { label: "PS5", key: "ps5_count" },
  { label: "PS4", key: "ps4_count" },
  { label: "Xbox", key: "xbox_count" },
  { label: "PC", key: "pc_count" },
  { label: "VR", key: "vr_count" },
  { label: "Pool", key: "pool_count" },
  { label: "Snooker", key: "snooker_count" },
  { label: "Arcade", key: "arcade_count" },
  { label: "Steering Wheel", key: "steering_wheel_count" },
  { label: "Racing Sim", key: "racing_sim_count" },
];

/** The price boxes each kind of station has: its label on screen and its column. */
const PER_CONTROLLER = [1, 2, 3, 4].map((n) => ({
  title: `${n} Controller${n > 1 ? "s" : ""}`,
  fields: [
    { label: "30 min", column: `controller_${n}_half_hour` },
    { label: "60 min", column: `controller_${n}_full_hour` },
  ],
}));
const SINGLE_OR_MULTI = [{
  title: null,
  fields: [
    { label: "Single 30 min", column: "single_player_half_hour_rate" },
    { label: "Single 60 min", column: "single_player_rate" },
    { label: "Multi 30 min", column: "multi_player_half_hour_rate" },
    { label: "Multi 60 min", column: "multi_player_rate" },
  ],
}];
const BY_TIME = [{
  title: null,
  fields: [
    { label: "30 min", column: "half_hour_rate" },
    { label: "60 min", column: "hourly_rate" },
  ],
}];

export function priceGroups(stationType: string) {
  if (stationType === "PS5" || stationType === "Xbox") return PER_CONTROLLER;
  return stationType === "PS4" ? SINGLE_OR_MULTI : BY_TIME;
}
