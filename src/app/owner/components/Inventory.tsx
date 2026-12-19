// Inventory Management Component
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  X,
  Check,
  AlertCircle,
  Loader2,
  Coffee,
  Cookie,
  Gift,
  GlassWater,
  Store,
  ChartColumn,
  Download,
  Plus,
  Minus,
  Search,
  PackageOpen,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
} from "lucide-react";
import InventoryAnalytics from "./InventoryAnalytics";
import { ItemPhotoField } from "./ItemPhotoField";
import { GhostButton } from "./consoleUi";
import "./shop.css";
import { fetchInventory, fetchOrdersInRange } from "@/app/owner/ownerLookup";
import { ownerApi } from "@/app/owner/ownerApi";
import {
  InventoryItem,
  InventoryCategory,
  BookingOrder,
  CATEGORY_LABELS,
} from "@/types/inventory";

interface InventoryProps {
  cafeId: string;
}

const CATEGORY_CONFIG: Record<
  InventoryCategory,
  { icon: React.ReactNode; color: string; emoji: string }
> = {
  snacks: {
    icon: <Cookie className="w-4 h-4" />,
    color: "#ff5c2b",
    emoji: "🍿",
  },
  cold_drinks: {
    icon: <GlassWater className="w-4 h-4" />,
    color: "#d8ff3c",
    emoji: "🥤",
  },
  hot_drinks: {
    icon: <Coffee className="w-4 h-4" />,
    color: "#ff5c2b",
    emoji: "☕",
  },
  combo: { icon: <Gift className="w-4 h-4" />, color: "#d8ff3c", emoji: "🎁" },
};

const LOW_STOCK_THRESHOLD = 5;

function parseNonNegativeNumber(value: string, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseNonNegativeInteger(value: string, fallback = 0): number {
  return Math.floor(parseNonNegativeNumber(value, fallback));
}

export default function Inventory({ cafeId }: InventoryProps) {
  const [activeTab, setActiveTab] = useState<"items" | "analytics">("items");
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<
    InventoryCategory | "all"
  >("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [sold7d, setSold7d] = useState<Record<string, number>>({});

  // Quick add
  const [quickName, setQuickName] = useState("");
  const [quickPrice, setQuickPrice] = useState("");
  const [quickQty, setQuickQty] = useState("");
  const [quickCost, setQuickCost] = useState("");
  const [quickCat, setQuickCat] = useState<InventoryCategory>("snacks");
  const [quickSaving, setQuickSaving] = useState(false);
  // The design's add row is folded away until asked for, rather than standing
  // above the table on every visit.
  const [addOpen, setAddOpen] = useState(false);

  // Modal
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    category: "snacks" as InventoryCategory,
    price: "",
    cost_price: "",
    stock_quantity: "",
    is_available: true,
    image_url: "",
  });

  const loadItems = useCallback(async () => {
    // The cafe arrives a tick after the first render, and the lookup rejects an
    // empty id — which is a 400 in the console on every visit to this tab.
    if (!cafeId) return;
    try {
      setLoading(true);
      setItems(await fetchInventory<InventoryItem>(cafeId));
    } catch (err) {
      console.error("Error loading inventory:", err);
      setError("Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, [cafeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    loadItems();
  }, [loadItems]);

  // Seven days of counter sales, tallied per item. Failure is quiet on purpose:
  // this decorates the table, and an inventory list that will not load because
  // a sales query timed out is worse than one without a trend column.
  useEffect(() => {
    if (!cafeId) return;
    let cancelled = false;
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 7);
    fetchOrdersInRange<BookingOrder>(
      cafeId,
      start.toISOString(),
      end.toISOString(),
    )
      .then((orders) => {
        if (cancelled) return;
        const tally: Record<string, number> = {};
        for (const order of orders) {
          if (!order.inventory_item_id) continue;
          tally[order.inventory_item_id] =
            (tally[order.inventory_item_id] || 0) + (order.quantity || 0);
        }
        setSold7d(tally);
      })
      .catch(() => {
        /* the column simply stays empty */
      });
    return () => {
      cancelled = true;
    };
  }, [cafeId]);

  const filteredItems = items.filter((item) => {
    const matchesSearch = item.name
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    const matchesCategory =
      filterCategory === "all" || item.category === filterCategory;
    const matchesLow =
      !lowOnly ||
      (item.is_available && item.stock_quantity <= LOW_STOCK_THRESHOLD);
    return matchesSearch && matchesCategory && matchesLow;
  });

  /** How long the shelf lasts at last week's rate. */
  function daysLeftFor(item: InventoryItem): number | null {
    const perDay = (sold7d[item.id] || 0) / 7;
    if (perDay <= 0) return null;
    return Math.floor(item.stock_quantity / perDay);
  }

  const exportItemsCsv = () => {
    const header = [
      "Item",
      "Category",
      "Price",
      "Cost",
      "In stock",
      "Sold 7d",
      "Days left",
      "On sale",
    ];
    const rows = filteredItems.map((item) => {
      const days = daysLeftFor(item);
      return [
        item.name,
        CATEGORY_LABELS[item.category] || item.category,
        String(item.price),
        item.cost_price != null ? String(item.cost_price) : "",
        String(item.stock_quantity),
        String(sold7d[item.id] || 0),
        days === null ? "" : String(days),
        item.is_available ? "yes" : "no",
      ];
    });
    const escape = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
    const csv = [header, ...rows]
      .map((cols) => cols.map(escape).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const urgentItems = items.filter(
    (i) => i.stock_quantity <= LOW_STOCK_THRESHOLD && i.is_available,
  );

  // ── Handlers ──────────────────────────────────────────────────────────────

  function openAddModal() {
    setEditingItem(null);
    setFormData({
      name: "",
      category: "snacks",
      price: "",
      cost_price: "",
      stock_quantity: "",
      is_available: true,
      image_url: "",
    });
    setError(null);
    setShowModal(true);
  }

  function openEditModal(item: InventoryItem) {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category: item.category,
      price: item.price.toString(),
      cost_price: item.cost_price?.toString() || "",
      stock_quantity: item.stock_quantity.toString(),
      is_available: item.is_available,
      image_url: item.image_url ?? "",
    });
    setError(null);
    setShowModal(true);
  }

  async function handleSave() {
    if (!formData.name.trim()) {
      setError("Name is required");
      return;
    }
    const price = parseNonNegativeNumber(formData.price, NaN);
    const costPrice =
      formData.cost_price === ""
        ? null
        : parseNonNegativeNumber(formData.cost_price, NaN);
    const stockQuantity = parseNonNegativeInteger(formData.stock_quantity, 0);
    if (!Number.isFinite(price)) {
      setError("Valid price is required");
      return;
    }
    if (costPrice !== null && !Number.isFinite(costPrice)) {
      setError("Valid cost price is required");
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const itemData = {
        name: formData.name.trim(),
        category: formData.category,
        price,
        cost_price: costPrice,
        stock_quantity: stockQuantity,
        is_available: formData.is_available,
        image_url: formData.image_url.trim(),
      };

      // Nothing reads the reply; ownerApi throws if the save was refused.
      if (editingItem) {
        await ownerApi("/api/owner/inventory", {
          method: "PUT",
          body: { itemId: editingItem.id, ...itemData },
          fallbackMessage: "Failed to save item",
        });
      } else {
        await ownerApi("/api/owner/inventory", {
          body: { cafeId, ...itemData },
          fallbackMessage: "Failed to save item",
        });
      }

      setShowModal(false);
      loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save item");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: InventoryItem) {
    if (!confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    try {
      const result = await ownerApi<{ disabled?: boolean }>(
        `/api/owner/inventory?itemId=${encodeURIComponent(item.id)}`,
        { method: "DELETE", fallbackMessage: "Failed to delete item" },
      );
      if (result.disabled) {
        alert("Item marked as unavailable (it has sales history).");
      }
      loadItems();
    } catch (err) {
      alert(
        `Failed to delete: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    }
  }

  async function handleQuickAdd() {
    const price = parseNonNegativeNumber(quickPrice, NaN);
    const quantity = parseNonNegativeInteger(quickQty, 0);
    if (!quickName.trim() || !Number.isFinite(price)) return;
    setQuickSaving(true);
    try {
      await ownerApi("/api/owner/inventory", {
        body: {
          cafeId,
          name: quickName.trim(),
          category: quickCat,
          price,
          cost_price: parseNonNegativeNumber(quickCost, 0) || null,
          stock_quantity: quantity,
          is_available: true,
        },
        fallbackMessage: "Failed to add item",
      });
      setQuickName("");
      setQuickPrice("");
      setQuickQty("");
      setQuickCost("");
      setAddOpen(false);
      loadItems();
    } catch (err) {
      console.error("Quick add error:", err);
    } finally {
      setQuickSaving(false);
    }
  }

  async function toggleAvailability(item: InventoryItem) {
    try {
      await ownerApi("/api/owner/inventory", {
        method: "PUT",
        body: { itemId: item.id, is_available: !item.is_available },
        fallbackMessage: "Failed to update item",
      });
      loadItems();
    } catch (err) {
      console.error("Error toggling availability:", err);
    }
  }

  async function updateStock(item: InventoryItem, change: number) {
    if (change < 0 && item.stock_quantity <= 0) return;
    const optimistic = Math.max(0, item.stock_quantity + change);
    setItems((cur) =>
      cur.map((i) =>
        i.id === item.id ? { ...i, stock_quantity: optimistic } : i,
      ),
    );
    try {
      const result = await ownerApi<{ stock_quantity?: number }>(
        "/api/owner/inventory/stock",
        {
          body: { itemId: item.id, amount: change },
          fallbackMessage: "Failed to update stock",
        },
      );
      // Held in a const so the narrowing survives into the callback below.
      const confirmed = result.stock_quantity;
      if (typeof confirmed === "number" && confirmed !== optimistic) {
        setItems((cur) =>
          cur.map((i) =>
            i.id === item.id ? { ...i, stock_quantity: confirmed } : i,
          ),
        );
      }
    } catch (err) {
      console.error("Stock update error:", err);
      loadItems();
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-[#d8ff3c]" />
      </div>
    );
  }

  const stockValue = items.reduce(
    (sum, item) => sum + item.price * item.stock_quantity,
    0,
  );
  const available = items.filter((i) => i.is_available && i.stock_quantity > 0);
  const soldOut = urgentItems.filter((i) => i.stock_quantity <= 0).length;
  const categories: { id: InventoryCategory | "all"; label: string }[] = [
    { id: "all", label: "All items" },
    ...Object.entries(CATEGORY_LABELS).map(([id, label]) => ({
      id: id as InventoryCategory,
      label,
    })),
  ];
  return (
    <div className="owner-shop">
      <div className="os-bar">
        <nav aria-label="Shop views">
          <button
            aria-pressed={activeTab === "items"}
            onClick={() => setActiveTab("items")}
          >
            <Store />
            Menu & stock
          </button>
          <button
            aria-pressed={activeTab === "analytics"}
            onClick={() => setActiveTab("analytics")}
          >
            <ChartColumn />
            Analytics
          </button>
        </nav>
        {activeTab === "items" && (
          <>
            <button onClick={exportItemsCsv}>
              <Download />
              Export CSV
            </button>
            <button
              className="os-add"
              aria-expanded={addOpen}
              onClick={() => setAddOpen(!addOpen)}
            >
              {addOpen ? (
                <>
                  <X />
                  Close
                </>
              ) : (
                <>
                  <Plus />
                  Add item
                </>
              )}
            </button>
          </>
        )}
      </div>
      {activeTab === "analytics" ? (
        <InventoryAnalytics cafeId={cafeId} />
      ) : (
        <>
          <section className="os-summary">
            <div>
              <small>Stock value</small>
              <strong>₹{stockValue.toLocaleString("en-IN")}</strong>
              <span>At selling price</span>
            </div>
            <div>
              <small>Ready to sell</small>
              <strong>{available.length}</strong>
              <span>of {items.length} items</span>
            </div>
            <div>
              <small>Low stock</small>
              <strong>{urgentItems.length - soldOut}</strong>
              <span>1–{LOW_STOCK_THRESHOLD} left</span>
            </div>
            <div>
              <small>Sold out</small>
              <strong>{soldOut}</strong>
              <span>On the menu</span>
            </div>
          </section>
          {addOpen && (
            <div
              className="os-quick grid gap-2.5 border border-[#d8ff3c]/30 bg-[#111113] p-[15px]"
              style={{
                gridTemplateColumns: "minmax(0,1.6fr) 110px 110px 110px 130px",
              }}
            >
              <input
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                placeholder="Item name"
                className="border border-[#f2f0ea]/[0.14] bg-[#0e0e10] px-[13px] py-3 text-[14px] font-semibold text-[#f2f0ea] placeholder-[#f2f0ea]/30 focus:border-[#d8ff3c] focus:outline-none"
              />
              <input
                value={quickPrice}
                onChange={(e) => setQuickPrice(e.target.value)}
                placeholder="₹ sell"
                inputMode="decimal"
                className="border border-[#f2f0ea]/[0.14] bg-[#0e0e10] px-[13px] py-3 font-mono text-[13px] text-[#f2f0ea] placeholder-[#f2f0ea]/30 focus:border-[#d8ff3c] focus:outline-none"
              />
              <input
                value={quickCost}
                onChange={(e) => setQuickCost(e.target.value)}
                placeholder="₹ cost"
                inputMode="decimal"
                className="border border-[#f2f0ea]/[0.14] bg-[#0e0e10] px-[13px] py-3 font-mono text-[13px] text-[#f2f0ea] placeholder-[#f2f0ea]/30 focus:border-[#d8ff3c] focus:outline-none"
              />
              <input
                value={quickQty}
                onChange={(e) => setQuickQty(e.target.value)}
                placeholder="Qty"
                inputMode="numeric"
                className="border border-[#f2f0ea]/[0.14] bg-[#0e0e10] px-[13px] py-3 font-mono text-[13px] text-[#f2f0ea] placeholder-[#f2f0ea]/30 focus:border-[#d8ff3c] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleQuickAdd}
                disabled={
                  quickSaving || !quickName.trim() || !quickPrice.trim()
                }
                className="bg-[#d8ff3c] font-mono text-[10.5px] font-semibold tracking-[0.14em] text-[#0b0b0c] transition-transform hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
              >
                {quickSaving ? "SAVING…" : "SAVE ITEM"}
              </button>

              <div className="col-span-full flex flex-wrap items-center gap-1.5">
                {categories
                  .filter((c) => c.id !== "all")
                  .map((category) => {
                    const on = quickCat === category.id;
                    return (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() =>
                          setQuickCat(category.id as InventoryCategory)
                        }
                        className="px-[11px] py-2 font-mono text-[10.5px] transition-colors"
                        style={
                          on
                            ? {
                                border: "1px solid #d8ff3c",
                                background: "rgba(216,255,60,.12)",
                                color: "#d8ff3c",
                              }
                            : {
                                border: "1px solid rgba(242,240,234,.14)",
                                color: "rgba(242,240,234,.5)",
                              }
                        }
                      >
                        {category.label}
                      </button>
                    );
                  })}
                <span className="min-w-[10px] flex-1" />
                <GhostButton onClick={openAddModal}>FULL FORM →</GhostButton>
              </div>
            </div>
          )}

          {error && (
            <div className="border border-[#ff5c2b]/[0.28] bg-[#ff5c2b]/[0.06] px-[15px] py-3 font-mono text-[10.5px] tracking-[0.1em] text-[#ff5c2b]">
              {error}
            </div>
          )}

          <section className="os-tools">
            <label>
              <Search />
              <input
                aria-label="Search items"
                placeholder="Search items…"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </label>
            {categories.map((c) => (
              <button
                key={c.id}
                aria-pressed={filterCategory === c.id}
                onClick={() => setFilterCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
            <button aria-pressed={lowOnly} onClick={() => setLowOnly(!lowOnly)}>
              <PackageOpen />
              Restock · {urgentItems.length}
            </button>
          </section>
          {lowOnly && urgentItems.length > 0 && (
            <div className="os-bulk">
              Showing {filteredItems.length} of {urgentItems.length} menu items
              needing stock
              {filteredItems.length > 0 && (
                <button
                  onClick={() => {
                    if (
                      window.confirm(
                        "Add 24 units to each of the " +
                          filteredItems.length +
                          " items shown?",
                      )
                    )
                      filteredItems.forEach((i) => updateStock(i, 24));
                  }}
                >
                  +24 to each shown
                </button>
              )}
            </div>
          )}
          {!filteredItems.length && (
            <div className="os-empty">
              {items.length
                ? "No items match your filters."
                : "Add your first item to start building the café menu."}
              {items.length > 0 && (
                <button
                  onClick={() => {
                    setLowOnly(false);
                    setSearchQuery("");
                    setFilterCategory("all");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
          <div className="os-grid">
            {filteredItems.map((item) => {
              const qty = item.stock_quantity;
              const config = CATEGORY_CONFIG[item.category];
              const margin =
                item.cost_price != null && item.price > 0
                  ? Math.round(
                      ((item.price - item.cost_price) * 100) / item.price,
                    )
                  : null;
              const days = daysLeftFor(item);
              return (
                <article
                  key={item.id}
                  data-category={item.category}
                  data-stock={
                    !item.is_available
                      ? "hidden"
                      : qty <= 0
                        ? "out"
                        : qty <= LOW_STOCK_THRESHOLD
                          ? "low"
                          : "ok"
                  }
                >
                  <header>
                    <div className="os-photo">
                      {config?.icon}
                      {item.image_url && (
                        <img
                          key={item.image_url}
                          src={item.image_url}
                          alt=""
                          onError={(e) => (e.currentTarget.hidden = true)}
                        />
                      )}
                    </div>
                    <div>
                      <small>{CATEGORY_LABELS[item.category]}</small>
                      <h3>{item.name}</h3>
                    </div>
                    <button
                      title={
                        item.is_available
                          ? "Take off the menu"
                          : "Put back on the menu"
                      }
                      aria-label={"On menu: " + item.name}
                      aria-pressed={item.is_available}
                      onClick={() => toggleAvailability(item)}
                    >
                      {item.is_available ? <Eye /> : <EyeOff />}
                    </button>
                  </header>
                  <div className="os-price">
                    <strong>₹{item.price}</strong>
                    <span>
                      {margin !== null
                        ? "₹" +
                          item.cost_price +
                          " cost · " +
                          margin +
                          "% margin"
                        : "Cost not set"}
                    </span>
                  </div>
                  <div className="os-sales">
                    <span>
                      Sold in 7 days <b>{sold7d[item.id] || 0}</b>
                    </span>
                    <span>
                      Est. cover{" "}
                      <b>
                        {days === null
                          ? "—"
                          : days === 0 && qty > 0
                            ? "<1 day"
                            : days + "d"}
                      </b>
                    </span>
                  </div>
                  <div className="os-controls">
                    <b>
                      {!item.is_available
                        ? "Off menu"
                        : qty <= 0
                          ? "Sold out"
                          : qty <= LOW_STOCK_THRESHOLD
                            ? "Low stock"
                            : "In stock"}
                    </b>
                    <div>
                      <button
                        aria-label={"Remove one " + item.name}
                        disabled={qty <= 0}
                        onClick={() => updateStock(item, -1)}
                      >
                        <Minus />
                      </button>
                      {qty}
                      <button
                        aria-label={"Add one " + item.name}
                        onClick={() => updateStock(item, 1)}
                      >
                        <Plus />
                      </button>
                    </div>
                    <button
                      title="Restock 24 units"
                      onClick={() => updateStock(item, 24)}
                    >
                      +24
                    </button>
                  </div>
                  <footer>
                    <button onClick={() => openEditModal(item)}>
                      <Pencil />
                      Edit item
                    </button>
                    <button
                      aria-label={"Delete " + item.name}
                      onClick={() => handleDelete(item)}
                    >
                      <Trash2 />
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        </>
      )}
      {/* ── Add/Edit Modal ── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0b0c]/90">
          <div className="bg-[#0d0d14] border border-white/[0.10] w-full max-w-md p-6 rounded-3xl max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-[#f2f0ea]">
                {editingItem ? "Edit Item" : "Add New Item"}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 hover:bg-[#f2f0ea]/[0.06] transition"
              >
                <X className="w-5 h-5 text-[#f2f0ea]/50" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-[#ff5c2b]/20 border border-[#ff5c2b]/30 flex items-center gap-2 text-[#ff5c2b]">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span className="text-sm">{error}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#f2f0ea]/70 mb-1">
                  Item Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="e.g., Coca Cola"
                  className="w-full px-4 py-2.5 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] placeholder-[#f2f0ea]/50 focus:outline-none focus:border-[#d8ff3c]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#f2f0ea]/70 mb-2">
                  Category
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(CATEGORY_LABELS) as InventoryCategory[]).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setFormData({ ...formData, category: cat })
                        }
                        className={`flex items-center gap-2 px-3 py-2.5  border text-sm font-medium transition ${
                          formData.category === cat
                            ? "border-[#d8ff3c]/60 bg-[#d8ff3c]/15 text-[#d8ff3c]"
                            : "border-[#f2f0ea]/10 bg-[#f2f0ea]/[0.04] text-[#f2f0ea]/50 hover:text-[#f2f0ea]"
                        }`}
                      >
                        <span>{CATEGORY_CONFIG[cat].emoji}</span>
                        {CATEGORY_LABELS[cat]}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#f2f0ea]/70 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    value={formData.price}
                    onChange={(e) =>
                      setFormData({ ...formData, price: e.target.value })
                    }
                    placeholder="0"
                    min="0"
                    className="w-full px-4 py-2.5 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] placeholder-[#f2f0ea]/50 focus:outline-none focus:border-[#d8ff3c]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#f2f0ea]/70 mb-1">
                    Cost Price (₹)
                  </label>
                  <input
                    type="number"
                    value={formData.cost_price}
                    onChange={(e) =>
                      setFormData({ ...formData, cost_price: e.target.value })
                    }
                    placeholder="Optional"
                    min="0"
                    className="w-full px-4 py-2.5 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] placeholder-[#f2f0ea]/50 focus:outline-none focus:border-[#d8ff3c]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#f2f0ea]/70 mb-1">
                  Stock Quantity
                </label>
                <input
                  type="number"
                  value={formData.stock_quantity}
                  onChange={(e) =>
                    setFormData({ ...formData, stock_quantity: e.target.value })
                  }
                  placeholder="0"
                  min="0"
                  className="w-full px-4 py-2.5 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] placeholder-[#f2f0ea]/50 focus:outline-none focus:border-[#d8ff3c]"
                />
              </div>

              <ItemPhotoField
                cafeId={cafeId}
                value={formData.image_url}
                onChange={(url) => setFormData({ ...formData, image_url: url })}
                onError={setError}
              />

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      is_available: !formData.is_available,
                    })
                  }
                  className={`relative w-12 h-6 rounded-full transition ${formData.is_available ? "bg-[#d8ff3c]" : "bg-[#f2f0ea]/[0.08]"}`}
                >
                  <div
                    className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.is_available ? "translate-x-7" : "translate-x-1"}`}
                  />
                </button>
                <span className="text-[#f2f0ea]/70">Available for sale</span>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 bg-[#f2f0ea]/[0.06] hover:bg-[#f2f0ea]/[0.08] text-[#f2f0ea] font-medium transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 py-2.5 bg-[#d8ff3c] hover:bg-[#d8ff3c] text-[#0b0b0c] font-medium transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    {editingItem ? "Update" : "Add Item"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
