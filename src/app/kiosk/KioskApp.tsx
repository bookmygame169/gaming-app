"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AppWindow,
  Clock,
  Globe,
  MessageSquare,
  Music,
  Tv,
  CreditCard,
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
  Wallet,
  Wifi,
  WifiOff,
  X,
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
  NewsCards,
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
function makeDemoTimeApi(): TimeApi {
  let wallet = 340;
  const packs = [
    { minutes: 30, label: "30 minutes", price: 35 },
    { minutes: 60, label: "1 hour", price: 60 },
    { minutes: 120, label: "2 hours", price: 110 },
    { minutes: 180, label: "3 hours", price: 160 },
  ];
  const done = new Set<string>();
  return async (action, body = {}) => {
    if (action === "options") return { packs, walletBalance: wallet };
    const pack = packs.find((p) => p.minutes === body.minutes);
    if (!pack) throw new Error("Choose how much time to add.");
    const key = String(body.requestId);
    if (!done.has(key)) {
      if (wallet < pack.price) throw new Error(`Not enough in your wallet for ${pack.label} (₹${pack.price}).`);
      wallet -= pack.price;
      done.add(key);
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    return { ok: true, minutes: pack.minutes, label: pack.label, amount: pack.price, walletBalance: wallet };
  };
}

/** The shop without a server: SNACK10 takes 10% off. */
function makeDemoShopApi(): ShopApi {
  const orders: ShopOrder[] = [];
  let wallet = 340;
  const price = (items: unknown) =>
    (items as { id: string; quantity: number }[]).reduce(
      (sum, line) => sum + (DEMO_SHOP_ITEMS.find((i) => i.id === line.id)?.price ?? 0) * line.quantity,
      0
    );
  return async (action, body = {}) => {
    if (action === "menu") return { canOrder: true, items: DEMO_SHOP_ITEMS, orders: orders.map((o) => ({ ...o })), walletBalance: wallet } satisfies ShopMenu;
    if (action === "cancel") {
      const found = orders.find((o) => o.id === body.orderId);
      if (found && found.status === "pending") {
        found.status = "cancelled";
        if (found.paidFromWallet) {
          wallet += found.total;
          found.paidFromWallet = false;
        }
      }
      return { order: found };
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
      if (fromWallet && quote.total > wallet) throw new Error(`Not enough in your wallet for ₹${quote.total}.`);
      if (fromWallet) wallet -= quote.total;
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
      return { order: orders[0] };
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
      if (message.type === "hello") {
        setHello(message);
      } else if (message.type === "media") {
        setMedia(message);
      } else if (message.type === "settings") {
        setSettings(message);
      } else {
        setHostAt(Date.now());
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
    if (!hello) return;
    try {
      const response = await fetch("/api/stations/kiosk-state", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName }),
        cache: "no-store",
      });
      if (!response.ok) return;
      setKiosk((await response.json()) as KioskState);
    } catch {
      // Offline: keep showing what we had. The agent still controls the PC.
    }
  }, [hello]);

  useEffect(() => {
    if (!hello) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on unlock: state is set from the response; the rule cannot see past `await`
    void loadKioskState();
    const timer = window.setInterval(() => void loadKioskState(), 30_000);
    return () => window.clearInterval(timer);
  }, [hello, locked, loadKioskState]);

  // The shop's calls, with this station's token; or the demo's, with none.
  const demoShop = useMemo(() => makeDemoShopApi(), []);
  const shopApi = useCallback<ShopApi>(
    async (action, body = {}) => {
      if (!hello) {
        if (demo) return demoShop(action, body);
        throw new Error("Not connected yet.");
      }
      const response = await fetch("/api/stations/kiosk-shop", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName, action, ...body }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Something went wrong. Please ask at the counter.");
      return data;
    },
    [hello, demo, demoShop]
  );

  const demoTime = useMemo(() => makeDemoTimeApi(), []);
  const timeApi = useCallback<TimeApi>(
    async (action, body = {}) => {
      if (!hello) {
        if (demo) return demoTime(action, body);
        throw new Error("Not connected yet.");
      }
      const response = await fetch("/api/stations/kiosk-time", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${hello.token}` },
        body: JSON.stringify({ cafeId: hello.cafeId, stationName: hello.stationName, action, ...body }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Something went wrong. Nothing was charged.");
      return data;
    },
    [hello, demo, demoTime]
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

  const send = useCallback(
    (message: PageMessage) => {
      if (!sendToHost(message) && demo) {
        // In demo mode there is no agent; say what would have happened.
        console.info("[kiosk demo] would send", message);
      }
    },
    [demo]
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
          <p className="max-w-md text-sm text-[#f2f0ea]/50">
            This screen runs inside the BookMyGame lock app on a café&apos;s gaming PC.
          </p>
        </div>
      </Shell>
    );
  }

  if (!host) {
    return (
      <Shell>
        <div className="flex h-full items-center justify-center text-sm text-[#f2f0ea]/40">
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
    </Shell>
  );
}

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 select-none overflow-hidden bg-[#0b0b0c] text-[#f2f0ea]"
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
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid #d8ff3c;outline-offset:2px}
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
  });

  return (
    <div className="relative flex h-full flex-col overflow-hidden px-[4vw] py-[4vh]">
      {wall.length >= 4 && (
        // The PC's games drifting past behind everything, dimmed: what you get once you pay.
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-[0.16]" aria-hidden>
          <div className="absolute -inset-x-[20%] -top-[10%] flex -rotate-6 flex-col gap-5">
            {[0, 1, 2].map((row) => {
              const line = [...wall.slice(row * 2), ...wall.slice(0, row * 2)];
              return (
                <div key={row} className="k-marquee flex w-max gap-5" style={{ animationDuration: `${90 + row * 25}s`, animationDirection: row % 2 ? "reverse" : "normal" }}>
                  {[...line, ...line].map((t, i) => (
                    <div key={`${t.id}-${i}`} className="relative aspect-[2/3] w-40 shrink-0 overflow-hidden xl:w-48">
                      {t.cover ? <img src={t.cover} alt="" className="h-full w-full object-cover" /> : <Poster tile={t} />}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#0b0b0c] via-[#0b0b0c]/70 to-[#0b0b0c]/30" />
        </div>
      )}
      <header className="relative flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-lg font-black tracking-[0.2em]" style={{ color: LIME }}>
            BOOKMYGAME
          </span>
          {cafeName && <span className="text-sm text-[#f2f0ea]/40">· {cafeName}</span>}
        </div>
        <div className="flex items-center gap-4 text-sm text-[#f2f0ea]/50">
          <span className="flex items-center gap-1.5">
            {host.connected ? <Wifi size={14} color={LIME} /> : <WifiOff size={14} color={ORANGE} />}
            {host.connected ? "Online" : "Offline"}
          </span>
          <span className="font-mono text-base text-[#f2f0ea]/70">{time}</span>
        </div>
      </header>

      <main className="relative grid flex-1 grid-cols-1 items-center gap-[4vw] lg:grid-cols-[1.3fr_1fr]">
        <section>
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#f2f0ea]/40">
            This PC is locked
          </p>
          <h1
            className="mt-2 font-black leading-[0.9] tracking-tight"
            style={{ fontSize: "clamp(64px, 11vw, 220px)" }}
          >
            {stationLabel(stationName)}
          </h1>
          <p className="mt-6 max-w-xl text-lg text-[#f2f0ea]/60">
            Scan the code with your phone to pay and start playing. The screen unlocks by itself as
            soon as your payment goes through.
          </p>

          {host.prices.length > 0 && (
            <div className="mt-8 flex max-w-xl flex-wrap gap-3">
              {timePacks(host.prices).map((pack) => (
                <div
                  key={pack.label}
                  className="relative min-w-[8.5rem] flex-1 border px-5 pb-4 pt-5"
                  style={{
                    borderColor: pack.bestValue ? "rgba(216,255,60,0.55)" : "rgba(242,240,234,0.1)",
                    background: pack.bestValue ? "rgba(216,255,60,0.06)" : "rgba(242,240,234,0.03)",
                  }}
                >
                  {pack.bestValue && (
                    <span className="absolute -top-2.5 left-4 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0b0b0c]" style={{ background: LIME }}>
                      Best value
                    </span>
                  )}
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-black leading-none" style={{ color: pack.bestValue ? LIME : "#f2f0ea" }}>
                      {pack.amount ?? pack.label}
                    </span>
                    {pack.unit && <span className="text-xs font-bold tracking-[0.2em] text-[#f2f0ea]/50">{pack.unit}</span>}
                  </div>
                  <div className="mt-2 font-mono text-lg font-bold text-[#f2f0ea]/85">{pack.price}</div>
                </div>
              ))}
            </div>
          )}

          {news.length > 0 && (
            <div className="mt-8 max-w-xl">
              <NewsCards items={news} max={2} compact art={makeGameArt(tiles)} />
            </div>
          )}
        </section>

        <section className="flex flex-col items-center gap-5">
          <div className="border border-[#f2f0ea]/10 bg-[#111113]/90 p-6 text-center shadow-[0_30px_80px_rgba(0,0,0,0.6)] backdrop-blur">
            <div className="bg-white p-4">
              {host.scanUrl ? (
                <QRCodeSVG value={host.scanUrl} size={240} level="M" />
              ) : (
                <div className="flex h-[240px] w-[240px] items-center justify-center px-6 text-sm text-black/60">
                  {host.connected
                    ? "Getting a code…"
                    : "No internet right now. Please pay at the counter."}
                </div>
              )}
            </div>
            <p className="mt-4 text-sm font-bold uppercase tracking-[0.25em]" style={{ color: LIME }}>
              Scan to play
            </p>
            {/* What happens next, so nobody stands there wondering. */}
            <ol className="mt-4 grid grid-cols-3 gap-2 border-t border-[#f2f0ea]/10 pt-4 text-left">
              {[
                { n: "1", title: "Scan", text: "with your phone camera" },
                { n: "2", title: "Pay", text: "UPI or your wallet" },
                { n: "3", title: "Play", text: "this screen unlocks" },
              ].map((step) => (
                <li key={step.n} className="flex flex-col gap-1">
                  <span className="flex h-6 w-6 items-center justify-center font-mono text-xs font-black text-[#0b0b0c]" style={{ background: LIME }}>
                    {step.n}
                  </span>
                  <span className="text-sm font-bold">{step.title}</span>
                  <span className="text-[11px] leading-tight text-[#f2f0ea]/45">{step.text}</span>
                </li>
              ))}
            </ol>
          </div>

          {host.canPayHere && (
            <button
              type="button"
              onClick={() => send({ type: "payNow" })}
              className="flex w-full max-w-[290px] items-center justify-center gap-2 px-5 py-4 text-base font-bold text-[#0b0b0c] transition-transform active:scale-[0.98]"
              style={{ background: LIME }}
            >
              <CreditCard size={18} />
              Pay on this PC
            </button>
          )}
        </section>
      </main>

      <footer className="relative flex items-center justify-between text-xs text-[#f2f0ea]/30">
        <span>Need help? Ask at the counter.</span>
        <div className="flex gap-2">
          <SmallButton onClick={() => send({ type: "restart" })} icon={<RotateCcw size={13} />}>
            Restart
          </SmallButton>
          <SmallButton onClick={() => send({ type: "shutDown" })} icon={<Power size={13} />}>
            Shut down
          </SmallButton>
        </div>
      </footer>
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
      className="flex items-center gap-1.5 border border-[#f2f0ea]/10 px-3 py-2 text-[#f2f0ea]/50 transition-colors hover:text-[#f2f0ea]"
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
  const [starting, setStarting] = useState<string | null>(null);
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

  // "Starting…" stays until the agent says the game is running, or 20s pass
  // (a launcher can take that long, or the customer may have backed out).
  useEffect(() => {
    if (!starting) return;
    const timer = window.setTimeout(() => setStarting(null), 20_000);
    return () => window.clearTimeout(timer);
  }, [starting]);

  const running = host.runningGame;
  const shownStarting = starting && starting !== running ? starting : null;

  const launch = useCallback(
    (tile: LibraryTile) => {
      if (tile.name === running) {
        send({ type: "returnToGame" });
        return;
      }
      setStarting(tile.isApp ? null : tile.name);
      send({ type: "launch", id: tile.id });
    },
    [running, send]
  );

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      {/* Fits on one line from 1024px wide (small café monitors are 1366x768):
          nothing wraps, and less important bits drop out as it narrows. */}
      <header className="relative z-10 mx-[2vw] mt-[2vh] flex items-center justify-between gap-3 whitespace-nowrap border border-[#f2f0ea]/10 bg-[#0e0e10]/80 px-3 py-2 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl xl:gap-4 xl:px-4">
        <div className="flex min-w-0 items-center gap-3 xl:gap-5">
          <span className="flex shrink-0 items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center text-base font-black text-[#0b0b0c]" style={{ background: LIME }}>
              B
            </span>
            <span className="hidden text-sm font-black tracking-[0.18em] 2xl:inline" style={{ color: LIME }}>
              BOOKMYGAME
            </span>
          </span>
          <span className="h-6 w-px shrink-0 bg-[#f2f0ea]/10" />
          <nav className="flex items-center gap-0.5 text-sm xl:gap-1">
            <TabButton active={tab === "home"} onClick={() => setTab("home")} icon={<LayoutGrid size={14} />} compact label="Home" />
            <TabButton active={tab === "library"} onClick={() => setTab("library")} icon={<Library size={14} />} compact label="Games" />
            <TabButton active={tab === "shop"} onClick={() => setTab("shop")} icon={<ShoppingBag size={14} />} compact label="Shop">
              {cartCount > 0 && (
                <span
                  className="ml-1 min-w-5 rounded-full px-1.5 text-center text-[11px] font-black text-[#0b0b0c]"
                  style={{ background: LIME }}
                >
                  {cartCount}
                </span>
              )}
            </TabButton>
            {news.length > 0 && (
              <TabButton active={tab === "news"} onClick={openNews} icon={<Megaphone size={14} />} compact label="News">
                {unreadNews > 0 && tab !== "news" && (
                  <span className="ml-1 min-w-5 rounded-full px-1.5 text-center text-[11px] font-black text-[#0b0b0c]" style={{ background: ORANGE }}>
                    {unreadNews}
                  </span>
                )}
              </TabButton>
            )}
            <TabButton active={tab === "rewards"} onClick={() => setTab("rewards")} icon={<Trophy size={14} />} compact label="Awards">
              {points !== null && <span className="ml-1 font-mono" style={{ color: LIME }}>{points}</span>}
            </TabButton>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-sm xl:gap-3">
          <button
            type="button"
            onClick={() => setTab("settings")}
            aria-label="Settings"
            title="Screen, sound and mouse"
            className="flex h-9 items-center justify-center gap-2 border px-2.5 font-semibold"
            style={{
              borderColor: tab === "settings" ? LIME : "rgba(242,240,234,0.12)",
              color: tab === "settings" ? LIME : "rgba(242,240,234,0.7)",
            }}
          >
            <SlidersHorizontal size={15} />
            <span className="hidden 2xl:inline">Settings</span>
          </button>
          <ChatButton unread={chat.unread} onClick={() => setChatOpen(true)} />
          {/* One clock: time left, with how long you have played beside it.
              Tapping it is the quickest way to more time. */}
          <button
            type="button"
            onClick={openAddTime}
            title="Add time"
            className="group flex items-center gap-2 border px-3 py-1.5 transition-colors hover:border-[#d8ff3c]/50"
            style={{
              borderColor: lowTime ? ORANGE : "rgba(242,240,234,0.12)",
              color: lowTime ? ORANGE : "#f2f0ea",
            }}
          >
            <Clock size={14} />
            <span className="font-mono font-semibold">
              {host.openEnded ? "Plan" : secondsLeft !== null ? formatTimeLeft(secondsLeft) + " left" : "—"}
            </span>
            {secondsPlayed !== null && (
              <span className="hidden border-l border-[#f2f0ea]/15 pl-2 font-mono text-xs text-[#f2f0ea]/45 xl:inline">
                played {formatClock(secondsPlayed)}
              </span>
            )}
            <Plus size={13} className="opacity-50 transition-opacity group-hover:opacity-100" />
          </button>

          {customer && (
            <span className="flex items-center gap-1.5 border border-[#f2f0ea]/12 px-3 py-1.5">
              <Wallet size={14} color={LIME} />
              <span className="font-semibold">₹{customer.walletBalance.toLocaleString("en-IN")}</span>
            </span>
          )}

          <span className="flex items-center gap-2 pl-1">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-[#0b0b0c]"
              style={{ background: ORANGE }}
            >
              {customer?.initials || stationName.slice(0, 2).toUpperCase()}
            </span>
            <span className="hidden text-sm font-semibold xl:inline">
              {customer?.firstName ?? stationLabel(stationName)}
            </span>
          </span>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-[2vw] pb-[3vh] pt-[3vh]">
        {/* Keyed by tab: each screen slides in when opened. */}
        <div key={tab} className="k-up">
        {tab === "home" ? (
          <HomeTab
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
        <AddTimeSheet api={timeApi} onClose={closeAddTime} onOtherWay={() => send({ type: "addTime" })} />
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

      {shownStarting && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[6vh] flex justify-center">
          <div className="flex items-center gap-3 border border-[#d8ff3c]/40 bg-[#111113]/95 px-6 py-4 shadow-2xl">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#d8ff3c] border-t-transparent" />
            <span className="font-semibold">Starting {shownStarting}…</span>
          </div>
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
  compact = false,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  /** In the top bar: below 1280px only the active tab keeps its label. */
  compact?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-2 font-semibold transition-colors xl:px-3 ${
        active ? "bg-[#f2f0ea]/[0.07] text-[#f2f0ea]" : "text-[#f2f0ea]/50 hover:bg-[#f2f0ea]/[0.04] hover:text-[#f2f0ea]"
      }`}
    >
      <span style={active ? { color: LIME } : undefined} className="flex">
        {icon}
      </span>
      <span className={compact && !active ? "hidden xl:inline" : ""}>{label}</span>
      {children}
      {active && <span className="absolute inset-x-2 -bottom-2 h-0.5" style={{ background: LIME }} />}
    </button>
  );
}

function HomeTab({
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
  onAddTime: () => void;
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

  return (
    <>
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_22rem] xl:grid-cols-[1fr_24rem]">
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

        <div className="flex flex-col gap-4">
          <div
            className="relative overflow-hidden border bg-gradient-to-br from-[#16180e] to-[#111113] p-5"
            style={{ borderColor: lowTime ? "rgba(255,92,43,0.6)" : "rgba(242,240,234,0.1)" }}
          >
            <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: lowTime ? ORANGE : LIME }} />
            <p className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-[#f2f0ea]/40">
              <span className={`h-1.5 w-1.5 rounded-full ${lowTime ? "animate-pulse" : ""}`} style={{ background: lowTime ? ORANGE : LIME }} />
              Time left
            </p>
            <p className="mt-1 font-mono text-5xl font-black leading-none" style={{ color: lowTime ? ORANGE : "#f2f0ea" }}>
              {host.openEnded ? "Plan" : secondsLeft !== null ? formatClock(secondsLeft) : "—"}
            </p>
            {lowTime && <p className="mt-2 text-sm font-semibold" style={{ color: ORANGE }}>Running low. Add time so you are not cut off.</p>}
            {customer?.plan && (
              <p className="mt-2 text-sm text-[#f2f0ea]/50">
                {customer.plan.name}
                {customer.plan.hoursRemaining !== null ? ` · ${customer.plan.hoursRemaining}h left on plan` : " · unlimited"}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onAddTime}
                className="flex flex-1 items-center justify-center gap-1.5 px-4 py-3 font-bold text-[#0b0b0c]"
                style={{ background: LIME }}
              >
                <Plus size={16} />
                Add time
              </button>
              <button
                type="button"
                onClick={() => send({ type: "endSession" })}
                className="flex items-center justify-center gap-1.5 border border-[#f2f0ea]/15 px-4 py-3 font-semibold text-[#f2f0ea]/70 hover:text-[#f2f0ea]"
              >
                <Square size={14} />
                End
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <QuickCard
              icon={<ShoppingBag size={18} color={LIME} />}
              title="Shop"
              detail="Snacks, drinks and more time"
              onClick={onShowShop}
            />
            {points !== null ? (
              <QuickCard
                icon={<Gift size={18} color={LIME} />}
                title={`${points} points`}
                detail="See rewards"
                onClick={onShowRewards}
              />
            ) : (
              <QuickCard
                icon={<Library size={18} color={LIME} />}
                title="All games"
                detail={`${filterTiles(tiles, "games", "").length} on this PC`}
                onClick={onShowLibrary}
              />
            )}
          </div>

          {news[0] && <NewsCards items={news} max={1} compact art={makeGameArt(tiles)} />}
        </div>
      </section>

      {featured.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">
              {popular.length > 0 ? (
                <>
                  <Flame size={14} color={ORANGE} />
                  Popular on this PC
                </>
              ) : (
                "Games"
              )}
            </h2>
            <button type="button" onClick={onShowLibrary} className="text-sm font-semibold hover:underline" style={{ color: LIME }}>
              All {filterTiles(tiles, "games", "").length} games →
            </button>
          </div>
          <TileGrid tiles={featured} running={running} onLaunch={onLaunch} columns="grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" />
        </section>
      )}

      {news.length > 1 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">
            News from {kiosk?.cafeName ?? "the café"}
          </h2>
          <NewsCards items={news.slice(1)} max={3} art={makeGameArt(tiles)} />
        </section>
      )}

      {apps.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">Apps</h2>
          <AppRow tiles={apps} onLaunch={onLaunch} />
        </section>
      )}

      {tiles.length === 0 && (
        <p className="mt-10 text-center text-[#f2f0ea]/40">No games are set up for this PC yet. Please ask at the counter.</p>
      )}
    </>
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
  return (
    <div className="relative flex min-h-[26rem] flex-col justify-end overflow-hidden border border-[#f2f0ea]/10 xl:min-h-[30rem]">
      {/* The backdrop crossfades with the game: keyed so it animates in afresh. */}
      <div
        key={`bg-${tile?.id ?? "none"}`}
        className="k-fade absolute inset-0"
        style={{ background: `radial-gradient(120% 90% at 80% 20%, hsl(${hue} 60% 24%), hsl(${(hue + 50) % 360} 45% 8%) 60%, #0b0b0c)` }}
      >
        {tile?.hero ? (
          <img src={tile.hero} alt="" className="k-hero-pan absolute inset-0 h-full w-full object-cover opacity-80" />
        ) : tile?.cover ? (
          <img src={tile.cover} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl" />
        ) : (
          tile && <TitleArt name={tile.name} hue={hue} />
        )}
      </div>

      {tile?.cover && (
        <div key={`art-${tile.id}`} className="k-zoom absolute bottom-8 right-8 top-8 hidden aspect-[2/3] md:block">
          <div className="absolute -inset-3 opacity-60 blur-2xl" style={{ background: `hsl(${hue} 80% 50% / 0.35)` }} />
          <div className="relative h-full w-full overflow-hidden border border-white/15 shadow-[0_30px_80px_rgba(0,0,0,0.7)]">
            {tile.cover ? <img src={tile.cover} alt="" className="h-full w-full object-cover" /> : <Poster tile={tile} large />}
          </div>
          <span className="absolute -left-1.5 -top-1.5 h-6 w-6 border-l-4 border-t-4" style={{ borderColor: LIME }} />
          <span className="absolute -bottom-1.5 -right-1.5 h-6 w-6 border-b-4 border-r-4" style={{ borderColor: LIME }} />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/45 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent" />

      <div key={`text-${tile?.id ?? "none"}`} className="k-up relative p-8 md:max-w-[62%] xl:p-10">
        <p className="text-sm font-semibold uppercase tracking-[0.25em]" style={{ color: LIME }}>
          {greeting}
          <span className="text-[#f2f0ea]/45"> · {isRunning ? "Now playing" : tile ? "Most played here" : "Welcome"}</span>
        </p>
        <h1
          className={`mt-3 text-balance font-black uppercase leading-[0.92] tracking-tight ${
            (tile?.name.length ?? 0) > 22 ? "text-4xl xl:text-5xl" : (tile?.name.length ?? 0) > 12 ? "text-5xl xl:text-6xl" : "text-5xl xl:text-7xl"
          }`}
        >
          {tile ? tile.name : "Ready when you are"}
        </h1>
        {tile && (genre || tile.plays >= 2) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
            {genre && <span className="border border-white/20 bg-black/30 px-2.5 py-1 text-white/75">{genre}</span>}
            {tile.plays >= 2 && (
              <span className="flex items-center gap-1.5 border border-white/10 bg-black/30 px-2.5 py-1 text-white/60">
                <Flame size={12} color={ORANGE} />
                Played {tile.plays} times on this PC
              </span>
            )}
          </div>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {tile && (
            <button
              type="button"
              onClick={onPlay}
              className="flex items-center gap-2.5 px-8 py-4 text-lg font-black text-[#0b0b0c] shadow-[0_10px_40px_rgba(216,255,60,0.25)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
              style={{ background: LIME }}
            >
              <Play size={19} fill="#0b0b0c" />
              {isRunning ? "Back to game" : "Play now"}
            </button>
          )}
          <button
            type="button"
            onClick={onShowLibrary}
            className="border border-white/25 bg-black/30 px-6 py-4 font-semibold backdrop-blur transition-colors hover:border-white/60"
          >
            Browse all games
          </button>
        </div>
      </div>

      {spotlight.length > 1 && (
        // Up next: small covers, the current one lit with a bar that fills until it turns over.
        <div className="relative flex gap-3 px-8 pb-7 xl:px-10">
          {spotlight.map((t, i) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onPick(i)}
              aria-label={t.name}
              className="group relative w-[4.5rem] shrink-0 xl:w-20"
            >
              <div
                className="relative aspect-[2/3] overflow-hidden border-2 transition-all"
                style={{ borderColor: i === spot ? LIME : "transparent", opacity: i === spot ? 1 : 0.55, transform: i === spot ? "translateY(-4px)" : undefined }}
              >
                <ThumbArt tile={t} />
              </div>
              <div className="mt-1.5 h-0.5 w-full bg-white/15">
                {i === spot && <div key={`p-${spot}-${t.id}`} className="k-progress h-full" style={{ background: LIME }} />}
              </div>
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

/** A cover, or a small version of the poster, for thumbnails. */
function ThumbArt({ tile }: { tile: LibraryTile }) {
  if (tile.cover) return <img src={tile.cover} alt="" className="h-full w-full object-cover" />;
  const hue = hueFor(tile.name);
  return (
    <div
      className="flex h-full w-full items-end p-1"
      style={{ background: `linear-gradient(160deg, hsl(${hue} 55% 30%), hsl(${(hue + 40) % 360} 45% 10%))` }}
    >
      <span className="text-2xl font-black leading-none text-white/85">{initialOf(tile.name)}</span>
    </div>
  );
}

function QuickCard({ icon, title, detail, onClick }: { icon: React.ReactNode; title: string; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex flex-col items-start gap-2 border border-[#f2f0ea]/10 bg-[#111113] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#d8ff3c]/50 hover:bg-[#15160f]"
    >
      <span className="flex h-9 w-9 items-center justify-center bg-[#d8ff3c]/10">{icon}</span>
      <span className="font-bold">{title}</span>
      <span className="text-xs text-[#f2f0ea]/45">{detail}</span>
      <span className="absolute right-3 top-3 text-[#f2f0ea]/25 transition-colors group-hover:text-[#d8ff3c]">→</span>
    </button>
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
    <section>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-black">Games &amp; apps</h1>
          <p className="text-[#f2f0ea]/50">
            {counts.games} games on this PC. Just start typing to search.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1">
          {(["games", "apps", "all"] as const).map((key) => (
            <TabButton
              key={key}
              active={!query && tab === key}
              onClick={() => {
                setTab(key);
                setQuery("");
              }}
              icon={key === "apps" ? <AppWindow size={14} /> : key === "games" ? <Gamepad2 size={14} /> : <LayoutGrid size={14} />}
              label={key === "games" ? "Games" : key === "apps" ? "Apps" : "All"}
            >
              <span className="ml-1 text-[#f2f0ea]/35">{counts[key]}</span>
            </TabButton>
          ))}
        </div>

        <label className="flex w-full max-w-md items-center gap-2 border border-[#f2f0ea]/12 bg-[#111113] px-4 py-2.5 focus-within:border-[#d8ff3c]/60">
          <Search size={16} className="text-[#f2f0ea]/40" />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search games — try “cs” or “gta”"
            className="flex-1 bg-transparent text-base outline-none placeholder:text-[#f2f0ea]/30"
            spellCheck={false}
            autoComplete="off"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
              <X size={16} className="text-[#f2f0ea]/50" />
            </button>
          )}
        </label>
      </div>

      {genres.length >= 2 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {[null, ...genres].map((g) => {
            const on = g === activeGenre;
            return (
              <button
                key={g ?? "all"}
                type="button"
                onClick={() => setGenre(g)}
                className="px-3.5 py-1.5 text-sm font-semibold transition-colors"
                style={on ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(242,240,234,0.05)", color: "rgba(242,240,234,0.65)" }}
              >
                {g ?? "Every genre"}
                <span className="ml-1.5 font-mono text-xs opacity-60">
                  {g ? listed.filter((t) => genreOf(t.name) === g).length : listed.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-6">
        {shown.length > 0 ? (
          <TileGrid tiles={shown} running={running} onLaunch={onLaunch} />
        ) : (
          <p className="py-16 text-center text-[#f2f0ea]/40">
            {query ? `Nothing called “${query}” on this PC. Ask at the counter if you need it.` : "Nothing here yet."}
          </p>
        )}
      </div>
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
  // Long single words ("BATTLEGROUNDS") get a smaller size rather than a break mid-word.
  const longest = Math.max(...tile.name.split(/\s+/).map((word) => word.length));
  const nameSize = large
    ? longest > 12 ? "text-2xl" : "text-4xl"
    : longest > 10 ? "text-base xl:text-lg" : longest > 8 ? "text-lg xl:text-xl" : "text-xl xl:text-2xl";
  return (
    <div
      className="absolute inset-0 flex flex-col justify-between overflow-hidden"
      style={{ background: `linear-gradient(160deg, hsl(${hue} 55% 26%), hsl(${(hue + 40) % 360} 45% 8%) 75%)` }}
    >
      <div className="pointer-events-none absolute -right-[20%] -top-[10%] aspect-square w-[90%] rounded-full" style={{ background: `hsl(${hue} 80% 60% / 0.22)`, filter: "blur(40px)" }} />
      {/* A faint grid, and the name again in outline up the edge: a poster, not a gap. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.08]"
        style={{
          backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
          backgroundSize: large ? "40px 40px" : "22px 22px",
          maskImage: "linear-gradient(to bottom, #000, transparent 70%)",
          WebkitMaskImage: "linear-gradient(to bottom, #000, transparent 70%)",
        }}
      />
      <span
        aria-hidden
        className={`pointer-events-none absolute right-0 top-0 origin-top-right translate-x-[0.12em] select-none whitespace-nowrap font-black uppercase leading-none ${large ? "text-[9rem]" : "text-[4.5rem]"}`}
        style={{
          color: "transparent",
          WebkitTextStroke: `2px hsl(${hue} 80% 75% / 0.2)`,
          transform: "rotate(90deg) translateX(100%)",
        }}
      >
        {tile.name}
      </span>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
      <div className={`relative flex items-start justify-between ${large ? "p-6" : "p-3"}`}>
        {genre ? (
          <span className={`border border-white/20 bg-black/30 font-bold uppercase tracking-wider text-white/75 ${large ? "px-2.5 py-1 text-xs" : "px-1.5 py-0.5 text-[10px]"}`}>
            {genre}
          </span>
        ) : (
          <span />
        )}
        {tile.icon && <img src={tile.icon} alt="" className={`${large ? "h-16 w-16" : "h-10 w-10"} object-contain drop-shadow-lg`} />}
      </div>
      <div className={`relative ${large ? "p-6" : "p-3 pb-9"}`}>
        <div className={`mb-2 h-1 ${large ? "w-14" : "w-8"}`} style={{ background: LIME }} />
        <span className={`line-clamp-4 break-words font-black uppercase leading-[0.95] tracking-tight text-white ${nameSize}`}>
          {tile.name}
        </span>
      </div>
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
  return (
    <div className={`grid gap-4 ${columns}`}>
      {tiles.map((tile, index) => {
        const isRunning = tile.name === running;
        return (
          <button
            key={tile.id}
            type="button"
            onClick={() => onLaunch(tile)}
            className="k-up group relative flex aspect-[2/3] flex-col justify-end overflow-hidden border bg-[#17171a] text-left transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1.5 hover:border-[#d8ff3c]/70 hover:shadow-[0_18px_50px_rgba(0,0,0,0.7)]"
            style={{ borderColor: isRunning ? LIME : "rgba(242,240,234,0.1)", animationDelay: `${Math.min(index, 14) * 35}ms` }}
          >
            {tile.cover ? (
              // Data URLs from the PC, or an https link the café set in its dashboard.
              <img
                src={tile.cover}
                alt=""
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <Poster tile={tile} />
            )}

            {tile.cover && <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/95 via-black/60 to-transparent" />}

            {isRunning && (
              <span
                className="absolute left-2 top-2 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0b0b0c]"
                style={{ background: LIME }}
              >
                Playing
              </span>
            )}

            <div className="relative p-3">
              {tile.cover && (
                <>
                  <div className="truncate text-sm font-bold">{tile.name}</div>
                  {genreOf(tile.name) && <div className="truncate text-xs text-[#f2f0ea]/55">{genreOf(tile.name)}</div>}
                </>
              )}
              <div
                className="mt-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider opacity-0 transition-opacity group-hover:opacity-100"
                style={{ color: LIME }}
              >
                <Play size={11} fill={LIME} />
                {isRunning ? "Back to game" : "Play"}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function AppRow({ tiles, onLaunch }: { tiles: LibraryTile[]; onLaunch: (tile: LibraryTile) => void }) {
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
            className="k-up group flex items-center gap-4 border border-[#f2f0ea]/10 bg-[#111113] p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#d8ff3c]/50"
            style={{ animationDelay: `${index * 40}ms` }}
          >
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center transition-transform group-hover:scale-105"
              style={{ background: `linear-gradient(145deg, hsl(${hue} 60% 30%), hsl(${(hue + 40) % 360} 50% 14%))` }}
            >
              {tile.icon ? <img src={tile.icon} alt="" className="h-8 w-8 object-contain" /> : <Icon size={22} className="text-white/90" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-bold leading-tight">{tile.name}</span>
              <span className="block text-xs text-[#f2f0ea]/40">Opens on this PC</span>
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
