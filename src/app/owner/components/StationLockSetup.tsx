'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Lock,
  MonitorSmartphone,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Ps5QrSticker } from './Ps5QrSticker';

type StationLiveInfo = {
  online: boolean;
  status: string;
  seconds_since_seen: number;
};

interface StationLockSetupProps {
  cafeId: string;
  stationName: string;
  displayName: string;
  /** The station's console type ("PS5", "PC", …). PS5 stations get the PS5 helper steps. */
  stationType?: string;
  /** Optional live row from /api/owner/stations/status */
  liveInfo?: StationLiveInfo | null;
  onLiveRefresh?: () => void;
}

/** Where the PS5 helper lives (the repository is public). */
const PS5_HELPER_GUIDE_URL = 'https://github.com/bookmygame169/gaming-app/tree/main/ps5-helper#setting-up-once-per-caf%C3%A9-once-per-ps5';
const PS5_HELPER_ZIP_URL = 'https://github.com/bookmygame169/gaming-app/archive/refs/heads/main.zip';
const NODE_DOWNLOAD_URL = 'https://nodejs.org/en/download';

export function isPs5Station(stationType: string | undefined, stationName: string): boolean {
  return stationType?.trim().toLowerCase() === 'ps5' || /^ps5[-_]/i.test(stationName);
}

/**
 * Walks an owner through linking one physical PC to one station id (e.g. pc-01).
 *
 * Intended to be opened on the gaming PC itself: download → install → type the
 * setup code. After that, the station can be managed from the dashboard anywhere.
 */
export function StationLockSetup({
  cafeId,
  stationName,
  displayName,
  stationType,
  liveInfo,
  onLiveRefresh,
}: StationLockSetupProps) {
  const isPs5 = isPs5Station(stationType, stationName);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [publishHelp, setPublishHelp] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const loadDownloadUrl = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/stations/agent-download', {
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setDownloadUrl(null);
        setDownloadError(data.error || 'Could not load the download link');
        setPublishHelp(data.publishHelp || null);
        return;
      }

      setDownloadUrl(data.url || null);
      setDownloadError(data.url ? null : 'No download link is configured on the server.');
      setPublishHelp(data.url ? null : data.publishHelp || null);
    } catch {
      setDownloadUrl(null);
      setDownloadError('Could not load the download link');
    }
  }, []);

  const generateCode = useCallback(async () => {
    setCodeLoading(true);
    setCodeError(null);

    try {
      const res = await fetch('/api/owner/stations/enroll-code', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        // PCs get the café-wide code, typed with the PC's number in the
        // installer; a PS5 keeps a code of its own.
        body: JSON.stringify(isPs5 ? { cafeId, stationName } : { cafeId, allPcs: true }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not create a setup code');

      setCode(data.code);
      setExpiresAt(data.expiresAt);
    } catch (err) {
      setCode(null);
      setCodeError(err instanceof Error ? err.message : 'Could not create a setup code');
    } finally {
      setCodeLoading(false);
    }
  }, [cafeId, stationName, isPs5]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    if (!isPs5) loadDownloadUrl(); // PS5s use the PS5 helper, not the PC installer
    generateCode();
  }, [isPs5, loadDownloadUrl, generateCode]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // The text is on screen to type by hand.
    }
  };
  const copyCode = () => {
    if (code) void copyText(code, 'code');
  };

  const enrollCommand = `windows\\ps5-helper.cmd enroll --code ${code ?? 'SETUP-CODE'} --ip PS5-IP-ADDRESS`;
  const pairCommand = `windows\\ps5-helper.cmd pair --station ${stationName}`;

  const expiryText = expiresAt
    ? new Date(expiresAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      })
    : null;

  const isLinked = Boolean(liveInfo?.online);
  // pc-05 → 5: what to type in the installer's "PC number" box.
  const pcNumber = Number(/(\d+)$/.exec(stationName)?.[1] ?? '') || null;
  const expiryDay = expiresAt
    ? new Date(expiresAt).toLocaleString('en-IN', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
    : null;
  const agentStatus = liveInfo?.status?.toLowerCase();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center bg-[#d8ff3c]/15">
            <MonitorSmartphone size={16} className="text-[#d8ff3c]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#f2f0ea]">
              {isPs5 ? `PS5 control for ${displayName}` : `Lock app for ${displayName}`}
            </h3>
            <p className="text-[11px] text-[#f2f0ea]/40">
              Station id <span className="font-mono font-semibold text-[#f2f0ea]/50">{stationName}</span>
              {isPs5
                ? ' — kept in rest mode until a paid session starts'
                : ' — install on this physical PC, manage from anywhere after setup'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onLiveRefresh && (
            <button
              type="button"
              onClick={onLiveRefresh}
              className="flex items-center gap-1.5 border border-[#f2f0ea]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#f2f0ea]/50 transition-colors hover:text-[#f2f0ea]"
            >
              <RefreshCw size={12} />
              Refresh status
            </button>
          )}
          {liveInfo ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                isLinked
                  ? agentStatus === 'unlocked'
                    ? 'bg-[#d8ff3c]/15 text-[#d8ff3c]'
                    : 'bg-[#d8ff3c]/15 text-[#d8ff3c]'
                  : 'bg-[#ff5c2b]/15 text-[#ff5c2b]'
              }`}
            >
              {isLinked ? <Wifi size={11} /> : <WifiOff size={11} />}
              {isLinked
                ? agentStatus === 'unlocked'
                  ? 'Online · Unlocked'
                  : 'Online · Locked'
                : 'Not linked yet'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2f0ea]/[0.06] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#f2f0ea]/40">
              <Lock size={11} />
              Awaiting setup
            </span>
          )}
        </div>
      </div>

      {isPs5 ? (
        <Ps5Steps
          cafeId={cafeId}
          displayName={displayName}
          stationName={stationName}
          enrollCommand={enrollCommand}
          pairCommand={pairCommand}
          copied={copied}
          onCopy={copyText}
        />
      ) : (
        <>
          <p className=" border border-[#d8ff3c]/20 bg-[#d8ff3c]/[0.06] px-3 py-2.5 text-[12px] text-[#d8ff3c]/90">
            Open this screen <strong>on the gaming PC</strong> you are setting up ({displayName}).
            The installer asks which PC it is and for the code below, then links it by itself.
          </p>

          <ol className="flex flex-col gap-3 text-[12px] text-[#f2f0ea]/50">
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2f0ea]/[0.06] text-[10px] font-bold text-[#f2f0ea]/70">
                1
              </span>
              <div className="min-w-0 flex-1">
                <span className="text-[#f2f0ea]/70">Download the lock app for {displayName}.</span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {downloadUrl ? (
                    <a
                      href={downloadUrl}
                      className="inline-flex items-center gap-1.5 border border-[#d8ff3c]/30 bg-[#d8ff3c]/10 px-3 py-2 text-[12px] font-bold text-[#d8ff3c] transition-colors hover:bg-[#d8ff3c]/20"
                    >
                      <Download size={14} />
                      Download for {displayName}
                    </a>
                  ) : (
                    <div className="text-[11px] text-[#ff5c2b]/90 space-y-1.5">
                      <p>{downloadError || 'Download is not available yet.'}</p>
                      {publishHelp && (
                        <p className="text-[#ff5c2b]/80 leading-relaxed">{publishHelp}</p>
                      )}
                    </div>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] text-[#f2f0ea]/40">
                  Same installer for every PC. The PC number you type decides which station it becomes.
                </p>
              </div>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2f0ea]/[0.06] text-[10px] font-bold text-[#f2f0ea]/70">
                2
              </span>
              <span>Run the installer. Pick the customer account when it asks.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2f0ea]/[0.06] text-[10px] font-bold text-[#f2f0ea]/70">
                3
              </span>
              <span>
                On <strong className="text-[#f2f0ea]/70">Link this PC</strong>, type PC number{' '}
                <span className="font-mono font-semibold text-[#f2f0ea]/70">{pcNumber ?? stationName}</span> and the
                setup code below. Setup links it and it shows here as {displayName}.
              </span>
            </li>
          </ol>
        </>
      )}

      <div className=" border border-[#f2f0ea]/10 bg-transparent p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#f2f0ea]/40">
            {isPs5 ? `Setup code for ${displayName}` : 'Setup code for your PCs'}
          </p>
          <button
            type="button"
            onClick={generateCode}
            disabled={codeLoading}
            className="text-[11px] font-semibold text-[#d8ff3c] transition-colors hover:text-[#d8ff3c] disabled:opacity-40"
          >
            {codeLoading ? 'Creating…' : 'New code'}
          </button>
        </div>

        {codeError && (
          <div className="mt-3 flex items-start gap-2 border border-[#ff5c2b]/25 bg-[#ff5c2b]/[0.06] p-3 text-[12px] text-[#ff5c2b]">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{codeError}</span>
          </div>
        )}

        {code && !codeError && (
          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-3xl font-bold tracking-widest text-[#f2f0ea]">
                {code}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="flex items-center gap-1.5 border border-[#f2f0ea]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#f2f0ea]/70 transition-colors hover:text-[#f2f0ea]"
              >
                {copied === 'code' ? <Check size={12} /> : <Copy size={12} />}
                {copied === 'code' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[#f2f0ea]/40">
              {isPs5
                ? `Works once until ${expiryText ?? 'it expires'}. `
                : `Works on every PC until ${expiryDay ?? 'it expires'}. A new code stops the old one. `}
              {isPs5
                ? 'It is already filled into the enroll command above.'
                : `After linking, manage ${displayName} from this dashboard on any device.`}
            </p>
          </div>
        )}

        {!code && !codeError && codeLoading && (
          <p className="mt-3 text-[12px] text-[#f2f0ea]/40">Creating setup code…</p>
        )}
      </div>

      {liveInfo?.online && (
        <p className="text-[11px] text-[#d8ff3c]/90">
          {isPs5 ? 'PS5 helper is online' : 'Agent is online'} — last seen {liveInfo.seconds_since_seen}s ago. You can close this and
          control {displayName} from anywhere.
        </p>
      )}
    </div>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2f0ea]/[0.06] text-[10px] font-bold text-[#f2f0ea]/70">
      {n}
    </span>
  );
}

function CommandLine({
  command,
  copyKey,
  copied,
  onCopy,
}: {
  command: string;
  copyKey: string;
  copied: string | null;
  onCopy: (text: string, key: string) => void;
}) {
  return (
    <div className="mt-2 flex items-stretch gap-0 border border-[#f2f0ea]/10 bg-[#0b0b0c]">
      <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap px-2.5 py-2 font-mono text-[11px] text-[#f2f0ea]/80">
        {command}
      </code>
      <button
        type="button"
        onClick={() => onCopy(command, copyKey)}
        className="flex shrink-0 items-center gap-1 border-l border-[#f2f0ea]/10 px-2.5 text-[11px] font-semibold text-[#f2f0ea]/60 transition-colors hover:text-[#f2f0ea]"
        aria-label="Copy command"
      >
        {copied === copyKey ? <Check size={12} /> : <Copy size={12} />}
        {copied === copyKey ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/**
 * Setup for a PS5 station. Nothing is installed on the PS5: the PS5 helper on
 * one café PC wakes it for paid sessions and keeps it in rest mode otherwise,
 * over PlayStation Remote Play. See ps5-helper/README.md.
 */
function Ps5Steps({
  cafeId,
  displayName,
  stationName,
  enrollCommand,
  pairCommand,
  copied,
  onCopy,
}: {
  cafeId: string;
  displayName: string;
  stationName: string;
  enrollCommand: string;
  pairCommand: string;
  copied: string | null;
  onCopy: (text: string, key: string) => void;
}) {
  const strong = 'text-[#f2f0ea]/70';
  const link = 'font-semibold text-[#d8ff3c] underline-offset-2 hover:underline';

  return (
    <>
      <p className="border border-[#d8ff3c]/20 bg-[#d8ff3c]/[0.06] px-3 py-2.5 text-[12px] text-[#d8ff3c]/90">
        Nothing is installed on the PS5. The <strong>PS5 helper</strong> runs on one café PC (the
        counter PC, not a gaming PC) on the same network as the PS5. It keeps {displayName} in rest
        mode and wakes it only for paid time.
      </p>

      <ol className="flex flex-col gap-3 text-[12px] text-[#f2f0ea]/50">
        <li className="flex gap-2.5">
          <StepNumber n={1} />
          <div className="min-w-0 flex-1">
            <span className={strong}>On {displayName}, in Settings:</span>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px]">
              <li>
                System → Remote Play → <span className={strong}>Enable Remote Play</span>: on
              </li>
              <li>
                System → Power Saving → Features Available in Rest Mode →{' '}
                <span className={strong}>Stay Connected to the Internet</span> and{' '}
                <span className={strong}>Enable Turning On PS5 from Network</span>: on
              </li>
              <li>
                Note its IP address (Network → Connection Status) and reserve that address for it
                in the café router, so it never changes.
              </li>
            </ul>
          </div>
        </li>

        <li className="flex gap-2.5">
          <StepNumber n={2} />
          <div className="min-w-0 flex-1">
            <span className={strong}>On the counter PC, once for the whole café</span> (skip if the
            helper is already installed):
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px]">
              <li>
                Install{' '}
                <a href={NODE_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className={link}>
                  Node.js 22 LTS
                </a>
                .
              </li>
              <li>
                <a href={PS5_HELPER_ZIP_URL} className={link}>
                  Download the PS5 helper
                </a>
                , unzip it and copy the <span className="font-mono">ps5-helper</span> folder to{' '}
                <span className="font-mono">C:\BookMyGame\ps5-helper</span>.
              </li>
              <li>
                In that folder, open PowerShell <span className={strong}>as Administrator</span>{' '}
                and run:
                <CommandLine
                  command="powershell -ExecutionPolicy Bypass -File windows\install.ps1"
                  copyKey="install"
                  copied={copied}
                  onCopy={onCopy}
                />
              </li>
            </ul>
          </div>
        </li>

        <li className="flex gap-2.5">
          <StepNumber n={3} />
          <div className="min-w-0 flex-1">
            <span className={strong}>Link {displayName} to this station.</span> In the same
            window, run this with the PS5&apos;s IP address in place of{' '}
            <span className="font-mono">PS5-IP-ADDRESS</span>:
            <CommandLine command={enrollCommand} copyKey="enroll" copied={copied} onCopy={onCopy} />
          </div>
        </li>

        <li className="flex gap-2.5">
          <StepNumber n={4} />
          <div className="min-w-0 flex-1">
            <span className={strong}>Pair with {displayName}.</span> Turn the PS5 on, then run:
            <CommandLine command={pairCommand} copyKey="pair" copied={copied} onCopy={onCopy} />
            <p className="mt-1.5 text-[11px]">
              Sign in to PlayStation Network in the browser that opens (a café PSN account is best).
              When asked for a code, go to PS5 Settings → System → Remote Play →{' '}
              <span className={strong}>Link Device</span> and type the 8-digit code it shows.
            </p>
          </div>
        </li>

        <li className="flex gap-2.5">
          <StepNumber n={5} />
          <div className="min-w-0 flex-1">
            <span className={strong}>Restart the helper</span> so it starts looking after{' '}
            <span className="font-mono">{stationName}</span>:
            <CommandLine
              command={'Start-ScheduledTask -TaskName "BookMyGame PS5 Helper"'}
              copyKey="restart"
              copied={copied}
              onCopy={onCopy}
            />
            <p className="mt-1.5 text-[11px]">
              Within a minute this station shows online here, and the PS5 goes to rest mode. More
              help in the{' '}
              <a href={PS5_HELPER_GUIDE_URL} target="_blank" rel="noopener noreferrer" className={link}>
                PS5 helper guide
              </a>
              .
            </p>
          </div>
        </li>

        <li className="flex gap-2.5">
          <StepNumber n={6} />
          <div className="min-w-0 flex-1">
            <span className={strong}>Print the QR sticker and stick it on {displayName}.</span>{' '}
            Customers scan it to pay and start this PS5 themselves; no staff needed.
            <div className="mt-2">
              <Ps5QrSticker cafeId={cafeId} stationName={stationName} displayName={displayName} />
            </div>
          </div>
        </li>
      </ol>
    </>
  );
}
