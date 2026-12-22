"use client";

import { theme } from "../../utils/theme";
import { useOwnerDashboard } from "../../context/OwnerDashboardContext";

/** Asks before switching off a station. */
export function PowerOffStationModal() {
  const { executePowerToggle, pendingPowerToggle, setPendingPowerToggle } = useOwnerDashboard();
  if (!pendingPowerToggle) return null;

  return (
    <div
          style={{
            position: "fixed", inset: 0,
            background: "rgba(0,0,0,0.7)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "20px",
          }}
          onClick={() => setPendingPowerToggle(null)}
        >
          <div
            style={{
              background: theme.cardBackground,
              border: `1px solid ${theme.border}`,
              maxWidth: "420px",
              width: "100%",
              padding: "32px",
              boxShadow: "0 25px 50px rgba(0,0,0,0.3)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 48, textAlign: "center", marginBottom: 16 }}>⚡</div>
            <h3 style={{ fontSize: 20, fontWeight: 700, color: theme.textPrimary, textAlign: "center", marginBottom: 8 }}>
              Power Off Station?
            </h3>
            <p style={{ fontSize: 14, color: theme.textSecondary, textAlign: "center", marginBottom: 8 }}>
              Station <strong style={{ color: theme.textPrimary }}>{pendingPowerToggle.name}</strong> will be marked as offline.
            </p>
            {pendingPowerToggle.hasActiveSession && (
              <p style={{ fontSize: 13, color: "#f97316", textAlign: "center", background: "rgba(249,115,22,0.1)", border: "1px solid rgba(249,115,22,0.3)", padding: "8px 12px", marginBottom: 8 }}>
                This station has an active session in progress.
              </p>
            )}
            <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
              <button
                onClick={() => setPendingPowerToggle(null)}
                style={{
                  flex: 1, padding: "12px",
                  border: `1px solid ${theme.border}`,
                  background: "transparent", color: theme.textSecondary,
                  fontSize: 14, fontWeight: 500, cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const name = pendingPowerToggle.name;
                  setPendingPowerToggle(null);
                  void executePowerToggle(name, false);
                }}
                style={{
                  flex: 1, padding: "12px",
                  border: "none",
                  background: "#ff5c2b",
                  color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer",
                }}
              >
                Power Off
              </button>
            </div>
          </div>
        </div>
  );
}
