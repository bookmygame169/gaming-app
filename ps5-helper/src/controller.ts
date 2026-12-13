import type { ConsoleDriver, ConsolePower } from "./console.ts";
import type { StationCommand } from "./commands.ts";
import { log } from "./log.ts";

/**
 * The rules for one PS5 station.
 *
 *  - Locked (no paid session): the PS5 is kept in rest mode. If anybody wakes
 *    it - the PS button on a controller, the power button - the guard sends it
 *    back to rest mode within a few seconds.
 *  - Unlocked (paid): woken when the session starts and left alone until the
 *    time is up; then it is put to rest and the station is locked again.
 *
 * The time comes from the website's unlock command. The helper keeps its own
 * countdown, the same as the PC agent, so a session still ends on time if the
 * internet drops mid-session.
 */

export type SessionState = {
  sessionId: string | null;
  /** Epoch ms when paid time runs out. */
  endsAt: number;
  openEnded: boolean;
};

export type StationReport = {
  stationName: string;
  status: "locked" | "unlocked";
  sessionId: string | null;
};

export type ControllerDeps = {
  stationName: string;
  driver: ConsoleDriver;
  now?: () => number;
  /** Tell the website (heartbeat + status topic). Only called while the PS5 answers on the network. */
  report: (report: StationReport) => void;
  /** Remember the session on disk, or forget it (null). */
  persist: (session: SessionState | null) => void;
  initialSession?: SessionState | null;
  /**
   * Tell the website the customer has finished (POST /api/stations/end-session),
   * so a member is only charged the hours they played. Called when the PS5 is
   * left in rest mode mid-session - a PS5 has no End session button.
   */
  endSessionOnServer?: () => Promise<void>;
};

/** Do not send rest mode again sooner than this: a PS5 takes a while to go to sleep. */
export const STANDBY_RETRY_MS = 20_000;
/** Do not try to wake again sooner than this after a failed or slow wake. */
export const WAKE_RETRY_MS = 30_000;
/** A paid session gets this long to wake the PS5 before the helper gives up retrying. */
export const WAKE_WINDOW_MS = 2 * 60_000;
/**
 * A PS5 left in rest mode this long during a session means the customer has
 * finished: the session ends and the station locks. Long enough to survive a
 * quick restart of the console, short enough that a member is not charged for
 * much time they did not play.
 */
export const REST_ENDS_SESSION_MS = 3 * 60_000;

export class StationController {
  readonly stationName: string;
  private readonly driver: ConsoleDriver;
  private readonly now: () => number;
  private readonly report: (report: StationReport) => void;
  private readonly persist: (session: SessionState | null) => void;
  private readonly endSessionOnServer: (() => Promise<void>) | null;

  private session: SessionState | null;
  private sessionStartedAt = 0;
  private power: ConsolePower = "unreachable";
  private lastStandbyAt = 0;
  private lastWakeAt = 0;
  private busy = false;
  private announcedUnreachable = false;
  /** The PS5 has been seen on during this session (so rest mode means "finished", not "never woke"). */
  private seenAwake = false;
  /** When the PS5 was first seen in rest mode, mid-session; 0 while it is on. */
  private restingSince = 0;

  constructor(deps: ControllerDeps) {
    this.stationName = deps.stationName;
    this.driver = deps.driver;
    this.now = deps.now ?? Date.now;
    this.report = deps.report;
    this.persist = deps.persist;
    this.endSessionOnServer = deps.endSessionOnServer ?? null;

    const restored = deps.initialSession ?? null;
    this.session = restored && restored.endsAt > this.now() ? restored : null;
    if (restored && !this.session) this.persist(null);
    if (this.session) {
      // It was running before the helper restarted.
      this.seenAwake = true;
      log.info(
        `[${this.stationName}] Resuming session ${this.session.sessionId ?? "(none)"} ` +
          `with ${Math.round((this.session.endsAt - this.now()) / 1000)}s left.`
      );
    }
  }

  get status(): StationReport {
    return {
      stationName: this.stationName,
      status: this.session ? "unlocked" : "locked",
      sessionId: this.session?.sessionId ?? null,
    };
  }

  get lastPower(): ConsolePower {
    return this.power;
  }

  get secondsLeft(): number | null {
    return this.session ? Math.max(0, Math.round((this.session.endsAt - this.now()) / 1000)) : null;
  }

  /** A command that has already passed the signature and replay checks. */
  async handle(command: StationCommand): Promise<void> {
    const action = command.action.trim().toLowerCase();

    if (action === "unlock") {
      const seconds = command.duration_seconds ?? 0;
      if (seconds <= 0) {
        log.warn(`[${this.stationName}] Ignoring an unlock with no time on it.`);
        return;
      }
      this.session = {
        sessionId: command.session_id ?? null,
        endsAt: this.now() + seconds * 1000,
        openEnded: command.open_ended === true,
      };
      this.sessionStartedAt = this.now();
      this.lastWakeAt = 0;
      this.seenAwake = false;
      this.restingSince = 0;
      this.persist(this.session);
      log.info(
        `[${this.stationName}] UNLOCK session=${this.session.sessionId ?? "(none)"} for ${seconds}s` +
          (this.session.openEnded ? " (unlimited plan; that is a backstop)" : "")
      );
      this.emit();
      await this.tryWake();
      return;
    }

    if (action === "lock") {
      log.info(`[${this.stationName}] LOCK`);
      await this.endSession("locked by the website");
      return;
    }

    if (action === "warn") {
      // A PS5 in use has no screen of ours to draw on. The website already
      // alerts the café; nothing to do here.
      log.info(`[${this.stationName}] WARN ${command.remaining_seconds ?? 0}s left (nothing shown on a PS5).`);
      return;
    }

    if (action === "restart") {
      log.info(`[${this.stationName}] Restart requested; the helper is updated by hand, so ignoring.`);
      return;
    }

    log.warn(`[${this.stationName}] Unknown action '${command.action}' ignored.`);
  }

  /** Called every few seconds: checks the PS5 and enforces the rules. */
  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      if (this.session && this.now() >= this.session.endsAt) {
        await this.endSession("time is up");
        return;
      }

      const result = await this.driver.probe();
      this.power = result.power;

      if (result.power === "unreachable") {
        // No heartbeat: the dashboard then shows the station offline, and the
        // QR flow will not take money for a console it cannot switch on.
        if (!this.announcedUnreachable) {
          log.warn(
            `[${this.stationName}] The PS5 is not answering on the network. Check it is plugged in, ` +
              `on the same network, and that "Enable turning on PS5 from network" is on.`
          );
          this.announcedUnreachable = true;
        }
        return;
      }
      if (this.announcedUnreachable) {
        log.info(`[${this.stationName}] The PS5 is answering again (${result.power}).`);
        this.announcedUnreachable = false;
      }

      if (!this.session) {
        if (result.power === "awake") await this.tryStandby("woken without a paid session");
        return;
      }

      if (result.power === "awake") {
        this.seenAwake = true;
        this.restingSince = 0;
        return;
      }

      // In rest mode, mid-session.
      if (!this.seenAwake) {
        // The first wake can be lost (the PS5 was still going to sleep from the
        // last session). Keep trying for a short while after a session starts.
        // A PS5 that never came on is not "finished": the session is left to
        // run so staff can sort it out, rather than ending paid time unused.
        if (this.now() - this.sessionStartedAt < WAKE_WINDOW_MS) await this.tryWake();
        return;
      }

      if (this.restingSince === 0) {
        this.restingSince = this.now();
        log.info(`[${this.stationName}] The PS5 went into rest mode mid-session.`);
        return;
      }
      if (this.now() - this.restingSince >= REST_ENDS_SESSION_MS) {
        await this.finishFromRestMode();
      }
    } finally {
      this.busy = false;
    }
  }

  /** The customer put the PS5 to rest and left it: they have finished. */
  private async finishFromRestMode(): Promise<void> {
    if (this.endSessionOnServer) {
      try {
        await this.endSessionOnServer();
      } catch (err) {
        // Lock anyway: the website's own timer and the staff can settle it,
        // but an unlocked station with nobody at it must not stay that way.
        log.warn(`[${this.stationName}] Could not tell the website the session ended: ${(err as Error).message}`);
      }
    }
    await this.endSession(`left in rest mode for ${REST_ENDS_SESSION_MS / 60_000} minutes`);
  }

  private async endSession(reason: string): Promise<void> {
    const had = this.session;
    this.session = null;
    this.persist(null);
    if (had) log.info(`[${this.stationName}] Session ${had.sessionId ?? "(none)"} over: ${reason}.`);
    this.emit();
    this.lastStandbyAt = 0;
    await this.tryStandby(reason);
  }

  private async tryStandby(reason: string): Promise<void> {
    if (this.now() - this.lastStandbyAt < STANDBY_RETRY_MS) return;
    this.lastStandbyAt = this.now();
    try {
      log.info(`[${this.stationName}] Putting the PS5 in rest mode (${reason}).`);
      await this.driver.standby();
      this.power = "standby";
    } catch (err) {
      log.warn(`[${this.stationName}] Rest mode failed: ${(err as Error).message}. Will retry.`);
    }
  }

  private async tryWake(): Promise<void> {
    if (this.lastWakeAt !== 0 && this.now() - this.lastWakeAt < WAKE_RETRY_MS) return;
    this.lastWakeAt = this.now();
    try {
      log.info(`[${this.stationName}] Waking the PS5.`);
      await this.driver.wake();
    } catch (err) {
      log.warn(`[${this.stationName}] Wake failed: ${(err as Error).message}. Will retry.`);
    }
  }

  /** Tell the website at once whenever the station locks or unlocks. */
  private emit(): void {
    this.report(this.status);
  }

  /** For the periodic heartbeat: only while the PS5 answers. */
  shouldHeartbeat(): boolean {
    return this.power !== "unreachable";
  }
}
