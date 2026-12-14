"use client";

import { useEffect, useState } from "react";
import { Check, Crosshair, Headphones, Mic, MicOff, Monitor, Moon, Mouse, RotateCcw, Sun, Volume2, VolumeX } from "lucide-react";
import type { KioskSettings, PageMessage } from "@/lib/kioskBridge";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

export type SettingMessage = Extract<
  PageMessage,
  {
    type:
      | "getSettings"
      | "setOutput"
      | "setVolume"
      | "setMute"
      | "setMouseSpeed"
      | "setPointerPrecision"
      | "setMicVolume"
      | "setMicMute"
      | "setBrightness"
      | "setNightLight"
      | "setSwapButtons"
      | "setDoubleClick"
      | "setScrollLines";
  }
>;

/** What a demo PC starts with. */
export const DEMO_SETTINGS: KioskSettings = {
  type: "settings",
  outputs: [
    { id: "spk", name: "Speakers (Realtek(R) Audio)", isDefault: true },
    { id: "hp", name: "Headphones (HyperX Cloud II)", isDefault: false },
    { id: "mon", name: "LG ULTRAGEAR (NVIDIA High Definition Audio)", isDefault: false },
  ],
  volume: 60,
  muted: false,
  mouseSpeed: 10,
  pointerPrecision: true,
  micVolume: 70,
  micMuted: false,
  brightness: 100,
  nightLight: 0,
  swapButtons: false,
  doubleClickMs: 500,
  scrollLines: 3,
};

/** One-tap looks for the screen; the sliders fine-tune from there. */
const DISPLAY_PRESETS = [
  { name: "Normal", brightness: 100, nightLight: 0, swatch: "linear-gradient(135deg,#f2f0ea,#9fb4ff)" },
  { name: "Evening", brightness: 85, nightLight: 40, swatch: "linear-gradient(135deg,#f2dcc0,#c8a37a)" },
  { name: "Late night", brightness: 65, nightLight: 80, swatch: "linear-gradient(135deg,#c79a6a,#6b4a2c)" },
];

/**
 * One tap sets several things at once. Each lists only what it changes, so
 * "is it on?" compares just those values with what the PC reports.
 */
type Setup = {
  id: string;
  name: string;
  detail: string;
  icon: typeof Crosshair;
  values: Partial<Pick<KioskSettings, "brightness" | "nightLight" | "mouseSpeed" | "pointerPrecision" | "swapButtons" | "doubleClickMs" | "scrollLines" | "volume">>;
};

export const SETUPS: Setup[] = [
  {
    id: "aim",
    name: "Competitive",
    detail: "No mouse acceleration, full brightness",
    icon: Crosshair,
    values: { pointerPrecision: false, mouseSpeed: 10, brightness: 100, nightLight: 0 },
  },
  {
    id: "night",
    name: "Late night",
    detail: "Dimmer, warmer screen and quieter sound",
    icon: Moon,
    values: { brightness: 65, nightLight: 80, volume: 35 },
  },
  {
    id: "default",
    name: "Café default",
    detail: "Everything back to how the café set it",
    icon: RotateCcw,
    values: { brightness: 100, nightLight: 0, mouseSpeed: 10, pointerPrecision: true, swapButtons: false, doubleClickMs: 500, scrollLines: 3 },
  },
];

/** The messages that put a setup on this PC, skipping what it cannot change. */
export function setupMessages(setup: Setup, settings: KioskSettings): SettingMessage[] {
  const v = setup.values;
  const out: SettingMessage[] = [];
  if (v.brightness !== undefined && v.brightness !== null && settings.brightness !== null) out.push({ type: "setBrightness", value: v.brightness });
  if (v.nightLight !== undefined && v.nightLight !== null && settings.brightness !== null) out.push({ type: "setNightLight", value: v.nightLight });
  if (v.mouseSpeed !== undefined && v.mouseSpeed !== null && settings.mouseSpeed !== null) out.push({ type: "setMouseSpeed", value: v.mouseSpeed });
  if (v.pointerPrecision !== undefined && v.pointerPrecision !== null && settings.pointerPrecision !== null) out.push({ type: "setPointerPrecision", flag: v.pointerPrecision });
  if (v.swapButtons !== undefined) out.push({ type: "setSwapButtons", flag: v.swapButtons });
  if (v.doubleClickMs !== undefined && v.doubleClickMs !== null && settings.doubleClickMs !== null) out.push({ type: "setDoubleClick", value: v.doubleClickMs });
  if (v.scrollLines !== undefined && v.scrollLines !== null && settings.scrollLines !== null) out.push({ type: "setScrollLines", value: v.scrollLines });
  if (v.volume !== undefined && v.volume !== null && settings.volume !== null) out.push({ type: "setVolume", value: v.volume });
  return out;
}

/** True when every value the setup cares about (and the PC reports) matches. */
export function setupIsOn(setup: Setup, settings: KioskSettings): boolean {
  let compared = 0;
  for (const [key, want] of Object.entries(setup.values)) {
    const have = settings[key as keyof KioskSettings];
    if (have === null || have === undefined) continue;
    compared += 1;
    if (key === "nightLight" ? (have ?? 0) !== want : have !== want) return false;
  }
  return compared > 0;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Plays the agent's part in demo mode: applies a change and says what the PC is set to now. */
export function applyDemoSetting(current: KioskSettings, message: SettingMessage): KioskSettings {
  switch (message.type) {
    case "setOutput":
      return { ...current, outputs: current.outputs.map((o) => ({ ...o, isDefault: o.id === message.id })) };
    case "setVolume":
      return { ...current, volume: clamp(message.value, 0, 100) };
    case "setMute":
      return { ...current, muted: message.flag };
    case "setMouseSpeed":
      return { ...current, mouseSpeed: clamp(message.value, 1, 20) };
    case "setPointerPrecision":
      return { ...current, pointerPrecision: message.flag };
    case "setMicVolume":
      return { ...current, micVolume: clamp(message.value, 0, 100) };
    case "setMicMute":
      return { ...current, micMuted: message.flag };
    case "setBrightness":
      return { ...current, brightness: clamp(message.value, 50, 100) };
    case "setNightLight":
      return { ...current, nightLight: clamp(message.value, 0, 100) };
    case "setSwapButtons":
      return { ...current, swapButtons: message.flag };
    case "setDoubleClick":
      return { ...current, doubleClickMs: clamp(message.value, 200, 900) };
    case "setScrollLines":
      return { ...current, scrollLines: clamp(message.value, 1, 20) };
    default:
      return current;
  }
}

/** "Headphones (HyperX Cloud II)" → { name: "Headphones", detail: "HyperX Cloud II" }. */
function splitName(name: string): { name: string; detail: string | null } {
  const at = name.indexOf(" (");
  return at > 0 && name.endsWith(")") ? { name: name.slice(0, at), detail: name.slice(at + 2, -1) } : { name, detail: null };
}

/**
 * Display, sound and mouse: the settings a player cannot reach on a
 * locked-down PC. Every value shown is what the agent reports back, not what
 * was asked for, so a change that did not take is never shown as done.
 */
export function SettingsTab({
  settings,
  change,
}: {
  settings: KioskSettings | null;
  change: (message: SettingMessage) => void;
}) {
  // Ask once on open; the agent answers with the PC's current values.
  useEffect(() => {
    change({ type: "getSettings" });
  }, [change]);

  if (!settings) return <p className="py-20 text-center text-[#9b9a94]">Reading this PC&apos;s settings…</p>;

  const displayOk = settings.brightness !== null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[clamp(2.2rem,2.7vw,3.25rem)] uppercase leading-none" style={{ fontStretch: "120%" }}>Settings</h1>
        <p className="text-[#9b9a94]">Set this PC up the way you play. Everything goes back to the café&apos;s settings when your session ends.</p>
      </div>

      <section>
        <h2 className="mb-3 k-display k-h2 text-[1.4rem] uppercase leading-none text-[#f2f0ea]">Quick setups</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {SETUPS.map((setup) => {
            const on = setupIsOn(setup, settings);
            const Icon = setup.icon;
            return (
              <button
                key={setup.id}
                type="button"
                onClick={() => setupMessages(setup, settings).forEach(change)}
                className="group flex items-center gap-4 border p-5 text-left transition-all hover:-translate-y-0.5 hover:border-[#d8ff3c]/50"
                style={{
                  borderColor: on ? "rgba(216,255,60,0.6)" : "rgba(242,240,234,0.1)",
                  background: on ? "radial-gradient(120% 120% at 0% 0%, rgba(216,255,60,0.12), #111113 60%)" : "#111113",
                }}
              >
                <span
                  className="flex h-12 w-12 shrink-0 items-center justify-center transition-transform group-hover:scale-105"
                  style={on ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(216,255,60,0.1)", color: LIME }}
                >
                  <Icon size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold">{setup.name}</span>
                  <span className="block text-sm text-[#9b9a94]">{setup.detail}</span>
                </span>
                {on && (
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: LIME }}>
                    <Check size={13} strokeWidth={3} /> On
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Panel icon={<Monitor size={18} color={LIME} />} title="Display" subtitle="Brightness and night light">
          {displayOk ? (
            <>
              <div className="mt-5 grid grid-cols-3 gap-2">
                {DISPLAY_PRESETS.map((preset) => {
                  const on = settings.brightness === preset.brightness && (settings.nightLight ?? 0) === preset.nightLight;
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        change({ type: "setBrightness", value: preset.brightness });
                        change({ type: "setNightLight", value: preset.nightLight });
                      }}
                      className="flex flex-col items-center gap-1.5 border px-2 py-3 text-xs font-semibold transition-colors hover:border-[#d8ff3c]/40"
                      style={{
                        borderColor: on ? "rgba(216,255,60,0.6)" : "rgba(242,240,234,0.1)",
                        background: on ? "rgba(216,255,60,0.06)" : "transparent",
                        color: on ? LIME : "rgba(242,240,234,0.7)",
                      }}
                    >
                      <span className="h-5 w-8 border border-white/20" style={{ background: preset.swatch }} />
                      {preset.name}
                    </button>
                  );
                })}
              </div>
              <Slider
                label="Brightness"
                icon={<Sun size={15} />}
                value={settings.brightness!}
                min={50}
                max={100}
                step={5}
                show={(v) => `${v}%`}
                onChange={(value) => change({ type: "setBrightness", value })}
              />
              <Slider
                label="Night light"
                icon={<Moon size={15} />}
                value={settings.nightLight ?? 0}
                min={0}
                max={100}
                step={10}
                show={(v) => (v === 0 ? "Off" : `${v}%`)}
                onChange={(value) => change({ type: "setNightLight", value })}
                hint="Warmer colours, easier on the eyes late at night."
              />
              {(settings.brightness !== 100 || (settings.nightLight ?? 0) !== 0) && (
                <ResetLink
                  onClick={() => {
                    change({ type: "setBrightness", value: 100 });
                    change({ type: "setNightLight", value: 0 });
                  }}
                />
              )}
            </>
          ) : (
            <p className="mt-4 text-sm text-[#9b9a94]">This screen does not allow brightness changes. Use the buttons on the monitor.</p>
          )}
        </Panel>

        <Panel icon={<Headphones size={18} color={LIME} />} title="Sound" subtitle="Speakers, headset and mic">
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-[#9b9a94]">Play sound through</p>
          {settings.outputs.length === 0 ? (
            <p className="mt-2 text-[#9b9a94]">No speakers or headphones found. Ask at the counter.</p>
          ) : (
            <div className="mt-2 space-y-2">
              {settings.outputs.map((output) => {
                const label = splitName(output.name);
                return (
                  <button
                    key={output.id}
                    type="button"
                    onClick={() => !output.isDefault && change({ type: "setOutput", id: output.id })}
                    className="flex w-full items-center justify-between border px-4 py-3 text-left transition-colors hover:border-[#d8ff3c]/40"
                    style={{
                      borderColor: output.isDefault ? "rgba(216,255,60,0.6)" : "rgba(242,240,234,0.1)",
                      background: output.isDefault ? "rgba(216,255,60,0.06)" : "transparent",
                    }}
                  >
                    <span className="min-w-0">
                      <span className="font-semibold">{label.name}</span>
                      {label.detail && <span className="ml-2 truncate text-xs text-[#9b9a94]">{label.detail}</span>}
                    </span>
                    {output.isDefault && <Check size={16} color={LIME} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          <TestSound muted={settings.muted} />

          {settings.volume !== null && (
            <Slider
              label="Volume"
              value={settings.volume}
              min={0}
              max={100}
              step={2}
              muted={settings.muted}
              show={(v) => (settings.muted ? "Muted" : `${v}%`)}
              onChange={(value) => change({ type: "setVolume", value })}
              button={{
                icon: settings.muted ? <VolumeX size={17} /> : <Volume2 size={17} />,
                label: settings.muted ? "Unmute" : "Mute",
                active: settings.muted,
                onClick: () => change({ type: "setMute", flag: !settings.muted }),
              }}
            />
          )}

          {settings.micVolume !== null && (
            <Slider
              label="Microphone"
              value={settings.micVolume}
              min={0}
              max={100}
              step={2}
              muted={settings.micMuted}
              show={(v) => (settings.micMuted ? "Muted" : `${v}%`)}
              onChange={(value) => change({ type: "setMicVolume", value })}
              button={{
                icon: settings.micMuted ? <MicOff size={17} /> : <Mic size={17} />,
                label: settings.micMuted ? "Unmute microphone" : "Mute microphone",
                active: settings.micMuted,
                onClick: () => change({ type: "setMicMute", flag: !settings.micMuted }),
              }}
            />
          )}
        </Panel>

        <Panel icon={<Mouse size={18} color={LIME} />} title="Mouse" subtitle="Speed, buttons and scrolling">
          {settings.mouseSpeed !== null && (
            <Slider
              label="Pointer speed"
              value={settings.mouseSpeed}
              min={1}
              max={20}
              step={1}
              show={(v) => `${v} / 20`}
              onChange={(value) => change({ type: "setMouseSpeed", value })}
              ends={["Slower", "Faster"]}
            />
          )}
          {settings.pointerPrecision !== null && (
            <Toggle
              label="Enhance pointer precision"
              hint="Mouse acceleration. Most players turn it off for aiming."
              on={settings.pointerPrecision}
              onChange={(flag) => change({ type: "setPointerPrecision", flag })}
            />
          )}
          <Toggle
            label="Left-handed"
            hint="Swaps the left and right buttons."
            on={settings.swapButtons}
            onChange={(flag) => change({ type: "setSwapButtons", flag })}
          />
          {settings.doubleClickMs !== null && (
            // Shown as speed (fast on the right), stored as Windows' delay in ms.
            <Slider
              label="Double-click speed"
              value={1100 - settings.doubleClickMs}
              min={200}
              max={900}
              step={50}
              show={(v) => `${1100 - v} ms`}
              onChange={(value) => change({ type: "setDoubleClick", value: 1100 - value })}
              ends={["Slower", "Faster"]}
            />
          )}
          {settings.scrollLines !== null && (
            <Slider
              label="Scroll wheel"
              value={settings.scrollLines}
              min={1}
              max={10}
              step={1}
              show={(v) => `${v} line${v === 1 ? "" : "s"}`}
              onChange={(value) => change({ type: "setScrollLines", value })}
            />
          )}
          {(settings.mouseSpeed !== 10 || settings.swapButtons) && (
            <ResetLink
              label="Windows default speed and buttons"
              onClick={() => {
                change({ type: "setMouseSpeed", value: 10 });
                change({ type: "setSwapButtons", flag: false });
              }}
            />
          )}
        </Panel>
      </div>
    </div>
  );
}

function Panel({ icon, title, subtitle, children }: { icon: React.ReactNode; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="border border-[#232327] bg-[#111113] p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center bg-[#d8ff3c]/10">{icon}</span>
        <div>
          <h2 className="text-lg font-bold leading-tight">{title}</h2>
          <p className="text-xs text-[#9b9a94]">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/**
 * A slider that follows the finger while dragging and otherwise shows what
 * the PC reports. The track is drawn filled up to the value.
 */
function Slider({
  label,
  icon,
  value,
  min,
  max,
  step,
  show,
  onChange,
  hint,
  ends,
  muted = false,
  button,
}: {
  label: string;
  icon?: React.ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  show: (value: number) => string;
  onChange: (value: number) => void;
  hint?: string;
  ends?: [string, string];
  muted?: boolean;
  button?: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void };
}) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const pct = ((shown - min) / (max - min)) * 100;
  const color = muted ? "rgba(242,240,234,0.35)" : LIME;
  return (
    <div className="mt-6">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#9b9a94]">
          {icon}
          {label}
        </p>
        <span className="font-mono text-sm font-bold" style={{ color: muted ? ORANGE : "#f2f0ea" }}>
          {show(shown)}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        {button && (
          <button
            type="button"
            onClick={button.onClick}
            aria-label={button.label}
            title={button.label}
            className="flex h-10 w-10 shrink-0 items-center justify-center border transition-colors"
            style={button.active ? { color: ORANGE, borderColor: "rgba(255,92,43,0.5)" } : { borderColor: "rgba(242,240,234,0.15)" }}
          >
            {button.icon}
          </button>
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={shown}
          aria-label={label}
          onChange={(e) => {
            const next = Number(e.target.value);
            setDraft(next);
            onChange(next);
          }}
          onPointerUp={() => setDraft(null)}
          onBlur={() => setDraft(null)}
          className="k-range w-full"
          style={{ background: `linear-gradient(to right, ${color} ${pct}%, rgba(242,240,234,0.12) ${pct}%)` }}
        />
      </div>
      {ends && (
        <div className="mt-1.5 flex justify-between text-[11px] text-[#9b9a94]">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      )}
      {hint && <p className="mt-1.5 text-xs text-[#9b9a94]">{hint}</p>}
    </div>
  );
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="mt-6 flex w-full items-center justify-between gap-4 text-left">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="mt-0.5 block text-xs text-[#9b9a94]">{hint}</span>
      </span>
      <span className="relative h-6 w-11 shrink-0 transition-colors" style={{ background: on ? LIME : "rgba(242,240,234,0.15)" }}>
        <span className="absolute top-1 h-4 w-4 transition-all" style={{ left: on ? "1.5rem" : "0.25rem", background: on ? "#0b0b0c" : "#f2f0ea" }} />
      </span>
    </button>
  );
}

function ResetLink({ onClick, label = "Back to normal" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="mt-5 flex items-center gap-1.5 text-xs font-semibold text-[#9b9a94] hover:text-[#f2f0ea]">
      <RotateCcw size={12} />
      {label}
    </button>
  );
}

/**
 * Plays a short chime through whatever this PC is set to play sound on, so
 * a customer can check the headset after switching to it. Made in the page
 * (Web Audio), so it needs nothing from the lock agent.
 */
function TestSound({ muted }: { muted: boolean }) {
  const [playing, setPlaying] = useState(false);
  const play = () => {
    if (playing) return;
    try {
      const AudioContextClass =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      // Three rising notes, about a second in all.
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + i * 0.18;
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
        osc.connect(gain).connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.55);
      });
      setPlaying(true);
      window.setTimeout(() => {
        setPlaying(false);
        void ctx.close();
      }, 1100);
    } catch {
      // No sound to play is not worth an error on screen.
    }
  };
  return (
    <div className="mt-3 flex items-center gap-3">
      <button
        type="button"
        onClick={play}
        className="flex items-center gap-2 border px-3.5 py-2 text-sm font-semibold transition-colors hover:border-[#d8ff3c]/60"
        style={{ borderColor: playing ? LIME : "rgba(242,240,234,0.15)", color: playing ? LIME : "rgba(242,240,234,0.8)" }}
      >
        <Volume2 size={15} className={playing ? "animate-pulse" : ""} />
        {playing ? "Playing…" : "Play a test sound"}
      </button>
      <span className="text-xs text-[#9b9a94]">{muted ? "Sound is muted: unmute to hear it." : "Hear it? You are set."}</span>
    </div>
  );
}
