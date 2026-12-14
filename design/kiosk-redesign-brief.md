# Kiosk redesign brief: BookMyGame café PC screen

Redesign the full-screen kiosk that runs on every PC in an Indian gaming café. Make the UI clearly better: more polished, easier to scan from a gaming chair, more premium. Keep everything it does.

Live demo (no sign-in needed):
- In a session: https://www.bookmygame.co.in/kiosk?demo=session
- Locked PC: https://www.bookmygame.co.in/kiosk?demo=locked

## Who uses it
- Customers (mostly 16–30) at a café PC, sitting about 70 cm from a 24–27" monitor, usually with a mouse and sometimes with a controller.
- Screens: 1920×1080 most often, also 1600×900, 1366×768 and 1280×720. No phones.

## Brand (keep it)
- Near-black background #0b0b0c, cards #111113, text #f2f0ea.
- Accent lime #d8ff3c; second accent orange #ff5c2b for alerts, tournaments and wallet.
- Square edges everywhere (no rounded cards), bold uppercase labels with wide letter spacing, heavy black headings.
- Prices in rupees (₹), times in India time.

## Screens and what each must do

1. **Lock screen** (PC not in use). PC number in huge type, a QR code to scan and pay ("Scan → Pay → Play" steps), time packs (1 h ₹60, 2 h ₹110, 5 h ₹250 "Best value"), "Pay on this PC" button, latest café news and next tournament, Restart / Shut down. Background is a collage of game art.
2. **Top bar** (always shown in a session). Nav tabs: Home, Games, Shop, News (with unread count), Awards (points). Right side: Settings, Help, one clock showing time left (turns orange under 10 minutes; opens "Add time"), wallet balance, and the customer's avatar.
3. **Home.** Welcome with time left, Continue playing (recent games), the café's featured banner, top games, apps, latest news and challenges in progress.
4. **Games and apps.** Grid of game covers with genre filters, search ("try cs2 or gta"), launch on click. Games without cover art get a generated poster (colour from the name, the name in big type).
5. **Add time.** Buy more time from the wallet or add it to the bill; packs with price per hour.
6. **Shop.** Food and drinks with photos, categories, cart, coupons, pay from wallet or add to bill, order status (sent, accepted, on the way, delivered) and cancel.
7. **News.** Lead post with a large picture, more posts as cards, upcoming tournaments with date, prize and entry fee; open a post full-screen.
8. **Awards.** Points, level, badges by group with the next badge to earn, challenges with progress %, rewards to redeem (free drinks, discounts) with progress bars.
9. **Settings.** Quick setups (Competitive, Late night, Café default); display (brightness, night light), sound (output device, volume, mic, test sound), mouse (speed, acceleration, left-handed, double-click, scroll). Everything resets when the session ends.
10. **Help.** One-tap requests to staff (Come to my PC, Controller or headset, Game won't start, Internet is slow, Water), do-it-yourself links, quick fixes, and a chat with the counter showing sent/seen and wait time.

## What to improve
- Visual hierarchy: what matters most on each screen (time left, the next action) should stand out at a glance.
- A consistent spacing and type scale across all screens; tighter, more premium cards.
- Richer use of game art without hurting legibility.
- Better empty and loading states (no news, no orders, no art).
- Motion: subtle, fast transitions; nothing that gets in the way of launching a game.
- Comfortable to read from the chair at 1366×768 as well as 1920×1080.

## Please do not
- Copy any competitor's screens or wording (NOLAG, ggLeap, etc.). Our own style only.
- Change the brand colours or add rounded corners.
- Drop any feature listed above.

## What I'd like back
High-fidelity designs at 1920×1080 for every screen above (and the lock screen at 1366×768), plus the shared components: top bar, cards, buttons, tabs, sliders, toggles, badges, and the type and spacing scale.
