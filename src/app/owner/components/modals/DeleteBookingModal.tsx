"use client";

import { theme } from "../../utils/theme";
import { formatDurationLabel } from "../../utils";
import { getBookingRevenueTotal } from "@/lib/ownerRevenue";
import { useOwnerDashboard } from "../../context/OwnerDashboardContext";

/** Asks before deleting a booking, with room for a reason. */
export function DeleteBookingModal() {
  const {
  showDeleteConfirm, deleteRemark, deletingBooking, editingBooking, handleDeleteBooking, setDeleteRemark,
  setShowDeleteConfirm,
} = useOwnerDashboard();
  if (!showDeleteConfirm || !editingBooking) return null;

  return (
    <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.8)",
              backdropFilter: "blur(8px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 10000,
              padding: "20px",
            }}
            onClick={() => { if (!deletingBooking) { setShowDeleteConfirm(false); setDeleteRemark(''); } }}
          >
            <div
              style={{
                background: theme.cardBackground,
                border: `1px solid ${theme.border}`,
                maxWidth: "500px",
                width: "100%",
                boxShadow: "0 25px 50px rgba(0, 0, 0, 0.5)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div style={{ padding: "24px 28px", borderBottom: `1px solid ${theme.border}` }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: theme.textPrimary, display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 22 }}>🗑️</span>
                  Delete Booking
                </h2>
                <p style={{ margin: "6px 0 0 0", fontSize: 13, color: theme.textSecondary }}>
                  This booking will be soft-deleted. You can restore it later from the Deleted Bookings section.
                </p>
              </div>

              {/* Booking Details */}
              <div style={{ padding: "20px 28px" }}>
                <div style={{ padding: "16px", background: "rgba(15,23,42,0.6)", border: `1px solid ${theme.border}`, marginBottom: 16 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 20px" }}>
                    {[
                      { label: "Customer", value: editingBooking.customer_name || editingBooking.user_name || "Walk-in" },
                      { label: "Phone", value: editingBooking.customer_phone || editingBooking.user_phone || "—" },
                      { label: "Date", value: editingBooking.booking_date },
                      { label: "Start Time", value: editingBooking.start_time || "—" },
                      { label: "Duration", value: editingBooking.duration ? formatDurationLabel(editingBooking.duration, { long: true }) : "—" },
                      { label: "Amount", value: `₹${getBookingRevenueTotal(editingBooking).toLocaleString('en-IN')}` },
                      { label: "Status", value: editingBooking.status || "—" },
                      { label: "Booking ID", value: `#${editingBooking.id.slice(0, 8).toUpperCase()}` },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <div style={{ fontSize: 10, color: theme.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 2 }}>{label}</div>
                        <div style={{ fontSize: 13, color: theme.textPrimary, fontWeight: 500 }}>{value}</div>
                      </div>
                    ))}
                  </div>
                  {editingBooking.booking_items && editingBooking.booking_items.length > 0 && (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${theme.border}` }}>
                      <div style={{ fontSize: 10, color: theme.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 6 }}>Consoles</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {editingBooking.booking_items.map((item) => (
                          <span key={item.id} style={{ fontSize: 12, padding: "3px 10px", background: "rgba(56,189,248,0.1)", border: "1px solid rgba(56,189,248,0.2)", color: "#7dd3fc" }}>
                            {item.console} ×{item.quantity}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Remark field */}
                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: theme.textSecondary, marginBottom: 8 }}>
                    Reason for Deletion <span style={{ color: "#ff5c2b" }}>*</span>
                  </label>
                  <textarea
                    value={deleteRemark}
                    onChange={(e) => setDeleteRemark(e.target.value)}
                    placeholder="e.g. Customer cancelled, duplicate booking, wrong entry..."
                    rows={3}
                    style={{
                      width: "100%",
                      padding: "12px 14px",
                      border: `1px solid ${deleteRemark.trim() ? "rgba(56,189,248,0.4)" : "rgba(255, 92, 43,0.4)"}`,
                      background: "rgba(15,23,42,0.8)",
                      color: theme.textPrimary,
                      fontSize: 13,
                      fontFamily: "inherit",
                      resize: "vertical",
                      outline: "none",
                      transition: "border-color 0.2s",
                      boxSizing: "border-box",
                    }}
                  />
                  {!deleteRemark.trim() && (
                    <p style={{ margin: "6px 0 0", fontSize: 12, color: "#ff5c2b" }}>A reason is required to delete this booking.</p>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div style={{ padding: "16px 28px", borderTop: `1px solid ${theme.border}`, display: "flex", gap: 12, justifyContent: "flex-end" }}>
                <button
                  onClick={() => { setShowDeleteConfirm(false); setDeleteRemark(''); }}
                  disabled={deletingBooking}
                  style={{ padding: "11px 22px", background: "transparent", border: `1px solid ${theme.border}`, color: theme.textSecondary, fontSize: 14, fontWeight: 600, cursor: deletingBooking ? "not-allowed" : "pointer", opacity: deletingBooking ? 0.5 : 1 }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteBooking}
                  disabled={deletingBooking || !deleteRemark.trim()}
                  style={{
                    padding: "11px 22px",
                    background: (deletingBooking || !deleteRemark.trim()) ? "rgba(242,240,234,0.08)" : "#ff5c2b",
                    border: "none",
                    color: "#ffffff",
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: (deletingBooking || !deleteRemark.trim()) ? "not-allowed" : "pointer",
                    transition: "all 0.2s",
                  }}
                >
                  {deletingBooking ? "Deleting..." : "Delete Booking"}
                </button>
              </div>
            </div>
          </div>
  );
}
