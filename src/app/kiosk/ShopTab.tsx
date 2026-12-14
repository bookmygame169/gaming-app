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
  const [quote, setQuote] = useState<ShopQuote | null>(null);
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
  const cartKey = JSON.stringify(lines.map((line) => [line.item.id, line.quantity]));

  // The server's price for the cart, with the coupon. Our own sum shows
  // meanwhile; what is ordered is always priced by the server.
  useEffect(() => {
    if (lines.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing a quote for an empty cart
      setQuote(null);
      setQuoteError(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const result = (await api("quote", {
          items: lines.map((line) => ({ id: line.item.id, quantity: line.quantity })),
          couponCode: coupon ?? undefined,
        })) as ShopQuote;
        setQuote(result);
        setQuoteError(null);
      } catch (err) {
        setQuote(null);
        setQuoteError(err instanceof Error ? err.message : "Could not price your order.");
      }
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cartKey stands in for lines
  }, [cartKey, coupon, api]);

  const change = (id: string, delta: number) =>
    setCart((prev) => {
      const next = { ...prev, [id]: Math.max(0, Math.min(20, (prev[id] ?? 0) + delta)) };
      if (next[id] === 0) delete next[id];
      return next;
    });

  const walletBalance = menu?.walletBalance ?? gameTime?.walletBalance ?? null;
  const orderTotal = quote?.total ?? localSubtotal;
  const walletCovers = walletBalance !== null && orderTotal > 0 && walletBalance >= orderTotal;
  const payWith: "wallet" | "bill" = walletCovers && payChoice !== "bill" ? "wallet" : "bill";

  const send = async () => {
    if (lines.length === 0 || sending) return;
    setSending(true);
    setQuoteError(null);
    try {
      await api("order", {
        items: lines.map((line) => ({ id: line.item.id, quantity: line.quantity })),
        couponCode: coupon ?? undefined,
        requestId,
        payWith,
      });
      setCart(() => ({}));
      setCoupon(null);
      setCouponInput("");
      setRequestId(newRequestId());
      setSentMessage(
        payWith === "wallet"
          ? `Paid ₹${orderTotal} from your wallet. Staff will bring it to you.`
          : "Order sent. Staff will confirm it and bring it to you."
      );
      setPayChoice(null);
      window.setTimeout(() => setSentMessage(null), 6000);
      void loadMenu();
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : "Could not send your order.");
    } finally {
      setSending(false);
    }
  };

  const cancel = async (orderId: string) => {
    setSentMessage(null);
    try {
      await api("cancel", { orderId });
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : "Could not cancel.");
    }
    void loadMenu();
  };

  if (!menu) {
    return (
      <p className="py-20 text-center text-[#f2f0ea]/40">{loadError ?? "Loading the menu…"}</p>
    );
  }

  const categories = ["All", ...Array.from(new Set(menu.items.map((item) => item.category))).sort()];
  const shown = category === "All" ? menu.items : menu.items.filter((item) => item.category === category);
  const total = quote?.total ?? localSubtotal;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
      <section>
        <div className="mb-6">
          <h1 className="text-3xl font-black">Shop</h1>
          <p className="text-[#f2f0ea]/50">More time on this PC, and food brought to your seat.</p>
        </div>

        {gameTime && gameTime.prices.length > 0 && (
          <div className="mb-10">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">
              <Clock size={14} /> More game time
            </h2>
            <div className={`grid grid-cols-2 gap-4 md:grid-cols-3 ${gameTime.prices.length === 3 ? "" : "xl:grid-cols-4"}`}>
              {timePacks(gameTime.prices).map((pack) => (
                <button
                  key={pack.label}
                  type="button"
                  onClick={gameTime.onBuy}
                  className="group relative flex flex-col overflow-hidden border text-left transition-all hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(0,0,0,0.6)]"
                  style={{ borderColor: pack.bestValue ? "rgba(216,255,60,0.55)" : "rgba(242,240,234,0.1)" }}
                >
                  <div className="relative flex h-36 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_60%,rgba(216,255,60,0.18),transparent_65%)] bg-[#121309]">
                    <div className="absolute h-28 w-28 rounded-full border-[6px] border-[#d8ff3c]/15 transition-transform duration-500 group-hover:rotate-90" style={{ borderTopColor: LIME }} />
                    <div className="relative text-center">
                      <div className="font-mono text-5xl font-black leading-none" style={{ color: LIME }}>
                        {pack.amount ?? <Clock size={40} />}
                      </div>
                      {pack.unit && <div className="mt-1 text-[11px] font-bold tracking-[0.3em] text-[#f2f0ea]/60">{pack.unit}</div>}
                    </div>
                    {pack.bestValue && (
                      <span className="absolute left-0 top-3 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#0b0b0c]" style={{ background: LIME }}>
                        Best value
                      </span>
                    )}
                    {gameTime.walletBalance != null && rupeesOf(pack.price) !== null && (rupeesOf(pack.price) ?? Infinity) <= gameTime.walletBalance && (
                      <span className="absolute right-3 top-3 flex items-center gap-1 border border-[#d8ff3c]/40 bg-black/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: LIME }}>
                        <Zap size={10} fill={LIME} /> Instant
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-[#111113] p-4">
                    <div>
                      <div className="text-sm font-semibold text-[#f2f0ea]/70">{pack.label}</div>
                      <div className="font-mono text-2xl font-black">{pack.price}</div>
                    </div>
                    <span className="flex h-10 w-10 items-center justify-center text-[#0b0b0c] transition-transform group-hover:scale-110" style={{ background: LIME }}>
                      <Plus size={18} />
                    </span>
                  </div>
                </button>
              ))}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-xs text-[#f2f0ea]/40">
              <Zap size={12} className="mt-px shrink-0" color={LIME} fill={LIME} />
              <span>Instant means your wallet covers it: the time is added the moment you pay. By UPI or at the counter, once the café confirms it.</span>
            </p>
          </div>
        )}

        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">
          <ShoppingBag size={14} /> Food &amp; drinks
        </h2>
        <div className="flex flex-wrap gap-2">
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setCategory(name)}
              className="px-4 py-2 text-sm font-semibold transition-colors"
              style={
                category === name
                  ? { background: LIME, color: "#0b0b0c" }
                  : { background: "rgba(242,240,234,0.05)", color: "rgba(242,240,234,0.6)" }
              }
            >
              {name}
              <span className="ml-1.5 font-mono text-xs opacity-60">
                {name === "All" ? menu.items.length : menu.items.filter((item) => item.category === name).length}
              </span>
            </button>
          ))}
        </div>

        {menu.items.length === 0 ? (
          <p className="py-16 text-center text-[#f2f0ea]/40">Nothing on the menu right now. Ask at the counter.</p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {shown.map((item, index) => {
              const qty = cart[item.id] ?? 0;
              const art = ART[itemArt(item.name, item.category)];
              const Icon = art.icon;
              return (
                <div
                  key={item.id}
                  className="k-up group flex flex-col overflow-hidden border bg-[#111113] transition-all hover:-translate-y-0.5"
                  style={{ borderColor: qty > 0 ? "rgba(216,255,60,0.6)" : "rgba(242,240,234,0.1)", animationDelay: `${Math.min(index, 12) * 30}ms` }}
                >
                  <div
                    className="relative flex h-32 items-center justify-center overflow-hidden"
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
                      <span className="absolute left-2 top-2 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0b0b0c]" style={{ background: ORANGE }}>
                        Few left
                      </span>
                    )}
                    {qty > 0 && (
                      <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center px-1.5 font-mono text-xs font-black text-[#0b0b0c]" style={{ background: LIME }}>
                        ×{qty}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[#f2f0ea]/35">{item.category}</div>
                      <div className="mt-0.5 text-lg font-bold leading-tight">{item.name}</div>
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="font-mono text-xl font-black">₹{item.price}</span>
                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={!menu.canOrder}
                          onClick={() => change(item.id, 1)}
                          className="flex items-center gap-1 px-3 py-2 text-sm font-bold text-[#0b0b0c] transition-transform active:scale-95 disabled:opacity-30"
                          style={{ background: LIME }}
                        >
                          <Plus size={14} /> Add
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
          <div className="flex items-center justify-between border border-[#f2f0ea]/10 bg-[#111113] p-5">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-[#f2f0ea]/40">Wallet</p>
              <p className="mt-1 font-mono text-3xl font-black">₹{walletBalance.toLocaleString("en-IN")}</p>
            </div>
            <p className="max-w-[9rem] text-right text-xs text-[#f2f0ea]/40">Top up at the counter or on the BookMyGame app.</p>
          </div>
        )}
        <div className="border border-[#f2f0ea]/10 bg-[#111113] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">
            <ShoppingBag size={14} /> Your order
          </h2>

          {!menu.canOrder ? (
            <p className="mt-4 text-sm text-[#f2f0ea]/50">
              Ordering from this PC needs a booking on it. Please order at the counter.
            </p>
          ) : lines.length === 0 ? (
            <div className="mt-4 flex flex-col items-center gap-2 border border-dashed border-[#f2f0ea]/10 px-4 py-8 text-center">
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
                      <div className="font-mono text-xs text-[#f2f0ea]/40">₹{item.price} each</div>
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
                      <X size={14} className="text-[#f2f0ea]/50" />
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
                    <label className="flex flex-1 items-center gap-2 border border-[#f2f0ea]/12 px-3 py-2">
                      <Tag size={14} className="text-[#f2f0ea]/40" />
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
                    <button type="submit" className="border border-[#f2f0ea]/15 px-3 text-sm font-semibold">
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
                <div className="flex justify-between text-[#f2f0ea]/60">
                  <dt>Items</dt>
                  <dd className="font-mono">₹{quote?.subtotal ?? localSubtotal}</dd>
                </div>
                {(quote?.discount ?? 0) > 0 && (
                  <div className="flex justify-between" style={{ color: LIME }}>
                    <dt>Discount</dt>
                    <dd className="font-mono">−₹{quote!.discount}</dd>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-lg font-black">
                  <dt>Total</dt>
                  <dd className="font-mono">₹{total}</dd>
                </div>
              </dl>

              {quoteError && (
                <p className="mt-3 text-sm" style={{ color: ORANGE }}>
                  {quoteError}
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
                disabled={sending || !!quoteError || (!!coupon && quote?.coupon?.ok === false)}
                className="mt-4 flex w-full items-center justify-center gap-2 px-4 py-3.5 font-bold text-[#0b0b0c] disabled:opacity-40"
                style={{ background: LIME }}
              >
                {payWith === "wallet" && !sending && <Zap size={16} fill="#0b0b0c" />}
                {sending ? "Sending…" : payWith === "wallet" ? `Pay ₹${total} from wallet` : `Order · ₹${total} on your bill`}
              </button>
              <p className="mt-2 text-center text-xs text-[#f2f0ea]/40">
                {payWith === "wallet"
                  ? `Paid now, nothing to pay at the end. If staff can't bring it, it goes straight back to your wallet.`
                  : `Staff confirm it and bring it to ${stationLabel}. Pay with the rest of your bill.`}
              </p>
            </>
          )}
        </div>

        {menu.orders.length > 0 && (
          <div className="border border-[#f2f0ea]/10 bg-[#111113] p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">This visit</h2>
            <ul className="mt-3 space-y-3">
              {menu.orders.map((order) => (
                <li key={order.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <OrderStatus status={order.status} />
                    <span className="font-mono">₹{order.total}</span>
                  </div>
                  <div className="mt-1 text-[#f2f0ea]/50">
                    {order.items.map((line) => `${line.quantity} × ${line.name}`).join(", ")}
                  </div>
                  {order.paidFromWallet && (
                    <div className="mt-1 flex items-center gap-1 text-xs" style={{ color: LIME }}>
                      <Wallet size={11} /> Paid from wallet
                    </div>
                  )}
                  {!order.paidFromWallet && (order.status === "cancelled" || order.status === "rejected") && order.total > 0 && (
                    <div className="mt-1 text-xs text-[#f2f0ea]/40">Nothing to pay for this</div>
                  )}
                  {order.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => cancel(order.id)}
                      className="mt-1 text-xs text-[#f2f0ea]/40 underline hover:text-[#f2f0ea]"
                    >
                      Cancel order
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
    <div className="flex items-center border border-[#f2f0ea]/15">
      <button type="button" onClick={onMinus} className="px-2.5 py-2" aria-label="One less">
        <Minus size={14} />
      </button>
      <span className="w-7 text-center font-mono font-bold">{qty}</span>
      <button type="button" onClick={onPlus} className="px-2.5 py-2" aria-label="One more">
        <Plus size={14} />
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
