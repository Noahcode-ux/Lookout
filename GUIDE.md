# mcafk on Termux

Run mcafk setup to edit the private settings. Press Enter to keep a value.
The account field names a local cache. Pick the actual account on Microsoft's
page during mcafk login. Keep the code private. mcafk logout deletes local
sessions for this installation. Stop the client first.

Use the graphical client to park safely on solid ground and log out there.
mcafk start joins at the server-assigned position. It accepts server teleports
and has no walking, gravity simulation, protection, respawn or farm navigation.
A server lobby, currents, damage or other players can change what happens.
Run mcafk status to verify coordinates and health. Readings update every
five seconds and show the last server reports. CPU is averaged since startup.
Use mcafk attach for chat or commands. Ctrl-B then D detaches. Ctrl-C stops.
Use mcafk logs -f for connection events. Chat is excluded from files.
mcafk restart reconnects. mcafk stop exits and requests wake unlock.

Allow Termux background operation under EMUI App launch. Exempt it from
battery optimization if needed. Keep its notification active. Android can
still kill Termux. The wake lock is shared across Termux. Set wake to false
if another job manages it. After an abrupt kill check the Termux notification
and release an unneeded lock with termux-wake-unlock.

The initial installation uses suisarbre/node-minecraft-protocol at
3473413d32ee09af55aa77579000391be3bb9753 and suisarbre/minecraft-data
at 312f3cada17a7d9e2e1a1834fe26f17296163096 over minecraft-data 3.120.0.
The initial lockfile needs sh patch.sh after npm ci --ignore-scripts.
mcafk update checks for an official release supporting 26.3, tests it in
isolation and keeps a backup if switching. Do not run patch.sh on an
official installation. node test.js runs a local unauthenticated protocol
test. It never reads the account cache.

## Monitoring

mcafk nearby reports players whose entity positions the server sends within
64 blocks, measured in 3D. Server tracking distance and visibility rules can
limit detection. mcafk dashboard refreshes every five seconds. Ctrl-C exits
the dashboard. mcafk logs -f includes nearby arrivals, departures, connection
attempts and retry times.

An outage posts an Android notification. After 60 seconds offline, a 7.2-second
tone, vibration and notification repeat every 30 seconds. A permanent failure
starts the alarm immediately. mcafk silence mutes this outage until recovery.
mcafk stop also cancels the alarm. Playback already underway can finish.
mcafk alarm-test plays a short sample. Media volume and audio routing apply.
Termux:API needs notification permission and background operation.
Android killing Termux can also kill the alarm.

Edit radius, alarmDelay and alarmRepeat with mcafk config while stopped.
Delays are seconds. Set alarmDelay to 0 for immediate alerts. Increase the
radius only if the server sends enough player entities.

## Low health

The client closes the game connection immediately when the server reports
health strictly below lowHearts (default 5 hearts, or 10 health points).
It triggers a fresh emergency notification and repeating alarm even if a
previous network outage was muted. It stays offline until manually started.
Use mcafk silence to mute the alarm and mcafk logs to see the last position.
Check the location and recover safely before starting again. Network delay
or sudden damage can prevent the client from disconnecting in time.
Change lowHearts in mcafk config while stopped. Run node health-test.js for
a simulated emergency test without connecting to a server.

## Sign-in recovery

The background client reuses the local cache, renews expired credentials
through prismarine-auth and retries temporary profile or sign-in outages
with the network backoff. A 401 profile response triggers one Java renewal.
A server invalid-session rejection before joining can also trigger one
renewal. Repeated rejection or a required Microsoft sign-in stops the
client and triggers the action-needed alarm. If stopped for sign-in, run
mcafk reauth in an interactive Termux window. Complete any Microsoft prompt
privately. The command starts the bot after success. It does not clear
the cache. Use mcafk logout for an intentional account change.

The integration uses the pinned auth library's token managers. Run
node session-test.js after changing dependencies.

## Mob rates

mcafk mobs shows all tracked mob types. mcafk mobs -f refreshes every
five seconds. Ctrl-C exits the display and leaves the client running.
Alive counts currently tracked mobs without a death signal. Seen counts
new sightings, with a five-minute UUID cache (8192 entries) to reduce
repeat sightings. Dead counts death status or zero metadata health once
per tracked entity. Gone counts removals without either death signal.
Seen/m and Dead/m use the last five minutes or the available sample.
The first ten seconds after joining are excluded. A reconnect or respawn
starts a fresh sample. Visibility is limited by server tracking, view
distance and packet delivery. Sightings can be mobs entering view.
The report cannot measure gold reaching storage or attribute a kill
to the farm. It sends no additional gameplay packets.

## Lookout • Java browser map

While connected, run mcafk map in Termux. If Android does not open it,
mcafk map-url prints the private local address. Open it on the same phone.
The URL changes when the client process restarts. Keep it private.
North is up. Drag to pan, use + and − to zoom, tap a nearby player to
follow their marker and Center to return to your account. No game movement
or chat commands are sent by those map controls. Live data refreshes about once per second.
Terrain shows the highest non-air blocks of received chunks, using approximate
colors. It updates when the server sends chunks or changes to surface blocks.
Roofs may obscure lower floors. Player dots follow server tracking and the
configured nearby radius. The page uses no remote assets.

## Spawn coverage and activity

Open mcafk map, choose Mark spawn, then tap opposite corners. The midpoint
minimizes the maximum horizontal distance to that rectangle. Use the same
level as the plaza. The radius is an upper bound on player tracking, not a
guarantee. The server marker can be a world spawn or compass reference.
Selecting corners only changes the display. Monitoring follows the account.

The private activity feed samples visible players once per second, including
when the page is closed. It records entering/leaving view and pairs observed
within 5 blocks in 3D for at least 5 seconds. It excludes the observer and
does not establish intent, combat, trades or messages. mcafk activity and
the browser show the latest 60 events. private/activity.json retains up to
1000 events, pruning events older than 24 hours during monitoring. Ordinary
connection logs have their own rotation. The local URL grants access to
the feed and changes on restart. Keep it private.

## Stationary camera

With the client stopped, run mcafk camera and then mcafk map. This uses
your Java login. Stop with mcafk stop before joining through another client.
Camera mode does not send chat, eat or walk. The client requests disconnect
at the first reported decline in health. Damage may arrive too late to save
a character. Use a protected observation spot.

The overhead map starts fitted to all loaded chunks. Use Fit to restore
that view, pinch or use the +/- controls to zoom and drag to pan. Center
follows your position. Save view bookmarks the current map center and zoom
in this browser. Markers can include NPCs. The client requests 32 chunks
of view distance. mcafk status shows the distance the server reports.
Terrain availability and player tracking are independent. Use node
coverage.js to check the current terrain footprint while connected.

## Roster filter

Lookout removes one leading Bedrock dot for display and accepts 3–16
ASCII letters, digits or underscores. Profiles with missing or invalid
names stay hidden. A matching Java name adds [BE] to the Bedrock label.
The filter applies to player markers, nearby lists and activity history.
It does not change chat targets or verify that an account is human.

## Flock Guard

Use mcafk guard while logged out of the graphical client and with the
bot stopped. Guard is an opt-in stationary camera. The ordinary mcafk
camera still stops on the first health loss. Use mcafk stop then mcafk
guard to restart in this mode. mcafk restart starts the regular client.

Guard samples nearby players and hostile mobs within 12 blocks twice per
second. It logs motion at most once per five seconds. Motion alone never
triggers an attack. See mcafk status, mcafk logs -f or mcafk map.

After damage, Guard requires a recent server damage event pointing to a
currently tracked hostile mob. It only sends one counterattack against a
direct attacker within 2.8 blocks through clear air. It skips attacking if
another player is within six blocks, and uses an empty hand or plain axe.
It never seeks targets, chases or walks away.

Keep a plain golden carrot or cooked food in the hotbar and an empty slot
or plain axe for defense. At 18 hunger or higher the bot waits for natural
regeneration. Below that, it attempts one ordinary food that can reach 18.
The server must confirm hunger gain within 2.5 seconds and health gain
within eight seconds of the hit. Emergency exits trigger an alarm and
block automatic reconnect. These include unknown or player damage, six
hearts or less, a hit costing three hearts or more, another hit within
ten seconds, lack of suitable food, failed healing and connection loss
during recovery. The configured low-health threshold still applies.
Damage, lag or server disconnect delays can defeat these precautions.

Offline checks: node guard-test.js and node health-test.js guard.

## Lookout monitoring

Run `mcafk map` in Termux with the Java client running. The dashboard binds
only to 127.0.0.1 on port 18763. Its private session URL grants access to
live positions, history, settings and controls. Keep it on this phone.
Remote serving is disabled. Do not forward the port or share the URL.
Use Settings → Copy notice to disclose monitoring to SMP members.
Review the notice again before enabling Discord. Lookout never posts it automatically.

- **Live Map** preserves terrain, server markers, player follow, pinch zoom,
  camera bookmarks and spawn planning. Totals use the phone's local day.
  Uptime measures the current connection. Only server-tracked player entities
  inside the configured 3D radius contribute. Server visibility can be smaller.
- **Detection Logs** accepts a name fragment, exact UUID, local date and
  event type. CSV and JSON download all matching pages. Timestamps in
  exports use UTC and durations use milliseconds. A measured range crossing,
  lost visibility, server-announced logout and interruption of the observer
  are separate events. Tab-list removal alone cannot prove a disconnect.
  A standard translated logout within three seconds can confirm a visibility
  loss. Custom server messages may leave it unconfirmed. Durations measure
  observed visits. A crash can leave an unknown duration.
- **Movement History** loads a 5-minute, 15-minute, 1-hour or 24-hour window.
  Pick a dimension and optional local end time, then load trails. Toggle
  individual names, drag the timeline or play at the selected speed.
  Points are observations. Lines connect samples from one visit only.
  They cannot establish the exact route between samples. Terrain is current.
  Large windows on a busy spawn use more browser memory.
- **Geofences** supports up to 100 zones. Use Draw on map and tap points,
  or type one X,Z pair per line. Supply opposite rectangle corners, a
  circle center and point on its rim, or 3–64 ordered polygon vertices
  without repeating the first. Boundaries and optional Y limits are inclusive.
  Restricted zones have red fill and public zones green. Choose an outline
  color. Prefer UUIDs for authorization. Names ignore case and Bedrock
  names require their original dot. Creating or editing a zone establishes
  occupancy without generating an artificial crossing. Visibility loss
  removes occupancy without claiming a physical exit.
- **Alerts** lists recent delivery outcomes. Run `mcafk webhook set` in
  Termux and paste a standard HTTPS Discord webhook at the hidden prompt.
  Never put the URL in a command argument. Enable Discord in Alerts and
  save your event choices. Restricted zones have separate entry and exit
  switches. Unauthorized entry is red, restricted exit green, and general
  sightings or unexpected connection changes blue. Delivery shares in-game
  names, coordinates, dimension, timestamps, zone and authorization where
  applicable. Intentional stops are silent. Cooldown defaults to 60 seconds
  per event, UUID and zone. Transient failures retry up to five total attempts.
  Delivery can resume on restart. A lost HTTP acknowledgment can cause a
  duplicate. Disabling delivery cancels pending sends. Use
  `mcafk webhook remove` to remove the private file. Re-enable after rotation.
- **Settings** changes the sample interval (1–300 seconds, default 5) and
  retention (1–365 days, default 7). Old records are pruned on startup,
  hourly during operation and upon settings changes. Shortening retention
  removes older rows immediately. Type DELETE when prompted to erase
  selected records. Clearing detections also clears delivery history and
  the legacy activity feed. Local deletion cannot remove downloads or
  messages already delivered to Discord. Connection logs rotate separately.

### Storage and verification

This installation uses Node 26 with built-in node:sqlite. No database
daemon or external dashboard service is required. The first run creates
private/lookout.sqlite at schema version 1 with WAL and indexed tables.
Observation writes normally batch once per second. Stop the client before
backing up the private database and its sidecars. The webhook stays in
private/discord.secret with mode 0600. Storage is for one SMP per installation.
The old activity feed remains separate. No historical paths are reconstructed.

Run `node lookout-test.js` for temporary database and mocked delivery tests,
`node monitoring-test.js` for entity tracking and `node test.js` for the
Java 26.3 protocol loopback. For the optional simulated DOM test install
`npm install --prefix private/ui-test --ignore-scripts jsdom@26.1.0`
and run `node ui-test.js`. It uses an isolated local server and stub canvas.
With a connected client, `node browser-check.js` and `node atlas-check.js`
check local access restrictions and the live terrain feed.
