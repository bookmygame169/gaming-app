"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Candy,
  Check,
  Clock,
  Coffee,
  Croissant,
  CupSoda,
  GlassWater,
  IceCreamCone,
  Minus,
  Pizza,
  Plus,
  Popcorn,
  Receipt,
  Sandwich,
  ShoppingBag,
  Soup,
  Tag,
  UtensilsCrossed,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import type { KioskPrice } from "@/lib/kioskBridge";
import { itemArt, timePacks, type ItemArt } from "@/lib/kioskShopLook";

const ART: Record<ItemArt, { icon: typeof Coffee; hue: number }> = {
  coffee: { icon: Coffee, hue: 28 },
  energy: { icon: Zap, hue: 210 },
  soda: { icon: CupSoda, hue: 0 },
  water: { icon: GlassWater, hue: 195 },
  noodles: { icon: Soup, hue: 42 },
  sandwich: { icon: Sandwich, hue: 35 },
  pizza: { icon: Pizza, hue: 15 },
  fries: { icon: UtensilsCrossed, hue: 48 },
  chips: { icon: Popcorn, hue: 52 },
  sweet: { icon: Candy, hue: 330 },
  icecream: { icon: IceCreamCone, hue: 300 },
  bakery: { icon: Croissant, hue: 30 },
  food: { icon: UtensilsCrossed, hue: 80 },
};

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

export type ShopItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  lowStock: boolean;
  /** The café's photo of it, when it set one in the dashboard. */
  imageUrl?: string | null;
};
export type ShopOrder = {
  id: string;
  items: { name: string; quantity: number }[];
  total: number;
  discount: number;
  coupon_code: string | null;
  status: string;
  created_at: string;
  /** Paid from the wallet when ordered; given back if it is not delivered. */
  paidFromWallet?: boolean;
};
export type ShopMenu = {
  canOrder: boolean;
  items: ShopItem[];
  orders: ShopOrder[];
  /** Null when this session has no wallet to pay from. */
  walletBalance?: number | null;
};
export type ShopQuote = {
  subtotal: number;
  discount: number;
  total: number;
  coupon: { code: string; ok: boolean; message?: string } | null;
};

/** Calls /api/stations/kiosk-shop (or the demo). Throws with the server's message. */
export type ShopApi = (action: "menu" | "quote" | "order" | "cancel", body?: Record<string, unknown>) => Promise<unknown>;

export type Cart = Record<string, number>;

function newRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function ShopTab({
  api,
  stationLabel,
  cart,
  setCart,
  gameTime,
}: {
  api: ShopApi;
  stationLabel: string;
  cart: Cart;
  setCart: (update: (prev: Cart) => Cart) => void;
  /** The café's time prices. Buying opens the lock app's own pay-for-time window. */
  gameTime?: { prices: KioskPrice[]; walletBalance: number | null; onBuy: () => void };
}) {
  const [menu, setMenu] = useState<ShopMenu | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [category, setCategory] = useState("All");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [priced, setPriced] = useState<{ key: string; quote: ShopQuote } | null>(null);
  const [revision, setRevision] = useState(0);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [requestId, setRequestId] = useState(newRequestId);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  // Null until the customer picks; then the wallet is the default whenever it covers the order.
  const [payChoice, setPayChoice] = useState<"wallet" | "bill" | null>(null);

  const loadMenu = useCallback(async () => {
    try {
      setMenu((await api("menu")) as ShopMenu);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load the menu.");
    }
  }, [api]);

  // The menu and order statuses, kept fresh while the shop is open.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling: state is set from the response; the rule cannot see past `await`
    void loadMenu();
    const timer = window.setInterval(() => void loadMenu(), 15_000);
    return () => window.clearInterval(timer);
  }, [loadMenu]);

  const itemsById = useMemo(() => new Map((menu?.items ?? []).map((item) => [item.id, item])), [menu]);
  const lines = Object.entries(cart)
    .filter(([id, qty]) => qty > 0 && itemsById.has(id))
    .map(([id, quantity]) => ({ item: itemsById.get(id)!, quantity }));
  const localSubtotal = lines.reduce((sum, line) => sum + line.item.price * line.quantity, 0);
  const cartKey = JSON.stringify([revision, coupon, lines.map(({ item, quantity }) => [item.id, item.price, quantity])]);
  const quote = priced?.key === cartKey ? priced.quote : null;

  // The server's price for the cart, with the coupon. Our own sum shows
  // meanwhile; what is ordered is always priced by the server.
  useEffect(() => {
    if (lines.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing a quote for an empty cart
      setPriced(null);
      setQuoteError(null);
      return;
    }
    let current = true;
    setPriced(null);
    setQuoteError(null);
    const timer = window.setTimeout(async () => {
      try {
        const result = (await api("quote", {
          items: lines.map((line) => ({ id: line.item.id, quantity: line.quantity })),
          couponCode: coupon ?? undefined,
        })) as ShopQuote;
        if (!current) return;
        setPriced({ key: cartKey, quote: result });
        setQuoteError(null);
      } catch (err) {
        if (!current) return;
        setPriced(null);
        setQuoteError(err instanceof Error ? err.message : "Could not price your order.");
      }
    }, 350);
    return () => { current = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cartKey stands in for lines
  }, [cartKey, coupon, api]);

  const change = (id: string, delta: number) =>
    setCart((prev) => {
      const next = { ...prev, [id]: Math.max(0, Math.min(20, (prev[id] ?? 0) + delta)) };
      if (next[id] === 0) delete next[id];
      return next;
    });

  const walletBalance = menu?.walletBalance === null ? null : gameTime?.walletBalance ?? menu?.walletBalance ?? null;
  const orderTotal = quote?.total ?? localSubtotal;
  const walletCovers = walletBalance !== null && orderTotal > 0 && walletBalance >= orderTotal;
  const payWith: "wallet" | "bill" = walletCovers && payChoice !== "bill" ? "wallet" : "bill";

  const send = async () => {
    if (!quote || !menu?.canOrder || lines.length === 0 || sending || quoteError || quote.coupon?.ok === false) return;
    setSending(true);
    setOrderError(null);
    setQuoteError(null);
    try {
      const { order } = (await api("order", {
        expectedTotal: quote.total,
        items: lines.map((line) => ({ id: line.item.id, quantity: line.quantity })),
        couponCode: coupon ?? undefined,
        requestId,
        payWith,
      })) as { order: Pick<ShopOrder, "total" | "paidFromWallet"> };
      setCart(() => ({}));
      setCoupon(null);
      setCouponInput("");
      setRequestId(newRequestId());
      setSentMessage(
        order.paidFromWallet
          ? `Paid ₹${order.total} from your wallet. Staff will bring it to you.`
          : "Order sent. Staff will confirm it and bring it to you."
      );
      setPayChoice(null);
      window.setTimeout(() => setSentMessage(null), 6000);
      void loadMenu();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Could not confirm your order.");
      setRevision((value) => value + 1);
      void loadMenu();
    } finally {
      setSending(false);
    }
  };

  const cancel = async (orderId: string) => {
    setOrderError(null);
    setSentMessage(null);
    try {
      await api("cancel", { orderId });
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Could not cancel.");
    }
    void loadMenu();
  };

  if (!menu) {
    return (
      <p className="py-20 text-center text-[#9b9a94]">{loadError ?? "Loading the menu…"}</p>
    );
  }

  const categories = ["All", ...Array.from(new Set(menu.items.map((item) => item.category))).sort()];
  const shown = category === "All" ? menu.items : menu.items.filter((item) => item.category === category);
  const total = quote?.total ?? localSubtotal;

  return (
    <div inert={sending} aria-busy={sending} className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,30%)]">
      <section className="min-w-0">
        <div className="mb-6 flex flex-wrap items-center gap-x-7 gap-y-2">
          <h1 className="text-[clamp(2.2rem,2.7vw,3.25rem)] uppercase leading-none" style={{ fontStretch: "120%" }}>Shop</h1>
          <span className="k-label flex items-center gap-2.5 text-[0.82rem] text-[#b5b3ac]">
            <ShoppingBag size={18} /> Brought to {stationLabel} · pay now or on your bill
          </span>
        </div>

        {gameTime && gameTime.prices.length > 0 && (
          <div className="mb-10">
            <h2 className="k-display mb-3.5 text-[1.4rem] uppercase leading-none" style={{ fontStretch: "112%" }}>More game time</h2>
            <div className={`grid grid-cols-2 gap-4 md:grid-cols-3 ${gameTime.prices.length === 3 ? "" : "xl:grid-cols-4"}`}>
              {timePacks(gameTime.prices).map((pack) => (
                <button
                  key={pack.label}
                  type="button"
                  onClick={gameTime.onBuy}
                  className="group relative flex h-[9.5rem] flex-col p-[1.3rem] text-left transition-colors hover:border-[#d8ff3c]"
                  style={{ background: pack.bestValue ? "rgba(216,255,60,0.07)" : "#111113", border: pack.bestValue ? `2px solid ${LIME}` : "1px solid #232327" }}
                >
                  <span className="k-display text-[2.6rem] uppercase leading-[0.9]" style={{ fontStretch: "115%" }}>
                    {pack.amount ? `${pack.amount} ${pack.unit?.startsWith("H") ? "H" : pack.unit?.startsWith("M") ? "M" : (pack.unit ?? "")}` : pack.label}
                  </span>
                  <span className="mt-2 text-[0.9rem] font-semibold text-[#9b9a94]">
                    {pack.perHour ? `₹${pack.perHour} / hour` : pack.label}
                  </span>
                  <span className="mt-auto flex items-baseline justify-between gap-2">
                    <span className="k-display text-[1.75rem] leading-none">{pack.price}</span>
                    {gameTime.walletBalance != null && rupeesOf(pack.price) !== null && (rupeesOf(pack.price) ?? Infinity) <= gameTime.walletBalance ? (
                      <span className="k-label flex items-center gap-1 text-[0.65rem]" style={{ color: LIME }}>
                        <Zap size={11} fill={LIME} /> Instant
                      </span>
                    ) : null}
                  </span>
                  {pack.bestValue && (
                    <span className="k-label absolute right-0 top-0 px-2.5 py-1.5 text-[0.65rem] text-[#0b0b0c]" style={{ background: LIME }}>
                      Best value
                    </span>
                  )}
                </button>
              ))}
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-sm text-[#9b9a94]">
              <Zap size={12} className="mt-px shrink-0" color={LIME} fill={LIME} />
              <span>Instant means your wallet covers it: the time is added the moment you pay. By UPI or at the counter, once the café confirms it.</span>
            </p>
          </div>
        )}

        <h2 className="k-display mb-3.5 text-[1.4rem] uppercase leading-none" style={{ fontStretch: "112%" }}>Food &amp; drinks</h2>
        <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
              className="k-label h-12 border px-[1.2rem] text-[0.82rem] transition-colors hover:border-[#55545a]"
              style={category === name ? { background: LIME, color: "#0b0b0c", borderColor: LIME } : { color: "#d6d4cc", borderColor: "#2f2f34" }}
            >
              {name}
            </button>
          ))}
        </div>

        {menu.items.length === 0 ? (
          <p className="py-16 text-center text-[#9b9a94]">Nothing on the menu right now. Ask at the counter.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4">
            {shown.map((item, index) => {
              const qty = cart[item.id] ?? 0;
              const art = ART[itemArt(item.name, item.category)];
              const Icon = art.icon;
              return (
                <div
                  key={item.id}
                  className="k-up group flex flex-col overflow-hidden bg-[#111113]"
                  style={{ border: qty > 0 ? `2px solid ${LIME}` : "1px solid #232327", animationDelay: `${Math.min(index, 12) * 30}ms` }}
                >
                  <div
                    className="relative flex h-[10rem] items-center justify-center overflow-hidden"
                    style={{ background: `radial-gradient(circle at 50% 70%, hsl(${art.hue} 70% 45% / 0.35), hsl(${art.hue} 40% 10%) 75%)` }}
                  >
                    {item.imageUrl ? (
                      <>
                        <img src={item.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/50 to-transparent" />
                      </>
                    ) : (
                      <Icon size={52} strokeWidth={1.6} className="text-white/85 drop-shadow-[0_8px_20px_rgba(0,0,0,0.5)] transition-transform duration-300 group-hover:scale-110" />
                    )}
                    {item.lowStock && (
                      <span className="k-label absolute left-3 top-3 px-2 py-1.5 text-[0.65rem] text-[#0b0b0c]" style={{ background: ORANGE }}>
                        Few left
                      </span>
                    )}
                    {qty > 0 && (
                      <span className="absolute right-0 top-0 flex h-9 min-w-9 items-center justify-center px-2 text-sm font-extrabold text-[#0b0b0c]" style={{ background: LIME }}>
                        ×{qty}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-2 py-4 pl-[1.05rem] pr-4">
                    <div className="flex flex-col gap-2">
                      <div className="text-[1.1rem] font-extrabold leading-tight">{item.name}</div>
                      <div className="text-sm text-[#9b9a94]">{item.category}</div>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="k-display text-[1.5rem] leading-none">₹{item.price}</span>
                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={!menu.canOrder}
                          onClick={() => change(item.id, 1)}
                          className="k-label flex h-11 items-center gap-1.5 border border-[#3a3a40] px-4 text-[0.82rem] transition-colors hover:border-[#d8ff3c] hover:text-[#d8ff3c] active:scale-95 disabled:opacity-30"
                        >
                          <Plus size={14} strokeWidth={3} /> Add
                        </button>
                      ) : (
                        <Stepper qty={qty} onMinus={() => change(item.id, -1)} onPlus={() => change(item.id, 1)} />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <aside className="space-y-4 lg:sticky lg:top-0 lg:self-start">
        {walletBalance !== null && (
          <div className="flex items-center justify-between border border-[#232327] bg-[#111113] px-[1.3rem] py-5">
            <div className="flex flex-col gap-2">
              <p className="k-label" style={{ color: ORANGE }}>Wallet</p>
              <p className="k-display text-[2rem] leading-none">₹{walletBalance.toLocaleString("en-IN")}</p>
            </div>
            <p className="max-w-[10rem] text-right text-sm text-[#9b9a94]">Top up at the counter or on the BookMyGame app.</p>
          </div>
        )}
        <div className="border border-[#232327] bg-[#111113] p-[1.3rem]">
          <div className="flex items-baseline justify-between">
            <h2 className="k-display text-[1.4rem] uppercase leading-none" style={{ fontStretch: "112%" }}>Your cart</h2>
            {orderError && <p role="alert" style={{ color: ORANGE }}>{orderError}</p>}
            {lines.length > 0 && (
              <span className="k-label text-[#9b9a94]">
                {lines.reduce((n, line) => n + line.quantity, 0)} items
              </span>
            )}
          </div>

          {!menu.canOrder ? (
            <p className="mt-4 text-sm text-[#9b9a94]">
              Ordering from this PC needs a booking on it. Please order at the counter.
            </p>
          ) : lines.length === 0 ? (
            <div className="mt-4 flex flex-col items-center gap-2 border border-dashed border-[#232327] px-4 py-8 text-center">
              {sentMessage ? <Check size={28} color={LIME} /> : <ShoppingBag size={28} className="text-[#f2f0ea]/20" />}
              <p className="text-sm" style={{ color: sentMessage ? LIME : "rgba(242,240,234,0.45)" }}>
                {sentMessage ?? "Your order is empty. Add something and staff bring it to your PC."}
              </p>
            </div>
          ) : (
            <>
              <ul className="mt-4 space-y-3">
                {lines.map(({ item, quantity }) => (
                  <li key={item.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{item.name}</div>
                      <div className="font-mono text-xs text-[#9b9a94]">₹{item.price} each</div>
                    </div>
                    <Stepper qty={quantity} onMinus={() => change(item.id, -1)} onPlus={() => change(item.id, 1)} />
                  </li>
                ))}
              </ul>

              <div className="mt-5">
                {coupon && quote?.coupon?.ok ? (
                  <div className="flex items-center justify-between border border-[#d8ff3c]/40 px-3 py-2 text-sm">
                    <span className="flex items-center gap-2" style={{ color: LIME }}>
                      <Check size={14} /> {quote.coupon.code}
                    </span>
                    <button type="button" onClick={() => setCoupon(null)} aria-label="Remove coupon">
                      <X size={14} className="text-[#9b9a94]" />
                    </button>
                  </div>
                ) : (
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (couponInput.trim()) setCoupon(couponInput.trim().toUpperCase());
                    }}
                  >
                    <label className="flex flex-1 items-center gap-2 border border-[#2a2a2e] px-3 py-2">
                      <Tag size={14} className="text-[#9b9a94]" />
                      <input
                        value={couponInput}
                        onChange={(event) => setCouponInput(event.target.value.toUpperCase())}
                        placeholder="Coupon code"
                        maxLength={50}
                        className="w-full bg-transparent text-sm uppercase outline-none placeholder:normal-case placeholder:text-[#f2f0ea]/30"
                        spellCheck={false}
                        autoComplete="off"
                      />
                    </label>
                    <button type="submit" className="border border-[#2a2a2e] px-3 text-sm font-semibold">
                      Apply
                    </button>
                  </form>
                )}
                {coupon && quote?.coupon && !quote.coupon.ok && (
                  <p className="mt-2 text-xs" style={{ color: ORANGE }}>
                    {quote.coupon.message}
                  </p>
                )}
              </div>

              <dl className="mt-5 space-y-1 text-sm">
                <div className="flex justify-between text-[#b5b3ac]">
                  <dt>Items</dt>
                  <dd className="font-mono">₹{quote?.subtotal ?? localSubtotal}</dd>
                </div>
                {(quote?.discount ?? 0) > 0 && (
                  <div className="flex justify-between" style={{ color: LIME }}>
                    <dt>Discount</dt>
                    <dd className="font-mono">−₹{quote!.discount}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between pt-2 text-[#f2f0ea]">
                  <dt className="k-label">Total</dt>
                  <dd className="k-display text-[2rem] leading-none">₹{total}</dd>
                </div>
              </dl>

              {quoteError && (
                <p className="mt-3 text-sm" style={{ color: ORANGE }}>
                  {quoteError}{" "}
                  <button type="button" className="underline" onClick={() => setRevision((value) => value + 1)}>Retry pricing</button>
                </p>
              )}

              {walletBalance !== null && (
                <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="How to pay">
                  <PayOption
                    on={payWith === "wallet"}
                    disabled={!walletCovers}
                    onClick={() => setPayChoice("wallet")}
                    icon={<Wallet size={16} />}
                    title="Wallet"
                    detail={walletCovers ? `₹${walletBalance.toLocaleString("en-IN")} · paid now` : `₹${Math.max(0, orderTotal - walletBalance)} short`}
                  />
                  <PayOption
                    on={payWith === "bill"}
                    onClick={() => setPayChoice("bill")}
                    icon={<Receipt size={16} />}
                    title="On my bill"
                    detail="Pay at the end"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={send}
                disabled={!quote || !menu.canOrder || sending || !!quoteError || (!!coupon && quote?.coupon?.ok === false)}
                className="k-display mt-4 flex h-[3.8rem] w-full items-center justify-center gap-2 px-5 text-[1.2rem] uppercase text-[#0b0b0c] transition-[filter,transform] hover:brightness-105 active:scale-[0.99] disabled:opacity-40"
                style={{ background: LIME, fontStretch: "110%" }}
              >
                {payWith === "wallet" && !sending && <Zap size={16} fill="#0b0b0c" />}
                {sending ? "Sending…" : !quote ? "Checking price…" : payWith === "wallet" ? `Pay ₹${total} from wallet` : `Order · ₹${total} on your bill`}
              </button>
              <p className="mt-2 text-center text-xs text-[#9b9a94]">
                {payWith === "wallet"
                  ? `Paid now, nothing to pay at the end. If staff can't bring it, it goes straight back to your wallet.`
                  : `Staff confirm it and bring it to ${stationLabel}. Pay with the rest of your bill.`}
              </p>
            </>
          )}
        </div>

        {menu.orders.length > 0 && (
          <div className="border border-[#232327] border-l-4 bg-[#111113] p-5" style={{ borderLeftColor: LIME }}>
            <h2 className="k-label text-[#9b9a94]">Your orders this visit</h2>
            <ul className="mt-3 space-y-3">
              {menu.orders.map((order) => (
                <li key={order.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <OrderStatus status={order.status} />
                    <span className="font-mono">₹{order.total}</span>
                  </div>
                  <div className="mt-1 text-[#9b9a94]">
                    {order.items.map((line) => `${line.quantity} × ${line.name}`).join(", ")}
                  </div>
                  {order.paidFromWallet && (
                    <div className="mt-1 flex items-center gap-1 text-xs" style={{ color: LIME }}>
                      <Wallet size={11} /> Paid from wallet
                    </div>
                  )}
                  {!order.paidFromWallet && (order.status === "cancelled" || order.status === "rejected") && order.total > 0 && (
                    <div className="mt-1 text-xs text-[#9b9a94]">Nothing to pay for this</div>
                  )}
                  {order.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => cancel(order.id)}
                      className="k-label mt-2.5 h-11 border px-4 text-[0.78rem]"
                      style={{ borderColor: ORANGE, color: ORANGE }}
                    >
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

function PayOption({
  on,
  disabled = false,
  onClick,
  icon,
  title,
  detail,
}: {
  on: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className="flex items-start gap-2.5 border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45"
      style={{
        borderColor: on ? "rgba(216,255,60,0.7)" : "rgba(242,240,234,0.12)",
        background: on ? "rgba(216,255,60,0.08)" : "transparent",
      }}
    >
      <span className="mt-0.5" style={{ color: on ? LIME : "rgba(242,240,234,0.55)" }}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-bold">{title}</span>
        <span className="block text-[11px]" style={{ color: on ? LIME : "rgba(242,240,234,0.45)" }}>{detail}</span>
      </span>
    </button>
  );
}

function Stepper({ qty, onMinus, onPlus }: { qty: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="flex h-11 items-center border" style={{ borderColor: LIME }}>
      <button type="button" onClick={onMinus} className="flex h-full w-10 items-center justify-center" style={{ color: LIME }} aria-label="One less">
        <Minus size={16} strokeWidth={3} />
      </button>
      <span className="w-7 text-center font-extrabold">{qty}</span>
      <button type="button" onClick={onPlus} className="flex h-full w-10 items-center justify-center text-[#0b0b0c]" style={{ background: LIME }} aria-label="One more">
        <Plus size={16} strokeWidth={3} />
      </button>
    </div>
  );
}

function OrderStatus({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
    pending: { label: "Waiting for staff", color: "#f2f0ea", icon: <Clock size={13} /> },
    accepted: { label: "Confirmed · on its way", color: LIME, icon: <Check size={13} /> },
    rejected: { label: "Declined · ask at the counter", color: ORANGE, icon: <X size={13} /> },
    cancelled: { label: "Cancelled", color: "rgba(242,240,234,0.4)", icon: <X size={13} /> },
  };
  const shown = map[status] ?? map.pending;
  return (
    <span className="flex items-center gap-1.5 font-semibold" style={{ color: shown.color }}>
      {shown.icon}
      {shown.label}
    </span>
  );
}

/** "₹1,250" → 1250; null when the label has no number. */
function rupeesOf(price: string): number | null {
  const digits = price.replace(/[^0-9.]/g, "");
  const value = Number(digits);
  return digits && Number.isFinite(value) ? value : null;
}
