"use client";

import "./kiosk.css";

import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AppWindow,
  Clock,
  Globe,
  MessageSquare,
  Music,
  Tv,
  Flame,
  Gamepad2,
  Gift,
  Megaphone,
  SlidersHorizontal,
  Trophy,
  LayoutGrid,
  Library,
  Play,
  Plus,
  Power,
  RotateCcw,
  Search,
  ShoppingBag,
  Square,
  Wifi,
  WifiOff,
  X,
  ArrowRight,
} from "lucide-react";
import {
  formatClock,
  formatTimeLeft,
  getHostBridge,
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
  popularTiles,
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
  const locked = mode !== "session" && mode !== "playing";
  return {
    type: "state",
    locked,
    connected: true,
    secondsLeft: locked ? null : 5025,
    secondsPlayed: locked ? null : 2175,
    openEnded: false,
    scanUrl: locked ? "https://www.bookmygame.co.in/play/demo-code" : null,
    canPayHere: true,
    games: DEMO_GAMES,
    prices: [
      { label: "1 hour", price: "₹60" },
      { label: "2 hours", price: "₹110" },
      { label: "5 hours", price: "₹250" },
    ],
    runningGame: mode === "playing" ? "Counter-Strike 2" : null,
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

/** Buying time without a server: a ₹340 wallet, spent down by each purchase. */
function makeDemoTimeApi(wallet: { balance: number }, extend: (seconds: number) => void): TimeApi {
  const packs = [
    { minutes: 30, label: "30 minutes", price: 35 },
    { minutes: 60, label: "1 hour", price: 60 },
    { minutes: 120, label: "2 hours", price: 110 },
    { minutes: 180, label: "3 hours", price: 160 },
  ];
  const done = new Set<string>();
  return async (action, body = {}) => {
    if (action === "options") return { packs, walletBalance: wallet.balance };
    const pack = packs.find((p) => p.minutes === body.minutes);
    if (!pack) throw new Error("Choose how much time to add.");
    const key = String(body.requestId);
    if (!done.has(key)) {
      if (wallet.balance < pack.price) throw new Error(`Not enough in your wallet for ${pack.label} (₹${pack.price}).`);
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
  const [media, setMedia] = useState<KioskMedia | null>(null);
  const [settings, setSettings] = useState<KioskSettings | null>(null);
  const [kiosk, setKiosk] = useState<KioskState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** When the agent's last state arrived, so the clocks can run on from it. */
  const [hostAt, setHostAt] = useState(() => Date.now());

  const generation = useRef(0);
  const stateRequest = useRef(0);
  const walletVersion = useRef(0);
  const previousSession = useRef<string | null>(null);
  const [launchNotice, setLaunchNotice] = useState<{ error: boolean; text: string } | null>(null);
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
        setLaunchNotice({ error: true, text: message.message });
        return;
      }
      const nextSession = message.type === "state" ? `${message.locked}:${message.sessionGeneration}` : null;
      if (message.type === "hello" || (nextSession && previousSession.current !== nextSession)) {
        setLaunchNotice(null);
        // Invalidate pending requests before React renders the next occupant.
        generation.current++;
        setSession(generation.current);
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
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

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
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName }),
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as KioskState;
      if (generation.current !== session || request !== stateRequest.current) return;
      if (locked) {
        data.customer = null;
        data.bookingId = null;
      }
      setKiosk((prev) => {
        if (prev?.customer && data.customer && prev.bookingId === data.bookingId && version !== walletVersion.current) {
          return { ...data, customer: { ...data.customer, walletBalance: prev.customer.walletBalance } };
        }
        return data;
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
        throw new Error(data.error || "Check your order and balance before retrying.");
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

  const shopApi = useCallback<ShopApi>(
    (action, body = {}) => walletRequest("shop", action, body, () => demoShop(action, body)),
    [walletRequest, demoShop]
  );
  const timeApi = useCallback<TimeApi>(
    (action, body = {}) => walletRequest("time", action, body, () => demoTime(action, body)),
    [walletRequest, demoTime]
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

  const send = useCallback(
    (message: PageMessage) => {
      if (message.type === "launch") {
        const game = host?.games.find((entry) => entry.id === message.id);
        setLaunchNotice(game && game.category !== "app" ? { error: false, text: game.name } : null);
      }
      if (!sendToHost(message) && demo) {
        // In demo mode there is no agent; say what would have happened.
        console.info("[kiosk demo] would send", message);
      }
    },
    [demo, host?.games]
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

  // Clocks run on between the agent's updates, from when the last one came.
  const drift = Math.max(0, Math.floor((now - hostAt) / 1000));
  const secondsLeft = host.secondsLeft === null ? null : Math.max(0, host.secondsLeft - drift);
  const secondsPlayed = host.secondsPlayed === null ? null : host.secondsPlayed + drift;
  const stationName = kiosk?.stationName ?? hello?.stationName ?? DEMO_KIOSK.stationName;

  return (
    <Shell>
      {host.locked ? (
        <LockedView
          host={host}
          cafeName={kiosk?.cafeName ?? null}
          stationName={stationName}
          now={now}
          news={news}
          send={send}
          tiles={buildTiles(host.games, media, kiosk?.covers ?? {})}
        />
      ) : (
        <SessionView
          key={`${session}:${bookingId}`}
          now={now}
          host={host}
          kiosk={kiosk}
          stationName={stationName}
          secondsLeft={secondsLeft}
          secondsPlayed={secondsPlayed}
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
      {!host.locked && launchNotice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[6vh] z-30 flex justify-center">
          <div role={launchNotice.error ? "alert" : "status"}
            className="flex max-w-[85vw] items-center gap-3 border bg-[#111113]/95 px-6 py-4 font-semibold shadow-2xl"
            style={{ borderColor: launchNotice.error ? ORANGE : LIME }}>
            {!launchNotice.error && <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#d8ff3c] border-t-transparent" />}
            {launchNotice.error ? launchNotice.text : `Starting ${launchNotice.text}…`}
          </div>
        </div>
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

function LockedView({
  host,
  cafeName,
  stationName,
  now,
  news,
  send,
  tiles,
}: {
  host: KioskHostState;
  cafeName: string | null;
  stationName: string;
  now: number;
  news: KioskNewsItem[];
  send: (message: PageMessage) => void;
  tiles: LibraryTile[];
}) {
  const wall = filterTiles(tiles, "games", "").slice(0, 12);
  const time = new Date(now).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });

  const date = new Date(now).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const label = stationLabel(stationName);
  // "PC 07" in two colours: the word, then the number in lime.
  const split = label.match(/^(.*?)(\d+)$/);
  const packs = timePacks(host.prices).slice(0, 3);
  const post = news.find((item) => item.kind === "post") ?? null;
  const today = todayInIndiaIso();
  const cup =
    news
      .filter((item) => item.kind === "tournament" && (!item.date || item.date >= today))
      .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"))[0] ?? null;
  const art = makeGameArt(tiles);

  return (
    <div className="k-lock relative flex h-full flex-col">
      {wall.length >= 4 && (
        // The PC's games behind everything on the right, tilted and dimmed: what you get once you pay.
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          <div className="absolute -top-[28%] left-[42%] grid w-[90vw] -rotate-[10deg] grid-cols-6 gap-4 opacity-60">
            {[...wall, ...wall, ...wall].slice(0, 24).map((t, i) => (
              <div key={`${t.id}-${i}`} className="relative aspect-[2/3] overflow-hidden">
                <Poster tile={t} />
                {t.cover && <img src={t.cover} alt="" onError={hideBrokenImage} className="absolute inset-0 h-full w-full object-cover" />}
              </div>
            ))}
          </div>
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(90deg, #0b0b0c 0%, #0b0b0c 46%, rgba(11,11,12,0.80) 64%, rgba(11,11,12,0.88) 100%)" }}
          />
        </div>
      )}

      <header className="relative flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center" style={{ background: LIME }}>
            <Play size={20} fill="#0b0b0c" color="#0b0b0c" />
          </span>
          <div className="flex flex-col gap-1.5">
            <span className="k-display text-[1.3rem] leading-none" style={{ fontStretch: "125%" }}>
              BOOKMYGAME
            </span>
            {cafeName && <span className="k-label text-[#9b9a94]">{cafeName}</span>}
          </div>
        </div>
        <div className="flex items-center gap-8">
          <div className="flex flex-col items-end gap-1.5">
            <span className="k-display text-[1.9rem] font-extrabold leading-none tabular-nums">{time.toUpperCase()}</span>
            <span className="k-label flex items-center gap-2 text-[#9b9a94]">
              {host.connected ? <Wifi size={13} color={LIME} /> : <WifiOff size={13} color={ORANGE} />}
              {date} · IST
            </span>
          </div>
          <div className="flex gap-2">
            <SmallButton onClick={() => send({ type: "restart" })} icon={<RotateCcw size={16} />}>
              Restart
            </SmallButton>
            <SmallButton onClick={() => send({ type: "shutDown" })} icon={<Power size={16} />}>
              Shut down
            </SmallButton>
          </div>
        </div>
      </header>

      <main className="relative flex items-center justify-between gap-[3.3vw]">
        <section className="k-welcome flex min-w-0 max-w-[49vw] flex-col gap-[3.3vh]">
          <p className="k-label flex items-center gap-3 text-[0.9rem]" style={{ color: host.connected ? LIME : ORANGE }}>
            <span className="inline-block h-3 w-3 bg-current" />
            {host.connected ? "This PC is free · Ready to play" : "Offline · Please ask at the counter"}
          </p>
          <h1 className="k-station k-display tracking-[-0.045em]" style={{ fontSize: `min(14vw, 23vh, ${60 / Math.max(4, label.length)}vw)`, fontStretch: "100%" }}>
            {split ? (
              <>
                {split[1].trim()}
                <span className="ml-[0.08em]" style={{ color: LIME }}>{split[2]}</span>
              </>
            ) : (
              label
            )}
          </h1>
          <ol className="k-steps grid grid-cols-3 gap-3">
            {[
              { n: "01", title: "SCAN", text: "Scan with your phone camera." },
              { n: "02", title: "PAY", text: "UPI or your BookMyGame wallet." },
              { n: "03", title: "PLAY", text: "Wait for payment confirmation." },
            ].map((step) => (
              <li key={step.n} className="k-step flex flex-col gap-2.5 border border-[#232327] bg-[#111113]/90 px-[1.3rem] pb-6 pt-[1.3rem]">
                <span className="k-label text-[0.85rem]" style={{ color: LIME }}>{step.n}</span>
                <span className="k-display text-[2rem] leading-none" style={{ fontStretch: "112%" }}>{step.title}</span>
                <span className="text-base leading-snug text-[#b5b3ac]">{step.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-label="Start a session" className="k-checkout flex shrink-0 flex-col border border-[#26262a] bg-[#111113] shadow-[0_30px_80px_rgba(0,0,0,0.6)]">
          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col gap-2">
              <span className="k-label text-[#9b9a94]">Scan · Pay · Play</span>
              <h2 className="k-display text-[1.75rem] leading-none" style={{ fontStretch: "110%" }}>START ON {label}</h2>
            </div>
            <span className="shrink-0 text-sm font-semibold text-[#b5b3ac]">UPI · Wallet</span>
          </div>
          <div className="flex items-center gap-6">
            <div className="shrink-0 bg-[#f2f0ea] p-2">
              {host.connected && host.scanUrl ? (
                <QRCodeSVG value={host.scanUrl} size={200} level="M" bgColor="#f2f0ea" className="h-[min(200px,19vh)] w-[min(200px,19vh)]" />
              ) : (
                <div className="flex h-[min(200px,19vh)] w-[min(200px,19vh)] items-center justify-center px-5 text-center text-sm text-black/60">
                  {host.connected ? "Getting a code…" : "No internet right now. Please pay at the counter."}
                </div>
              )}
            </div>
            <p className="text-[1.05rem] leading-relaxed text-[#d6d4cc]">
              {host.connected && host.scanUrl ? "Scan with your camera. Choose your time, then pay by UPI or wallet." : "Ask staff for help starting your session."}
            </p>
          </div>
          {packs.length > 0 && (
            <div className="flex flex-col gap-2">
              {packs.map((pack) => (
                <div
                  key={pack.label}
                  className="k-pack flex h-[3.5rem] items-center"
                  style={{
                    background: pack.bestValue ? "rgba(216,255,60,0.07)" : "#161618",
                    border: pack.bestValue ? `2px solid ${LIME}` : "1px solid #232327",
                  }}
                >
                  <span className="k-display min-w-[3.5rem] text-[1.3rem]" style={{ fontStretch: "110%" }}>
                    {pack.amount ? `${pack.amount} ${pack.unit?.startsWith("H") ? "H" : (pack.unit ?? "")}` : pack.label.toUpperCase()}
                  </span>
                  <span className="flex-1 text-[0.9rem] font-semibold text-[#9b9a94]">{pack.perHour ? `₹${pack.perHour} / hour` : ""}</span>
                  {pack.bestValue && (
                    <span className="k-label px-2.5 py-1.5 text-[0.7rem] text-[#0b0b0c]" style={{ background: LIME }}>
                      Best value
                    </span>
                  )}
                  <span className="k-display min-w-[4.5rem] text-right text-[1.5rem]">{pack.price}</span>
                </div>
              ))}
            </div>
          )}
          {host.canPayHere && (
            <button
              type="button"
              onClick={() => send({ type: "payNow" })}
              className="k-display flex h-[4rem] items-center justify-between px-6 text-[1.3rem] tracking-[0.04em] text-[#0b0b0c] transition-[transform,filter] hover:brightness-105 active:scale-[0.98]"
              style={{ background: LIME, fontStretch: "112%" }}
            >
              PAY ON THIS PC
              <ArrowRight size={26} strokeWidth={2.6} />
            </button>
          )}
        </section>
      </main>

      {(post || cup) && (
        <footer className="relative flex h-[8.2rem] gap-4">
          {post && (
            <article className="flex min-w-0 flex-1 border border-[#232327] bg-[#111113]/90">
              <LockPostPicture item={post} art={art} />
              <div className="flex min-w-0 flex-col justify-center gap-2.5 px-7 py-5">
                <span className="k-label text-[#9b9a94]">Café news</span>
                <span className="k-display truncate text-[1.5rem] font-extrabold leading-tight">{post.title}</span>
                {post.body && <span className="truncate text-base text-[#b5b3ac]">{post.body}</span>}
              </div>
            </article>
          )}
          {cup && (
            <article className="flex w-[40vw] shrink-0 items-center gap-7 px-7 text-[#0b0b0c]" style={{ background: ORANGE }}>
              <LockDateTile date={cup.date ?? null} />
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                <span className="k-label">Next tournament{cup.time ? ` · ${cup.time}` : ""}</span>
                <span className="k-display truncate text-[1.75rem] uppercase leading-none" style={{ fontStretch: "110%" }}>{cup.title}</span>
                <span className="flex gap-6 truncate text-base font-bold">
                  {cup.prize && <span>Prize {cup.prize}</span>}
                  {cup.game && <span>{cup.game}</span>}
                </span>
              </div>
            </article>
          )}
        </footer>
      )}
    </div>
  );
}

/** A post's picture on the lock screen, or a lime stripe when it has none. */
function LockPostPicture({ item, art }: { item: KioskNewsItem; art: ReturnType<typeof makeGameArt> }) {
  const found = item.imageUrl ? null : (art(item.game ?? "") ?? art(`${item.title} ${item.body ?? ""}`));
  const pictures = usePictures();
  const picture = pictures.usable(item.imageUrl) ?? pictures.usable(found?.hero) ?? pictures.usable(found?.cover);
  return (
    <div aria-hidden className="relative w-[8.2rem] shrink-0 overflow-hidden bg-[#1a1a1d]">
      {picture ? (
        <img src={picture} alt="" onError={pictures.failed(picture)} className="h-full w-full object-cover" />
      ) : (
        <>
          <div className="absolute -left-8 top-8 h-14 w-52 -rotate-[24deg]" style={{ background: LIME }} />
          <Megaphone size={34} className="absolute bottom-4 left-4" color="#f2f0ea" />
        </>
      )}
    </div>
  );
}

/** SAT / 19 / DEC in a black square on the orange card. */
function LockDateTile({ date }: { date: string | null }) {
  const d = date ? new Date(`${date}T12:00:00+05:30`) : null;
  return (
    <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 bg-[#0b0b0c]" style={{ color: ORANGE }}>
      {d ? (
        <>
          <span className="k-label">{d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })}</span>
          <span className="k-display text-[2.6rem] leading-[0.9]">{d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
          <span className="k-label">{d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
        </>
      ) : (
        <Trophy size={36} />
      )}
    </div>
  );
}

function SmallButton({
  onClick,
  icon,
  children,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="k-label flex h-[3.05rem] items-center gap-2.5 border border-[#2a2a2e] px-5 text-[0.82rem] text-[#f2f0ea] transition-colors hover:bg-[#1c1c20]"
    >
      {icon}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// In a session: who is playing, how long is left, and the games.
// ---------------------------------------------------------------------------

type SessionTab = "home" | "library" | "shop" | "news" | "rewards" | "settings";

function SessionView({
  now,
  host,
  kiosk,
  stationName,
  secondsLeft,
  secondsPlayed,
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
  now: number;
  host: KioskHostState;
  kiosk: KioskState | null;
  stationName: string;
  secondsLeft: number | null;
  secondsPlayed: number | null;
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
  const lowTime = !host.openEnded && secondsLeft !== null && secondsLeft <= 5 * 60;
  const [tab, setTab] = useState<SessionTab>("home");
  // News seen in this session: the count on the tab is what came in since.
  const [seenNews, setSeenNews] = useState<ReadonlySet<string>>(() => new Set());
  // What was new when the page was opened, so it stays marked while it is read.
  const [freshNews, setFreshNews] = useState<ReadonlySet<string>>(() => new Set());
  const unreadNews = news.filter((item) => !seenNews.has(item.id)).length;
  const openNews = () => {
    setTab("news");
    setFreshNews(new Set(news.filter((item) => !seenNews.has(item.id)).map((item) => item.id)));
    setSeenNews(new Set(news.map((item) => item.id)));
  };
  // Kept here so it survives a trip to the games and back.
  const [cart, setCart] = useState<Cart>({});
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const [chatOpen, setChatOpen] = useState(false);
  const [addTimeOpen, setAddTimeOpen] = useState(false);
  const openAddTime = useCallback(() => setAddTimeOpen(true), []);
  // Stable, so the sheet's own timers are not restarted by every clock tick.
  const closeAddTime = useCallback(() => setAddTimeOpen(false), []);
  const chat = useKioskChat(feedApi, secondsPlayed, true, chatOpen);
  const rewards = useRewardsView(rewardsApi, tab === "rewards");
  const points = rewards.view?.enabled && rewards.view.identified ? rewards.view.available : null;
  const awards = useAwardsView(awardsApi, tab === "rewards");

  const tiles = useMemo(
    () => buildTiles(host.games, media, kiosk?.covers ?? {}),
    [host.games, media, kiosk?.covers]
  );
  const gameArt = useMemo(() => makeGameArt(tiles), [tiles]);

  const running = host.runningGame;
  const launch = useCallback(
    (tile: LibraryTile) => {
      if (tile.name === running) {
        send({ type: "returnToGame" });
        return;
      }
      send({ type: "launch", id: tile.id });
    },
    [running, send]
  );

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      {/* Fits on one line from 1024px wide (small café monitors are 1366x768):
          nothing wraps, and less important bits drop out as it narrows. */}
      <header className="k-session-bar relative z-10 flex h-[5.2rem] shrink-0 items-center gap-[1.7vw] whitespace-nowrap border-b border-[#1f1f23] bg-[#0b0b0c] px-[1.7vw]">
        <button type="button" onClick={() => setTab("home")} aria-label="Home" className="flex shrink-0 items-center gap-3.5">
          <span className="flex h-10 w-10 items-center justify-center" style={{ background: LIME }}>
            <Play size={17} fill="#0b0b0c" color="#0b0b0c" />
          </span>
          <span className="hidden flex-col gap-1.5 text-left 2xl:flex">
            <span className="k-display text-base leading-none" style={{ fontStretch: "125%" }}>BOOKMYGAME</span>
            <span className="k-label text-[0.7rem]" style={{ color: LIME }}>{stationLabel(stationName)}</span>
          </span>
        </button>

        <nav className="flex h-full min-w-0 items-stretch">
          <TopTab active={tab === "home"} onClick={() => setTab("home")} icon={<LayoutGrid size={20} />} label="Home" />
          <TopTab active={tab === "library"} onClick={() => setTab("library")} icon={<Library size={20} />} label="Games" />
          <TopTab active={tab === "shop"} onClick={() => setTab("shop")} icon={<ShoppingBag size={20} />} label="Shop">
            {cartCount > 0 && <span className="k-cart-count px-1.5 py-1 text-xs font-extrabold leading-none text-[#0b0b0c]" style={{ background: LIME }}>{cartCount}</span>}
          </TopTab>
          {news.length > 0 && (
            <TopTab active={tab === "news"} onClick={openNews} icon={<Megaphone size={20} />} label="News">
              {unreadNews > 0 && tab !== "news" && (
                <span aria-label={`${unreadNews} unread`} className="px-1.5 py-1 text-xs font-extrabold leading-none text-[#0b0b0c]" style={{ background: ORANGE }}>
                  {unreadNews}
                </span>
              )}
            </TopTab>
          )}
          <TopTab active={tab === "rewards"} onClick={() => setTab("rewards")} icon={<Trophy size={20} />} label="Awards">
            {points !== null && (
              <span className="hidden border px-1.5 py-1 text-xs font-extrabold leading-none tracking-[0.06em] xl:inline" style={{ borderColor: LIME, color: LIME }}>
                {points.toLocaleString("en-IN")}
              </span>
            )}
          </TopTab>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-3">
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
          <ChatButton unread={chat.unread} onClick={() => setChatOpen(true)} />

          {/* One clock: time left. Tapping it is the quickest way to more time. */}
          <button
            type="button"
            onClick={openAddTime}
            aria-label={`Time left ${host.openEnded ? "on your plan" : secondsLeft !== null ? formatTimeLeft(secondsLeft) : "unknown"}. Add time`}
            className="k-mini-clock ml-1 flex h-[3.55rem] items-center gap-3.5 pl-4 pr-[1.05rem] text-[#0b0b0c] transition-[filter] hover:brightness-105"
            style={{ background: lowTime ? ORANGE : LIME }}
          >
            <Clock size={22} strokeWidth={2.4} />
            <span className="flex flex-col items-start gap-1">
              <span className="k-display text-[1.65rem] leading-[0.9] tabular-nums tracking-[-0.01em]">
                {host.openEnded ? "PLAN" : secondsLeft !== null ? formatClock(secondsLeft) : "—"}
              </span>
              <span className="k-label text-[0.65rem]">{lowTime ? "Running out" : secondsPlayed !== null ? `Left · played ${formatClock(secondsPlayed)}` : "Time left"}</span>
            </span>
            <span className="ml-1 flex h-7 w-7 items-center justify-center bg-[#0b0b0c]" style={{ color: lowTime ? ORANGE : LIME }}>
              <Plus size={16} strokeWidth={3} />
            </span>
          </button>

          {customer && (
            <button
              type="button"
              onClick={() => setTab("shop")}
              aria-label={`Wallet balance ₹${customer.walletBalance}`}
              className="hidden h-[3.55rem] flex-col justify-center gap-1.5 border border-[#2a2a2e] px-[1.05rem] text-left transition-colors hover:bg-[#1c1c20] lg:flex"
            >
              <span className="k-label text-[0.65rem]" style={{ color: ORANGE }}>Wallet</span>
              <span className="k-display text-[1.3rem] leading-none">₹{customer.walletBalance.toLocaleString("en-IN")}</span>
            </button>
          )}

          <span className="k-avatar flex items-center gap-3 pl-1">
            <span
              aria-hidden
              className="k-display flex h-12 w-12 items-center justify-center border-2 bg-[#1c1c20] text-[1.05rem]"
              style={{ borderColor: LIME }}
            >
              {customer?.initials || stationName.slice(0, 2).toUpperCase()}
            </span>
            <span className="k-profile hidden flex-col gap-1.5 xl:flex">
              <span className="text-base font-bold leading-none">{customer?.firstName ?? stationLabel(stationName)}</span>
              <span className="k-label text-[0.65rem] text-[#9b9a94]">{stationLabel(stationName)}</span>
            </span>
          </span>
        </div>
      </header>

      {!host.connected && (
        <div role="status" className="flex items-center justify-center gap-3 bg-[#42251b] px-4 py-2 text-base font-semibold text-[#ffcab5]">
          <WifiOff size={17} /> Station offline · Check with staff before paying or adding time.
        </div>
      )}
      <main key={tab} className="flex-1 overflow-y-auto px-[2.5vw] pb-[4vh] pt-[3.5vh]">
        {/* Keyed by tab: each screen slides in when opened. */}
        <div className="k-up">
        {tab === "home" ? (
          <HomeTab
            now={now}
            host={host}
            kiosk={kiosk}
            stationName={stationName}
            secondsLeft={secondsLeft}
            lowTime={lowTime}
            tiles={tiles}
            running={running}
            onLaunch={launch}
            onShowLibrary={() => setTab("library")}
            onShowShop={() => setTab("shop")}
            onShowRewards={() => setTab("rewards")}
            onShowNews={openNews}
            onAddTime={openAddTime}
            points={points}
            news={news}
            send={send}
          />
        ) : tab === "library" ? (
          <LibraryTab tiles={tiles} running={running} onLaunch={launch} />
        ) : tab === "shop" ? (
          <ShopTab
            api={shopApi}
            stationLabel={stationLabel(stationName)}
            cart={cart}
            setCart={setCart}
            gameTime={{
              prices: host.prices,
              walletBalance: customer?.walletBalance ?? null,
              onBuy: openAddTime,
            }}
          />
        ) : tab === "news" ? (
          <NewsPage items={news} cafeName={kiosk?.cafeName ?? null} newIds={freshNews} art={gameArt} />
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
          <SettingsTab settings={settings} change={changeSetting} />
        )}
        </div>

        <p className="mt-10 text-center text-xs text-[#f2f0ea]/30">
          Press Win+D any time to come back to this screen.
        </p>
      </main>

      {addTimeOpen && (
        <AddTimeSheet
          api={timeApi}
          onClose={closeAddTime}
          onOtherWay={() => send({ type: "addTime" })}
          secondsLeft={host.openEnded ? null : secondsLeft}
          now={now}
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
      {!chatOpen && chat.unread > 0 && chat.latestStaff && (
        <ReplyToast message={chat.latestStaff} onOpen={() => setChatOpen(true)} />
      )}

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
      className="relative flex shrink-0 items-center gap-2.5 px-[1.1vw] text-[0.88rem] font-extrabold uppercase tracking-[0.14em] transition-colors hover:text-[#f2f0ea]"
      style={{ color: active ? "#f2f0ea" : "#9b9a94" }}
    >
      {icon}
      <span>{label}</span>
      {children}
      {active && <span className="absolute inset-x-[1.1vw] bottom-0 h-1" style={{ background: LIME }} />}
    </button>
  );
}

function HomeTab({
  now,
  host,
  kiosk,
  stationName,
  secondsLeft,
  lowTime,
  tiles,
  running,
  onLaunch,
  onShowLibrary,
  onShowShop,
  onShowRewards,
  onShowNews,
  onAddTime,
  points,
  news,
  send,
}: {
  host: KioskHostState;
  kiosk: KioskState | null;
  stationName: string;
  secondsLeft: number | null;
  lowTime: boolean;
  tiles: LibraryTile[];
  running: string | null;
  onLaunch: (tile: LibraryTile) => void;
  onShowLibrary: () => void;
  onShowShop: () => void;
  onShowRewards: () => void;
  onShowNews: () => void;
  onAddTime: () => void;
  now: number;
  /** Spendable loyalty points, or null when the café has none or the customer is unknown. */
  points: number | null;
  news: KioskNewsItem[];
  send: (message: PageMessage) => void;
}) {
  const customer = kiosk?.customer ?? null;
  const popular = popularTiles(tiles);
  // Before anything has been played here, the first games on the list.
  const featured = popular.length > 0 ? popular : filterTiles(tiles, "games", "").slice(0, 6);
  const apps = filterTiles(tiles, "apps", "");

  // The big banner: the running game if there is one, else the most played,
  // turning over every few seconds so the screen does not sit still.
  const spotlight = featured.slice(0, 5);
  const [spot, setSpot] = useState(0);
  useEffect(() => {
    if (running || spotlight.length < 2) return;
    const timer = window.setInterval(() => setSpot((i) => (i + 1) % spotlight.length), 8000);
    return () => window.clearInterval(timer);
  }, [running, spotlight.length]);
  const runningTile = running ? tiles.find((t) => t.name === running) ?? null : null;
  const hero = runningTile ?? spotlight[spot % Math.max(1, spotlight.length)] ?? null;

  const games = filterTiles(tiles, "games", "");
  // Popular on this PC: the most played here; then more games, not repeated.
  const topGames = popular.slice(0, 3);
  const more = games.filter((t) => !topGames.some((c) => c.id === t.id)).slice(0, 6);
  const art = makeGameArt(tiles);
  const pictures = usePictures();
  const endsAt =
    !host.openEnded && secondsLeft !== null
      ? new Date(now + secondsLeft * 1000).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase()
      : null;

  return (
    <div className="grid grid-cols-1 gap-[1.7vw] xl:grid-cols-[minmax(0,1fr)_minmax(0,0.43fr)]">
      <div className="flex min-w-0 flex-col gap-8">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)]">
          <section
            aria-label="Your session"
            className="flex min-h-[17.6rem] flex-col border bg-[#111113] p-7"
            style={{ borderColor: lowTime ? ORANGE : "#232327" }}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="k-label min-w-0 truncate text-[#b5b3ac]">
                {customer ? customer.firstName : stationLabel(stationName)} · {host.openEnded ? "Plan" : "Time left"}
              </span>
              <button
                type="button"
                onClick={() => send({ type: "endSession" })}
                title="End my session"
                className="k-label flex min-h-10 shrink-0 items-center gap-2 border border-[#734437] px-3 text-[#ffac90] hover:bg-[#42251b]"
              >
                <Square size={12} />
                End session
              </button>
            </div>
            <span
              className="k-countdown k-display mt-4 leading-[0.86] tracking-[-0.03em] tabular-nums"
              style={{ color: lowTime ? ORANGE : LIME }}
            >
              {host.openEnded ? "PLAN" : secondsLeft !== null ? formatClock(secondsLeft) : "—"}
            </span>
            {endsAt && <span className="mt-3 text-base font-bold text-[#f2f0ea]">Ends at {endsAt} IST</span>}
            <span className="mt-2 text-base font-semibold text-[#b5b3ac]">
              {lowTime
                ? "Running low. Add time so you are not cut off."
                : customer?.plan
                  ? `${customer.plan.name}${customer.plan.hoursRemaining !== null ? ` · ${customer.plan.hoursRemaining}h left on plan` : " · unlimited"}`
                  : stationLabel(stationName)}
            </span>
            <div className="mt-auto flex gap-2.5 pt-6">
              <button
                type="button"
                onClick={onAddTime}
                className="k-label flex h-[3.3rem] flex-1 items-center justify-center gap-2 text-[0.88rem] text-[#0b0b0c] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
                style={{ background: lowTime ? ORANGE : LIME }}
              >
                <Plus size={18} strokeWidth={3} />
                Add time
              </button>
              <button
                type="button"
                onClick={onShowShop}
                className="k-label flex h-[3.3rem] flex-1 items-center justify-center border border-[#3a3a40] text-[0.88rem] transition-colors hover:bg-[#1c1c20]"
              >
                Order food
              </button>
            </div>
          </section>

          <HeroBanner
            tile={hero}
            isRunning={!!runningTile}
            greeting={customer ? `Hi ${customer.firstName}` : stationLabel(stationName)}
            spotlight={runningTile ? [] : spotlight}
            spot={spot % Math.max(1, spotlight.length)}
            onPick={setSpot}
            onPlay={() => (runningTile ? send({ type: "returnToGame" }) : hero && onLaunch(hero))}
            onShowLibrary={onShowLibrary}
          />
        </div>

        {topGames.length > 0 && (
          <section aria-label="Popular on this PC" className="flex flex-col gap-3.5">
            <SectionHead title="Popular on this PC" action="All games" onAction={onShowLibrary} />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {topGames.map((tile) => {
                const isRunning = tile.name === running;
                return (
                  <div key={tile.id} className="border border-[#232327] bg-[#111113]">
                    <button type="button" onClick={() => onLaunch(tile)} aria-label={tile.name} className="relative block h-[9.4rem] w-full overflow-hidden">
                      {(() => {
                        const picture = pictures.usable(tile.hero) ?? pictures.coverOf(tile);
                        return picture ? (
                          <img src={picture} alt="" onError={pictures.failed(picture)} className="h-full w-full object-cover transition-transform duration-500 hover:scale-105" />
                        ) : (
                          <Poster tile={tile} />
                        );
                      })()}
                    </button>
                    <div className="flex h-16 items-center justify-between gap-3 pl-[1.05rem] pr-3">
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <span className="truncate font-bold leading-none">{tile.name}</span>
                        <span className="text-sm font-semibold leading-none text-[#9b9a94]">
                          {isRunning ? "Running now" : `Played ${tile.plays} times here`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLaunch(tile)}
                        aria-label={`${isRunning ? "Back to" : "Play"} ${tile.name}`}
                        className="k-label flex h-11 shrink-0 items-center gap-2 px-[1.05rem] text-[0.82rem] text-[#0b0b0c] transition-[filter] hover:brightness-105"
                        style={{ background: LIME }}
                      >
                        <Play size={14} fill="#0b0b0c" />
                        {isRunning ? "Back" : "Play"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {more.length > 0 && (
          <section aria-label="More games" className="flex flex-col gap-3.5">
            <SectionHead
              title={topGames.length > 0 ? "More on this PC" : "Games on this PC"}
              action={`All ${games.length}`}
              onAction={onShowLibrary}
            />
            <TileGrid tiles={more} running={running} onLaunch={onLaunch} columns="grid-cols-3 md:grid-cols-4 lg:grid-cols-6" />
          </section>
        )}

        {tiles.length === 0 && (
          <p className="border border-dashed border-[#2a2a2e] p-10 text-center text-[#9b9a94]">
            No games are set up for this PC yet. Please ask at the counter.
          </p>
        )}
      </div>

      <aside className="flex min-w-0 flex-col gap-8">
        {news.length > 0 && (
          <section aria-label="Latest news" className="flex flex-col gap-3.5">
            <SectionHead title="Latest news" action="All news" onAction={onShowNews} />
            {news.slice(0, 2).map((item) => {
              const found = item.imageUrl ? null : (art(item.game ?? "") ?? art(`${item.title} ${item.body ?? ""}`));
              const picture =
                pictures.usable(item.imageUrl) ?? pictures.usable(found?.hero) ?? pictures.usable(found?.cover);
              const cup = item.kind === "tournament";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={onShowNews}
                  className="flex items-center gap-4 border border-[#232327] bg-[#111113] p-3 text-left transition-colors hover:border-[#3a3a40]"
                >
                  <span
                    aria-hidden
                    className="relative flex h-[4.25rem] w-[4.25rem] shrink-0 items-end overflow-hidden p-2 text-[0.65rem] font-extrabold tracking-[0.12em] text-[#0b0b0c]"
                    style={{ background: cup ? ORANGE : LIME }}
                  >
                    {picture && <img src={picture} alt="" onError={pictures.failed(picture)} className="absolute inset-0 h-full w-full object-cover" />}
                    <span className={`relative ${picture ? "bg-[#0b0b0c] px-1 py-0.5" : ""}`} style={picture ? { color: cup ? ORANGE : LIME } : undefined}>
                      {cup ? "CUP" : "NEWS"}
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-col gap-2">
                    <span className="line-clamp-2 text-[1.05rem] font-bold leading-tight">{item.title}</span>
                    <span className="truncate text-sm font-semibold text-[#9b9a94]">
                      {cup
                        ? [
                            item.date
                              ? new Date(`${item.date}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
                              : null,
                            item.time,
                            item.prize ? `Prize ${item.prize}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : item.body}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
        )}

        {points !== null && (
          <section aria-label="Awards" className="flex flex-col gap-3.5">
            <SectionHead title="Awards" action="Rewards" onAction={onShowRewards} />
            <button
              type="button"
              onClick={onShowRewards}
              className="flex items-center justify-between gap-4 border border-[#232327] bg-[#111113] p-[1.05rem] text-left transition-colors hover:border-[#3a3a40]"
            >
              <span className="flex flex-col gap-2">
                <span className="k-label text-[#9b9a94]">Your points</span>
                <span className="k-display text-[2rem] leading-none" style={{ color: LIME }}>{points.toLocaleString("en-IN")}</span>
              </span>
              <span className="flex items-center gap-2 text-sm font-bold text-[#b5b3ac]">
                <Gift size={18} color={LIME} />
                Spend on drinks and time
              </span>
            </button>
          </section>
        )}

        {apps.length > 0 && (
          <section aria-label="Apps" className="flex flex-col gap-3.5">
            <SectionHead title="Apps" />
            <AppRow tiles={apps} onLaunch={onLaunch} compact />
          </section>
        )}
      </aside>
    </div>
  );
}

/** A section heading in the display face, with a lime link at the right. */
function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="k-display text-[1.4rem] uppercase leading-none" style={{ fontStretch: "112%" }}>
        {title}
      </h2>
      {action && onAction && (
        <button type="button" onClick={onAction} className="k-label shrink-0 text-[0.78rem] hover:text-[#f2f0ea]" style={{ color: LIME }}>
          {action} →
        </button>
      )}
    </div>
  );
}

/** The wide banner at the top of Home: one game, big, with a Play button. */
function HeroBanner({
  tile,
  isRunning,
  greeting,
  spotlight,
  spot,
  onPick,
  onPlay,
  onShowLibrary,
}: {
  tile: LibraryTile | null;
  isRunning: boolean;
  greeting: string;
  spotlight: LibraryTile[];
  spot: number;
  onPick: (index: number) => void;
  onPlay: () => void;
  onShowLibrary: () => void;
}) {
  const hue = hueFor(tile?.name ?? greeting);
  const genre = tile ? genreOf(tile.name) : null;
  const pictures = usePictures();
  const heroPicture = pictures.usable(tile?.hero);
  const heroCover = pictures.coverOf(tile);
  return (
    <div className="k-feature relative flex min-h-[17.6rem] flex-col justify-end overflow-hidden bg-[#17171a]">
      {/* The backdrop crossfades with the game: keyed so it animates in afresh. */}
      <div
        key={`bg-${tile?.id ?? "none"}`}
        className="k-fade absolute inset-0"
        style={{ background: `radial-gradient(120% 90% at 80% 20%, hsl(${hue} 60% 24%), hsl(${(hue + 50) % 360} 45% 8%) 60%, #0b0b0c)` }}
      >
        {heroPicture ? (
          <img src={heroPicture} alt="" onError={pictures.failed(heroPicture)} className="k-hero-pan absolute inset-0 h-full w-full object-cover opacity-80" />
        ) : heroCover ? (
          <img src={heroCover} alt="" onError={pictures.failed(heroCover)} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl" />
        ) : (
          tile && <TitleArt name={tile.name} hue={hue} />
        )}
      </div>

      {tile && heroCover && (
        <div key={`art-${tile.id}`} className="k-feature-cover k-zoom absolute bottom-6 right-6 top-6 hidden aspect-[2/3] md:block">
          <div className="absolute -inset-3 opacity-60 blur-2xl" style={{ background: `hsl(${hue} 80% 50% / 0.35)` }} />
          <div className="relative h-full w-full overflow-hidden border border-white/15 shadow-[0_30px_80px_rgba(0,0,0,0.7)]">
            <img src={heroCover} alt="" onError={pictures.failed(heroCover)} className="h-full w-full object-cover" />
          </div>
          <span className="absolute -left-1.5 -top-1.5 h-6 w-6 border-l-4 border-t-4" style={{ borderColor: LIME }} />
          <span className="absolute -bottom-1.5 -right-1.5 h-6 w-6 border-b-4 border-r-4" style={{ borderColor: LIME }} />
        </div>
      )}
      <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(11,11,12,0.92) 0%, rgba(11,11,12,0.6) 55%, rgba(11,11,12,0) 100%)" }} />

      <div key={`text-${tile?.id ?? "none"}`} className={`k-feature-copy k-up relative flex flex-1 flex-col p-[2.1rem] ${heroCover ? "md:max-w-[64%]" : "md:max-w-[84%]"}`}>
        <span className="k-label self-start px-2.5 py-1.5 text-[0.7rem] text-[#0b0b0c]" style={{ background: isRunning ? LIME : ORANGE }}>
          {isRunning ? "Now playing" : tile ? "Featured game" : `${greeting} · Welcome`}
        </span>
        <h1
          className={`mt-3.5 text-balance [overflow-wrap:anywhere] uppercase leading-[0.95] ${
            (tile?.name.length ?? 0) > 22 ? "text-[1.9rem]" : (tile?.name.length ?? 0) > 12 ? "text-[2.4rem]" : "text-[3rem]"
          }`}
          style={{ fontStretch: "110%" }}
        >
          {tile ? tile.name : "Ready when you are"}
        </h1>
        {tile && (genre || tile.plays >= 2) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
            {genre && <span className="border border-white/20 bg-black/30 px-2.5 py-1 text-white/75">{genre}</span>}
            {tile.plays >= 2 && (
              <span className="flex items-center gap-1.5 border border-white/10 bg-black/30 px-2.5 py-1 text-white/60">
                <Flame size={12} color={ORANGE} />
                Played {tile.plays} times on this PC
              </span>
            )}
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-5">
          {tile && (
            <button
              type="button"
              onClick={onPlay}
              className="k-label flex h-[3.05rem] items-center gap-2.5 px-[1.3rem] text-[0.82rem] text-[#0b0b0c] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
              style={{ background: "#f2f0ea" }}
            >
              <Play size={15} fill="#0b0b0c" />
              {isRunning ? "Back to game" : "Play now"}
            </button>
          )}
          <button
            type="button"
            onClick={onShowLibrary}
            className="k-label flex h-[3.05rem] items-center border border-white/25 bg-black/30 px-[1.3rem] text-[0.82rem] transition-colors hover:border-white/60"
          >
            All games
          </button>
        </div>
      </div>

      {spotlight.length > 1 && (
        // Which game is showing, as bars; the lit one fills until it turns over.
        <div className="absolute right-6 top-6 z-10 flex gap-1.5 md:right-auto md:left-[2.1rem] md:top-auto md:bottom-3">
          {spotlight.map((t, i) => (
            <button key={t.id} type="button" onClick={() => onPick(i)} aria-label={t.name} className="h-3 w-8 py-1">
              <span className="block h-1 w-full bg-white/20">
                {i === spot && <span key={`p-${spot}-${t.id}`} className="k-progress block h-full" style={{ background: LIME }} />}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The banner for a game the café has no art for: its name set huge in
 * outline, drifting slowly over a faint grid and a glow in its own colour,
 * so it reads as a title card rather than a missing picture.
 */
function TitleArt({ name, hue }: { name: string; hue: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(70% 80% at 75% 40%, #000, transparent)",
          WebkitMaskImage: "radial-gradient(70% 80% at 75% 40%, #000, transparent)",
        }}
      />
      <div className="absolute right-[8%] top-[12%] h-[70%] w-[45%] rounded-full blur-3xl" style={{ background: `hsl(${hue} 85% 55% / 0.28)` }} />
      <div
        className="k-drift absolute left-[30%] top-1/2 whitespace-nowrap font-black uppercase leading-none tracking-tight"
        style={{ fontSize: "clamp(10rem, 20vw, 22rem)", color: "transparent", WebkitTextStroke: `2px hsl(${hue} 90% 70% / 0.22)` }}
      >
        {name} · {name}
      </div>
      <div
        className="absolute bottom-[14%] right-[6%] whitespace-nowrap font-black uppercase leading-none tracking-tight"
        style={{ fontSize: "clamp(5rem, 9vw, 10rem)", color: `hsl(${hue} 90% 65% / 0.10)` }}
      >
        {initialOf(name)}
      </div>
    </div>
  );
}

function LibraryTab({
  tiles,
  running,
  onLaunch,
}: {
  tiles: LibraryTile[];
  running: string | null;
  onLaunch: (tile: LibraryTile) => void;
}) {
  const [tab, setTab] = useState<LibraryTab>("games");
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Typing anywhere goes into the search box: no need to click it first.
  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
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

  const listed = filterTiles(tiles, query ? "all" : tab, query);
  // Genre chips only for genres this PC has, and only when there is a choice.
  const genres = Array.from(new Set(listed.map((t) => genreOf(t.name)).filter((g): g is string => !!g))).sort();
  const activeGenre = genre && genres.includes(genre) ? genre : null;
  const shown = activeGenre ? listed.filter((t) => genreOf(t.name) === activeGenre) : listed;
  const counts = {
    all: tiles.length,
    games: tiles.filter((t) => !t.isApp).length,
    apps: tiles.filter((t) => t.isApp).length,
  };

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <h1 className="text-[clamp(2.2rem,2.7vw,3.25rem)] uppercase leading-none" style={{ fontStretch: "120%" }}>
          {tab === "apps" && !query ? "Apps" : "Games"}
        </h1>
        <div role="tablist" aria-label="Library" className="flex border border-[#2a2a2e]">
          {(["games", "apps", "all"] as const).map((key) => {
            const on = !query && tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setTab(key);
                  setQuery("");
                }}
                className="k-label h-12 px-[1.3rem] text-[0.82rem] transition-colors"
                style={on ? { background: "#f2f0ea", color: "#0b0b0c" } : { color: "#9b9a94" }}
              >
                {key} · {counts[key]}
              </button>
            );
          })}
        </div>
        <label className="relative ml-auto block w-full max-w-[33rem]">
          <span className="sr-only">Search games</span>
          <Search size={21} className="pointer-events-none absolute left-[1.05rem] top-1/2 -translate-y-1/2 text-[#9b9a94]" />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search — try cs2 or gta"
            className="h-[3.55rem] w-full border border-[#2a2a2e] bg-[#111113] pl-[3.3rem] pr-12 text-[1.05rem] font-semibold outline-none placeholder:text-[#8a8984] focus:border-[#d8ff3c]"
            spellCheck={false}
            autoComplete="off"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 p-1">
              <X size={18} className="text-[#9b9a94]" />
            </button>
          )}
        </label>
      </div>

      {genres.length >= 2 && (
        <div role="group" aria-label="Genre" className="flex flex-wrap items-center gap-2">
          {[null, ...genres].map((g) => {
            const on = g === activeGenre;
            return (
              <button
                key={g ?? "all"}
                type="button"
                aria-pressed={on}
                onClick={() => setGenre(g)}
                className="k-label h-12 border px-[1.2rem] text-[0.82rem] transition-colors hover:border-[#55545a]"
                style={on ? { background: LIME, color: "#0b0b0c", borderColor: LIME } : { color: "#d6d4cc", borderColor: "#2f2f34" }}
              >
                {g ?? "All"}
              </button>
            );
          })}
          <span className="k-label ml-auto text-[0.82rem] text-[#9b9a94]">
            {shown.length} {shown.length === 1 ? "title" : "titles"}
          </span>
        </div>
      )}

      {shown.length > 0 ? (
        <TileGrid tiles={shown} running={running} onLaunch={onLaunch} />
      ) : (
        <div className="flex min-h-[22rem] flex-col items-center justify-center gap-4 border border-dashed border-[#2f2f34] p-10 text-center">
          <span className="k-display text-[2.3rem] uppercase leading-none" style={{ fontStretch: "115%" }}>
            {query ? `Nothing for “${query}”` : "Nothing here yet"}
          </span>
          <span className="text-[1.05rem] text-[#b5b3ac]">
            {query ? "Check the spelling, or ask the counter to install it." : "The café has not set up any titles here yet."}
          </span>
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="k-label mt-2 h-[3.05rem] px-[1.3rem] text-[0.82rem] text-[#0b0b0c]"
              style={{ background: LIME }}
            >
              Clear search
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * A designed stand-in for games with no cover art (anything outside Steam,
 * unless the café set a cover): the game's own colour, its icon if the PC
 * sent one, and its name set big like a poster.
 */
function Poster({ tile, large = false }: { tile: LibraryTile; large?: boolean }) {
  const hue = hueFor(tile.name);
  const genre = genreOf(tile.name);
  const length = tile.name.length;
  const wide = length <= 9;
  // Sized to the card: the longest word always fits on one line, never cut mid-word.
  const longest = Math.max(...tile.name.split(/\s+/).map((word) => word.length));
  const most = large ? 3.4 : length <= 5 ? 2.6 : length <= 9 ? 2.1 : length <= 14 ? 1.7 : 1.35;
  const fontSize = `min(${most}rem, calc((100cqw - 1.9rem) / ${(longest * (wide ? 0.86 : 0.72)).toFixed(2)}))`;
  return (
    <div className="absolute inset-0 overflow-hidden text-[#f2f0ea]" style={{ background: `hsl(${hue} 42% 15%)`, containerType: "inline-size" }}>
      {/* A tilted band, an outlined square and fine diagonal lines: a poster, not a gap. */}
      <div aria-hidden className="absolute -left-1/4 -top-[16%] h-[62%] w-[150%] -rotate-[16deg]" style={{ background: `linear-gradient(110deg, hsl(${hue} 65% 22%), hsl(${(hue + 28) % 360} 80% 54%))` }} />
      <div
        aria-hidden
        className="absolute -right-[8%] top-[30%] aspect-square w-[46%] rotate-[18deg]"
        style={{ border: `${large ? 14 : 8}px solid hsl(${(hue + 180) % 360} 80% 60% / 0.55)` }}
      />
      <div aria-hidden className="absolute inset-0" style={{ background: "repeating-linear-gradient(135deg, rgba(255,255,255,0.045) 0 2px, transparent 2px 14px)" }} />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[60%]" style={{ background: "linear-gradient(180deg, rgba(11,11,12,0) 0%, rgba(11,11,12,0.72) 100%)" }} />
      {genre && (
        <span className={`absolute left-3.5 top-3.5 bg-[#f2f0ea]/90 font-extrabold uppercase leading-none tracking-[0.16em] text-[#0b0b0c] ${large ? "px-2.5 py-1.5 text-xs" : "px-[7px] py-[5px] text-[10px]"}`}>
          {genre}
        </span>
      )}
      {tile.icon && <img src={tile.icon} alt="" onError={hideBrokenImage} className={`absolute right-3.5 top-3.5 ${large ? "h-14 w-14" : "h-9 w-9"} object-contain drop-shadow-lg`} />}
      <span
        className="k-display absolute bottom-3.5 left-3.5 right-3.5 text-balance uppercase leading-[0.88] tracking-[-0.01em]"
        style={{ fontStretch: wide ? "118%" : "100%", fontSize }}
      >
        {tile.name}
      </span>
    </div>
  );
}

/** The first letter or digit of a name, for the big mark on a poster. */
function initialOf(name: string): string {
  return /[a-z0-9]/i.exec(name)?.[0]?.toUpperCase() ?? "?";
}

/** A colour of its own for each name, so tiles without art still look different. */
function hueFor(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}

function TileGrid({
  tiles,
  running,
  onLaunch,
  columns = "grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7",
}: {
  tiles: LibraryTile[];
  running: string | null;
  onLaunch: (tile: LibraryTile) => void;
  /** Home's row is fixed at six so it never ends in a gap. */
  columns?: string;
}) {
  const pictures = usePictures();
  return (
    <div className={`grid gap-x-5 gap-y-6 ${columns}`}>
      {tiles.map((tile, index) => {
        const isRunning = tile.name === running;
        const cover = pictures.coverOf(tile);
        return (
          <button
            key={tile.id}
            type="button"
            onClick={() => onLaunch(tile)}
            aria-label={`${isRunning ? "Back to" : "Launch"} ${tile.name}`}
            className="k-up group relative flex aspect-[2/3] flex-col justify-end overflow-hidden bg-[#17171a] text-left outline-offset-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(0,0,0,0.7)]"
            style={{ outline: isRunning ? `2px solid ${LIME}` : undefined, animationDelay: `${Math.min(index, 14) * 35}ms` }}
          >
            {cover ? (
              // Data URLs from the PC, or an https link the café set in its
              // dashboard. A link that has gone dead is dropped and the tile
              // redrawn as a poster, with no caption over the poster's title.
              <>
                <Poster tile={tile} />
                <img
                  src={cover}
                  alt=""
                  onError={pictures.failed(cover)}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </>
            ) : (
              <Poster tile={tile} />
            )}

            {cover && <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/95 via-black/60 to-transparent" />}

            {isRunning && (
              <span className="k-label absolute left-3 top-3 px-2 py-1.5 text-[0.65rem] text-[#0b0b0c]" style={{ background: LIME }}>
                Playing
              </span>
            )}

            {cover && (
              <div className="relative p-3.5 transition-opacity group-hover:opacity-0 group-focus-visible:opacity-0">
                <div className="truncate font-bold">{tile.name}</div>
                {genreOf(tile.name) && <div className="truncate text-sm font-semibold text-[#b5b3ac]">{genreOf(tile.name)}</div>}
              </div>
            )}

            {/* Hover or focus: a lime Launch bar across the foot of the cover. */}
            <span
              className="k-display absolute inset-x-0 bottom-0 flex h-[3.3rem] translate-y-full items-center justify-center gap-2.5 text-[1.15rem] tracking-[0.04em] text-[#0b0b0c] transition-transform duration-150 group-hover:translate-y-0 group-focus-visible:translate-y-0"
              style={{ background: LIME }}
            >
              <Play size={17} fill="#0b0b0c" />
              {isRunning ? "BACK" : "LAUNCH"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function AppRow({ tiles, onLaunch, compact = false }: { tiles: LibraryTile[]; onLaunch: (tile: LibraryTile) => void; compact?: boolean }) {
  if (compact) {
    // In Home's side column: small square tiles, three across.
    return (
      <div className="grid grid-cols-2 gap-2 2xl:grid-cols-3">
        {tiles.map((tile) => {
          const Icon = appIconFor(tile.name);
          const hue = hueFor(tile.name);
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onLaunch(tile)}
              className="flex h-16 items-center gap-3 border border-[#232327] bg-[#111113] px-3.5 text-left text-[0.9rem] font-bold transition-colors hover:border-[#3a3a40]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center" style={{ background: `hsl(${hue} 60% 30%)` }}>
                {tile.icon ? <img src={tile.icon} alt="" onError={hideBrokenImage} className="h-6 w-6 object-contain" /> : <Icon size={17} className="text-white/90" />}
              </span>
              <span className="line-clamp-2 leading-tight">{tile.name}</span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
      {tiles.map((tile, index) => {
        const Icon = appIconFor(tile.name);
        const hue = hueFor(tile.name);
        return (
          <button
            key={tile.id}
            type="button"
            onClick={() => onLaunch(tile)}
            className="k-up group flex items-center gap-4 border border-[#232327] bg-[#111113] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#d8ff3c]/50"
            style={{ animationDelay: `${index * 40}ms` }}
          >
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center transition-transform group-hover:scale-105"
              style={{ background: `linear-gradient(145deg, hsl(${hue} 60% 30%), hsl(${(hue + 40) % 360} 50% 14%))` }}
            >
              {tile.icon ? <img src={tile.icon} alt="" onError={hideBrokenImage} className="h-8 w-8 object-contain" /> : <Icon size={22} className="text-white/90" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-bold leading-tight">{tile.name}</span>
              <span className="block text-xs text-[#9b9a94]">Opens on this PC</span>
            </span>
            <Play size={14} className="shrink-0 text-[#f2f0ea]/25 transition-colors group-hover:text-[#d8ff3c]" />
          </button>
        );
      })}
    </div>
  );
}

/** A plain icon for an app with no icon of its own, picked from its name. */
function appIconFor(name: string): typeof AppWindow {
  const n = name.toLowerCase();
  if (/(browse|chrome|edge|firefox|internet|web)/.test(n)) return Globe;
  if (/(discord|chat|whatsapp|telegram)/.test(n)) return MessageSquare;
  if (/(spotify|music|audio)/.test(n)) return Music;
  if (/(youtube|netflix|video|vlc|prime)/.test(n)) return Tv;
  if (/(steam|epic|launcher|battle\.net|riot|ubisoft|ea app)/.test(n)) return Gamepad2;
  return AppWindow;
}

/**
 * Pictures that failed to load, remembered so a component can draw its
 * stand-in instead. Hiding a broken picture is not enough: whatever was laid
 * out around it (a caption over a cover, a badge over a thumbnail, an empty
 * box where a hero should be) still assumes it is there.
 */
function usePictures() {
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const usable = useCallback(
    (url: string | null | undefined): string | null => (url && !broken.has(url) ? url : null),
    [broken]
  );
  const failed = useCallback(
    (url: string) => () =>
      setBroken((previous) => (previous.has(url) ? previous : new Set(previous).add(url))),
    []
  );
  /** The first of a tile's covers that has not failed, best first. */
  const coverOf = useCallback(
    (tile: Pick<LibraryTile, "cover" | "covers"> | null | undefined): string | null =>
      tile ? ((tile.covers ?? (tile.cover ? [tile.cover] : [])).map(usable).find(Boolean) ?? null) : null,
    [usable]
  );
  return { usable, failed, coverOf };
}

/** A picture that fails to load hides, leaving the poster under it, not a broken-image mark. */
function hideBrokenImage(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.style.visibility = "hidden";
}
