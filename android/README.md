# Android app against computer players (offline)

A standalone Android APK of Terraforming Mars: the game server, its database,
the web client, the computer players and a Node.js runtime, all inside one app.
Nothing talks to the network, so it plays on a plane. Every game is one person
on this phone against 1 to 4 computer players.

It is the sister of the app on the `automa-android` branch (one person against
MarsBot) and installs beside it: its id is
`it.zerko.terraformingmars.tournament`, its name "TM Tourney", its icon
blue, and it has its own saved games.

## How it works

```
APK
├── lib/<abi>/libnode.so          nodejs-mobile v18.20.4 (a Node.js built for Android)
├── lib/<abi>/libnative-lib.so    JNI glue: NodeRuntime.startNode() → node::Start()
├── assets/fonts/                 the Ubuntu font the page links from Google Fonts (see below)
└── assets/nodejs-project.zip     unzipped into the app's files dir on first launch:
    ├── main.js                   launcher: polyfills, env, chdir, require('./server.js')
    ├── server.js                 the game server, esbuild-bundled into one file
    ├── botThread.js              a thread in which a computer player thinks
    ├── build/                    client: index.html, main-<hash>.js, chunks/, client-<hash>.css
    ├── assets/                   images, fonts, bot/bot.wasm (the computer players)
    └── db/files/                 the LocalFilesystem database (created at runtime, kept across updates)
```

- `MainActivity` picks a free port, unpacks the project out of the APK (only
  when the app version changed; `db/` is left alone), starts Node on its own
  thread and shows a full-screen `WebView` on `http://127.0.0.1:<port>/` once
  the server answers. The last page is remembered, so reopening the app lands
  back in the game. Back navigates the WebView; links off the server open in
  the system browser. A game page has no links out of it, so the round
  button in the bottom-right corner opens a menu: the main menu (`/`), the
  saved games (`/games-overview?serverId=offline`, one join link per seat),
  "Delete a saved game" (`SavedGames.java` restarts the app and removes that
  game's files before the server starts, which has its games in memory),
  the admin panel (`/admin?serverId=offline`, with the stats and metrics
  pages for debugging) and the diagnostics bundle.
- The WebView never goes to the network. A page draws nothing until its
  stylesheets load, and the game's `index.html` links the Ubuntu font from
  Google Fonts, so on a connection that does not answer every page change
  hung until the network timed out. `OfflineRequests` answers every request
  that is not for the local server: the Google Fonts stylesheet and font
  files come from `assets/fonts/` (what Google Fonts serves a current
  Chrome, under the Ubuntu Font Licence in `UFL.txt`), anything else gets an
  empty 404 at once and a line in the app log.
- Nothing shown in the app leads off the phone. `offline-links.js`, put into the
  packaged page, hides links of words to other sites (and to the pages only the
  public server has), leaves their pictures, and hides the help page's
  rulebooks tab. The client built with `TM_BOTS_ONLY` has no "Report a bug".
- `build-apk.sh` runs `smoke-test.sh` on the packaged game before it makes the
  APK, with `node@18` and `no-network.js` preloaded: the build fails when the
  server or a computer player reaches for anything off the device, when the
  page or the client loads something from off the phone, or when the game no
  longer runs on the Node version of the app.
- The server runs the code of the game checkout, configured through the
  environment the launcher sets: `HOST=127.0.0.1`, `LOCAL_FS_DB` (the
  JSON-files database), `NODE_ENV=production`, `SERVER_ID=offline` (fixed,
  so the admin button works; the server only listens on the phone's own
  loopback), `ONLY_THIS_DEVICE=1` (no seat gets a password, and
  `api/savedgames` lists the saved games to deal again), `GZIP_SAVES=1` and
  `LOG_BOT_TIMES=1` (one log line for each thought of a computer player).
- `vite.config.mts` defines `process.env.TM_BOTS_ONLY`, off by default. When
  it is `1`, the create-game page is `BotsCreateGameForm.vue` (one person,
  computer players with their levels, and only the boards, expansions and
  options that computer players can play, taken from
  `validateNewGameConfig.ts`, in the order and words of the website's form),
  the settings of the last game are kept unless "Remember" is switched off,
  and the start page hides links to other sites. `build-apk.sh` always builds
  the client with the switch on.
- The computer players are the server's own (`src/server/bot/`): their program
  is `assets/bot/bot.wasm` and they think in threads, one fewer than the
  phone's processors and at most 6, for up to 8 s a question. When Android
  stops the app, the next start loads the game and they go on.
- The server listens on port 8386, or any free one when that is taken. A page's
  storage in the browser belongs to the port, so preferences such as the
  language are kept only while the port stays the same.
- A WebView older than Chrome 110 lacks a few methods the client uses, and a
  page would stay blank there: `build-apk.sh` puts `webview-polyfills.js` into
  the app's `index.html`. The same file stands in for notifications, which no
  WebView has and whose absence would log an error on every turn.
- A WebView drops downloads without a word, so `save-files.js` in the app's
  page hands a text file (the computer players' thoughts, in a replay) to the
  app, which asks where to save it.
- The app's round menu button lies in the bottom right corner, over the history
  and replay panel. `corner-button.js` in the app's page moves the panel above it.
- nodejs-mobile only ships Node 18, so `main.js` polyfills the ES2023
  array methods (`toSorted` and friends) the server uses, and `build-apk.sh`
  bundles the server with esbuild because Node 18 cannot `require()` the
  ESM-only packages (`uuid`, `html-escaper`, `ansi-escape-sequences`) the
  server depends on. It also gives `crypto` to the server as a global. The
  native database drivers (`pg`, `better-sqlite3`) are replaced by empty
  stubs; the app never uses them.

## What the app leaves out

Everything else of the website is there. Both offline apps should match this.

| Where | Left out | Why |
| --- | --- | --- |
| Create game | Number of players, solo options (63 TR) | One person, against 1 to 4 computer players |
| Create game | Expansions, fan-made ones and their options (World Government, Venus, Preludes, CEOs, Merger, negative Global Events, Colonies lists) | Computer players only know the base game with Corporate Era, which is always on, so "All" and "Corporate Era" are gone too |
| Create game | Boards other than Tharsis, Hellas and Elysium; shuffled map tiles; random or chosen milestones and awards; custom corporation list; included cards; two corporations; fast mode; "Beginner?" | Computer players cannot play them |
| Create game | Escape Velocity | Computer players do not play against the clock |
| Create game | Player passwords, incognito, judge link, Require login | Only this device can reach the game |
| Create game | Upload and download of settings | No files to exchange; the last settings are remembered |
| Create game | Changelog and Discord links, the wiki's (i) links | Need the network |
| Start page | How to Play, Board game, About us, Whats new?, Discord, source code | Need the network |
| Help | The rulebooks tab | Holds only links to other sites |
| Preferences, every page | "Report a bug" | Needs the network |
| Game, end of game, replay, cards list | Words that link to other sites, `/proposal` or `/rulings` (a linked picture stays, without the link) | Need the network or the public server |
| Game, end of game | The warning that old games are deleted | The phone keeps games until you delete them |

## Building

Prerequisites:

- Node from the game checkout's `.nvmrc` (`nvm use`), `curl`, `unzip`.
- JDK 17 or newer (`keytool` comes with it).
- An Android SDK at `ANDROID_HOME` with `cmdline-tools/latest`; the script
  installs `platforms;android-35`, `build-tools;35.0.0`, `ndk;27.2.12479018`
  and `cmake;3.22.1` through `sdkmanager` when they are missing (about 3 GB).
- The build uses this checkout; `MAIN_CHECKOUT=/path/to/checkout` builds
  another one.

```bash
export ANDROID_HOME=~/android-sdk
android/build-apk.sh                  # npm ci + npm run build in the checkout, then the APK
SKIP_GAME_BUILD=1 android/build-apk.sh   # reuse node_modules and the server build; styles and the client are rebuilt
ANDROID_ABIS=arm64-v8a,x86_64 android/build-apk.sh   # add an emulator ABI (about 65 MB more)
```

The APK lands in `android/out/` as `tm-tournament-<date>-<game sha>-<abis>.apk`
(and a copy named `tm-tournament.apk`). The first build downloads
Gradle, the Android Gradle plugin and the nodejs-mobile zip (57 MB, cached
in `android/.cache/`).

`android/smoke-test.sh` boots the assembled project (`android/build/nodejs-project`)
with the `node` on PATH and the network refused, fetches the client bundle, plays
a generation against a computer player, restarts the server while the computer
player thinks and checks that the game goes on. It fails when the computer
player's program did not play. `build-apk.sh` runs it under Node 18.

### Signing

Android installs an update only over an app signed with the same key. The
build signs with `android/keystore/release.jks` (gitignored) and generates
that keystore on the first run; keep it, or pass your own through
`ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and
`ANDROID_KEY_PASSWORD`. For CI, store the same keystore in the repository
secrets `ANDROID_KEYSTORE_BASE64` (`base64 -w0 release.jks`),
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`;
without them every CI build signs with a fresh throwaway key and the phone
needs an uninstall before it takes the next one (saved games go with it).

## Installing and playing

1. Copy the APK to the phone (or open the release link in its browser) and
   open it; allow installs from that source when Android asks.
2. Start the app; the first launch takes a few seconds longer while it
   unpacks the project. Create a game: choose how many computer players, their
   levels, the board and the options.
3. The round button in the corner is the way out of a game page: "Main
   menu" for the start screen, "Saved games" to get back into a game.
4. The client is laid out for a 1260px desktop viewport and is scaled to the
   screen; pinch to zoom. A tablet, or a phone in landscape, is the
   comfortable size.

Saved games live in the app's private storage
(`/data/data/it.zerko.terraformingmars.tournament/files/nodejs-project/db/files/`) and
survive app updates; uninstalling the app deletes them.

## Getting logs

Tap the round corner button and choose "Share diagnostics" (the screen
shown when the server fails to start has the same button), then pick where
to send the zip: mail, Drive, a chat. It holds everything needed to
troubleshoot:

- `logs/server.log` (and `.1`): the game server's own output, which
  `main.js` keeps on disk next to the database, rotated at 2 MB.
- `logs/app.log`: the Android side (project install, server start, WebView
  console messages such as client-side JavaScript errors).
- `logcat.txt`: this process's logcat lines, including native crash
  information when the runtime itself died.
- `info.txt`: app version, Android version, device, ABIs, memory page size,
  processors.
- `bots.txt`: how strong the computer players were on this phone: the number of
  thoughts, their mean time and work (imagined games), why they stopped, and
  how many stopped by time instead of work. A thought that stopped by time had
  less work than the computer player wanted.
- `games/*.json`: the saved games, so a state can be reproduced.

Both log folders survive app updates. With a computer, `adb logcat -s
TMTournament` shows the same output live.

## Known limits

- **Node 18.** nodejs-mobile's newest release is v18.20.4 (October 2024).
  Anything in the server that needs a newer runtime shows up as a crash in
  logcat at start; add the missing shim to `nodejs-project/main.js`.
- **4 KB page size only.** The prebuilt `libnode.so` is aligned for 4 KB
  memory pages. Devices whose kernel runs with 16 KB pages (a setting some
  Android 15+ devices ship with) refuse to load it; there the fix is a
  nodejs-mobile rebuild with 16 KB alignment, which this repo does not do.
- **One runtime per process.** Node cannot be restarted inside a process,
  so the app keeps one server for its lifetime. Android may kill the app in
  the background; the next launch starts a fresh server and reopens the
  last page. Every action is saved to disk before it is acknowledged, so
  nothing is lost.
- **Desktop-sized UI.** The app does not restyle the client for phones.
- **Storage grows with every game.** Every move is kept as a whole save, so
  that replays and rewinds work. Gzipped, a finished game takes a few MB; the
  menu's "Delete a saved game" gives them back.
