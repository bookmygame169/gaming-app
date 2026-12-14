"use client";

import { useEffect, useState } from "react";
import { Check, Headphones, Mouse, Volume2, VolumeX } from "lucide-react";
import type { KioskSettings, PageMessage } from "@/lib/kioskBridge";

const LIME = "#d8ff3c";

export type SettingMessage = Extract<
  PageMessage,
  { type: "getSettings" | "setOutput" | "setVolume" | "setMute" | "setMouseSpeed" | "setPointerPrecision" }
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
};

/** Plays the agent's part in demo mode: applies a change and says what the PC is set to now. */
export function applyDemoSetting(current: KioskSettings, message: SettingMessage): KioskSettings {
  switch (message.type) {
    case "setOutput":
      return { ...current, outputs: current.outputs.map((o) => ({ ...o, isDefault: o.id === message.id })) };
    case "setVolume":
      return { ...current, volume: Math.min(100, Math.max(0, message.value)) };
    case "setMute":
      return { ...current, muted: message.flag };
    case "setMouseSpeed":
      return { ...current, mouseSpeed: Math.min(20, Math.max(1, message.value)) };
    case "setPointerPrecision":
      return { ...current, pointerPrecision: message.flag };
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
 * Sound and mouse, the settings a player cannot reach on a locked-down PC.
 * Every value shown is what the agent reports back, not what was asked for,
 * so a change that did not take is never shown as done.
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

  // Sliders show the finger's position while dragging, not each round trip.
  const [volumeDraft, setVolumeDraft] = useState<number | null>(null);
  const [speedDraft, setSpeedDraft] = useState<number | null>(null);

  if (!settings) return <p className="py-20 text-center text-[#f2f0ea]/40">Reading this PC&apos;s settings…</p>;

  const volume = volumeDraft ?? settings.volume;
  const speed = speedDraft ?? settings.mouseSpeed;

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="border border-[#f2f0ea]/10 bg-[#111113] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Headphones size={18} color={LIME} /> Sound
        </h2>

        <p className="mt-5 text-sm uppercase tracking-[0.2em] text-[#f2f0ea]/40">Play sound through</p>
        {settings.outputs.length === 0 ? (
          <p className="mt-2 text-[#f2f0ea]/50">No speakers or headphones found. Ask at the counter.</p>
        ) : (
          <div className="mt-2 space-y-2">
            {settings.outputs.map((output) => {
              const label = splitName(output.name);
              return (
                <button
                  key={output.id}
                  type="button"
                  onClick={() => !output.isDefault && change({ type: "setOutput", id: output.id })}
                  className="flex w-full items-center justify-between border px-4 py-3 text-left"
                  style={{
                    borderColor: output.isDefault ? "rgba(216,255,60,0.6)" : "rgba(242,240,234,0.1)",
                    background: output.isDefault ? "rgba(216,255,60,0.06)" : "transparent",
                  }}
                >
                  <span>
                    <span className="font-semibold">{label.name}</span>
                    {label.detail && <span className="ml-2 text-xs text-[#f2f0ea]/40">{label.detail}</span>}
                  </span>
                  {output.isDefault && <Check size={16} color={LIME} />}
                </button>
              );
            })}
          </div>
        )}

        {volume !== null && (
          <>
            <div className="mt-6 flex items-center justify-between">
              <p className="text-sm uppercase tracking-[0.2em] text-[#f2f0ea]/40">Volume</p>
              <span className="font-mono font-bold">{settings.muted ? "Muted" : `${volume}%`}</span>
            </div>
            <div className="mt-3 flex items-center gap-4">
              <button
                type="button"
                onClick={() => change({ type: "setMute", flag: !settings.muted })}
                aria-label={settings.muted ? "Unmute" : "Mute"}
                className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#f2f0ea]/15"
                style={settings.muted ? { color: "#ff5c2b", borderColor: "rgba(255,92,43,0.5)" } : undefined}
              >
                {settings.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={volume}
                aria-label="Volume"
                onChange={(e) => {
                  const value = Number(e.target.value);
                  setVolumeDraft(value);
                  change({ type: "setVolume", value });
                }}
                onPointerUp={() => setVolumeDraft(null)}
                onBlur={() => setVolumeDraft(null)}
                className="w-full"
                style={{ accentColor: LIME }}
              />
            </div>
          </>
        )}
      </section>

      <section className="border border-[#f2f0ea]/10 bg-[#111113] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Mouse size={18} color={LIME} /> Mouse
        </h2>

        {speed !== null && (
          <>
            <div className="mt-5 flex items-center justify-between">
              <p className="text-sm uppercase tracking-[0.2em] text-[#f2f0ea]/40">Pointer speed</p>
              <span className="font-mono font-bold">
                {speed}
                <span className="text-[#f2f0ea]/40"> / 20</span>
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={speed}
              aria-label="Pointer speed"
              onChange={(e) => {
                const value = Number(e.target.value);
                setSpeedDraft(value);
                change({ type: "setMouseSpeed", value });
              }}
              onPointerUp={() => setSpeedDraft(null)}
              onBlur={() => setSpeedDraft(null)}
              className="mt-3 w-full"
              style={{ accentColor: LIME }}
            />
            <div className="mt-1 flex justify-between text-xs text-[#f2f0ea]/35">
              <span>Slower</span>
              <button type="button" onClick={() => change({ type: "setMouseSpeed", value: 10 })} className="underline">
                Windows default (10)
              </button>
              <span>Faster</span>
            </div>
          </>
        )}

        {settings.pointerPrecision !== null && (
          <label className="mt-6 flex cursor-pointer items-start justify-between gap-4">
            <span>
              <span className="font-semibold">Enhance pointer precision</span>
              <span className="mt-0.5 block text-sm text-[#f2f0ea]/45">
                Mouse acceleration. Most players turn it off for aiming.
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.pointerPrecision}
              onChange={(e) => change({ type: "setPointerPrecision", flag: e.target.checked })}
              className="mt-1 h-5 w-5 shrink-0"
              style={{ accentColor: LIME }}
            />
          </label>
        )}
      </section>

      <p className="text-center text-sm text-[#f2f0ea]/40 lg:col-span-2">
        These go back to the café&apos;s settings when your session ends.
      </p>
    </div>
  );
}
