import { useCallback, useEffect, useRef, useState } from "react";
import { legacyFocusDelay, onHostMessage, sendToHost, type PageMessage } from "@/lib/kioskBridge";
import type { LibraryTile } from "@/lib/kioskLibrary";
import type { Host } from "./useHost";

export type LaunchNote = { session: number; error: boolean; text: string; tile?: LibraryTile };

/** Sends what the customer presses to the agent, and says what is starting or why it did not. */
export function useLaunch(demo: string | null, { hasBridge, hello, state: host, session }: Host, tiles: LibraryTile[]) {
  const [stored, setNote] = useState<LaunchNote | null>(null);
  const note = stored?.session === session ? stored : null;
  const launchedAt = useRef(-Infinity);
  /** The game to bring to the front once it runs, unless the customer does something else first. */
  const focusRequest = useRef<{ name: string; at: number; session: number } | null>(null);

  useEffect(
    () =>
      onHostMessage((message) => {
        if (message.type === "launchError") {
          focusRequest.current = null;
          setNote({ session, error: true, text: message.message });
        } else if (message.type === "state" && message.runningGame) {
          setNote((prev) => (prev && !prev.error && prev.text === message.runningGame ? null : prev));
        }
      }),
    [session],
  );

  useEffect(() => {
    if (!stored) return;
    const timer = window.setTimeout(() => setNote(null), stored.error ? 7000 : 20000);
    return () => window.clearTimeout(timer);
  }, [stored]);

  useEffect(() => {
    const cancel = () => { focusRequest.current = null; };
    const events = ["blur", "pointerdown", "keydown", "wheel"];
    events.forEach((event) => window.addEventListener(event, cancel));
    return () => events.forEach((event) => window.removeEventListener(event, cancel));
  }, []);

  useEffect(() => {
    const request = focusRequest.current;
    if (!request || request.session !== session || !hello || !host || host.locked) return;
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
  }, [hello, host, session]);

  const starting = !!note && !note.error;
  const send = useCallback(
    (message: PageMessage) => {
      if (message.type === "launch") {
        const tile = tiles.find((entry) => entry.id === message.id);
        if (!hasBridge) {
          setNote({ session, error: true, tile, text: "Launch from the BookMyGame station app." });
          return;
        }
        if (starting || performance.now() - launchedAt.current < 2500) return;
        launchedAt.current = performance.now();
        const game = host?.games.find((entry) => entry.id === message.id);
        focusRequest.current =
          game?.category === "game" ? { name: game.name, at: launchedAt.current, session } : null;
        setNote(game && game.category !== "app" ? { session, error: false, text: game.name } : null);
      }
      if (!sendToHost(message) && demo) {
        // In demo mode there is no agent; say what would have happened.
        console.info("[kiosk demo] would send", message);
      }
    },
    [demo, hasBridge, host?.games, session, starting, tiles],
  );

  return { note, dismiss: useCallback(() => setNote(null), []), send };
}
