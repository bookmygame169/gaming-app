import { createRequire } from "node:module";

/**
 * Talking to one PS5 over the café network.
 *
 * Uses playactor (ISC licence), which speaks Sony's Remote Play protocol: a
 * UDP "search" to see whether the console is awake or in rest mode, a UDP
 * "wakeup" carrying the pairing key, and a short Remote Play connection to
 * send it to rest mode. The PS5 needs "Enable turning on PS5 from network"
 * and Remote Play switched on, and must be paired once (see `pair`).
 */

export type ConsolePower = "awake" | "standby" | "unreachable";

export type ProbeResult = {
  power: ConsolePower;
  hostId?: string;
  name?: string;
  type?: string;
  systemVersion?: string;
};

export interface ConsoleDriver {
  probe(): Promise<ProbeResult>;
  wake(): Promise<void>;
  standby(): Promise<void>;
}

const require = createRequire(import.meta.url);

type DiscoveredDevice = {
  address: { address: string };
  id: string;
  name: string;
  status: string;
  type: string;
  systemVersion: string;
};

type DeviceConnection = { standby(): Promise<void>; close(): Promise<void> };

type PendingDeviceLike = {
  discover(): Promise<DiscoveredDevice>;
  wake(): Promise<void>;
  openConnection(config: { intent: number }): Promise<DeviceConnection>;
};

const playactor = {
  PendingDevice: require("playactor/dist/device/pending.js").PendingDevice as new (
    description: string,
    predicate: (device: DiscoveredDevice) => boolean,
    networkConfig: object,
    discoveryConfig: object,
    discoveryFactory: unknown,
    credentials: unknown
  ) => PendingDeviceLike,
  CredentialManager: require("playactor/dist/credentials.js").CredentialManager as new (
    requester: unknown,
    storage: unknown
  ) => unknown,
  DiskCredentialsStorage: require("playactor/dist/credentials/disk-storage.js")
    .DiskCredentialsStorage as new (file: string) => unknown,
  RejectingCredentialRequester: require("playactor/dist/credentials/rejecting-requester.js")
    .RejectingCredentialRequester as new () => unknown,
  StandardDiscoveryNetworkFactory: require("playactor/dist/discovery/standard.js")
    .StandardDiscoveryNetworkFactory as unknown,
  ConnectionIntent: require("playactor/dist/device/model.js").ConnectionIntent as { STANDBY: number },
  DeviceStatus: require("playactor/dist/discovery/model.js").DeviceStatus as { AWAKE: string; STANDBY: string },
  cliPath: () => require.resolve("playactor/dist/cli/index.js"),
};

export const playactorCliPath = playactor.cliPath;

/** How long to wait for a PS5 to answer a search before calling it unreachable. */
const PROBE_TIMEOUT_MS = 4000;
const STANDBY_TIMEOUT_MS = 30000;

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000}s`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export class PlayactorConsole implements ConsoleDriver {
  private readonly host: string;
  private readonly credentialsFile: string;

  constructor(host: string, credentialsFile: string) {
    this.host = host;
    this.credentialsFile = credentialsFile;
  }

  /** A fresh device each time: playactor caches what it found, and we want the console's state now. */
  private device(timeoutMillis = PROBE_TIMEOUT_MS): PendingDeviceLike {
    const credentials = new playactor.CredentialManager(
      new playactor.RejectingCredentialRequester(),
      new playactor.DiskCredentialsStorage(this.credentialsFile)
    );
    return new playactor.PendingDevice(
      `PS5 at ${this.host}`,
      (device) => device.address.address === this.host,
      {},
      { deviceIp: this.host, timeoutMillis, pingIntervalMillis: 1000, uniqueDevices: true },
      playactor.StandardDiscoveryNetworkFactory,
      credentials
    );
  }

  async probe(): Promise<ProbeResult> {
    try {
      const found = await withTimeout(this.device().discover(), PROBE_TIMEOUT_MS + 1000, "search");
      return {
        power: found.status === playactor.DeviceStatus.AWAKE ? "awake" : "standby",
        hostId: found.id,
        name: found.name,
        type: found.type,
        systemVersion: found.systemVersion,
      };
    } catch {
      return { power: "unreachable" };
    }
  }

  async wake(): Promise<void> {
    await withTimeout(this.device().wake(), 15000, "wake");
  }

  async standby(): Promise<void> {
    const device = this.device();
    const found = await withTimeout(device.discover(), PROBE_TIMEOUT_MS + 1000, "search");
    if (found.status === playactor.DeviceStatus.STANDBY) return;

    const connection = await withTimeout(
      device.openConnection({ intent: playactor.ConnectionIntent.STANDBY }),
      STANDBY_TIMEOUT_MS,
      "connecting to send rest mode"
    );
    try {
      await withTimeout(connection.standby(), STANDBY_TIMEOUT_MS, "rest mode");
    } finally {
      await connection.close().catch(() => undefined);
    }
  }
}
