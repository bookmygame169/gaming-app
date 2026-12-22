/**
 * Sample data for ?demo=..., so the design can be checked in a normal browser.
 * Nothing here runs on a café's PC.
 */

import type { KioskGame, KioskHostState } from "@/lib/kioskBridge";
import type { KioskState } from "@/lib/kioskState";
import type { KioskMessage } from "@/lib/kioskNews";
import { steamTallCover } from "@/lib/gameCovers";
import type { TimeApi } from "./AddTimeSheet";
import type { ChatApi } from "./HelpChat";
import type { ShopApi, ShopMenu, ShopOrder } from "./ShopTab";
import { WalletPinError } from "./WalletPin";

const DEMO_GAMES: KioskGame[] = [
  { id: "valorant", name: "VALORANT", category: "game", plays: 41 },
  { id: "cs2", name: "Counter-Strike 2", category: "game", plays: 37 },
  { id: "gta5", name: "Grand Theft Auto V", category: "game", plays: 22 },
  { id: "fc24", name: "EA SPORTS FC 24", category: "game", plays: 18 },
  { id: "rl", name: "Rocket League", category: "game", plays: 6 },
  { id: "fortnite", name: "Fortnite", category: "game", plays: 3 },
  { id: "apex", name: "Apex Legends", category: "game", plays: 1 },
  { id: "pubg", name: "PUBG: BATTLEGROUNDS", category: "game", plays: 0 },
  { id: "dota2", name: "Dota 2", category: "game", plays: 0 },
  { id: "minecraft", name: "Minecraft", category: "game", plays: 0 },
  { id: "steam", name: "Steam", category: "launcher", plays: 0 },
  { id: "chrome", name: "Browse the internet", category: "app", plays: 12 },
  { id: "discord", name: "Discord", category: "app", plays: 4 },
  { id: "spotify", name: "Spotify", category: "app", plays: 0 },
];

export function demoHostState(mode: string): KioskHostState {
  const locked = mode !== "session" && mode !== "playing" && mode !== "launching";
  return {
    type: "state",
    locked,
    connected: true,
    secondsLeft: locked ? null : 5025,
    secondsPlayed: locked ? null : 2175,
    openEnded: false,
    payLater: false,
    scanUrl: locked ? "https://www.bookmygame.co.in/play/demo-code" : null,
    canPayHere: true,
    games: DEMO_GAMES,
    prices: [
      { label: "1 hour", price: "₹60" },
      { label: "2 hours", price: "₹110" },
      { label: "5 hours", price: "₹250" },
    ],
    runningGame: mode === "playing" ? "Counter-Strike 2" : mode === "launching" ? "VALORANT" : null,
    windows: locked
      ? null
      : mode === "playing"
        ? [
            { id: "1001", title: "Counter-Strike 2", process: "cs2", game: true },
            { id: "1002", title: "Steam", process: "steamwebhelper", game: false },
            { id: "1003", title: "YouTube - Google Chrome", process: "chrome", game: false },
          ]
        : mode === "launching"
          ? [{ id: "2001", title: "Riot Client", process: "Riot Client", game: false }]
          : [],
  };
}

export const DEMO_KIOSK: KioskState = {
  bookingId: "demo",
  cafeName: "Demo Gaming Café",
  stationName: "pc-07",
  customer: {
    firstName: "Aarav",
    initials: "AM",
    walletBalance: 340,
    plan: { name: "Gold 20-hour pack", hoursRemaining: 12.5 },
  },
  covers: Object.fromEntries(
    (
      [
        ["counter-strike 2", 730],
        ["grand theft auto v", 271590],
        ["ea sports fc 24", 2195250],
        ["rocket league", 252950],
        ["apex legends", 1172470],
        ["pubg: battlegrounds", 578080],
        ["dota 2", 570],
      ] as const
    ).map(([name, appId]) => [name, steamTallCover(appId)])
  ),
};

const DEMO_SHOP_ITEMS = [
  { id: "d1", name: "Coke 300ml", category: "Drinks", price: 40, lowStock: false },
  { id: "d2", name: "Red Bull", category: "Drinks", price: 125, lowStock: true },
  { id: "d3", name: "Cold Coffee", category: "Drinks", price: 90, lowStock: false },
  { id: "d4", name: "Masala Maggi", category: "Food", price: 70, lowStock: false },
  { id: "d5", name: "Veg Sandwich", category: "Food", price: 90, lowStock: false },
  { id: "d6", name: "French Fries", category: "Food", price: 100, lowStock: false },
  { id: "d7", name: "Lays Magic Masala", category: "Snacks", price: 20, lowStock: false },
  { id: "d8", name: "KitKat", category: "Snacks", price: 30, lowStock: false },
];

/**
 * The wallet PIN without a server, shared by the demo's time and shop, as the
 * real server asks: none at first, so the first wallet payment sets one.
 */
const demoPin: { value: string | null } = { value: null };
function demoPinCheck(body: Record<string, unknown>) {
  if (demoPin.value === null) {
    if (typeof body.newPin === "string" && /^\d{4}$/.test(body.newPin)) {
      demoPin.value = body.newPin;
      return;
    }
    throw new WalletPinError("Set a 4-digit PIN to pay from your wallet on this PC.", "create");
  }
  if (body.pin === undefined) throw new WalletPinError("Enter your wallet PIN.", "enter");
  if (body.pin !== demoPin.value) throw new WalletPinError("Wrong PIN. 4 tries left.", "enter");
}

/** Buying time without a server: a ₹340 wallet, spent down by each purchase. */
export function makeDemoTimeApi(wallet: { balance: number }, extend: (seconds: number) => void): TimeApi {
  const packs = [
    { minutes: 30, label: "30 minutes", price: 35 },
    { minutes: 60, label: "1 hour", price: 60 },
    { minutes: 120, label: "2 hours", price: 110 },
    { minutes: 180, label: "3 hours", price: 160 },
    { minutes: 300, label: "5 hours", price: 250 },
  ];
  const done = new Set<string>();
  return async (action, body = {}) => {
    if (action === "options") return { packs, walletBalance: wallet.balance };
    const pack = packs.find((p) => p.minutes === body.minutes);
    if (!pack) throw new Error("Choose how much time to add.");
    const key = String(body.requestId);
    if (!done.has(key)) {
      if (wallet.balance < pack.price) throw new Error(`Not enough in your wallet for ${pack.label} (₹${pack.price}).`);
      demoPinCheck(body);
      wallet.balance -= pack.price;
      done.add(key);
      extend(pack.minutes * 60);
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    return { ok: true, minutes: pack.minutes, label: pack.label, amount: pack.price, walletBalance: wallet.balance };
  };
}

/** The shop without a server: SNACK10 takes 10% off. */
export function makeDemoShopApi(wallet: { balance: number }): ShopApi {
  const orders: ShopOrder[] = [];
  const price = (items: unknown) =>
    (items as { id: string; quantity: number }[]).reduce(
      (sum, line) => sum + (DEMO_SHOP_ITEMS.find((i) => i.id === line.id)?.price ?? 0) * line.quantity,
      0
    );
  return async (action, body = {}) => {
    if (action === "menu") return { canOrder: true, items: DEMO_SHOP_ITEMS, orders: orders.map((o) => ({ ...o })), walletBalance: wallet.balance } satisfies ShopMenu;
    if (action === "cancel") {
      const found = orders.find((o) => o.id === body.orderId);
      if (found && found.status === "pending") {
        found.status = "cancelled";
        if (found.paidFromWallet) {
          wallet.balance += found.total;
          found.paidFromWallet = false;
        }
      }
      return { order: found, walletBalance: wallet.balance };
    }
    const subtotal = price(body.items);
    const code = typeof body.couponCode === "string" ? body.couponCode : "";
    const ok = code === "SNACK10";
    const discount = ok ? Math.round(subtotal / 10) : 0;
    const quote = {
      subtotal,
      discount,
      total: subtotal - discount,
      coupon: code ? (ok ? { code, ok: true } : { code, ok: false, message: "Invalid coupon code" }) : null,
    };
    if (action === "quote") return quote;
    if (action === "order") {
      const fromWallet = body.payWith === "wallet" && quote.total > 0;
      if (fromWallet && quote.total > wallet.balance) throw new Error(`Not enough in your wallet for ₹${quote.total}.`);
      if (fromWallet) demoPinCheck(body);
      if (fromWallet) wallet.balance -= quote.total;
      orders.unshift({
        paidFromWallet: fromWallet,
        id: String(Date.now()),
        items: (body.items as { id: string; quantity: number }[]).map((line) => ({
          name: DEMO_SHOP_ITEMS.find((i) => i.id === line.id)?.name ?? "?",
          quantity: line.quantity,
        })),
        total: quote.total,
        discount,
        coupon_code: ok ? code : null,
        status: "pending",
        created_at: new Date().toISOString(),
      });
      return { order: orders[0], walletBalance: wallet.balance };
    }
    return { error: "Unknown action" };
  };
}

/** A chat without a server: staff "reply" a few seconds after you write. */
export function makeDemoChatApi(): ChatApi {
  const messages: KioskMessage[] = [];
  return async (action, body = {}) => {
    if (action === "send") {
      const sent: KioskMessage = { id: String(Date.now()), sender: "customer", body: String(body.body ?? ""), createdAt: new Date().toISOString(), seen: false };
      messages.push(sent);
      window.setTimeout(() => {
        sent.seen = true;
      }, 1500);
      window.setTimeout(() => {
        messages.push({ id: `${Date.now()}s`, sender: "staff", body: "On my way!", createdAt: new Date().toISOString() });
      }, 4000);
    }
    return { messages: messages.map((m) => ({ ...m })) };
  };
}
