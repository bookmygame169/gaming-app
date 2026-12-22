"use client";
import { useKioskHealth } from "./useKioskHealth";

import { useArtworkFailures } from "./useArtworkFailures";
import { Notice } from "./Notice";

import "./kiosk.css";
import { PayOnPcDemo } from "./PayOnPcDemo";
import { Spotlight } from "./Spotlight";
import { Taskbar } from "./Taskbar";

import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AppWindow,
  LoaderCircle,
  ArrowUpRight,
  Clock,
  Globe,
  MessageSquare,
  Music,
  Tv,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eclipse,
  Wallet,
  Gamepad2,
  SlidersHorizontal,
  LayoutGrid,
  LockKeyhole,
  MapPin,
  Library,
  Play,
  Plus,
  Power,
  RotateCcw,
  Search,
  ShoppingBag,

  Wifi,
  WifiOff,
  X,
  ArrowRight,
} from "lucide-react";
import {
  formatClock,
  getHostBridge,
  legacyFocusDelay,
  parseHostMessage,
  sendToHost,
  type KioskGame,
  type KioskHello,
  type KioskHostState,
  type KioskMedia,
  type KioskSettings,
  type PageMessage,
} from "@/lib/kioskBridge";
import type { KioskState } from "@/lib/kioskState";
import {
  buildTiles,
  makeGameArt,
  genreOf,
  filterTiles,

  type LibraryTab,
  type LibraryTile,
} from "@/lib/kioskLibrary";
import { timePacks } from "@/lib/kioskShopLook";
import { ShopTab, type Cart, type ShopApi, type ShopMenu, type ShopOrder } from "./ShopTab";
import {
  ChatButton,
  NewsPage,
  ReplyToast,
  useKioskChat,
  useKioskNews,
  type FeedApi,
} from "./NewsAndChat";
import { todayInIndiaIso, type KioskMessage, type KioskNewsItem } from "@/lib/kioskNews";
import { applyDemoSetting, DEMO_SETTINGS, SettingsTab, type SettingMessage } from "./SettingsTab";
import { useRewardsView, type RewardsApi } from "./RewardsTab";
import { AwardsTab, useAwardsView, type AwardsApi } from "./AwardsTab";
import { AddTimeSheet, type TimeApi } from "./AddTimeSheet";
import { HelpCenter } from "./HelpCenter";
import { WalletPinError, WalletPinPad, kioskCallError, pinFields, type PinNeed } from "./WalletPin";
import { badgesFor, challengeProgress, leaderboard, levelFor, playerStats, type PlayRow } from "@/lib/kioskAwards";
import { buildRewardList, earnRuleText } from "@/lib/kioskRewards";
import { steamTallCover } from "@/lib/gameCovers";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

// ---------------------------------------------------------------------------
// Sample data for ?demo=..., so the design can be checked in a normal browser.
// ---------------------------------------------------------------------------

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

function demoHostState(mode: string): KioskHostState {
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

const DEMO_KIOSK: KioskState = {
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
function makeDemoTimeApi(wallet: { balance: number }, extend: (seconds: number) => void): TimeApi {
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
function makeDemoShopApi(wallet: { balance: number }): ShopApi {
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

/** A day this many days from today, as tournament days are stored. */
function demoDay(offset: number): string {
  return todayInIndiaIso(Date.now() + offset * 86_400_000);
}

const DEMO_NEWS: KioskNewsItem[] = [
  {
    id: "n1",
    kind: "post",
    title: "Happy hours: 20% off before 4 pm",
    body: "Every weekday. Ask at the counter or book online.",
    imageUrl: null,
    pinned: true,
    when: null,
    createdAt: "2026-12-14T08:00:00Z",
  },
  {
    id: "t1",
    kind: "tournament",
    title: "Counter-Strike 2 5v5 Cup",
    body: "Counter-Strike 2 · Prize ₹10,000 · Teams of five, best of three.",
    imageUrl: null,
    pinned: true,
    when: `${demoDay(6)} 6:00 PM`,
    createdAt: "2026-12-10T08:00:00Z",
    date: demoDay(6),
    time: "6:00 PM",
    game: "Counter-Strike 2",
    prize: "₹10,000",
  },
  {
    id: "t2",
    kind: "tournament",
    title: "FC 24 Weekend League",
    body: "EA SPORTS FC 24 · Prize ₹3,000 · Solo, knockout.",
    imageUrl: null,
    pinned: true,
    when: `${demoDay(1)} 4:00 PM`,
    createdAt: "2026-12-11T08:00:00Z",
    date: demoDay(1),
    time: "4:00 PM",
    game: "EA SPORTS FC 24",
    prize: "₹3,000",
  },
  {
    id: "n2",
    kind: "post",
    title: "New: PS5 room upstairs",
    body: "Four PS5s with FC 25, Tekken 8 and GTA V.",
    imageUrl: null,
    pinned: false,
    when: null,
    createdAt: "2026-12-12T08:00:00Z",
  },
  {
    id: "n3",
    kind: "post",
    title: "Friday night CS2 scrims",
    body: "Bring your team, we keep the server warm from 9 pm.",
    // No picture of its own: the kiosk finds CS2 in the title and uses its art.
    imageUrl: null,
    pinned: false,
    when: null,
    createdAt: "2026-12-11T08:00:00Z",
  },
];

/** Points without a server: 45 to spend, and a claim waits until cancelled. */
function makeDemoRewardsApi(): RewardsApi {
  const menu = [
    { id: "r1", name: "Free Coke", description: null, pointsCost: 20, kind: "free_item" as const, value: 40, isActive: true, sortOrder: 0 },
    { id: "r2", name: "1 hour free", description: "Any PC, any day", pointsCost: 60, kind: "free_minutes" as const, value: 60, isActive: true, sortOrder: 1 },
    { id: "r3", name: "₹100 off", description: null, pointsCost: 100, kind: "discount" as const, value: 100, isActive: true, sortOrder: 2 },
  ];
  const claims: { id: string; rewardName: string; pointsCost: number; status: string; createdAt: string }[] = [];
  const balance = 45;
  return async (action, body = {}) => {
    if (action === "claim") {
      const reward = menu.find((r) => r.id === body.rewardId);
      if (reward) claims.unshift({ id: String(Date.now()), rewardName: reward.name, pointsCost: reward.pointsCost, status: "pending", createdAt: new Date().toISOString() });
    }
    if (action === "cancel") {
      const found = claims.find((c) => c.id === body.claimId);
      if (found) found.status = "cancelled";
    }
    const held = claims.filter((c) => c.status === "pending").reduce((sum, c) => sum + c.pointsCost, 0);
    const available = balance - held;
    const { rewards, next } = buildRewardList(menu, available);
    return {
      enabled: true,
      identified: true,
      balance,
      available,
      earnRule: earnRuleText(300, 5),
      rewards,
      next,
      history: [
        { points: 5, label: "Earned for playing", date: "2026-12-13T12:00:00Z" },
        { points: -20, label: "Spent on Free Coke", date: "2026-12-10T12:00:00Z" },
        { points: 5, label: "Earned for playing", date: "2026-12-09T12:00:00Z" },
      ],
      claims: [...claims],
    };
  };
}

/** Awards without a server: a regular with a finished challenge to claim. */
function makeDemoAwardsApi(): AwardsApi {
  const you = "9000000007";
  const mine: PlayRow[] = (
    [
      ["2026-09-12", 180, "8:00 pm"], ["2026-10-03", 240, "10:30 pm"], ["2026-10-17", 120, "4:00 pm"],
      ["2026-11-07", 300, "11:00 pm"], ["2026-11-21", 150, "6:00 pm"], ["2026-11-28", 90, "3:00 pm"],
      ["2026-12-05", 210, "7:30 pm"], ["2026-12-12", 150, "2:00 pm"], ["2026-12-13", 120, "5:00 pm"],
    ] as const
  ).map(([date, minutes, startTime]) => ({ phone: you, name: "Aarav Mehta", date, minutes, startTime }));
  const others: PlayRow[] = (
    [["Kabir Singh", 1260], ["Meera Nair", 840], ["Ishaan Kapoor", 600], ["Rohan Das", 330], ["Sana", 240], ["Dev Patel", 120]] as const
  ).map(([name, minutes], i) => ({ phone: `80000000${i}`, name, date: "2026-12-10", minutes, startTime: "6:00 pm" }));
  const challenges = [
    { id: "w1", title: "Weekend grind", description: "Play 2 hours this weekend", kind: "minutes" as const, target: 120, startsOn: "2026-12-12", endsOn: "2026-12-13", rewardPoints: 30 },
    { id: "w2", title: "Three visits", description: "Come in on 3 different days this month", kind: "visits" as const, target: 3, startsOn: "2026-12-01", endsOn: "2026-12-31", rewardPoints: 40 },
    { id: "w3", title: "Monthly marathon", description: "Play 10 hours in December", kind: "minutes" as const, target: 600, startsOn: "2026-12-01", endsOn: "2026-12-31", rewardPoints: 100 },
  ];
  const claimed = new Set<string>();
  return async (action, body = {}) => {
    if (action === "claim") {
      const c = challenges.find((x) => x.id === body.challengeId);
      if (!c || claimed.has(c.id)) throw new Error("You already claimed this one.");
      claimed.add(c.id);
      return { ok: true, points: c.rewardPoints };
    }
    const stats = playerStats(mine, "2026-12-14");
    return {
      identified: true,
      name: "Aarav",
      level: levelFor(stats.minutes),
      stats,
      badges: badgesFor(mine, stats),
      challenges: challenges.map((c) => challengeProgress(c, mine, claimed.has(c.id))),
      canClaim: true,
      leaderboard: leaderboard([...others, ...mine.filter((r) => r.date.startsWith("2026-12"))], you),
    };
  };
}

/** News and a chat without a server: staff "reply" a few seconds after you write. */
function makeDemoFeedApi(): FeedApi {
  const messages: KioskMessage[] = [];
  return async (action, body = {}) => {
    if (action === "news") return { items: DEMO_NEWS };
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

// ---------------------------------------------------------------------------

export default function KioskApp() {
  const params = useSearchParams();
  const demo = params.get("demo");
  const demoNoCovers = params.get("covers") === "0";
  const [hasBridge, setHasBridge] = useState<boolean | null>(null);
  const [hello, setHello] = useState<KioskHello | null>(null);
  const [host, setHost] = useState<KioskHostState | null>(null);
  const [nativeMedia, setMedia] = useState<KioskMedia | null>(null);
  const artVersion = useRef("");
  const [settings, setSettings] = useState<KioskSettings | null>(null);
  const [kiosk, setKiosk] = useState<KioskState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** When the agent's last state arrived, so the clocks can run on from it. */
  const [hostAt, setHostAt] = useState(() => Date.now());
  const repairs = kiosk?.repairs?.images;
  const media = useMemo<KioskMedia | null>(() => repairs
    ? { type: "media", icons: nativeMedia?.icons ?? {}, covers: nativeMedia?.covers ?? {}, repairs }
    : nativeMedia, [repairs, nativeMedia]);
  useKioskHealth(hello, host, hostAt, kiosk, media);

  const generation = useRef(0);
  const stateRequest = useRef(0);
  const walletVersion = useRef(0);
  const focusRequest = useRef<{ name: string; at: number } | null>(null);
  useEffect(() => {
    const cancel = () => { focusRequest.current = null; };
    const events = ["blur", "pointerdown", "keydown", "wheel"];
    events.forEach((event) => window.addEventListener(event, cancel));
    return () => events.forEach((event) => window.removeEventListener(event, cancel));
  }, []);

  useEffect(() => {
    const request = focusRequest.current;
    if (!request || !hello || !host || host.locked) return;
    const delay = legacyFocusDelay(hello.agentVersion, request.name, host.runningGame, performance.now() - request.at);
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      if (request !== focusRequest.current) return;
      focusRequest.current = null;
      if (document.hasFocus() && !document.hidden && performance.now() - request.at < 20000) {
        sendToHost({ type: "returnToGame" });
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [hello, host]);

  const previousSession = useRef<string | null>(null);
  const [launchNotice, setLaunchNotice] = useState<{ error: boolean; text: string; tile?: LibraryTile } | null>(null);
  const [session, setSession] = useState(0);

  // Connect to the agent, or fall back to demo / explanation.
  useEffect(() => {
    const bridge = getHostBridge();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the bridge only exists in the browser, so this is read after mount
    setHasBridge(!!bridge);

    if (!bridge) {
      if (demo) {
        setHost(demoHostState(demo));
        // ?covers=0 shows a café that has not set any covers yet.
        setKiosk(demoNoCovers ? { ...DEMO_KIOSK, covers: {} } : DEMO_KIOSK);
        setHostAt(Date.now());
      }
      return;
    }

    const onMessage = (event: { data: unknown }) => {
      const message = parseHostMessage(event.data);
      if (!message) return;
      if (message.type === "launchError") {
        focusRequest.current = null;
        setLaunchNotice({ error: true, text: message.message });
        return;
      }
      const nextSession = message.type === "state" ? `${message.locked}:${message.sessionGeneration}` : null;
      if (message.type === "hello" || (nextSession && previousSession.current !== nextSession)) {
        setLaunchNotice(null);
        focusRequest.current = null;
        // Invalidate pending requests before React renders the next occupant.
        generation.current++;
        setSession(generation.current);
        artVersion.current = "";
        setKiosk(null);
      }
      if (message.type === "hello") {
        setHello(message);
      } else if (message.type === "media") {
        setMedia(message);
      } else if (message.type === "settings") {
        setSettings(message);
      } else {
        setHostAt(Date.now());
        previousSession.current = nextSession;
        if (message.runningGame) {
          setLaunchNotice((prev) => prev && !prev.error && prev.text === message.runningGame ? null : prev);
        }
        setHost(message);
      }
    };

    bridge.addEventListener("message", onMessage);
    bridge.postMessage({ type: "ready" } satisfies PageMessage);
    return () => bridge.removeEventListener("message", onMessage);
  }, [demo, demoNoCovers]);

  // A one-second tick so the clocks move between the agent's updates.
  useEffect(() => {
    if (!host?.locked) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [host?.locked]);

  // Who is playing: name, wallet and plan. Refreshed on unlock and every 30s.
  const locked = host?.locked ?? true;
  const loadKioskState = useCallback(async () => {
    if (!hello || session !== generation.current) return;
    const version = walletVersion.current;
    const request = ++stateRequest.current;
    try {
      const response = await fetch("/api/stations/kiosk-state", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName, artVersion: artVersion.current }),
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as KioskState;
      if (generation.current !== session || request !== stateRequest.current) return;
      if (locked) {
        data.customer = null;
        data.bookingId = null;
      }
      if (data.repairs) artVersion.current = data.repairs.version;
      setKiosk((prev) => {
        const next = { ...data, repairs: data.repairs ?? prev?.repairs };
        if (prev?.customer && data.customer && prev.bookingId === data.bookingId && version !== walletVersion.current) {
          return { ...next, customer: { ...data.customer, walletBalance: prev.customer.walletBalance } };
        }
        return next;
      });
    } catch {
      // Offline: keep showing what we had. The agent still controls the PC.
    }
  }, [hello, locked, session]);

  useEffect(() => {
    if (!hello) return;
    void loadKioskState();
    const timer = window.setInterval(() => void loadKioskState(), 30_000);
    return () => window.clearInterval(timer);
  }, [hello, locked, loadKioskState, session, host?.connected]);

  const demoWallet = useMemo(() => ({ balance: 340 }), []);
  const demoShop = useMemo(() => makeDemoShopApi(demoWallet), [demoWallet]);
  const demoTime = useMemo(() => makeDemoTimeApi(demoWallet, (seconds) => {
    setHost((prev) => prev && prev.secondsLeft !== null ? { ...prev, secondsLeft: prev.secondsLeft + seconds } : prev);
  }), [demoWallet]);
  const bookingId = kiosk?.bookingId;
  const walletRequest = useCallback(async (
    endpoint: "shop" | "time", action: string, body: Record<string, unknown>, simulate: () => Promise<unknown>
  ) => {
    if (session !== generation.current || bookingId === undefined) throw new Error("Waiting for session details.");
    const version = walletVersion.current;
    let result: unknown;
    if (hello) {
      const response = await fetch(`/api/stations/kiosk-${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ ...body, cafeId: hello.cafeId, stationName: hello.stationName, bookingId, action }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409 || response.status === 402) void loadKioskState();
        throw kioskCallError(data, "Check your order and balance before retrying.");
      }
      result = data;
    } else if (demo) {
      result = await simulate();
    } else {
      throw new Error("Not connected yet.");
    }

    const balance = (result as { walletBalance?: number }).walletBalance;
    const mutation = action === "order" || action === "cancel" || action === "buy";
    if (session === generation.current && typeof balance === "number" && (mutation || version === walletVersion.current)) {
      if (mutation) walletVersion.current++;
      setKiosk((prev) => prev?.customer && prev.bookingId === bookingId
        ? { ...prev, customer: { ...prev.customer, walletBalance: balance } }
        : prev);
    }
    return result;
  }, [hello, demo, session, bookingId, loadKioskState]);

  // The wallet PIN, asked for here once for every wallet payment: when the
  // server answers that it needs one, the pad opens over whatever screen
  // asked, and the same payment (same request id, so never charged twice) is
  // sent again with it. A PIN that just worked is reused for a minute, so a
  // checkout with game time and food is not asked twice; never longer.
  const [pinAsk, setPinAsk] = useState<{
    need: PinNeed;
    message: string;
    amount: number | null;
    busy: boolean;
    answer: (pin: string | null) => void;
  } | null>(null);
  const recentPin = useRef<{ pin: string; at: number } | null>(null);
  // The pad belongs to whoever opened it. When their session ends it closes
  // unpaid, or it would sit over the lock screen for the next customer.
  const pinWaiting = useRef<((pin: string | null) => void) | null>(null);
  useEffect(() => {
    recentPin.current = null;
    return () => pinWaiting.current?.(null);
  }, [session, bookingId]);
  const withPin = useCallback(async (
    endpoint: "shop" | "time", action: string, body: Record<string, unknown>,
    simulate: (body: Record<string, unknown>) => Promise<unknown>
  ) => {
    const fresh = recentPin.current && Date.now() - recentPin.current.at < 60_000 ? recentPin.current.pin : null;
    let extra: { pin?: string; newPin?: string } = fresh ? { pin: fresh } : {};
    const amount = typeof body.expectedTotal === "number" ? body.expectedTotal : null;
    try {
      for (;;) {
        const sent = { ...body, ...extra };
        try {
          const result = await walletRequest(endpoint, action, sent, () => simulate(sent));
          const used = extra.pin ?? extra.newPin;
          if (used && session === generation.current) recentPin.current = { pin: used, at: Date.now() };
          return result;
        } catch (err) {
          if (!(err instanceof WalletPinError)) throw err;
          recentPin.current = null;
          if (session !== generation.current) throw new Error("That session has ended. Nothing was charged.");
          const typed = await new Promise<string | null>((answer) => {
            pinWaiting.current = answer;
            setPinAsk({ need: err.need, message: err.message, amount, busy: false, answer });
          });
          pinWaiting.current = null;
          if (typed === null) throw new Error(err.need === "locked" ? err.message : "Payment cancelled. Nothing was charged.");
          setPinAsk((prev) => (prev ? { ...prev, busy: true } : prev));
          extra = pinFields(err.need, typed);
        }
      }
    } finally {
      setPinAsk(null);
    }
  }, [walletRequest, session]);

  const shopApi = useCallback<ShopApi>(
    (action, body = {}) => withPin("shop", action, body, (sent) => demoShop(action, sent)),
    [withPin, demoShop]
  );
  const timeApi = useCallback<TimeApi>(
    (action, body = {}) => withPin("time", action, body, (sent) => demoTime(action, sent)),
    [withPin, demoTime]
  );

  const demoFeed = useMemo(() => makeDemoFeedApi(), []);
  const feedApi = useCallback<FeedApi>(
    async (action, body = {}) => {
      if (!hello) {
        if (demo) return demoFeed(action, body);
        throw new Error("Not connected yet.");
      }
      const response = await fetch("/api/stations/kiosk-feed", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName, action, ...body }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Something went wrong. Please ask at the counter.");
      return data;
    },
    [hello, demo, demoFeed]
  );
  const news = useKioskNews(feedApi, !!hello || !!demo);

  const demoRewards = useMemo(() => makeDemoRewardsApi(), []);
  const demoAwards = useMemo(() => makeDemoAwardsApi(), []);
  const awardsApi = useCallback<AwardsApi>(
    async (action, body = {}) => {
      if (!hello) {
        if (demo) return demoAwards(action, body);
        throw new Error("Not connected yet.");
      }
      const response = await fetch("/api/stations/kiosk-awards", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName, action, ...body }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Something went wrong. Please ask at the counter.");
      return data;
    },
    [hello, demo, demoAwards]
  );
  const rewardsApi = useCallback<RewardsApi>(
    async (action, body = {}) => {
      if (!hello) {
        if (demo) return demoRewards(action, body);
        throw new Error("Not connected yet.");
      }
      const response = await fetch("/api/stations/kiosk-rewards", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName, action, ...body }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Something went wrong. Please ask at the counter.");
      return data;
    },
    [hello, demo, demoRewards]
  );

  useEffect(() => {
    if (!launchNotice) return;
    const timeout = window.setTimeout(() => setLaunchNotice(null), launchNotice.error ? 7000 : 20000);
    return () => window.clearTimeout(timeout);
  }, [launchNotice]);

  const launchAt = useRef(-Infinity);
  const send = useCallback(
    (message: PageMessage) => {
      if (message.type === "launch") {
        if (!hasBridge) {
          const tile = buildTiles(host?.games ?? [], media, kiosk?.covers ?? {}).find((t) => t.id === message.id);
          setLaunchNotice({ error: true, tile, text: "Launch from the BookMyGame station app." });
          return;
        }
        if (performance.now() - launchAt.current < 2500 || (launchNotice && !launchNotice.error)) return;
        launchAt.current = performance.now();
        const game = host?.games.find((entry) => entry.id === message.id);
        focusRequest.current = game?.category === "game" ? { name: game.name, at: launchAt.current } : null;
        setLaunchNotice(game && game.category !== "app" ? { error: false, text: game.name } : null);
      }
      if (!sendToHost(message) && demo) {
        // In demo mode there is no agent; say what would have happened.
        console.info("[kiosk demo] would send", message);
      }
    },
    [demo, host?.games, media, kiosk?.covers, hasBridge, launchNotice]
  );

  // Settings go to the agent, which answers with what the PC is now set to.
  // In demo mode this page plays the agent.
  const changeSetting = useCallback(
    (message: SettingMessage) => {
      if (sendToHost(message)) return;
      if (demo) setSettings((prev) => applyDemoSetting(prev ?? DEMO_SETTINGS, message));
    },
    [demo]
  );

  if (hasBridge === null) return <Shell />;

  if (!hasBridge && !demo) {
    return (
      <Shell>
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <Gamepad2 size={40} color={LIME} />
          <h1 className="text-2xl font-bold">BookMyGame kiosk</h1>
          <p className="max-w-md text-sm text-[#9b9a94]">
            This screen runs inside the BookMyGame lock app on a café&apos;s gaming PC.
          </p>
        </div>
      </Shell>
    );
  }

  if (!host) {
    return (
      <Shell>
        <div className="flex h-full items-center justify-center text-sm text-[#9b9a94]">
          Starting…
        </div>
      </Shell>
    );
  }

  const stationName = kiosk?.stationName ?? hello?.stationName ?? DEMO_KIOSK.stationName;

  return (
    <Shell>
      {/* Keep the dedicated lock window ready behind the game menu. The
          real host state still controls session actions and idle updates. */}
      {host.locked || hello?.screen === "lock" ? (
        <LockedView
          previewOnly={Boolean(demo) && !hasBridge}
          host={host}
          cafeName={kiosk?.cafeName ?? null}
          stationName={stationName}
          now={now}
          send={send}
          tiles={buildTiles(host.games, media, kiosk?.covers ?? {})}
        />
      ) : (
        <SessionView
          key={`${session}:${bookingId}`}
          webEndConfirmation={!hasBridge || hello?.webEndConfirmation === true}
          launchCard={launchNotice && (
            <Notice
              label={launchNotice.error ? (hasBridge ? "Launch failed" : "Demo mode") : "Launching"}
              title={launchNotice.tile?.name}
              error={launchNotice.error}
              dismiss={launchNotice.error ? () => setLaunchNotice(null) : undefined}
              dismissLabel="Dismiss launch notification"
              icon={launchNotice.tile?.cover ? (
                <>
                  <Gamepad2 size={25} />
                  <img key={launchNotice.tile.id} src={launchNotice.tile.cover} alt="" onError={hideBrokenImage} />
                </>
              ) : launchNotice.error ? <AppWindow size={25} /> : <LoaderCircle size={23} className="animate-spin" />}
            >
              {launchNotice.text}
            </Notice>
          )}
          hostAt={hostAt}
          host={host}
          kiosk={kiosk}
          stationName={stationName}
          media={media}
          shopApi={shopApi}
          feedApi={feedApi}
          rewardsApi={rewardsApi}
          awardsApi={awardsApi}
          timeApi={timeApi}
          settings={settings}
          changeSetting={changeSetting}
          news={news}
          send={send}
        />
      )}
      {pinAsk && (
        <WalletPinPad
          key={`${pinAsk.need}:${pinAsk.message}`}
          need={pinAsk.need}
          message={pinAsk.message}
          amount={pinAsk.amount}
          busy={pinAsk.busy}
          onSubmit={(pin) => pinAsk.answer(pin)}
          onCancel={() => pinAsk.answer(null)}
        />
      )}
    </Shell>
  );
}

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <div
      className="k-root fixed inset-0 select-none overflow-hidden bg-[#0b0b0c] text-[#f2f0ea]"
      onContextMenu={(event) => event.preventDefault()}
      style={{
        backgroundImage:
          "radial-gradient(1200px 600px at 85% -10%, rgba(216,255,60,0.08), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(255,92,43,0.08), transparent 60%)",
      }}
    >
      {/* Everything is sized in rem: grow it with the screen so a 1920px
          monitor is not a sea of small print. 14px at 1366, about 17px at 1920. */}
      <style>{`html{font-size:clamp(14px,0.9vw,19px)}
@keyframes k-up{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes k-fade{from{opacity:0}to{opacity:1}}
@keyframes k-zoom{from{opacity:0;transform:scale(1.05) translateX(12px)}to{opacity:1;transform:none}}
@keyframes k-progress{from{width:0}to{width:100%}}
@keyframes k-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.k-marquee{animation:k-marquee 90s linear infinite}
@keyframes k-hero-pan{from{transform:scale(1.08)}to{transform:scale(1)}}
.k-hero-pan{animation:k-hero-pan 9s ease-out both}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid #f2f0ea;outline-offset:3px}
.k-root{font-family:var(--font-geist-sans),Inter,system-ui,sans-serif}
.k-display{font-family:var(--font-kiosk-display),Archivo,sans-serif;font-weight:900}
.k-h2{font-stretch:112%}
.k-label{font-size:.78rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;line-height:1}
.k-root h1{font-family:var(--font-kiosk-display),Archivo,sans-serif;font-weight:900}
@keyframes k-drift{from{transform:translate(0,-50%)}to{transform:translate(-12%,-50%)}}
.k-drift{animation:k-drift 24s ease-in-out infinite alternate}
.k-range{-webkit-appearance:none;appearance:none;height:6px;outline:none;cursor:pointer}
.k-range::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;background:#f2f0ea;border:3px solid #0b0b0c;box-shadow:0 0 0 2px #d8ff3c}
.k-range::-moz-range-thumb{width:14px;height:14px;background:#f2f0ea;border:3px solid #0b0b0c;box-shadow:0 0 0 2px #d8ff3c}
.k-up{animation:k-up .45s cubic-bezier(.2,.7,.2,1) both}
.k-fade{animation:k-fade .7s ease both}
.k-zoom{animation:k-zoom .6s cubic-bezier(.2,.7,.2,1) both}
.k-progress{animation:k-progress 8s linear both}
@media (prefers-reduced-motion:reduce){.k-up,.k-fade,.k-zoom,.k-marquee,.k-hero-pan,.k-drift{animation:none}}`}</style>
      {children}
    </div>
  );
}

function stationLabel(stationName: string): string {
  return stationName.toUpperCase().replace(/-/g, " ");
}

// ---------------------------------------------------------------------------
// Locked: which machine this is and how to get on it.
// ---------------------------------------------------------------------------

function BrandMark() {
  return (
    <span className="flex items-center justify-center rounded-[10px] bg-[#d8ff3c] size-[36px]">
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28" fill="#0b0d12">
        <path fillRule="evenodd" d="M6 3h14a6 6 0 0 1 3 11 5.7 5.7 0 0 1-4 11H2l1.6-9H8l.7-4H4.4L6 3Zm6 5-2 12 10-6Z" />
      </svg>
    </span>
  );
}

type PowerAction = "restart" | "shutDown";

// Live stations use the owned Windows dialog in ConfirmForm.
function PowerPreview({ action, station, close }: { action: PowerAction; station: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restart = action === "restart";
  const verb = restart ? "Restart" : "Shut down";
  const Icon = restart ? RotateCcw : Power;
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  return (
    <dialog ref={dialog} className="bmg-end bmg-power" data-action={action}
      aria-labelledby="power-title" aria-describedby="power-note" onCancel={close}>
      <div className="bmg-end-banner">
        <span className="bmg-station">BookMyGame / {station}</span>
        <span className="bmg-end-emblem"><Icon size={34} strokeWidth={2.4} /></span>
      </div>
      <div className="bmg-end-content">
        <h2 className="k-display" id="power-title">{verb} PC?</h2>
        <div id="power-note">
          <p>{restart ? "This PC will restart and return to the lock screen." :
            "This PC will turn off. Press the power button to turn it back on."}</p>
          <div className="bmg-end-lock"><LockKeyhole size={16} /> Demo only · No power commands will be sent</div>
        </div>
        <div className="bmg-end-actions">
          <button type="button" onClick={close}>Cancel</button>
          <button type="button" onClick={close}><Icon size={17} /> {verb}</button>
        </div>
      </div>
    </dialog>
  );
}

const stationTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true,
});
const stationDate = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short",
});

function StationClock({ now, connected }: { now: number; connected: boolean }) {
  const parts = stationTime.formatToParts(now);
  const hour = parts.find((part) => part.type === "hour")!.value;
  const minute = parts.find((part) => part.type === "minute")!.value;
  const period = parts.find((part) => part.type === "dayPeriod")?.value;
  const instant = new Date(now);
  const Signal = connected ? Wifi : WifiOff;
  return (
    <div className="bmg-station-clock">
      <svg className="bmg-dial" viewBox="0 0 40 40" aria-hidden="true" fill="none" strokeLinecap="round">
        <circle cx="20" cy="20" r="17" stroke="#ffffff24" strokeWidth="2.5" />
        <circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="2.5" transform="rotate(-90 20 20)"
          pathLength="60" strokeDasharray={`${instant.getSeconds()} 60`} />
        <path d="M20 20V13" stroke="white" strokeWidth="2.6" transform={`rotate(${Number(hour)*30 + Number(minute)/2} 20 20)`} />
        <path d="M20 20V9" stroke="currentColor" strokeWidth="2" transform={`rotate(${Number(minute)*6} 20 20)`} />
        <circle cx="20" cy="20" r="2" fill="white" />
      </svg>
      <time dateTime={instant.toISOString()}>
        <span>{hour}:{minute} <b>{period}</b></span>
        <small>{stationDate.format(now)} · IST</small>
      </time>
      <span className="bmg-signal" role="img" aria-label={connected ? "Online" : "Offline"}>
        <Signal size={17} color={connected ? LIME : ORANGE} />
      </span>
    </div>
  );
}

function LockLibrary({ games }: { games: LibraryTile[] }) {
  const rail = useRef<HTMLElement>(null);
  const [size, setSize] = useState(5);
  const [page, setPage] = useState(0);
  const { coverOf, failed, usable } = usePictures();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect.width < 560 ? 3 : 5));
    observer.observe(rail.current!);
    return () => observer.disconnect();
  }, []);

  const pages = Math.ceil(games.length / size);
  const current = Math.min(page, pages - 1);
  const start = current * size;
  return (
    <section ref={rail} className="bmg-lock-library" aria-label="Games on this PC">
      <div className="bmg-lock-shelf">
        <h2 className="bmg-station">On this PC</h2>
        <span aria-live="polite">
          {pages > 1 && `${start + 1}–${Math.min(start + size, games.length)} of `}
          {games.length} {games.length === 1 ? "game" : "games"}
        </span>
        {pages > 1 && (
          <>
            <button type="button" aria-label="Previous games" onClick={() => setPage((current + pages - 1) % pages)}>
              <ChevronLeft size={17} />
            </button>
            <button type="button" aria-label="Next games" onClick={() => setPage((current + 1) % pages)}>
              <ChevronRight size={17} />
            </button>
          </>
        )}
      </div>
      <ul className="bmg-lock-covers" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {games.slice(start, start + size).map((tile) => {
          const cover = coverOf(tile) ?? usable(tile.icon);
          return (
            <li key={tile.id} title={tile.name} style={{ "--hue": hueFor(tile.name) } as React.CSSProperties}>
              {cover ? (
                <img src={cover} alt="" onError={failed(cover)} />
              ) : (
                <span className="k-display" aria-hidden="true">{tile.name.slice(0, 2).toUpperCase()}</span>
              )}
              <div>
                <strong>{tile.name}</strong>
                <small>{genreOf(tile.name) ?? "PC game"}</small>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LockedView({
  previewOnly,
  host,
  cafeName,
  stationName,
  now,
  send,
  tiles,
}: {
  host: KioskHostState;
  cafeName: string | null;
  stationName: string;
  now: number;
  send: (message: PageMessage) => void;
  tiles: LibraryTile[];
  previewOnly: boolean;
}) {
  const [powerPreview, setPowerPreview] = useState<PowerAction | null>(null);
  const requestPower = (type: PowerAction) => {
    if (previewOnly) setPowerPreview(type);
    else send({ type });
  };
  const [showPayment, setShowPayment] = useState(false);
  const games = filterTiles(tiles, "games", "");
  const { usable, failed } = usePictures();
  const backdrop = games.map((game) => usable(game.hero)).find(Boolean);
  const label = stationLabel(stationName);
  // "PC 07" in two colours: the word, then the number in lime.
  const split = label.match(/^(.*?)(\d+)$/);
  const packs = timePacks(host.prices).slice(0, 3);

  return (
    <div className="k-lock relative flex h-full flex-col">
      <header className="relative flex items-center justify-between">
        <div className="bmg-lock-identity">
          <BrandMark />
          <span className="bmg-lock-wordmark k-display">BOOKMY<em>GAME</em></span>
          {cafeName?.trim() && (
            <div className="bmg-lock-venue">
              <MapPin size={16} aria-hidden="true" />
              <span title={cafeName}>{cafeName}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-8">
          <StationClock now={now} connected={host.connected} />
          <div className="bmg-power-controls" role="group" aria-label="Station power">
            <button type="button" aria-haspopup="dialog" onClick={() => requestPower("restart")}>
              <span><RotateCcw size={17} /></span> Restart
            </button>
            <button type="button" aria-haspopup="dialog" onClick={() => requestPower("shutDown")}>
              <span><Power size={17} /></span> Shut down
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="k-welcome">
          <div className="bmg-station-plate" data-online={host.connected}>
            {backdrop && <img className="bmg-station-art" src={backdrop} alt="" onError={failed(backdrop)} />}
            <p role="status" className="bmg-availability">
              {host.connected ? "Available to play" : "Offline · Ask at the counter"}
            </p>
            <h1 className="k-station" aria-label={label}
              style={{ "--station-size": `${92 / Math.max(5, label.length)}cqw` } as React.CSSProperties}>
              {split ? <>{split[1].trim()} <em>{split[2]}</em></> : label}
            </h1>
          </div>
          {games.length > 0 && <LockLibrary games={games} />}
        </section>

        <section aria-label="Start a session" className="k-checkout">
          <div className="bmg-lock-title">
            <span className="bmg-station">{label} / Quick start</span>
            <h2 className="k-display">Start <em>session</em></h2>
          </div>
          <div className="bmg-lock-scan">
            {host.connected && host.scanUrl ? (
              <>
                <QRCodeSVG value={host.scanUrl} size={220} level="M" marginSize={4} title={`Scan to start on ${label}`} />
                <p><strong>Scan with your phone</strong>Choose a pack and pay by UPI or wallet. Your session starts after confirmation.</p>
              </>
            ) : (
              <Notice label={host.connected ? "Session QR" : "Station offline"} error={!host.connected}
                icon={host.connected ? <LoaderCircle className="animate-spin" /> : <WifiOff />}>
                {host.connected ? "Getting your QR code…" : "Please ask at the counter."}
              </Notice>
            )}
          </div>
          {packs.length > 0 && (
            <div className="bmg-lock-packs">
              {packs.map((pack) => (
                <div key={pack.label} data-best={pack.bestValue}>
                  <strong>{pack.label}</strong>
                  <b>{pack.price}</b>
                  {pack.perHour && <small>₹{pack.perHour} / hr</small>}
                  {pack.bestValue && <span>Best value</span>}
                </div>
              ))}
            </div>
          )}
          {host.canPayHere && (
            <button
              type="button"
              onClick={() => previewOnly ? setShowPayment(true) : send({ type: "payNow" })}
              className="bmg-lock-pay"
            >
              Pay on this PC
              <ArrowRight size={26} strokeWidth={2.6} />
            </button>
          )}
        </section>
      </main>

      {previewOnly && powerPreview && (
        <PowerPreview action={powerPreview} station={label} close={() => setPowerPreview(null)} />
      )}
      {previewOnly && showPayment && (
        <PayOnPcDemo station={label} prices={host.prices} close={() => setShowPayment(false)} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// In a session: who is playing, how long is left, and the games.
// ---------------------------------------------------------------------------

type SessionTab = "home" | "library" | "shop" | "news" | "rewards" | "settings";


// Only the clock and an open purchase sheet need a local tick. The agent
// remains authoritative and replaces this snapshot on every state message.
type ClockSnapshot = { host: KioskHostState; hostAt: number };
function driftSeconds(hostAt: number, now = Date.now()) {
  return Math.max(0, Math.floor((now - hostAt) / 1000));
}
function useStationClock({ host, hostAt }: ClockSnapshot) {
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const drift = driftSeconds(hostAt, now);
  return {
    now,
    secondsLeft: host.openEnded || host.secondsLeft === null ? null : Math.max(0, host.secondsLeft - drift),
    secondsPlayed: host.secondsPlayed === null ? null : host.secondsPlayed + drift,
  };
}
function LiveTimeSheet({ host, hostAt, ...props }: ClockSnapshot & React.ComponentProps<typeof AddTimeSheet>) {
  const clock = useStationClock({ host, hostAt });
  return <AddTimeSheet {...props} {...clock} />;
}
function SessionClock({ host, hostAt, openAddTime }: ClockSnapshot & { openAddTime: () => void }) {
  const { secondsLeft, secondsPlayed } = useStationClock({ host, hostAt });
  const lowTime = secondsLeft !== null && secondsLeft <= 300;
  return (
    <button className="bmg-clock" onClick={openAddTime} data-low={lowTime} title="Add time">
      <span>
        <i /> Session <b>{secondsPlayed === null ? "—" : formatClock(secondsPlayed)}</b>
      </span>
      <strong>
        <Clock size={15} />
        {host.openEnded ? "Plan" : secondsLeft === null ? "—" : formatClock(secondsLeft)}{" "}
        {lowTime ? "left · Low" : "left"} <Plus size={14} />
      </strong>
    </button>
  );
}

/** The taskbar, with its own one-second clock so the rest of the screen does not re-render. */
function SessionTaskbar({
  host,
  hostAt,
  ...props
}: ClockSnapshot & Omit<React.ComponentProps<typeof Taskbar>, "timeLeft" | "lowTime" | "windows" | "runningGame" | "connected">) {
  const { secondsLeft } = useStationClock({ host, hostAt });
  return (
    <Taskbar
      {...props}
      windows={host.windows}
      runningGame={host.runningGame}
      connected={host.connected}
      timeLeft={host.openEnded ? "Plan" : secondsLeft === null ? "—" : formatClock(secondsLeft)}
      lowTime={secondsLeft !== null && secondsLeft <= 300}
    />
  );
}

function SessionView({
  webEndConfirmation,
  launchCard,
  hostAt,
  host,
  kiosk,
  stationName,

  media,
  shopApi,
  feedApi,
  rewardsApi,
  awardsApi,
  timeApi,
  settings,
  changeSetting,
  news,
  send,
}: {
  webEndConfirmation: boolean;
  launchCard: React.ReactNode;
  hostAt: number;
  host: KioskHostState;
  kiosk: KioskState | null;
  stationName: string;

  media: KioskMedia | null;
  shopApi: ShopApi;
  feedApi: FeedApi;
  rewardsApi: RewardsApi;
  awardsApi: AwardsApi;
  timeApi: TimeApi;
  settings: KioskSettings | null;
  changeSetting: (message: SettingMessage) => void;
  news: KioskNewsItem[];
  send: (message: PageMessage) => void;
}) {
  const customer = kiosk?.customer ?? null;

  const [tab, setTab] = useState<SessionTab>("home");
  const [quiet, setQuiet] = useState(() => localStorage.getItem("bmg-quiet") === "true");
  const endDialog = useRef<HTMLDialogElement>(null);
  // News seen in this session: the count on the tab is what came in since.
  const [seenNews, setSeenNews] = useState<ReadonlySet<string>>(() => new Set());
  const freshNews = new Set(news.filter((item) => !seenNews.has(item.id)).map((item) => item.id));
  const markRead = useCallback((id: string) => {
    setSeenNews((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  const story: string | null = null;
  // Kept here so it survives a trip to the games and back.
  const [cart, setCart] = useState<Cart>({});
  const [cartPack, setCartPack] = useState<{ label: string; requestId: string } | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const cartCount = Object.values(cart).reduce((a, b) => a + b, cartPack ? 1 : 0);
  const [chatOpen, setChatOpen] = useState(false);
  const [selectedPack, setSelectedPack] = useState<string | null>(null);
  const [addTimeOpen, setAddTimeOpen] = useState(false);
  const openAddTime = useCallback(() => setAddTimeOpen(true), []);
  // Stable, so the sheet's own timers are not restarted by every clock tick.
  const closeAddTime = useCallback(() => {
    setAddTimeOpen(false);
    setSelectedPack(null);
  }, []);
  const chat = useKioskChat(
    feedApi,
    () => (host.secondsPlayed === null ? null : host.secondsPlayed + driftSeconds(hostAt)),
    true,
    chatOpen,
  );
  const rewards = useRewardsView(rewardsApi, tab === "rewards");
  const awards = useAwardsView(awardsApi, tab === "rewards");

  const tiles = useMemo(() => buildTiles(host.games, media, kiosk?.covers ?? {}), [host.games, media, kiosk?.covers]);
  const gameArt = useMemo(() => makeGameArt(tiles), [tiles]);

  const running = host.runningGame;
  const launch = useCallback(
    (tile: LibraryTile) => {
      if (tile.name === running) {
        send({ type: "returnToGame" });
        return;
      }
      if (!host.openEnded && host.secondsLeft !== null && host.secondsLeft <= driftSeconds(hostAt)) {
        openAddTime();
        return;
      }
      send({ type: "launch", id: tile.id });
    },
    [running, send, host.openEnded, host.secondsLeft, hostAt, openAddTime],
  );

  return (
    <div className="bmg-shell flex h-full flex-col" data-quiet={quiet}>
      <header className="k-session-bar" inert={checkingOut}>
        <button type="button" onClick={() => setTab("home")} aria-label="BookMyGame home" className="bmg-brand">
          <BrandMark />
          <span className="flex flex-col gap-1.5 text-left text-[12px]">
            <span className="k-display leading-none" style={{ fontStretch: "125%" }}>BOOKMY<span className="text-[#d8ff3c]">GAME</span></span>
            <span className="k-label text-[12px] text-[#d8ff3c]">{stationLabel(stationName)}</span>
          </span>
        </button>
        <nav aria-label="Launcher">
          <TopTab active={tab === "home"} onClick={() => setTab("home")} icon={<LayoutGrid size={20} />} label="Home" />
          <TopTab
            active={tab === "library"}
            onClick={() => setTab("library")}
            icon={<Library size={20} />}
            label="Games & Apps"
          />
          <TopTab active={tab === "shop"} onClick={() => setTab("shop")} icon={<ShoppingBag size={20} />} label="Shop">
            {cartCount > 0 && (
              <span
                className="k-cart-count px-1.5 py-1 text-xs font-extrabold leading-none text-[#0b0b0c]"
                style={{ background: LIME }}
              >
                {cartCount}
              </span>
            )}
          </TopTab>
        </nav>

        <div className="bmg-player">
          <button
            type="button"
            onClick={() => setTab("settings")}
            aria-label="Settings"
            title="Screen, sound and mouse"
            className="flex h-[3.05rem] w-[3.05rem] items-center justify-center border transition-colors hover:bg-[#1c1c20]"
            style={{ borderColor: tab === "settings" ? LIME : "#2a2a2e", color: tab === "settings" ? LIME : "#9b9a94" }}
          >
            <SlidersHorizontal size={21} />
          </button>
          <SessionClock host={host} hostAt={hostAt} openAddTime={openAddTime} />
          <button popoverTarget="player-menu" aria-label="Player profile" className="bmg-profile">
            <b>{customer?.initials || stationName.slice(0, 2)}</b>
            <ChevronDown size={16} />
          </button>
          <div
            popover="auto"
            id="player-menu"
            className="bmg-menu"
            onClickCapture={(e) => {
              if ((e.target as Element).closest("button:not([aria-pressed])")) e.currentTarget.hidePopover();
            }}
          >
            <div className="bmg-player-card">
              <b aria-hidden="true">{customer?.initials || stationName.slice(0, 2)}</b>
              <div>
                <span className="bmg-station">{stationLabel(stationName)}</span>
                <strong>{customer?.firstName || "Guest"}</strong>
              </div>
              {customer?.plan && (
                <p>
                  {customer.plan.name}
                  <span>{customer.plan.hoursRemaining === null ? "Unlimited" : customer.plan.hoursRemaining + "h left"}</span>
                </p>
              )}
            </div>
            {customer && (
              <button className="bmg-player-wallet" onClick={() => setTab("shop")}>
                <Wallet size={18} /> Wallet
                <strong>₹{customer.walletBalance.toLocaleString("en-IN")}</strong>
              </button>
            )}
            <button onClick={() => setTab("settings")}>
              <SlidersHorizontal size={18} /> Station settings <ChevronRight size={16} />
            </button>
            <button
              aria-pressed={quiet}
              onClick={() => {
                localStorage.setItem("bmg-quiet", String(!quiet));
                setQuiet(!quiet);
              }}
            >
              <Eclipse size={18} /> Dim artwork
              <span className="bmg-art-switch" aria-hidden="true" />
            </button>
            <button onClick={() => setChatOpen(true)}>
              <MessageSquare size={18} /> Feedback &amp; support <ChevronRight size={16} />
            </button>
            <button className="bmg-signout" onClick={() => {
              // Older agents always open their own confirmation for endSession.
              if (webEndConfirmation) endDialog.current?.showModal();
              else send({ type: "endSession", flag: false });
            }}>
              <Power size={18} /> End session
            </button>
            <p><kbd>Win + D</kbd> Return to BookMyGame during play.</p>
            <p>Manage your account and password on your personal device.</p>
          </div>
        </div>
      </header>

      <dialog className="bmg-end" ref={endDialog} aria-labelledby="end-title" aria-describedby="end-note">
        <div className="bmg-end-banner">
          <span className="bmg-station">BookMyGame</span>
          <span className="bmg-end-emblem" aria-hidden="true"><Power size={34} strokeWidth={2.4} /></span>
        </div>
        <div className="bmg-end-content">
          <h2 className="k-display" id="end-title">End <em>session?</em></h2>
          <div id="end-note">
            <p>Save your progress{running ? <> in <strong>{running}</strong></> : null} before you leave.</p>
            <div className="bmg-end-lock">
              <LockKeyhole size={17} />
              <span><strong>{stationLabel(stationName)}</strong> will lock when you end this session.</span>
            </div>
          </div>
          <div className="bmg-end-actions">
            <button type="button" onClick={() => endDialog.current?.close()}>Keep playing</button>
            <button
              type="button"
              onClick={() => {
                endDialog.current?.close();
                send({ type: "endSessionConfirmed", value: host.sessionGeneration ?? 0 });
              }}
            >
              <Power size={17} /> End session
            </button>
          </div>
        </div>
      </dialog>
      {!checkingOut && !chatOpen && !addTimeOpen && (
        <div className="bmg-help" data-shop={tab === "shop"}>
          {tab === "shop" && (
            <button className="shop-jump" onClick={() => document.getElementById("shop-cart")?.focus()}>
              <ShoppingBag size={16} /> View cart · {cartCount}
            </button>
          )}
          <ChatButton unread={chat.unread} onClick={() => setChatOpen(true)} />
        </div>
      )}
      <main data-page={tab} key={tab} className="flex-1 overflow-y-auto px-[2.5vw] pb-[4vh] pt-[3.5vh]">
        {/* Keyed by tab: each screen slides in when opened. */}
        <div className="k-up">
          {tab === "home" ? (
            <Spotlight
              games={filterTiles(tiles, "games", "")}
              running={running}
              launch={launch}
              library={() => setTab("library")}
              station={stationLabel(stationName)}
              prices={host.prices}
              buy={openAddTime}
            />
          ) : tab === "library" ? (
            <LibraryTab station={stationLabel(stationName)} tiles={tiles} running={running} onLaunch={launch} />
          ) : tab === "shop" ? (
            <ShopTab
              api={shopApi}
              stationLabel={stationLabel(stationName)}
              cart={cart}
              setCart={setCart}
              setCheckingOut={setCheckingOut}
              gameTime={{
                prices: host.prices,
                selected: cartPack,
                select: setCartPack,
                api: timeApi,
                walletBalance: customer?.walletBalance ?? null,
                onBuy: (label) => {
                  setSelectedPack(label);
                  openAddTime();
                },
              }}
            />
          ) : tab === "news" ? (
            <NewsPage
              initialId={story}
              onRead={markRead}
              items={news}
              cafeName={kiosk?.cafeName ?? null}
              newIds={freshNews}
              art={gameArt}
            />
          ) : tab === "rewards" ? (
            <AwardsTab
              api={awardsApi}
              view={awards.view}
              reload={awards.reload}
              rewardsApi={rewardsApi}
              rewardsView={rewards.view}
              reloadRewards={rewards.reload}
            />
          ) : (
            <SettingsTab station={stationLabel(stationName)} settings={settings} change={changeSetting} />
          )}
        </div>
      </main>

      <div className="bmg-taskbar-dock" inert={checkingOut}>
        <SessionTaskbar
          host={host}
          hostAt={hostAt}
          tab={tab}
          setTab={setTab}
          tiles={tiles}
          send={send}
          openAddTime={openAddTime}
        />
      </div>

      {addTimeOpen && (
        <LiveTimeSheet
          selectedPack={selectedPack}
          onBought={() => { if (selectedPack) setCartPack(null); }}
          host={host}
          hostAt={hostAt}
          api={timeApi}
          onClose={closeAddTime}
          onOtherWay={() => send({ type: "addTime" })}
          station={stationLabel(stationName)}
        />
      )}

      {chatOpen && (
        <HelpCenter
          messages={chat.messages}
          onSend={chat.send}
          onClose={() => setChatOpen(false)}
          stationLabel={stationLabel(stationName)}
          onAddTime={openAddTime}
          onOpenShop={() => setTab("shop")}
          onOpenSettings={() => setTab("settings")}
        />
      )}
      <div className="bmg-notice-stack">
        {!host.connected && (
          <Notice label="Station offline" icon={<WifiOff size={23} />} error>
            Check with staff before paying or adding time.
          </Notice>
        )}
        {launchCard}
        {!checkingOut && !chatOpen && chat.unread > 0 && chat.latestStaff && (
          <ReplyToast message={chat.latestStaff} onOpen={() => setChatOpen(true)} />
        )}
      </div>
    </div>
  );
}

/** A tab in the top bar: tall, caps, a lime bar under the one that is open. */
function TopTab({
  active,
  onClick,
  icon,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className="bmg-tab"
    >
      {icon}
      <span>{label}</span>
      {children}
    </button>
  );
}

function LibraryTab({
  station,
  tiles,
  running,
  onLaunch,
}: {
  station: string;
  tiles: LibraryTile[];
  running: string | null;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const [tab, setTab] = useState<Exclude<LibraryTab, "all">>("games");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Typing anywhere goes into the search box: no need to click it first.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        document.querySelector("dialog[open], :popover-open") ||
        (event.target instanceof HTMLElement &&
          event.target.closest("button,input,textarea,select") &&
          event.target !== searchRef.current)
      )
        return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Escape") {
        setQuery("");
        return;
      }
      if (event.key.length === 1 && document.activeElement !== searchRef.current) {
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const listed = filterTiles(tiles, tab, query);
  // Keep the genre selection stable while the player types.
  const genres =
    tab === "apps"
      ? []
      : Array.from(
          new Set(
            tiles
              .filter((t) => !t.isApp)
              .map((t) => genreOf(t.name))
              .filter((g): g is string => !!g),
          ),
        ).sort();
  const activeGenre = genre && genres.includes(genre) ? genre : null;
  const shown = activeGenre ? listed.filter((t) => genreOf(t.name) === activeGenre) : listed;
  const counts = {
    games: tiles.filter((t) => !t.isApp).length,
    apps: tiles.filter((t) => t.isApp).length,
  };

  return (
    <section className="bmg-library">
      <div className="bmg-library-heading">
        <h1>
          <span className="bmg-station">{station} / Station library</span>
          Games <em>&amp;</em> Apps
        </h1>
      </div>
      <div className="bmg-tools">
        <div role="tablist" aria-label="Library">
          {(["games", "apps"] as const).map((key) => {
            const on = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                tabIndex={on ? 0 : -1}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    const other =
                      event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[aria-selected="false"]');
                    other?.focus();
                    other?.click();
                  }
                }}
                aria-selected={on}
                onClick={() => {
                  setTab(key);
                  setGenre(null);
                  setQuery("");
                }}
                aria-controls="station-catalogue"
              >
                {key === "games" ? <Gamepad2 size={18} /> : <AppWindow size={17} />}
                {key} <b>{counts[key]}</b>
              </button>
            );
          })}
        </div>
        <div className="bmg-search">
          <span className="sr-only">Search games and apps</span>
          <Search
            size={21}
            className="pointer-events-none absolute left-[1.05rem] top-1/2 -translate-y-1/2 text-[#9b9a94]"
          />
          <input
            aria-label="Search library"
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tab === "games" ? "Search games…" : "Search apps…"}
            className="h-[3.55rem] w-full border border-[#2a2a2e] bg-[#111113] pl-[3.3rem] pr-12 text-[1.05rem] font-semibold outline-none placeholder:text-[#8a8984] focus:border-[#d8ff3c]"
            spellCheck={false}
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1"
            >
              <X size={18} className="text-[#9b9a94]" />
            </button>
          )}
        </div>
        {genres.length >= 2 && (
          <div className="bmg-genre">
            <select aria-label="Genre" value={activeGenre ?? ""} onChange={(e) => setGenre(e.target.value || null)}>
              <option value="">All genres</option>
              {genres.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="bmg-results" role="status">
        {query || activeGenre ? "Matching titles" : tab === "apps" ? "Station apps" : "Most played first"}
        <span>
          {shown.length} {shown.length === 1 ? "title" : "titles"}
        </span>
      </div>
      <div id="station-catalogue" role="tabpanel" aria-label={tab}>
        {shown.length > 0 ? (
          <TileGrid tiles={shown} running={running} onLaunch={onLaunch} />
        ) : (
          <div className="flex min-h-[22rem] flex-col items-center justify-center gap-4 border border-dashed border-[#2f2f34] p-10 text-center">
            <span className="k-display text-[2.3rem] uppercase leading-none" style={{ fontStretch: "115%" }}>
              {query ? `Nothing for “${query}”` : "Nothing here yet"}
            </span>
            <span className="text-[1.05rem] text-[#b5b3ac]">
              {query
                ? "Check the spelling, or ask the counter to install it."
                : "The café has not set up any titles here yet."}
            </span>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setGenre(null);
                }}
                className="k-label mt-2 h-[3.05rem] px-[1.3rem] text-[0.82rem] text-[#0b0b0c]"
                style={{ background: LIME }}
              >
                Clear search
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** Stable colour for titles without publisher artwork. */
function hueFor(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}

function TileGrid({
  tiles,
  running,
  onLaunch,
}: {
  tiles: LibraryTile[];
  running: string | null;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const pictures = usePictures();
  return (
    <div className="bmg-grid" data-apps={tiles[0]?.isApp}>
      {tiles.map((tile) => (
        <LibraryCard
          key={tile.id}
          tile={tile}
          running={tile.name === running}
          cover={pictures.coverOf(tile)}
          icon={pictures.usable(tile.icon)}
          failed={pictures.failed}
          onLaunch={onLaunch}
        />
      ))}
    </div>
  );
}

function LibraryCard({
  tile,
  running,
  cover,
  icon,
  failed,
  onLaunch,
}: {
  tile: LibraryTile;
  running: boolean;
  cover: string | null;
  icon: string | null;
  failed: (url: string) => () => void;
  onLaunch: (tile: LibraryTile) => void;
}) {
  if (tile.isApp) {
    return <AppShortcut tile={tile} running={running} onLaunch={onLaunch} />;
  }
  const hue =
    ({ valorant: 352, fortnite: 268, minecraft: 145 } as Record<string, number>)[tile.name.toLowerCase()] ??
    hueFor(tile.name);
  const monogram = tile.name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2);
  return (
    <button
      type="button"
      className="bmg-card"
      data-playing={running}
      onClick={() => onLaunch(tile)}
      aria-label={`${running ? "Back to" : "Launch"} ${tile.name}`}
    >
      <span className="bmg-sleeve" aria-hidden="true" style={{ "--cover-hue": hue } as React.CSSProperties}>
        <span data-pair={monogram.length > 1} className="bmg-monogram k-display">
          {monogram}
        </span>
        {cover ? (
          <img loading="lazy" src={cover} alt="" onError={failed(cover)} />
        ) : (
          icon && <img className="bmg-app-icon" loading="lazy" src={icon} alt="" onError={failed(icon)} />
        )}
        {running && <span className="bmg-playing">Now playing</span>}
        <span className="bmg-launch-hint">{running ? "Return to game" : "Launch game"}</span>
      </span>
      <span className="bmg-caption">
        {cover && (icon || tile.icon) && (
          <img className="size-7 shrink-0 rounded-md object-cover" loading="lazy"
            src={icon ?? cover} alt="" onError={failed(icon ?? cover)} />
        )}
        <span className="min-w-0 flex-1">
          <strong>{tile.name}</strong>
          <small>{genreOf(tile.name) ?? "Game"}</small>
        </span>
        <span className="bmg-play-mark">
          {running ? <RotateCcw size={15} /> : <Play size={14} fill="currentColor" />}
        </span>
      </span>
    </button>
  );
}

// Brand artwork is local so a station never needs a third-party icon service.
const appMarks: Record<string, string> = {
  discord: "discord",
  spotify: "spotify",
  steam: "steam",
  "epic games launcher": "epicgames",
  "riot client": "riotgames",
};

function AppShortcut({
  tile,
  running,
  onLaunch,
}: {
  tile: LibraryTile;
  running: boolean;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const [broken, setBroken] = useState<string[]>([]);
  const mark = appMarks[tile.name.trim().toLowerCase()];
  const native = tile.icon && !broken.includes(tile.icon) ? tile.icon : null;
  const fallback = mark ? `/icons/station/${mark}.svg` : null;
  const image = native || (fallback && !broken.includes(fallback) ? fallback : null);
  return (
    <button
      type="button"
      className="bmg-shortcut"
      data-playing={running}
      aria-label={`${running ? "Back to" : "Open"} ${tile.name}`}
      onClick={() => onLaunch(tile)}
    >
      <span className="bmg-shortcut-icon" aria-hidden="true" data-mark={native ? "native" : mark}>
        {image ? (
          <img loading="lazy" src={image} alt="" onError={() => setBroken((prev) => [...prev, image])} />
        ) : (
          <AppGlyph name={tile.name} />
        )}
        <span className="bmg-shortcut-arrow">{running ? <RotateCcw size={15} /> : <ArrowUpRight size={17} />}</span>
      </span>
      <span>{tile.name}</span>
    </button>
  );
}

function AppGlyph({ name }: { name: string }) {
  const props = { size: 54, strokeWidth: 1.5 };
  const n = name.toLowerCase();
  if (/(browse|chrome|edge|firefox|internet|web)/.test(n)) return <Globe {...props} />;
  if (/(discord|chat|whatsapp|telegram)/.test(n)) return <MessageSquare {...props} />;
  if (/(spotify|music|audio)/.test(n)) return <Music {...props} />;
  if (/(youtube|netflix|video|vlc|prime)/.test(n)) return <Tv {...props} />;
  if (/(steam|epic|launcher|battle\.net|riot|ubisoft|ea app)/.test(n)) return <Gamepad2 {...props} />;
  return <AppWindow {...props} />;
}

/**
 * Pictures that failed to load, remembered so a component can draw its
 * stand-in instead. Hiding a broken picture is not enough: whatever was laid
 * out around it (a caption over a cover, a badge over a thumbnail, an empty
 * box where a hero should be) still assumes it is there.
 */
function usePictures() {
  const [broken, setBroken] = useArtworkFailures();
  const usable = useCallback(
    (url: string | null | undefined): string | null => (url && !broken.includes(url) ? url : null),
    [broken],
  );
  const failed = useCallback(
    (url: string) => () => setBroken((previous) => (previous.includes(url) ? previous : [...previous, url])),
    [setBroken],
  );
  /** The first of a tile's covers that has not failed, best first. */
  const coverOf = useCallback(
    (tile: Pick<LibraryTile, "cover" | "covers"> | null | undefined): string | null =>
      tile ? ((tile.covers ?? (tile.cover ? [tile.cover] : [])).map(usable).find(Boolean) ?? null) : null,
    [usable],
  );
  return { usable, failed, coverOf };
}

/** A picture that fails to load hides, leaving the poster under it, not a broken-image mark. */
function hideBrokenImage(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.style.visibility = "hidden";
}
