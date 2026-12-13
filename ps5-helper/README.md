# PS5 helper

Locks café PS5s **without any hardware on the TV**. A PS5 is kept in rest mode
until the website starts a paid session; then it is woken for exactly the paid
time and put back to rest mode when the time is up.

It runs on one Windows PC in the café (a staff/counter PC, **not** a customer
gaming PC) on the same network as the PS5s, and looks after every PS5 there.

```
 Website ──MQTT (signed unlock / lock)──▶ PS5 helper on a café PC ──café network──▶ PS5
          ◀──heartbeat every 30s───────                        (Remote Play: search,
                                                                  wake, rest mode)
```

To the website and dashboard each PS5 is an ordinary station (`ps5-1`, …). It
uses the same setup codes, signed commands and heartbeats as the PC lock agent,
so pricing, bookings, QR payments and the dashboard need no changes.

## What it does

| Situation | What the helper does |
|---|---|
| No paid session | Keeps the PS5 in rest mode. If someone wakes it (PS button, power button), it is put back to rest mode within seconds. |
| Paid session starts (`unlock`) | Wakes the PS5 and starts its own countdown. Retries the wake for 2 minutes if the PS5 was still going to sleep. |
| Time runs out, or `lock` from the dashboard | Puts the PS5 in rest mode; the station shows locked. |
| Customer puts the PS5 in rest mode and leaves it for 3 minutes | Treated as "finished" (a PS5 has no End session button): the website is told, so a member only pays for the hours they played, and the station locks. A PS5 that never switched on is never treated as finished. |
| PS5 unplugged / off the network | Stops heartbeating, so the dashboard shows the station **offline** and the QR flow will not take money for it. Logged in `helper.log`. |
| Helper PC restarts mid-session | The session is saved on disk and carries on; the customer's PS5 is not put to sleep. |
| `warn` (time almost up) | Nothing: there is no screen of ours on a PS5. |

Commands are only obeyed if signed by the website for that exact station and
café, less than five minutes old, and not seen before - the same rules as the
PC lock agent.

## How customers start a PS5

Each PS5 station gets a printed **QR sticker** (owner dashboard → Stations → ⌘ on
the PS5 → step 6 → Print sticker). A customer scans it, signs in and pays (UPI,
wallet, or their membership hours) exactly as on a PC's lock screen, and the
helper wakes that PS5. The sticker never unlocks anything by itself: every use
goes through payment. **Replace** retires a sticker that was peeled off or
moved.

## How it talks to the PS5

Through Sony's PlayStation Remote Play protocol on the local network, using
[playactor](https://github.com/dhleong/playactor) (ISC licence):

- **Status**: a UDP search to the PS5 answers "awake" or "rest mode".
- **Wake**: a UDP wake-up carrying the pairing key.
- **Rest mode**: a short Remote Play connection that sends the standby command.

This protocol is unofficial (worked out by the Chiaki / Remote Play community).
A PS5 system update could change it; if PS5s stop waking or sleeping after an
update, check for a newer playactor first.

## Setting up (once per café, once per PS5)

### On each PS5

1. **Settings → System → Remote Play → Enable Remote Play**: on.
2. **Settings → System → Power Saving → Features Available in Rest Mode**:
   - **Stay Connected to the Internet**: on
   - **Enable Turning On PS5 from Network**: on
3. Give the PS5 a **fixed IP address**: reserve it in the café router (DHCP
   reservation). Note it down - see Settings → Network → Connection Status.
4. Make sure the PS5 and the helper PC are on the same network (same router, not a guest Wi-Fi).

### On the helper PC (Windows 10/11)

1. Install **Node.js 22 LTS** from https://nodejs.org.
2. Copy this `ps5-helper` folder to the PC, e.g. `C:\BookMyGame\ps5-helper`.
3. Open **PowerShell as Administrator** in that folder and run:
   ```
   powershell -ExecutionPolicy Bypass -File windows\install.ps1
   ```

### For each PS5

1. In the **owner dashboard → Stations**, press **⌘** on the PS5's station to get a **setup code**.
2. On the helper PC:
   ```
   windows\ps5-helper.cmd enroll --code <SETUP-CODE> --ip <PS5 IP>
   ```
3. **Turn the PS5 on** (pairing needs it awake), then:
   ```
   windows\ps5-helper.cmd pair --station ps5-1
   ```
   - A browser opens to sign in to **PlayStation Network**. Use a café PSN
     account. When it ends on a blank or "redirect" page, copy that page's
     address and paste it back into the window.
   - On the PS5, go to **Settings → System → Remote Play → Link Device** and
     type the **8-digit code** it shows.
4. Check: `windows\ps5-helper.cmd status` should list the PS5 as `ON` or `rest mode`.
5. Restart the helper so it picks up the new PS5:
   `Start-ScheduledTask -TaskName "BookMyGame PS5 Helper"` (or restart the PC).

Test by hand: `ps5-helper.cmd standby --station ps5-1` and `wake --station ps5-1`.
While the helper is running, a woken PS5 with no paid session goes back to
rest mode within a few seconds - that is the lock working.

## Files

Everything is kept in `%ProgramData%\BookMyGame\ps5-helper\`:

| File | What |
|---|---|
| `config.json` | Café, broker login, and each PS5's station, IP and token. Private. |
| `credentials.json` | Pairing keys for each PS5. Private. |
| `state.json` | Sessions in progress (survives a restart). |
| `helper.log` | What the helper did and why. First place to look. |

## Limits

- **The PS5 must stay on the café network.** Unplugging its network cable lets a
  woken PS5 be used without paying; the dashboard shows it offline when that
  happens. Put PS5 network cables out of customers' reach.
- **A customer can't be stopped from using a PS5 the helper cannot reach** (helper
  PC off, router down). Keep the helper PC on.
- The helper PC must keep **correct time** (commands older than five minutes are refused).
- No on-screen warnings on the PS5 before time runs out.

## Developing

Runs straight from TypeScript on Node 22.18+ (no build step).

```
npm install
npm test          # signature, rules and end-to-end tests with a pretend PS5
npm run typecheck
```

The signed-command rules mirror `pc-lock-agent/PcLockAgent/CommandSignature.cs`
and `src/lib/stationCommandSigning.ts`; a test fails if the public key drifts
from the PC agent's or the website's signatures stop verifying.
