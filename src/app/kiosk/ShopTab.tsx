"use client";

import { Notice } from "./Notice";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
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
import type { TimeApi } from "./AddTimeSheet";
import { RefundedError } from "./WalletPin";
import { checkoutPack } from "@/lib/shopPack";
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
export type ShopApi = (
  action: "menu" | "quote" | "order" | "cancel",
  body?: Record<string, unknown>,
) => Promise<unknown>;

type CartPack = { label: string; requestId: string };

export type Cart = Record<string, number>;

/** The cart without anything no longer on the menu; the same object when nothing went. */
export function keepSellable(cart: Cart, items: { id: string }[]): Cart {
  const onMenu = new Set(items.map((item) => item.id));
  const kept = Object.entries(cart).filter(([id]) => onMenu.has(id));
  return kept.length === Object.keys(cart).length ? cart : Object.fromEntries(kept);
}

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
  setCheckingOut,
  gameTime,
}: {
  api: ShopApi;
  stationLabel: string;
  cart: Cart;
  setCart: (update: (prev: Cart) => Cart) => void;
  setCheckingOut: (busy: boolean) => void;
  gameTime: {
    selected: CartPack | null;
    select: (pack: CartPack | null) => void;
    api: TimeApi;
    prices: KioskPrice[];
    walletBalance: number | null;
    onBuy: (label: string) => void;
  };
}) {
  const [menu, setMenu] = useState<ShopMenu | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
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

  const cartNow = useRef(cart);
  useEffect(() => {
    cartNow.current = cart;
  }, [cart]);

  const loadMenu = useCallback(async () => {
    try {
      const next = (await api("menu")) as ShopMenu;
      setMenu(next);
      setLoadError(null);
      // Sold out since it was picked: take it off the cart and say so, rather
      // than leave the Shop badge counting something the cart does not show.
      const kept = keepSellable(cartNow.current, next.items);
      if (kept !== cartNow.current) {
        setCart((prev) => keepSellable(prev, next.items));
        setOrderError("Something in your cart just sold out, so we removed it.");
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load the menu.");
    }
  }, [api, setCart]);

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
  const cartKey = JSON.stringify([
    revision,
    coupon,
    lines.map(({ item, quantity }) => [item.id, item.price, quantity]),
  ]);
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
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cartKey stands in for lines
  }, [cartKey, coupon, api]);

  const change = (id: string, delta: number) =>
    setCart((prev) => {
      const next = { ...prev, [id]: Math.max(0, Math.min(20, (prev[id] ?? 0) + delta)) };
      if (next[id] === 0) delete next[id];
      return next;
    });

  const walletBalance = menu?.walletBalance === null ? null : (gameTime?.walletBalance ?? menu?.walletBalance ?? null);
  const tickets = timePacks(gameTime.prices);
  const ticket = tickets.find((item) => item.label === gameTime.selected?.label);
  const timeCost = ticket ? Number(ticket.price.replace(/[^0-9.]/g, "")) : 0;
  const mixed = !!ticket && lines.length > 0;
  const orderTotal = (quote?.total ?? localSubtotal) + timeCost;
  const walletCovers = walletBalance !== null && orderTotal > 0 && walletBalance >= orderTotal;
  const payWith: "wallet" | "bill" = mixed || (walletCovers && payChoice !== "bill") ? "wallet" : "bill";

  const send = async () => {
    if (!quote || !menu?.canOrder || lines.length === 0 || sending || quoteError || quote.coupon?.ok === false) return;
    if ((gameTime.selected && !ticket) || (mixed && !walletCovers)) return;
    let timeAdded = false;
    setCheckingOut(true);
    setSending(true);
    setOrderError(null);
    setQuoteError(null);
    try {
      if (ticket && gameTime.selected) {
        await checkoutPack(gameTime.api, ticket.label, timeCost, orderTotal, gameTime.selected.requestId);
        timeAdded = true;
        gameTime.select(null);
      }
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
        timeAdded
          ? `${ticket?.label} added. Food order sent to staff. Paid ₹${orderTotal} from your wallet.`
          : order.paidFromWallet
            ? `Paid ₹${order.total} from your wallet. Staff will bring it to you.`
            : "Order sent. Staff will confirm it and bring it to you.",
      );
      setPayChoice(null);
      window.setTimeout(() => setSentMessage(null), 6000);
      void loadMenu();
    } catch (err) {
      if (err instanceof RefundedError) {
        if (timeAdded || !gameTime.selected) setRequestId(newRequestId());
        else gameTime.select({ ...gameTime.selected, requestId: newRequestId() });
      }
      const reason = err instanceof Error ? err.message : "Could not confirm your order.";
      setOrderError(timeAdded ? `Time added. Check your food orders before retrying. ${reason}` : reason);
      setRevision((value) => value + 1);
      void loadMenu();
    } finally {
      setCheckingOut(false);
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
    if (loadError) return <Notice label="Shop unavailable" error>{loadError}</Notice>;
    return <p className="py-20 text-center text-[#9b9a94]">Loading the menu…</p>;
  }

  const categories = ["All", ...Array.from(new Set(menu.items.map((item) => item.category))).sort()];
  const shown = menu.items.filter(
    (item) =>
      (category === "All" || item.category === category) &&
      item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const total = orderTotal;
  const count = lines.reduce((sum, line) => sum + line.quantity, ticket ? 1 : 0);

  return (
    <div inert={sending} aria-busy={sending} className="bmg-shop">
      <section className="min-w-0">
        <div className="bmg-library-heading shop-heading">
          <h1>
            <span className="bmg-station">{stationLabel} / Station delivery</span>Café <em>Shop</em>
          </h1>
        </div>

        {gameTime && gameTime.prices.length > 0 && (
          <div className="shop-time">
            <h2>Time packs</h2>
            <div className="shop-packs">
              {tickets.map((pack) => (
                <button
                  key={pack.label}
                  type="button"
                  onClick={() => {
                    gameTime.select(ticket === pack ? null : { label: pack.label, requestId: newRequestId() });
                    setOrderError(null);
                    setSentMessage(null);
                  }}
                  className="shop-ticket"
                  aria-pressed={ticket === pack}
                >
                  <span className="shop-ticket-top">
                    <Clock size={15} /> {pack.bestValue ? "Best rate" : "Game time"}{" "}
                    {ticket === pack ? <Check size={18} /> : <Plus size={18} />}
                  </span>
                  <strong className="k-display">{pack.label}</strong>
                  <span className="shop-ticket-price">
                    <b>{pack.price}</b>
                    {pack.perHour !== null && <span>₹{pack.perHour} / hr</span>}
                  </span>
                </button>
              ))}
            </div>
            <p className="shop-tip">
              <Zap size={14} /> Select one pack to pay with food and drinks from your wallet. Tap again to remove.
            </p>
          </div>
        )}

        <div className="shop-tools">
          <h2>Food &amp; drinks</h2>
          <label>
            <Search size={17} />
            <input
              aria-label="Search menu"
              type="search"
              placeholder="Search the menu…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <div role="group" aria-label="Category" className="shop-categories">
          {categories.map((name) => (
            <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>
              {name}{" "}
              <span>
                {name === "All" ? menu.items.length : menu.items.filter((item) => item.category === name).length}
              </span>
            </button>
          ))}
        </div>

        {menu.items.length === 0 ? (
          <p className="py-16 text-center text-[#9b9a94]">Nothing on the menu right now. Ask at the counter.</p>
        ) : (
          <div className="shop-products">
            {!shown.length && (
              <p role="status" className="col-span-full">
                No matching items in this category.
              </p>
            )}
            {shown.map((item, index) => {
              const qty = cart[item.id] ?? 0;
              const art = ART[itemArt(item.name, item.category)];
              const Icon = art.icon;
              return (
                <div
                  key={item.id}
                  className="k-up group shop-product"
                  data-added={qty > 0}
                  style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
                >
                  <div className="shop-art" style={{ "--food-hue": art.hue } as React.CSSProperties}>
                    <Icon size={54} strokeWidth={1.65} aria-hidden="true" />
                    {item.imageUrl && (
                      <img
                        key={item.imageUrl}
                        loading="lazy"
                        src={item.imageUrl}
                        onError={(e) => (e.currentTarget.hidden = true)}
                        alt=""
                      />
                    )}
                    {item.lowStock && (
                      <span
                        className="k-label absolute left-3 top-3 px-2 py-1.5 text-[0.65rem] text-[#0b0b0c]"
                        style={{ background: ORANGE }}
                      >
                        Few left
                      </span>
                    )}
                    {qty > 0 && (
                      <span
                        className="absolute right-0 top-0 flex h-9 min-w-9 items-center justify-center px-2 text-sm font-extrabold text-[#0b0b0c]"
                        style={{ background: LIME }}
                      >
                        ×{qty}
                      </span>
                    )}
                  </div>
                  <div className="shop-info">
                    <small>{item.category}</small>
                    <strong>{item.name}</strong>
                    <div className="shop-price">
                      <b>₹{item.price.toLocaleString("en-IN")}</b>
                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={!menu.canOrder}
                          onClick={() => change(item.id, 1)}
                          className="shop-add"
                          aria-label={`Add ${item.name}`}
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

      <aside className="shop-side">
        {walletBalance !== null && (
          <div className="shop-wallet">
            <Wallet size={21} />
            <div>
              <small>Wallet balance</small>
              <strong className="k-display">₹{walletBalance.toLocaleString("en-IN")}</strong>
            </div>
            <span>Top up at the counter or in the app</span>
          </div>
        )}
        <div className="shop-cart" id="shop-cart" tabIndex={-1}>
          <div className="shop-cart-head">
            <ShoppingBag size={19} />
            <h2>Your cart</h2>
            <span>
              {count} {count === 1 ? "item" : "items"}
            </span>
          </div>
          {orderError && (
            <Notice label="Order update" error dismiss={() => setOrderError(null)}>{orderError}</Notice>
          )}
          {gameTime.selected && !ticket && (
            <button className="shop-time-only" onClick={() => gameTime.select(null)}>
              Pack unavailable · Remove {gameTime.selected.label}
            </button>
          )}
          {ticket && (
            <div className="shop-cart-time">
              <Clock size={17} />
              <strong>{ticket.label}</strong>
              <b>{ticket.price}</b>
              <button aria-label="Remove time pack" onClick={() => gameTime.select(null)}>
                <X size={16} />
              </button>
            </div>
          )}
          {ticket && !mixed ? (
            <button type="button" className="shop-time-only" onClick={() => gameTime.onBuy(ticket.label)}>
              Continue with {ticket.label}
            </button>
          ) : !menu.canOrder ? (
            <p className="mt-4 text-sm text-[#9b9a94]">
              Ordering from this PC needs a booking on it. Please order at the counter.
            </p>
          ) : lines.length === 0 ? (
            sentMessage ? (
              <Notice label="Café shop" title="Order sent" dismiss={() => setSentMessage(null)}>
                {sentMessage}
              </Notice>
            ) : (
              <div className="shop-empty" role="status">
                <ShoppingBag size={32} />
                <strong>Your cart is empty</strong>
                <p className="text-sm">Pick a snack or drink. We’ll bring it to {stationLabel}.</p>
              </div>
            )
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
                    <label className="flex min-w-0 flex-1 items-center gap-2 border border-[#2a2a2e] px-3 py-2">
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
                  <Notice label="Coupon unavailable" error icon={<Tag />}>{quote.coupon.message}</Notice>
                )}
              </div>

              <dl className="mt-5 space-y-1 text-sm">
                <div className="flex justify-between text-[#b5b3ac]">
                  <dt>Food &amp; drinks</dt>
                  <dd className="font-mono">₹{quote?.subtotal ?? localSubtotal}</dd>
                </div>
                {ticket && (
                  <div className="flex justify-between">
                    <dt>Game time</dt>
                    <dd className="font-mono">{ticket.price}</dd>
                  </div>
                )}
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
                <Notice label="Pricing unavailable" error>
                  {quoteError}{" "}
                  <button type="button" className="underline" onClick={() => setRevision((value) => value + 1)}>
                    Retry pricing
                  </button>
                </Notice>
              )}

              {mixed ? (
                <p className="mt-3 text-sm">
                  {walletCovers
                    ? `Wallet after checkout · ₹${walletBalance - total}`
                    : "Combined checkout needs enough wallet balance. Remove the pack to order food separately."}
                </p>
              ) : (
                walletBalance !== null && (
                  <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="How to pay">
                    <PayOption
                      on={payWith === "wallet"}
                      disabled={!walletCovers}
                      onClick={() => setPayChoice("wallet")}
                      icon={<Wallet size={16} />}
                      title="Wallet"
                      detail={
                        walletCovers
                          ? `₹${walletBalance.toLocaleString("en-IN")} · paid now`
                          : `₹${Math.max(0, orderTotal - walletBalance)} short`
                      }
                    />
                    <PayOption
                      on={payWith === "bill"}
                      onClick={() => setPayChoice("bill")}
                      icon={<Receipt size={16} />}
                      title="On my bill"
                      detail="Pay at the end"
                    />
                  </div>
                )
              )}

              {mixed && (
                <p className="mt-2 text-xs text-[#bcc1d2]">
                  Two wallet charges. Time is added first and stays active if the food order fails. Coupons apply to
                  food and drinks only.
                </p>
              )}
              <button
                type="button"
                onClick={send}
                disabled={
                  (!!gameTime.selected && !ticket) ||
                  (mixed && !walletCovers) ||
                  !quote ||
                  !menu.canOrder ||
                  sending ||
                  !!quoteError ||
                  (!!coupon && quote?.coupon?.ok === false)
                }
                className="k-display mt-4 flex h-[3.8rem] w-full items-center justify-center gap-2 px-5 text-[1.2rem] uppercase text-[#0b0b0c] transition-[filter,transform] hover:brightness-105 active:scale-[0.99] disabled:opacity-40"
                style={{ background: LIME, fontStretch: "110%" }}
              >
                {payWith === "wallet" && !sending && <Zap size={16} fill="#0b0b0c" />}
                {sending
                  ? "Sending…"
                  : !quote
                    ? "Checking price…"
                    : mixed && !walletCovers
                      ? "Wallet balance too low"
                      : payWith === "wallet"
                        ? `Pay ₹${total} from wallet`
                        : `Order · ₹${total} on your bill`}
              </button>
              {!mixed && (
                <p className="mt-2 text-center text-xs text-[#9b9a94]">
                  {payWith === "wallet"
                    ? `Paid now, nothing to pay at the end. If staff can't bring it, it goes straight back to your wallet.`
                    : `Staff confirm it and bring it to ${stationLabel}. Pay with the rest of your bill.`}
                </p>
              )}
            </>
          )}
        </div>

        {menu.orders.length > 0 && (
          <div className="border border-[#232327] border-l-4 bg-[#111113] p-5" style={{ borderLeftColor: LIME }}>
            <h2>Your orders this visit</h2>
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
                  {!order.paidFromWallet &&
                    (order.status === "cancelled" || order.status === "rejected") &&
                    order.total > 0 && <div className="mt-1 text-xs text-[#9b9a94]">Nothing to pay for this</div>}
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
      <span className="mt-0.5" style={{ color: on ? LIME : "rgba(242,240,234,0.55)" }}>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold">{title}</span>
        <span className="block text-[11px]" style={{ color: on ? LIME : "rgba(242,240,234,0.45)" }}>
          {detail}
        </span>
      </span>
    </button>
  );
}

function Stepper({ qty, onMinus, onPlus }: { qty: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="shop-stepper flex h-11 items-center border" style={{ borderColor: LIME }}>
      <button
        type="button"
        onClick={onMinus}
        className="flex h-full w-10 items-center justify-center"
        style={{ color: LIME }}
        aria-label="One less"
      >
        <Minus size={16} strokeWidth={3} />
      </button>
      <span className="w-7 text-center font-extrabold">{qty}</span>
      <button
        type="button"
        onClick={onPlus}
        className="flex h-full w-10 items-center justify-center text-[#0b0b0c]"
        style={{ background: LIME }}
        aria-label="One more"
      >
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
