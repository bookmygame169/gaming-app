import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Play, LayoutGrid, ArrowUpRight, Megaphone, Trophy, Pause } from "lucide-react";
import { genreOf, type makeGameArt, type LibraryTile } from "@/lib/kioskLibrary";
import { timePacks } from "@/lib/kioskShopLook";
import { eventDayParts, type KioskNewsItem } from "@/lib/kioskNews";

function tagsFor(name: string) {
  if (/^(counter[- ]?strike 2|cs2|valorant)$/i.test(name)) return ["FPS", "5v5", "Competitive"];
  if (/^(dota 2|league of legends)$/i.test(name)) return ["MOBA", "5v5", "Strategy"];
  if (/^grand theft auto v$/i.test(name)) return ["Open world", "Action"];
  if (/^(fortnite|apex legends|pubg: battlegrounds)$/i.test(name)) return ["Battle royale", "Multiplayer"];
  return [];
}

function Pager({
  index,
  count,
  pick,
  label,
}: {
  index: number;
  count: number;
  pick: (n: number) => void;
  label: string;
}) {
  if (count < 2) return null;
  return (
    <div className="bmg-pager">
      <button aria-label={"Previous " + label} onClick={() => pick((index + count - 1) % count)}>
        <ChevronLeft />
      </button>
      {Array.from({ length: count }, (_, i) => (
        <button key={i} aria-label={label + " " + (i + 1)} aria-pressed={i === index} onClick={() => pick(i)}>
          <i />
        </button>
      ))}
      <button aria-label={"Next " + label} onClick={() => pick((index + 1) % count)}>
        <ChevronRight />
      </button>
    </div>
  );
}

function Discovery({
  prices,
  news,
  buy,
  read,
  gameArt,
}: {
  prices: { label: string; price: string }[];
  news: KioskNewsItem[];
  buy: () => void;
  read: (id?: string) => void;
  gameArt: ReturnType<typeof makeGameArt>;
}) {
  const [page, setPage] = useState(0);
  const index = page % Math.max(1, prices.length);
  const pack = timePacks(prices)[index];
  const [collapsed, toggle] = useState(false);
  if (!pack && !news.length) return null;
  return (
    <aside className="bmg-discovery" data-hidden={collapsed}>
      <button
        className="bmg-toggle"
        aria-label={collapsed ? "Show offers" : "Hide offers"}
        aria-expanded={!collapsed}
        onClick={() => toggle(!collapsed)}
      >
        {collapsed ? <ChevronLeft /> : <ChevronRight />}
      </button>
      {!collapsed && (
        <>
          {pack && (
            <>
              <div className="bmg-rail-head">
                <h2>Time packs</h2>
                <Pager label="pack" index={index} count={prices.length} pick={setPage} />
              </div>
              <button className="bmg-pass" onClick={buy}>
                <span className="bmg-ticket-body" key={index} aria-live="polite">
                  <span className="bmg-ticket-brand k-display">BOOKMYGAME</span>
                  <strong className="k-display">
                    {pack.amount && pack.unit ? (
                      <>
                        {pack.amount} <em>{pack.unit}</em>
                      </>
                    ) : (
                      pack.label
                    )}
                  </strong>
                  <span className="bmg-rate">
                    <b>{pack.price}</b>
                    {pack.perHour !== null && <span>₹{pack.perHour.toLocaleString("en-IN")} / hr</span>}
                    {pack.bestValue && <small>Best rate</small>}
                  </span>
                </span>
                <span className="bmg-ticket-footer">
                  View time packs <ArrowUpRight size={18} />
                </span>
              </button>
            </>
          )}
          {news.length > 0 && (
            <div className="bmg-news">
              <div className="bmg-rail-head">
                <h2>Latest at the café</h2>
                <button onClick={() => read()}>
                  View all <ArrowUpRight size={14} />
                </button>
              </div>
              {[
                // Pinned posts, then events soonest first, then other posts.
                ...news.filter((item) => item.kind !== "tournament" && item.pinned),
                ...news.filter((item) => item.kind === "tournament").sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999")),
                ...news.filter((item) => item.kind !== "tournament" && !item.pinned),
              ].slice(0, 3).map((n) => {
                const image = n.imageUrl || gameArt(n.game || n.title)?.cover;
                const day = eventDayParts(n.date);
                const event = n.kind === "tournament";
                return (
                  <button className="bmg-story" key={n.id} onClick={() => read(n.id)}>
                    <span className="bmg-story-art">
                      {event ? <Trophy size={22} /> : <Megaphone size={22} />}
                      {image && (
                        <img
                          key={image}
                          loading="lazy"
                          src={image}
                          alt=""
                          onError={(e) => (e.currentTarget.hidden = true)}
                        />
                      )}
                    </span>
                    <span className="bmg-story-copy">
                      <small>{event ? "Tournament" : n.pinned ? "Pinned" : "News"}</small>
                      <strong>{n.title}</strong>
                      {event && (
                        <span>
                          {[
                            day ? [day.day, day.month, n.time].filter(Boolean).join(" ") : n.when,
                            n.prize && "Prize " + n.prize,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </aside>
  );
}

export function Spotlight({
  games,
  running,
  launch,
  library,
  station,
  prices,
  news,
  buy,
  read,
  gameArt,
}: {
  games: LibraryTile[];
  running: string | null;
  launch: (tile: LibraryTile) => void;
  library: () => void;
  station: string;
  prices: { label: string; price: string }[];
  news: KioskNewsItem[];
  buy: () => void;
  read: (id?: string) => void;
  gameArt: ReturnType<typeof makeGameArt>;
}) {
  const [index, pick] = useState(0);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [paused, pause] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [failed, fail] = useState<string[]>([]);
  const art = (g: LibraryTile) => [g.hero, ...(g.covers ?? [])].find((url) => url && !failed.includes(url));
  const active = games.find((g) => g.name === running);
  const slides = active ? [active] : [...games].sort((a, b) => Number(!!art(b)) - Number(!!art(a))).slice(0, 5);
  const count = slides.length;
  const current = index % Math.max(count, 1);
  const game = slides[current];
  const picture = game && art(game);
  useEffect(() => {
    if (count < 2 || paused || focus || hover) return;
    const timer = setInterval(() => pick((i) => (i + 1) % count), 8500);
    return () => clearInterval(timer);
  }, [count, paused, focus, hover]);
  return (
    <div className="bmg-home">
      <section
        aria-label="Featured games"
        aria-roledescription="carousel"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
        }}
        onKeyDown={(e) => {
          if (count > 1 && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            pick((current + (e.key === "ArrowRight" ? 1 : count - 1)) % count);
          }
        }}
      >
        {picture && (
          <img
            key={picture}
            className="bmg-art"
            fetchPriority="high"
            src={picture}
            alt=""
            onError={() => fail((prev) => [...prev, picture])}
          />
        )}
        <div className="bmg-copy">
          <small className="bmg-station">
            {station} <span>/</span> {active ? "Now playing" : "Station picks"}
          </small>
          <div key={game?.id} className="bmg-title">
            <h1>{game?.name ?? "Games & Apps"}</h1>
            {game && (
              <div className="bmg-tags">
                {Array.from(new Set([genreOf(game.name), ...tagsFor(game.name)].filter(Boolean))).map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            )}
          </div>
          <div className="bmg-actions">
            {game && (
              <button className="bmg-launch" onClick={() => launch(game)}>
                <Play fill="currentColor" />
                {active ? "Return to game" : "Launch game"}
              </button>
            )}
            <button onClick={library}>
              <LayoutGrid /> All games
            </button>
          </div>
        </div>
        {count > 1 && (
          <div className="bmg-reel">
            <div className="bmg-reel-head">
              <span>
                Featured <b>{String(current + 1).padStart(2, "0")}</b> / {String(count).padStart(2, "0")}
              </span>
              <div className="bmg-controls">
                <button aria-label="Previous game" onClick={() => pick((current + count - 1) % count)}>
                  <ChevronLeft />
                </button>
                <button aria-label={paused ? "Resume rotation" : "Pause rotation"} onClick={() => pause(!paused)}>
                  {paused ? <Play /> : <Pause />}
                </button>
                <button aria-label="Next game" onClick={() => pick((current + 1) % count)}>
                  <ChevronRight />
                </button>
              </div>
            </div>
            <div className="bmg-frames">
              {slides.map((tile, i) => {
                const portrait = tile.covers?.find((url) => !failed.includes(url));
                const landscape = tile.hero && !failed.includes(tile.hero) ? tile.hero : null;
                const cover = portrait || landscape;
                return (
                  <button
                    key={tile.id}
                    aria-label={"Show " + tile.name}
                    aria-pressed={i === current}
                    title={tile.name}
                    onClick={() => pick(i)}
                  >
                    {cover && (
                      <picture>
                        {landscape && <source media="(min-width: 761px)" srcSet={landscape} />}
                        <img
                          src={cover}
                          alt=""
                          fetchPriority="low"
                          onError={(event) => {
                            const failedUrl = event.currentTarget.currentSrc || cover;
                            fail((prev) => [...prev, failedUrl]);
                          }}
                        />
                      </picture>
                    )}
                    <span>{tile.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
      <Discovery {...{ prices, news, buy, read, gameArt }} />
    </div>
  );
}
