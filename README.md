# ◈ Lookout

**Minecraft Java 26.3 · Android / Termux · Headless · SQLite**

I wanted to leave my phone screen off while my gold farm ran. Somewhere along the way, the farm acquired a security department, a mapping team and a board of directors.

The board is one person. The person is asleep.

Lookout keeps a Java account connected, draws a live map in your phone’s browser and records what the server lets that account see. Close the browser and the night shift carries on in tmux.

## The night shift

| Department | Actual job |
| --- | --- |
| **Live Map** | Pan across received terrain, zoom to spawn and follow a visible player. |
| **Detection Logs** | Search visits by player or date. Export CSV or JSON for the quarterly meeting. |
| **Movement History** | Replay up to 24 hours at a time. Gaps stay blank when someone leaves view. |
| **Geofences** | Draw the bank perimeter, set height limits and decide who has a key. |
| **Alerts** | Send selected events to Discord. Give the doorbell a cooldown. |
| **Settings** | Choose sampling and retention, delete records and copy a monitoring notice for the SMP. |

## Already installed?

```sh
mcafk status
mcafk map
```

The map opens on the same phone. Its private URL changes when the process restarts. Treat it like a key to the bank.

## Fresh installation

Use a server that permits the features you intend to run. Check its rules for AFK clients, monitoring and Guard separately. Tell members what you record and who can see it.

Tested on ARM64 Termux with Node 26. Android alerts also need the matching Termux:API companion app. Start with an empty installation path.

```sh
pkg install git gh nodejs tmux curl tar util-linux termux-api
gh auth login
gh repo clone Noahcode-ux/Lookout "$HOME/minecraft-afk"
cd "$HOME/minecraft-afk"
sh bootstrap.sh
ln -s "$HOME/minecraft-afk/mcafk" "$PREFIX/bin/mcafk"
mcafk setup
mcafk login
```

Bootstrap downloads two pinned protocol archives, verifies their checksums and runs a local Java 26.3 connection test. Setup asks for the server address. The account field is a local label. Sign in on Microsoft’s device-code page and keep the code private.

Park the character somewhere safe in Minecraft, then log out of the graphical client. Pick **one** shift.

| Command | Shift |
| --- | --- |
| `mcafk start` | Regular client with chat and manual controls |
| `mcafk camera` | Stationary observer that disconnects when health drops |
| `mcafk guard` | Stationary observer with limited healing and hostile-mob defense |

Run `mcafk map` to open Lookout. Use `mcafk stop` before logging in to play. To resume Guard, run `mcafk guard` again. The restart command selects regular mode.

**Guard cannot guarantee survival.** The inventory restoration department is still just a very patient server admin.

## First day at the bank

1. Open **Geofences** and create a restricted zone. Tap two opposite corners on the map, or enter X,Z pairs manually.
2. Add Y limits if the public sidewalk happens to be on the vault roof. Add authorized UUIDs and save.
3. For optional Discord delivery, run `mcafk webhook set` in Termux. Paste the URL at the hidden prompt, then enable the events you want in **Alerts**.
4. Review **Settings**. Defaults are one sample every five seconds and seven days of history. Share the disclosure with your SMP.

## What stays on the phone

The dashboard listens on loopback. Account sessions, configuration, webhook credentials, logs and SQLite history live under the ignored `private/` directory. Keep exports private too. Enabling Discord sends selected event details to your chosen channel.

Terrain can extend farther than player tracking. A missing marker means visibility ended. Only a server-announced departure confirms a logout. A pair of dots near the vault proves exactly one thing. There were two dots near the vault.

## Maintenance

- `mcafk help` lists commands. `mcafk logs -f` follows connection events.
- `node lookout-test.js` checks detections, zones, history and mocked Discord delivery.
- `node test.js` runs the Java 26.3 loopback test without a Microsoft account.
- [Operator guide](GUIDE.md) covers Android power settings, alarms, Guard behavior, protocol pins, data retention and the remaining tests.

*Quarterly earnings remain unverified. Lookout can count sightings. It cannot audit a hopper.*
