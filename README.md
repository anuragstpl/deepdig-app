# Deep Dig

A mining game for Android and iOS. Your digger starts at the surface, next to the assay
office, the fuel station, the workshop and the museum. Hold ▼ to drill down, ◀ ▶ to drill or
drive sideways, ▲ to fly back up the shaft on the thrusters. Ore you drill goes into the hold:
coal and copper near the top, then iron, silver, gold, rubies, emeralds, diamonds and, at the
very bottom, starstone. Bring it up, sell it, fill up the tank and repair the hull.

The mine is 24 cells wide and 600 deep, in seven layers: topsoil, clay, stone, granite, deep
rock, magma rock and the core, each needing a better drill. The deeper it gets the darker it
is (the headlight lights a few cells round the digger), with caves, gas pockets that dent
the hull, lava, boulders, and falls that hurt. Run out of fuel and you're towed up, with half
the hold spilled on the way; wreck the digger and the hold is lost.

Twelve treasures are buried one to each band of depth, from an old horseshoe to the Heart of
the Earth, for the museum. Coins buy a better drill, fuel tank, cargo hold, hull and headlight,
and a crew of miners who dig while you're away. Once a mine has gone 150 m deep you can open a
new one: full of fresh ore, worth a quarter more each time, keeping your coins and digger.

The rules live in the Rust core: the mine made from its seed, every step the digger takes
(digging, driving, flying, falling), the hold, fuel, hull, the surface, upgrades, miners,
treasures and new mines.

Free, with ads from Google AdMob: a banner at the surface and in the menus (never while
digging), an optional video to double a sale, fill the tank when stranded or beam straight
up, and an occasional full-screen ad after a sale (at most every third).

Built with [Tauri 2](https://tauri.app): a Rust core shared by Android and iOS, and a
TypeScript interface drawn with three.js.

## Layout

| Path | What |
| --- | --- |
| `crates/deepdig-core` | The mine (layers, ores, caves, gas, lava, boulders, treasures), the digger's moves, the surface, upgrades, miners, new mines, progress (with tests) |
| `src-tauri` | One `core` command into the Rust rules, and the progress file |
| `src/mine.ts` | The side view: blocks around the digger, the dug back wall, the surface and its buildings, the digger, headlight, chips, falls |
| `src/screens.ts` | Title, the mine (buttons, gauges, finds, the surface stop), the workshop, the museum, settings |
| `src/kit` | Shared game kit: ads (banner, rewarded, interstitial pacing), sound, screens, loop |
| `plugins/mobilekit` | Native side (Kotlin/Swift): AdMob, safe-area insets, system bars, rating prompt |
| `scripts/smoke` | Emulator smoke test and store screenshot run |

## Build

```sh
npm ci
cargo test --manifest-path crates/deepdig-core/Cargo.toml
npm run tauri android build -- --debug --apk --target aarch64
```

## Privacy

See [PRIVACY.md](PRIVACY.md). No account, no permissions; progress stays on the phone.
