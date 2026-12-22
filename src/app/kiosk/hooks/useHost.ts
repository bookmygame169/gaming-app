import { useCallback, useEffect, useRef, useState } from "react";
import {
  getHostBridge,
  onHostMessage,
  sendToHost,
  type KioskHello,
  type KioskHostState,
  type KioskMedia,
  type KioskSettings,
} from "@/lib/kioskBridge";
import { demoHostState } from "../kioskDemo";
import { applyDemoSetting, DEMO_SETTINGS, type SettingMessage } from "../SettingsTab";

export type Host = ReturnType<typeof useHost>;

/**
 * What the lock agent on this PC says: which PC it is, whether it is locked,
 * the time left, the games and the PC's settings. With ?demo=... in an
 * ordinary browser it is sample data.
 */
export function useHost(demo: string | null) {
  /** Null until the page has looked for the agent. */
  const [hasBridge, setHasBridge] = useState<boolean | null>(null);
  const [hello, setHello] = useState<KioskHello | null>(null);
  const [state, setState] = useState<KioskHostState | null>(null);
  /** When the agent's last state arrived, so the clocks can run on from it. */
  const [stateAt, setStateAt] = useState(() => Date.now());
  const [media, setMedia] = useState<KioskMedia | null>(null);
  const [settings, setSettings] = useState<KioskSettings | null>(null);

  // A number for each occupant of the PC. What was asked for or stored under
  // an earlier number belongs to someone who has left.
  const [session, setSession] = useState(0);
  const newestSession = useRef(0);
  const previousOccupant = useRef<string | null>(null);
  const isCurrent = useCallback((asked: number) => asked === newestSession.current, []);

  useEffect(() => {
    const bridge = getHostBridge();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the bridge only exists in the browser, so this is read after mount
    setHasBridge(!!bridge);
    if (!bridge) {
      if (demo) {
        setState(demoHostState(demo));
        setStateAt(Date.now());
      }
      return;
    }

    const stop = onHostMessage((message) => {
      if (message.type === "launchError") return; // useLaunch shows these.
      if (message.type === "media") return setMedia(message);
      if (message.type === "settings") return setSettings(message);

      const occupant = message.type === "state" ? `${message.locked}:${message.sessionGeneration}` : null;
      if (message.type === "hello" || occupant !== previousOccupant.current) {
        // Out of date from this moment, not only once React has drawn again.
        newestSession.current++;
        setSession(newestSession.current);
      }
      if (message.type === "hello") return setHello(message);
      previousOccupant.current = occupant;
      setStateAt(Date.now());
      setState(message);
    });
    bridge.postMessage({ type: "ready" });
    return stop;
  }, [demo]);

  // Settings go to the agent, which answers with what the PC is now set to.
  // In demo mode this page plays the agent.
  const changeSetting = useCallback(
    (message: SettingMessage) => {
      if (sendToHost(message)) return;
      if (demo) setSettings((prev) => applyDemoSetting(prev ?? DEMO_SETTINGS, message));
    },
    [demo],
  );

  const addDemoTime = useCallback((seconds: number) => {
    setState((prev) => (prev && prev.secondsLeft !== null ? { ...prev, secondsLeft: prev.secondsLeft + seconds } : prev));
  }, []);

  return { hasBridge, hello, state, stateAt, media, settings, changeSetting, addDemoTime, session, isCurrent };
}
