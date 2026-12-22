"use client";

import { useState, type CSSProperties } from "react";
import { fetchStationPricing } from "@/app/owner/ownerLookup";
import { errorMessage } from "@/lib/sanitize";
import { buildStationPricingMap, type StationPricingLike } from "@/lib/stationNames";
import { useOwnerDashboard } from "../../context/OwnerDashboardContext";
import { theme } from "../../utils/theme";

type EditingStation = { name: string; type: string; icon: string; color: string; bgColor: string };

/** A pair of prices on the form, by the station_pricing columns they are saved in. */
type RatePair = { half: string; full: string; defaults: [half: number, full: number] };

const MAX_CONTROLLERS = 4;
const CONTROLLER_DEFAULTS: Array<[number, number]> = [[75, 150], [120, 240], [165, 330], [210, 420]];

const controllerPair = (count: number): RatePair => ({
  half: `controller_${count}_half_hour`,
  full: `controller_${count}_full_hour`,
  defaults: CONTROLLER_DEFAULTS[count - 1],
});
const SINGLE_PLAYER: RatePair = { half: "single_player_half_hour_rate", full: "single_player_rate", defaults: [75, 150] };
const MULTI_PLAYER: RatePair = { half: "multi_player_half_hour_rate", full: "multi_player_rate", defaults: [150, 300] };
const STATION_DEFAULTS: Record<string, [number, number]> = { PC: [50, 100], VR: [100, 200], Steering: [75, 150] };

const COUNT_COLUMNS: Record<string, string> = {
  PC: "pc_count", PS5: "ps5_count", PS4: "ps4_count", Xbox: "xbox_count", VR: "vr_count",
  Pool: "pool_count", Snooker: "snooker_count", Arcade: "arcade_count",
  "Steering Wheel": "steering_wheel_count", "Racing Sim": "racing_sim_count",
};

/** Which prices a kind of station has: per controller, single/multi player, or one pair. */
function ratePairsFor(type: string): RatePair[] {
  if (type === "PS5" || type === "Xbox") return CONTROLLER_DEFAULTS.map((_, index) => controllerPair(index + 1));
  if (type === "PS4") return [SINGLE_PLAYER, MULTI_PLAYER];
  return [{ half: "half_hour_rate", full: "hourly_rate", defaults: STATION_DEFAULTS[type] ?? [40, 80] }];
}

/** Sets the price of one station, or of every station of its kind. */
export function StationPricingModal() {
  const { editingStation, stationPricing } = useOwnerDashboard();
  if (!editingStation) return null;

  // Starts again if the saved prices only arrive after it was opened, but not
  // on every refresh, which would throw away what is being typed.
  const saved = stationPricing[editingStation.name];
  return <PricingForm key={`${editingStation.name}:${Boolean(saved)}`} station={editingStation} saved={saved} />;
}

function PricingForm({ station, saved }: { station: EditingStation; saved?: Record<string, unknown> }) {
  const { currentCafe, currentCafeId, poweredOffStations, setEditingStation, setStationPricing, toast } =
    useOwnerDashboard();
  const pairs = ratePairsFor(station.type);
  const perController = station.type === "PS5" || station.type === "Xbox";

  const [rates, setRates] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      pairs.flatMap((pair) => [
        [pair.half, String(saved?.[pair.half] || pair.defaults[0])],
        [pair.full, String(saved?.[pair.full] || pair.defaults[1])],
      ])
    )
  );
  // One controller always has a price; the rest are offered once priced.
  const [controllers, setControllers] = useState<number[]>(() =>
    [1, 2, 3, 4].filter((count) => {
      const pair = controllerPair(count);
      return count === 1 || saved?.[pair.half] || saved?.[pair.full];
    })
  );
  const [applyToAll, setApplyToAll] = useState(false);
  const [saving, setSaving] = useState(false);

  const close = () => setEditingStation(null);
  const setRate = (column: string, value: string) => setRates((current) => ({ ...current, [column]: value }));

  const addController = () => {
    const next = [2, 3, 4].find((count) => !controllers.includes(count));
    if (next) setControllers([...controllers, next].sort());
  };
  const removeController = (count: number) => {
    const pair = controllerPair(count);
    setControllers(controllers.filter((other) => other !== count));
    setRates((current) => ({ ...current, [pair.half]: "", [pair.full]: "" }));
  };

  /** The row to save for one station of this kind. */
  const rowFor = (stationNumber: number, stationName: string) => ({
    cafe_id: currentCafeId,
    station_type: station.type,
    station_number: stationNumber,
    station_name: stationName,
    // Changing a price must not switch a powered-off station back on.
    is_active: !poweredOffStations.has(stationName),
    ...Object.fromEntries(
      pairs.flatMap((pair, index) => {
        const offered = !perController || controllers.includes(index + 1);
        return [pair.half, pair.full].map((column) => [column, offered ? parseFloat(rates[column]) || 0 : null]);
      })
    ),
  });

  const save = async () => {
    if (!currentCafeId || !currentCafe) return;
    setSaving(true);
    try {
      const [prefix, number] = station.name.split("-");
      const countColumn = COUNT_COLUMNS[station.type] ?? `${station.type.toLowerCase()}_count`;
      const count = Number((currentCafe as unknown as Record<string, unknown>)[countColumn]) || 0;
      const body = applyToAll
        ? {
            applyToAll: true,
            allPricingData: Array.from({ length: count }, (_, index) =>
              rowFor(index + 1, `${prefix}-${String(index + 1).padStart(2, "0")}`)
            ),
          }
        : { pricingData: rowFor(parseInt(number), station.name) };

      const res = await fetch("/api/station-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);

      const updated = await fetchStationPricing<StationPricingLike>(currentCafeId);
      if (updated.length > 0) setStationPricing(buildStationPricingMap(updated));

      toast.success(applyToAll ? `Pricing updated for all ${station.type} stations!` : "Pricing updated successfully!");
      close();
    } catch (err) {
      console.error("Error saving pricing:", err);
      toast.error(`Failed to save pricing: ${errorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const fieldsFor = (pair: RatePair, compact = false) => (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
      <RateField label="Half Hour (₹)" example={pair.defaults[0]} value={rates[pair.half]} onChange={(value) => setRate(pair.half, value)} compact={compact} />
      <RateField label="Full Hour (₹)" example={pair.defaults[1]} value={rates[pair.full]} onChange={(value) => setRate(pair.full, value)} compact={compact} />
    </div>
  );

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 9999, padding: 20,
        display: "flex", alignItems: "center", justifyContent: "center",
        background: "rgba(0, 0, 0, 0.75)", backdropFilter: "blur(8px)",
      }}
      onClick={close}
    >
      <div
        style={{
          width: "100%", maxWidth: 600, maxHeight: "90vh", overflow: "auto",
          background: theme.cardBackground, border: `1px solid ${theme.border}`,
          boxShadow: "0 25px 50px rgba(0, 0, 0, 0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: "32px 32px 24px", borderBottom: `1px solid ${theme.border}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 12 }}>
            <div style={{ width: 56, height: 56, background: station.bgColor, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28 }}>
              {station.icon}
            </div>
            <div>
              <h2 style={{ fontSize: 24, fontWeight: 700, color: theme.textPrimary, margin: 0, marginBottom: 4 }}>Edit {station.name}</h2>
              <p style={{ fontSize: 14, color: theme.textMuted, margin: 0 }}>Configure pricing for this station</p>
            </div>
          </div>
        </div>

        <div style={{ padding: 32 }}>
          <div style={{ marginBottom: 24 }}>
            <div style={labelStyle}>Station Name</div>
            <div style={{ ...boxStyle, color: theme.textMuted, fontSize: 15 }}>{station.name}</div>
          </div>
          <div style={{ marginBottom: 24 }}>
            <div style={labelStyle}>Station Type</div>
            <div style={boxStyle}>
              <span style={{ display: "inline-block", padding: "6px 12px", background: station.bgColor, color: station.color, fontSize: 13, fontWeight: 600 }}>
                {station.type}
              </span>
            </div>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer", marginBottom: 24, padding: 16, background: "rgba(216, 255, 60, 0.08)", border: "1px solid rgba(216, 255, 60, 0.2)" }}>
            <input
              type="checkbox"
              checked={applyToAll}
              onChange={(e) => setApplyToAll(e.target.checked)}
              style={{ width: 20, height: 20, cursor: "pointer", accentColor: theme.accent }}
            />
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: theme.textPrimary, marginBottom: 4 }}>Apply to all {station.type} stations</div>
              <div style={{ fontSize: 12, color: theme.textMuted }}>Set this pricing for all {station.type} stations in your cafe</div>
            </div>
          </label>

          {perController ? (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <h3 style={{ ...headingStyle, margin: 0 }}>Per-Controller Pricing</h3>
                {controllers.length < MAX_CONTROLLERS && (
                  <button onClick={addController} style={{ ...smallButtonStyle, background: theme.accent, color: theme.ink }}>
                    + Add Controller
                  </button>
                )}
              </div>
              {controllers.map((count) => (
                <div key={count} style={{ marginBottom: 16, padding: 16, background: theme.background, border: `1px solid ${theme.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: theme.textSecondary }}>
                      {count} Controller{count > 1 ? "s" : ""}{count === MAX_CONTROLLERS ? " (Max)" : ""}
                    </div>
                    {count > 1 && (
                      <button onClick={() => removeController(count)} style={{ ...smallButtonStyle, background: theme.danger, color: "white" }}>
                        Remove
                      </button>
                    )}
                  </div>
                  {fieldsFor(controllerPair(count), true)}
                </div>
              ))}
            </div>
          ) : (
            pairs.map((pair) => (
              <div key={pair.half} style={{ marginBottom: 24 }}>
                <h3 style={headingStyle}>
                  {pair === SINGLE_PLAYER ? "Single Player Pricing" : pair === MULTI_PLAYER ? "Multi Player Pricing" : "Pricing"}
                </h3>
                {fieldsFor(pair)}
              </div>
            ))
          )}
        </div>

        <div style={{ padding: "24px 32px", borderTop: `1px solid ${theme.border}`, display: "flex", gap: 12, justifyContent: "flex-end" }}>
          <button onClick={close} style={{ ...footerButtonStyle, background: "transparent", border: `1px solid ${theme.border}`, color: theme.textSecondary }}>
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            style={{ ...footerButtonStyle, background: theme.accent, border: "none", color: theme.ink, opacity: saving ? 0.45 : 1, cursor: saving ? "not-allowed" : "pointer" }}
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

const labelStyle: CSSProperties = { fontSize: 14, fontWeight: 600, color: theme.textSecondary, marginBottom: 8 };
const boxStyle: CSSProperties = { padding: "12px 16px", background: theme.background, border: `1px solid ${theme.border}` };
const headingStyle: CSSProperties = { fontSize: 16, fontWeight: 600, color: theme.textPrimary, margin: "0 0 12px" };
const smallButtonStyle: CSSProperties = { padding: "6px 12px", border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer" };
const footerButtonStyle: CSSProperties = { padding: "12px 24px", fontSize: 14, fontWeight: 600, cursor: "pointer" };

function RateField({ label, example, value, onChange, compact }: {
  label: string;
  example: number;
  value: string;
  onChange: (value: string) => void;
  /** Smaller, for the controller cards. */
  compact: boolean;
}) {
  return (
    <label style={{ display: "block", fontSize: compact ? 12 : 13, fontWeight: 600, color: compact ? theme.textMuted : theme.textSecondary }}>
      {label}
      <input
        type="number"
        placeholder={`e.g., ${example}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="focus:!border-[#d8ff3c]"
        style={{
          display: "block", width: "100%", marginTop: 8, outline: "none",
          padding: compact ? "10px 12px" : "12px 16px", fontSize: compact ? 14 : 15, fontWeight: 400,
          background: compact ? theme.cardBackground : theme.background,
          border: `1px solid ${theme.border}`, color: theme.textPrimary,
        }}
      />
    </label>
  );
}
