# What still needs checking

Everything below is written and pushed but not yet proven. Kept here so it does
not get lost between working sessions.

Last updated: 2026-12-15

---

## Needs a Windows PC

### Never run at all

- [ ] **PC management from the dashboard** - added 2026-12-15. Compiles,
      never run on Windows. Needs migration 20261215140000 applied. On two
      PCs with the new agent:
      - the dashboard's PC card shows time left while a session runs;
      - Manage → Restart and Shut down work on a locked PC, and are refused
        (greyed out, and by the agent) on one in use;
      - a 60-minute staff unlock: Add time +15 and Remove time -5 change the
        clock on the PC; removing more than is left locks it;
      - Scan games: "Scanned for installed games" appears in the log at once;
      - Message: the text shows on the PC's chat;
      - Power on: shut one PC down, press Power on, and it starts. Needs
        Wake-on-LAN on in its BIOS and network card, a wired connection, and
        another PC on. The log of the PC that sent it says "Sent the wake
        signal";
      - Rename shows the new name; Remove hides the PC and its heartbeats are
        refused; Restore brings it back.
      - Benchmark on a locked PC: within ~10 s the panel's Details show the
        graphics card, processor, memory, free space and a CPU score;
      - Details list the Steam account signed in, and a game downloading in
        Steam appears under Downloads with its progress (updates every ~2 min);
      - Sign out on a locked PC signs Windows out and auto sign-in brings it
        back locked (refused while in use);
      - Guest session: the PC unlocks with no countdown, the dashboard shows
        "Guest · Xm" counting up, and Lock ends it.

- [ ] **Game icons and moved games** - added 2026-12-15. Compiles, never run
      on Windows. On one PC, restart the agent and check the log and kiosk:
      - Steam games show their own art, never the Steam logo (look for
        "Using Steam artwork" lines, including ones from a hashed subfolder);
      - a Steam game added while the agent runs gets its picture within about
        5 minutes ("found N of M missing pictures on a second look");
      - icons look smooth, not jagged;
      - change one game's path in the dashboard to the wrong drive letter
        (C: instead of D:): it stays on the menu and the log says "found it
        at ...", and it launches;
      - the log shows "watching for 'cs2', from the known games" (or similar)
        for well-known games the café list names differently.

- [ ] **Web kiosk (`"webKiosk": true`)** - phase 1 of the new screens, added
      2026-12-14. Compiles, never run on Windows. Turn it on in
      appsettings.Local.json on ONE PC, restart the agent, then check:
      - the lock screen shows the new page (big station name, QR, prices) and
        the QR opens the pay page on a phone;
      - paying unlocks it and the new session screen shows name, wallet,
        session clock and time left;
      - tapping a game launches it; Win+D brings the page back; "Back to"
        returns to the game;
      - **after playing a game and coming back, the page still draws**
        (the menu goes see-through during play - the riskiest part);
      - Add time, End session, Pay on this PC, Restart and Shut down work;
      - with the internet unplugged at boot, the OLD screens show instead,
        and the page appears by itself within a minute of reconnecting;
      - right-click, Ctrl+P, F12, Ctrl+N and Ctrl+L do nothing on the page.
      If WebView2 is missing, agent.log says so and the old screens stay.
      Phase 2 (games library, 2026-12-14):
      - Steam games show their tall cover; others show their icon on a
        coloured card; agent.log says "sending N icons and M covers";
      - a cover link set in the dashboard shows instead, without a restart;
      - "Popular on this PC" appears once a game has been started twice
        (counts live in launch-stats.json next to agent.log);
      - the Games tab: typing goes straight into search, "cs" finds
        Counter-Strike 2, Esc clears it;
      - clicking a game shows "Starting…" until it runs; the running game's
        tile says Playing and clicking it goes back to the game.
      Phase 3 (food and drinks, 2026-12-14) - needs a booking live on the PC:
      - "Food & drinks" lists in-stock items from the dashboard's inventory;
      - a coupon with a money discount applies; a game-time-only code says so;
      - Order -> the dashboard shows it under ORDERS FROM PCS with a beep;
      - Accept -> stock goes down and the items appear on that booking's
        bill (with the discount already off); the PC shows "Confirmed";
      - Reject and the PC's own Cancel change nothing on the bill or stock;
      - with no booking on the PC (membership only), the shop says to order
        at the counter.
      Phase 4 (news and chat, 2026-12-14):
      - a post added under Stations -> Games -> "News on the PCs" shows on
        the lock screen (2 newest) and Home (3) within 5 minutes; one with
        an end date disappears after it; upcoming tournaments show too;
      - Help -> a quick message appears on the dashboard under MESSAGES
        FROM PCS with a beep; a reply shows on the PC as a pop-up and a
        badge on Help;
      - after the session ends and a new one starts on that PC, the chat
        starts empty.
      Phase 5 (rewards, 2026-12-14) - needs loyalty switched on and a
      booking with the customer's phone on the PC:
      - a "Rewards" tab with the points count appears; with loyalty off it
        does not;
      - points match the dashboard's Loyalty tab; the bar shows how many
        more for the next reward;
      - Claim -> the dashboard shows it under REWARDS CLAIMED ON PCS with
        what to hand over; Accept takes the points (check Loyalty);
      - claimed points are held while waiting, so they cannot be claimed
        twice; Reject and Cancel give them back.
      Phase 6 (settings, 2026-12-14) - needs a new agent build on the PC:
      - the sliders button in the top bar opens Sound and Mouse;
      - picking Headphones moves game sound there; volume and Mute work
        and match the Windows volume icon;
      - pointer speed and "Enhance pointer precision" change the mouse at
        once, also inside a game started afterwards;
      - when the session ends (End session, time up, staff lock), output,
        volume, mute and mouse go back to what the PC had when the agent
        started; agent.log says "PC settings put back";
      - on the lock screen the settings cannot be changed.
      Awards (2026-12-14) - website only, no new agent build needed:
      - the "Awards" tab shows level, hours, visits and week streak that
        match the customer's completed bookings (dashboard > Customers);
      - badges, and this month's leaderboard with first name + initial;
      - dashboard > Loyalty > "Challenges on the PCs": add one, it shows on
        the PC; once finished (after the session is marked complete) Claim
        pays the points once, and a second claim is refused;
      - with loyalty off: challenges show but say ask at the counter, and
        there is no Prize vault section.

- [ ] **`AllowDevExit = false` build** — now the default. With the escape chord
      gone, does the machine still behave, and is the admin account still
      reachable? The way out is Ctrl+Alt+Del → Sign out; Windows reserves that
      key at kernel level and only the Task Manager entry on that screen is
      disabled. Worth confirming once, deliberately, before a customer does it
      by accident.
- [ ] **`MENU.bat`** — never opened.

### Written but never exercised

- [ ] **Restart / Shut down from the lock screen** - each asks once in a dark
      box over the lock screen (no Windows message box, no password) and the
      taskbar never shows while it is up. Esc and Cancel back out.
- [ ] **Lock screen smoothness** - the moving ticker should now slide rather
      than step, and the first tap on Pay Now should open straight away.

- [ ] **Win+D back to the menu** - start a game, press Win+D. The menu should
      come up over it with the game still running, and the game should be in
      the strip along the bottom. Tap it to go back. Try it with a fullscreen
      game and a windowed one, and try Ctrl+Alt+D too. Pressing D on its own
      in-game must do nothing unusual. On the lock screen, Win+D must do nothing.
- [ ] **Sound button** - on the menu, tap SOUND, pick headphones, check sound
      moves. Do it as the customer account, not admin. Plug headphones in while
      the menu is closed, then press Win+D: the button should show the new one.
- [ ] **Signed commands** - Unlock/Lock from the dashboard still work after
      the website has STATION_COMMAND_SIGNING_KEY; tools\unlock.bat no longer
      does anything.

- [ ] **Second monitor** — needs a two-screen PC. The covers are now rebuilt
      when displays change, so the case to try is plugging a monitor in *while*
      the PC is locked, not only booting with two.
- [ ] **Automatic re-lock at expiry with a real booking** — only ever watched
      with the 90-second dev chord, which no longer exists in a default build.
- [ ] **Session survives a restart** — seen working once in a log, never
      deliberately tested. Note this could not have worked on the customer
      account before 2026-08-14: `session.json` was written to a folder that
      account cannot write to.
- [ ] **Warning banner over a fullscreen game** — a game in exclusive fullscreen
      may paint over it. Known risk, unmeasured.
- [ ] **Auto-update installing itself** — the version file and download URL were
      checked by fetching them, and the build asserts the version is stamped
      into the exe. Nothing has watched a PC update on its own yet.
- [ ] **Browser tile** — Chrome detection and the incognito session are written
      and have never been clicked.
- [ ] **Installed-game detection** — whether a game the café owns is correctly
      shown, and one it does not is correctly hidden.

### Web kiosk, added December 2026

Each built and checked in the browser demo (`/kiosk?demo=session`), never on a
café PC with a real booking.

- [ ] **Add time from the wallet** - on a PC with a booking and a wallet that
      covers a pack, open Add time (top-bar clock, Home, Shop or Help) and pay
      from the wallet. The time left should jump at once, the wallet should go
      down by the price, and the dashboard booking should show the new end
      time. Tap pay twice quickly: only one charge. Try a pack the wallet does
      not cover: it should offer UPI / the counter instead, and Shop should
      not mark it Instant.
- [ ] **Settings on Windows** - as the customer account, try each one-tap
      setup (Competitive, Late night, Café default) and check the PC really
      changes: mouse acceleration off for Competitive, the screen dims and
      warms for Late night. The setup should show On afterwards. End the
      session and check everything is back to the café's settings.
- [ ] **Help chat both ways** - tap a request on the PC; it should appear on
      the counter screen. Open it there: the PC should show "Staff have seen
      it". Reply: the PC should show the reply and the quick answers. Leave
      one unopened for 3 minutes: the "wave at the counter" hint should show.
- [ ] **Game covers** - after "Find covers for all" in the dashboard, the PC
      should show the covers on Home, Games and the lock screen, and Steam
      games should get wide art behind the Home banner. A game with no cover
      (Valorant) should show the title card, not an empty box.
- [ ] **Checkout after wallet payments** - on a pay-at-the-end booking, add
      time from the wallet on the PC, then end the session in the dashboard:
      it should ask only for the rest, not the wallet part again.
- [ ] **Food from the wallet** - order with "Wallet" picked: the wallet drops
      at once and the dashboard order says "Paid from wallet". Accept it, end
      the session: checkout should not ask for it. Order again and reject it
      (or cancel on the PC): the wallet should get it back.
- [ ] **Shop photos** - add a photo to an item in Inventory; the PC's Shop
      should show it. Remove it: the icon comes back.
- [ ] **News** - post a tournament with a date and prize in the dashboard; the
      PC should show the date block, "Tomorrow" / "In N days" and the prize.

---

## Needs an action, not a Windows PC

- [ ] **Add covers and photos in the dashboard** - "Find covers for all" on the
      PC games (upload Valorant's cover by hand, it is not on Steam) and photos
      for the food and drinks in Inventory. The kiosk looks much better with
      them, and is designed to work without.

- [ ] **Set up the other stations.** The café has 4 PCs and 3 PS5s. Only `pc-01`
      has ever reported in, so 6 of 7 machines have no lock on them.
- [ ] **Point `NEXT_PUBLIC_AGENT_DOWNLOAD_URL`** at the published release on
      Vercel, then redeploy.

---

## Known gaps, not bugs

- **No way to pay from the lock screen.** There is no payment code in the agent
  at all. A customer asks at the counter and staff unlock from the dashboard;
  the screen now says so rather than showing a QR code that does not exist.
- **No crash handler.** An unhandled exception exits the agent, leaving the PC
  unlocked until the watchdog restarts it — up to a minute.
- **Safe Mode** bypasses the startup task. Needs a BIOS password on machines
  customers can physically reach.
- **Anyone with the admin password** can remove the lock. This defends against
  customers, not administrators.
- **No PS5 support in this agent.** It locks PCs only, so the 3 PS5 stations
  out of the 7 are not locked by it.

---

## Confirmed working

Recorded so nothing here gets re-tested unnecessarily.

- Lock screen covers the taskbar; Windows key, Alt+Tab, Alt+F4, Ctrl+Shift+Esc
  all blocked; Task Manager refuses to open and works again afterwards
- Game menu appears on unlock; launching a game keeps it inside the kiosk with
  no desktop visible; closing it returns to the menu
- Countdown runs with the correct duration from a real booking
- Unlock and Lock buttons in the owner dashboard control a real PC
- Agent connects to HiveMQ Cloud over TLS
- Heartbeats reach the website — `station_status` shows `pc-01` reporting
- The installer builds and installs
- `remove-everything.ps1` returns a machine to normal
- **Setup code flow end to end** — 16 codes issued and `pc-01` enrolled. This was
  previously listed as the biggest untested piece; it has run.
- **The three station migrations** are applied — `station_enrollments`,
  `station_status` and `station_unlock_log` all exist and hold rows.
- **The installer is published** to GitHub Releases under the `pc-lock-latest`
  tag, alongside a `version.txt` the updater reads.
