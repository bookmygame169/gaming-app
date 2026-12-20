# PC kiosk recovery checks

From the repository root with .NET 8 installed, run the following command.

```sh
dotnet run --project pc-lock-agent/AgentChecks -c Release
```

The checks compile the agent's session and MQTT code directly. They use a temporary directory, a manually driven timer in place of the WinForms event loop, and a local MQTT broker. No station credentials, café services or payments are needed. The process exits with an error if an assertion fails. Warnings about corrupt and expired files and the deliberate broker disconnect are expected.

## Windows acceptance checks

Use a dedicated test PC with the updated agent and website, a test café, and a test wallet. Record the agent version, Windows and WebView2 versions, display scaling and results. Keep customer information and credentials out of the report.

- [ ] Start offline. The built-in lock screen remains usable. Restore the network and check that the web kiosk takes over after a successful handshake. Repeat with a test page that loads but does not signal readiness. Verify the built-in screen remains and the agent retries after about 30 seconds.
- [ ] Start a short paid test session. Disconnect the broker, check for the offline indicator, and let time expire. Verify the PC returns to the lock screen once. Reconnect and verify the owner dashboard and PC agree before starting another session.
- [ ] Restart the agent mid-session. Check that the original deadline survives downtime. Add time once and verify the updated deadline survives another restart. Repeat with an expired session and confirm the station stays locked.
- [ ] Open a direct game, then a launcher-based game. Check game focus and return to menu after closing each. Try a missing game and a second game while one is running. Confirm the menu explains the problem. Test a short-lived game followed immediately by another launch.
- [ ] Switch between two test customers. Confirm the previous name, wallet, cart, messages and launch notifications disappear. Verify a time extension for the same booking leaves that player's screen intact.
- [ ] Use the test wallet to buy time and check the receipt, station clock and dashboard agree. Test the counter confirmation path separately. Verify a cancelled food order refunds once.
- [ ] Repeat the lock and payment flow at 100% and 125% Windows scaling. Check that payment and power buttons stay accessible and the second monitor returns to its locked display on expiry.

## Window switching on a Windows test station

- Open a game from the web kiosk. Press Win+D, then check that BookMyGame appears and the game stays open. Repeat with Ctrl+Alt+D on a keyboard with its Windows key disabled.
- Open an app from the kiosk, return to the menu and switch between the game and app using the bottom strip. Check that the strip stays hidden during fullscreen play.
- Close the focused game with Alt+F4. Verify that the session and app remain available. Close the app using × and cancel a save prompt. Verify the app stays open for more than six seconds.
- End the test session. Confirm the next session starts with no buttons from the previous player and the Windows desktop remains hidden.
