import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Everything the helper keeps on disk lives in one folder.
 *
 * On Windows that is %ProgramData%\BookMyGame\ps5-helper, so the helper finds
 * the same files whether it runs as the signed-in user (setup) or as SYSTEM
 * (the start-up task). Override with PS5_HELPER_HOME.
 */
export function helperHome(): string {
  const override = process.env.PS5_HELPER_HOME?.trim();
  if (override) return override;
  if (process.platform === "win32") {
    const programData = process.env.ProgramData || "C:\\ProgramData";
    return join(programData, "BookMyGame", "ps5-helper");
  }
  return join(homedir(), ".bookmygame-ps5-helper");
}

export const paths = {
  config: () => join(helperHome(), "config.json"),
  /** playactor's pairing keys, one entry per PS5 (by host-id). */
  credentials: () => join(helperHome(), "credentials.json"),
  /** Sessions in progress, so a restart does not put a paying customer's PS5 to sleep. */
  state: () => join(helperHome(), "state.json"),
  log: () => join(helperHome(), "helper.log"),
};

export type MqttSettings = {
  host: string;
  port: number;
  useTls: boolean;
  username: string | null;
  password: string | null;
};

export type ConsoleEntry = {
  /** The station id on the website, e.g. "ps5-1". */
  stationName: string;
  /** The PS5's IP address on the café network. Give it a fixed (reserved) IP in the router. */
  host: string;
  /** The PS5's own id from discovery, recorded at setup to catch a swapped console. */
  hostId: string | null;
  /** This station's own heartbeat token, from enrollment. */
  heartbeatToken: string;
  heartbeatUrl: string;
};

export type HelperConfig = {
  cafeId: string;
  cafeName: string | null;
  mqtt: MqttSettings;
  consoles: ConsoleEntry[];
};

export function loadConfig(): HelperConfig | null {
  const file = paths.config();
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as HelperConfig;
}

export function saveConfig(config: HelperConfig): void {
  writePrivateJson(paths.config(), config);
}

/**
 * Written to a temporary file and renamed, so a power cut mid-write cannot
 * leave a half file behind, and readable only by this user: it holds the
 * broker password and every station's token.
 */
export function writePrivateJson(file: string, value: unknown): void {
  mkdirSync(helperHome(), { recursive: true });
  const temp = `${file}.tmp`;
  writeFileSync(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  renameSync(temp, file);
  try {
    chmodSync(file, 0o600);
  } catch {
    // Windows ignores POSIX modes; the ProgramData folder ACL protects it there.
  }
}

export function readJsonOr<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}
