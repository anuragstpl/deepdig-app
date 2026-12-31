// Screens: the title (the surface, the digger parked), the mine (digging with the four
// buttons, the gauges, finds, the surface stop: sell, fuel, repairs), the workshop
// (upgrades), the museum of buried treasures, and settings.
import { afterRound } from "./kit/adplan";
import { core } from "./kit/core";
import { icon } from "./kit/icons";
import { banner, keepAwake, rewardedReady, showRewarded } from "./kit/native";
import { askIfDue, noteGoodMoment } from "./kit/review";
import { settingsScreen } from "./kit/settings";
import { sfx, vibrate } from "./kit/sound";
import { go, h, sheet, toast, wait, type Screen } from "./kit/ui";
import { Loop } from "./kit/loop";
import { MineView, chipColor } from "./mine";

const S = (d: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ic = {
  coin: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#FFC531" stroke="#B8860B" stroke-width="1.6"/><path d="M8 12l4-4 4 4-4 4z" fill="#B8860B"/></svg>`,
  fuel: S('<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M7 7h4"/>', 16),
  hull: S('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', 16),
  bag: S('<path d="M6 8h12l-1 13H7zM9 8a3 3 0 0 1 6 0"/>', 16),
  left: S('<path d="M15 5l-7 7 7 7"/>', 34),
  right: S('<path d="M9 5l7 7-7 7"/>', 34),
  up: S('<path d="M5 15l7-7 7 7"/>', 34),
  down: S('<path d="M5 9l7 7 7-7"/>', 34),
  beam: S('<path d="M12 21V9M7 13l5-5 5 5M5 3h14"/>', 18),
  wrench: S('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4L15 12l-3-3z"/>', 20),
  museum: S('<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>', 20),
  pick: S('<path d="M14 4c3 0 6 2 7 5-3-1-6-1-9 1M12 10l-9 9 2 2 9-9"/>', 20),
  star: `<svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.3l6.6-.8z" fill="currentColor"/></svg>`,
};

const PRIVACY = "https://anuragstpl.github.io/deepdig/privacy/";
const call = <T = any>(cmd: string, args: Record<string, unknown> = {}) => core<T>(cmd, { ...args, now: Date.now() });

type Dir = "left" | "right" | "down" | "up";
interface Up {
  what: "drill" | "tank" | "cargo" | "hull" | "light" | "miners";
  level: number;
  now: number;
  next: number | null;
  price: number | null;
}
interface State {
  coins: number;
  x: number;
  row: number;
  surface: boolean;
  fuel: number;
  tank: number;
  hull: number;
  maxHull: number;
  cargo: number;
  hold: number;
  cargoList: Record<string, number>;
  cargoValue: number;
  drill: number;
  light: number;
  upgrades: Up[];
  fuelCost: number;
  repairCost: number;
  mine: number;
  multiplier: number;
  mineDeepest: number;
  deepest: number;
  canNewMine: boolean;
  newMineDepth: number;
  relics: Array<{ name: string; depth: number; found: boolean }>;
  away: number;
  minersRate: number;
  beamCost: number;
  layer: string;
  canDouble: boolean;
  mined: number;
}

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const coinRow = (n: number) => h("span", { class: "coins" }, h("span", { html: ic.coin }), h("b", { class: "coin-n" }, n.toLocaleString()));
const backRow = (title: string, back: () => void, extra?: HTMLElement) =>
  h("div", { class: "row", style: { marginBottom: "14px" } }, h("button", { class: "icon-btn", "aria-label": "Back", html: icon.back, onclick: back }), h("h2", { class: "grow" }, title), extra ?? null);

async function fetchRows(view: MineView, row: number): Promise<void> {
  if (view.hasRows(row - 22, row + 26)) return;
  const v = await call<{ top: number; rows: number[][] }>("view", { top: row - 24, bottom: row + 40 });
  view.setRows(v.top, v.rows);
}

// ---- title --------------------------------------------------------------------------------

export function titleScreen(): Screen {
  let view: MineView | null = null;
  let loop: Loop | null = null;
  return {
    banner: true,
    render() {
      return h("div", { class: "screen title" },
        h("div", { class: "title-stage" }, h("canvas", { id: "demo" })),
        h("div", { class: "title-top" }, h("div", { id: "coins-top" }), h("div", { class: "grow" }), h("button", { class: "icon-btn glass", "aria-label": "Settings", html: icon.gear, onclick: () => go(settings()) })),
        h("div", { class: "spacer" }),
        h("div", { class: "title-card" },
          h("div", { class: "logo" }, h("span", { class: "l1" }, "Deep"), h("span", { class: "l2" }, "Dig")),
          h("p", { class: "tag" }, "Drill down. Find treasure. Come back up."),
          h("div", { class: "col", id: "title-buttons" }),
        ),
      );
    },
    async mounted(root) {
      const st = await call<State>("state");
      root.querySelector("#coins-top")!.append(coinRow(st.coins));
      const found = st.relics.filter((r) => r.found).length;
      root.querySelector("#title-buttons")!.append(
        h("button", { class: "btn primary wide big", id: "btn-play", onclick: () => go(mineScreen()) }, h("span", { html: ic.pick }), st.mined ? " Keep digging" : " Start digging"),
        h("div", { class: "row" },
          h("button", { class: "btn wide", id: "btn-workshop", onclick: () => go(workshopScreen(() => go(titleScreen()))) }, h("span", { html: ic.wrench }), " Workshop"),
          h("button", { class: "btn wide", id: "btn-museum", onclick: () => go(museumScreen(() => go(titleScreen()))) }, h("span", { html: ic.museum }), " Museum"),
        ),
        h("div", { class: "row stats" },
          h("span", {}, "Deepest ", h("b", {}, `${Math.max(0, st.deepest)} m`)),
          h("span", {}, h("b", {}, `${found}/12`), " treasures"),
          h("span", {}, "Mine ", h("b", {}, String(st.mine))),
        ),
      );
      if (!webglOk()) return;
      view = new MineView(root.querySelector<HTMLCanvasElement>("#demo")!);
      view.idle = true;
      await fetchRows(view, 0);
      view.jump(st.row < 0 ? st.x : 12, -1);
      loop = new Loop((dt) => view?.step(dt));
      loop.start();
    },
    leave() {
      loop?.stop();
      view?.dispose();
    },
  };
}

function settings(): Screen {
  return settingsScreen({
    about: "Deep Dig. Drill down through soil, clay, stone and granite to the magma and the core, bring up coal, gold and diamonds, and find the treasures buried along the way. Made by AIPATH DIGINEXT.",
    privacy: PRIVACY,
    onReset: async () => void (await call("reset")),
    back: () => go(titleScreen()),
    backIcon: icon.back,
  });
}

// ---- the mine -----------------------------------------------------------------------------

export function mineScreen(): Screen {
  let view: MineView | null = null;
  let loop: Loop | null = null;
  let root: HTMLElement;
  let st: State;
  let held: Dir | null = null;
  let acting = false;
  let gone = false;
  let paused = false;
  let wasSurface: boolean | null = null;

  const pop = (x: number, y: number, text: string, color = "#FFFFFF", big = false) => {
    const el = h("div", { class: `pop ${big ? "big" : ""}`, style: { left: `${x}px`, top: `${y}px`, color } }, text);
    root.append(el);
    setTimeout(() => el.remove(), 1300);
  };
  const popAt = (text: string, color?: string, big = false) => {
    if (!view) return;
    const s = view.toScreen(view.pos.x, view.pos.y - 0.8);
    pop(s.x, s.y, text, color, big);
  };

  function hud(): void {
    if (!st) return;
    root.querySelector("#depth")!.replaceChildren(h("b", {}, st.row < 0 ? "Surface" : `${st.row} m`), h("small", {}, st.row < 0 ? `Mine ${st.mine}` : st.layer));
    root.querySelector("#coins")!.replaceChildren(coinRow(st.coins));
    const bar = (id: string, v: number, max: number) => {
      const el = root.querySelector<HTMLElement>(`#${id} i`)!;
      el.style.width = `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
      root.querySelector(`#${id}`)!.classList.toggle("low", v / max < 0.25);
      root.querySelector(`#${id} em`)!.textContent = `${Math.ceil(v * 10) / 10}`;
    };
    bar("fuel", st.fuel, st.tank);
    bar("hull", st.hull, st.maxHull);
    root.querySelector("#hold")!.replaceChildren(h("span", { html: ic.bag }), h("b", {}, `${st.cargo}/${st.hold}`));
    root.querySelector("#hold")!.classList.toggle("full", st.cargo >= st.hold);
    if (view) view.lightRadius = st.light;
    const beam = root.querySelector<HTMLElement>("#btn-beam")!;
    beam.hidden = st.surface;
    beam.querySelector("b")!.textContent = String(st.beamCost);
    if (st.surface !== wasSurface) {
      wasSurface = st.surface;
      void banner(st.surface);
      root.classList.toggle("at-surface", st.surface);
    }
    drawSurface();
  }

  function drawSurface(): void {
    const panel = root.querySelector("#surface")!;
    if (!st.surface) {
      panel.replaceChildren();
      return;
    }
    const b = (id: string, cls: string, label: (string | HTMLElement | null)[], f: () => void, show = true) => (show ? h("button", { class: `btn ${cls}`, id, onclick: f }, ...label) : null);
    const ores = Object.entries(st.cargoList).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(", ");
    panel.replaceChildren(
      h("div", { class: "surface-card" },
        h("div", { class: "row" },
          st.cargo
            ? b("btn-sell", "primary grow", [h("span", { html: ic.coin }), ` Sell ${st.cargo} · +${st.cargoValue}`], sell)
            : h("p", { class: "hint grow" }, st.mined ? "Dig down with ▼. Ore you dig goes in the hold." : "Tap ▼ to start digging. Bring ore back here to sell."),
        ),
        st.cargo ? h("p", { class: "hint" }, ores) : null,
        h("div", { class: "row" },
          b("btn-fuel", st.fuel < st.tank * 0.99 ? "" : "done", [h("span", { html: ic.fuel }), st.fuel < st.tank * 0.99 ? ` Fill up · ${st.fuelCost}` : " Tank full"], () => service("refuel")),
          b("btn-repair", st.hull < st.maxHull * 0.99 ? "" : "done", [h("span", { html: ic.hull }), st.hull < st.maxHull * 0.99 ? ` Repair · ${st.repairCost}` : " No damage"], () => service("repair")),
        ),
        h("div", { class: "row" },
          b("btn-workshop", "", [h("span", { html: ic.wrench }), " Workshop"], () => go(workshopScreen(() => go(mineScreen())))),
          b("btn-museum", "", [h("span", { html: ic.museum }), " Museum"], () => go(museumScreen(() => go(mineScreen())))),
        ),
        st.away > 0 ? b("btn-collect", "reward wide", [h("span", { html: ic.coin }), ` The miners dug +${st.away}`], collect) : null,
        st.canNewMine ? b("btn-newmine", "gold wide", [` Open mine ${st.mine + 1} · ores worth ${Math.round((st.multiplier + 0.25) * 100)}%`], newMine) : null,
      ),
    );
  }

  async function sell(): Promise<void> {
    try {
      const r = await call<{ coins: number; state: State }>("sell");
      st = r.state;
      sfx.coin();
      vibrate(20);
      popAt(`+${r.coins}`, "#FFD23F", true);
      hud();
      await wait(700);
      if (r.coins >= 40 && rewardedReady()) {
        const v = await sheet(h("div", {}, h("h2", {}, `Sold for ${r.coins} coins`), h("p", { class: "muted" }, "Watch a short video to double it?")), [
          { label: "Double it (video)", value: "ad", kind: "reward" },
          { label: "No thanks", value: "no" },
        ]);
        if (v === "ad" && (await showRewarded())) {
          st = await call<State>("double");
          sfx.coin();
          hud();
          return;
        }
      }
      await afterRound();
      askIfDue(5);
    } catch (e) {
      toast(String((e as Error).message || e));
    }
  }

  async function service(cmd: "refuel" | "repair"): Promise<void> {
    try {
      const r = await call<{ cost: number; state: State }>(cmd);
      st = r.state;
      sfx.good();
      hud();
    } catch (e) {
      sfx.bad();
      toast(String((e as Error).message || e));
    }
  }

  async function collect(): Promise<void> {
    try {
      const r = await call<{ coins: number; state: State }>("collect");
      st = r.state;
      sfx.coin();
      popAt(`+${r.coins}`, "#FFD23F", true);
      hud();
    } catch (e) {
      toast(String((e as Error).message || e));
    }
  }

  async function newMine(): Promise<void> {
    const v = await sheet(h("div", {}, h("h2", {}, `Open mine ${st.mine + 1}?`), h("p", { class: "muted" }, `A fresh mine full of ore, worth ${Math.round((st.multiplier + 0.25) * 100)}% of the usual. You keep your coins, your digger and your treasures; this mine is left behind.`)), [
      { label: "Open it", value: "yes", kind: "primary" },
      { label: "Not yet", value: "no" },
    ]);
    if (v !== "yes" || !view) return;
    st = await call<State>("newmine");
    view.rows.clear();
    await fetchRows(view, 0);
    view.jump(st.x, st.row);
    sfx.great();
    hud();
  }

  async function beam(free = false): Promise<void> {
    if (!view) return;
    try {
      st = await call<State>("beam", { free });
      await fetchRows(view, 0);
      view.jump(st.x, st.row);
      sfx.whoosh();
      hud();
    } catch (e) {
      const v = rewardedReady()
        ? await sheet(h("div", {}, h("h2", {}, "Beam up"), h("p", { class: "muted" }, `Not enough coins (${st.beamCost}). Watch a short video to be beamed up free?`)), [
            { label: "Beam up (video)", value: "ad", kind: "reward" },
            { label: "No thanks", value: "no" },
          ])
        : (toast(String((e as Error).message || e)), null);
      if (v === "ad" && (await showRewarded())) await beam(true);
    }
  }

  async function outOfFuel(): Promise<void> {
    if (paused) return;
    paused = true;
    held = null;
    const v = await sheet(h("div", {}, h("h2", {}, "Out of fuel"), h("p", { class: "muted" }, `The digger is stuck at ${st.row} m. A tow truck can pull it up, but half the hold falls out on the way.`)), [
      ...(rewardedReady() ? [{ label: "Fuel for 40% (video)", value: "ad", kind: "reward" }] : []),
      { label: "Tow it up", value: "tow", kind: "primary" },
    ]);
    paused = false;
    if (v === "ad" && (await showRewarded())) {
      st = await call<State>("topup");
      sfx.good();
      hud();
      return;
    }
    st = await call<State>("rescue");
    await fetchRows(view!, 0);
    view!.jump(st.x, st.row);
    hud();
  }

  async function events(list: any[]): Promise<void> {
    for (const e of list) {
      switch (e.kind) {
        case "gas":
          popAt(`Gas! −${e.damage}`, "#B8F28A", true);
          sfx.bad();
          vibrate(80);
          view?.bump(0.7);
          break;
        case "lava":
          popAt(`Lava! −${e.damage}`, "#FF8A3D", true);
          sfx.bad();
          vibrate(80);
          view?.bump(0.5);
          break;
        case "fall":
          popAt(`Ouch! −${e.damage}`, "#FF9A8A");
          sfx.thud();
          vibrate(50);
          view?.bump(0.6);
          break;
        case "full":
          popAt("Hold full!", "#FFB4A6");
          break;
        case "hard":
          toast(`Too hard for this drill: it needs a level ${e.need} drill from the workshop`, 2400);
          sfx.bad();
          break;
        case "record":
          popAt(`${e.depth} m!`, "#9FF3FF", true);
          sfx.good();
          break;
        case "lowfuel":
          toast("Just enough fuel left to fly back up: hold ▲", 2600);
          sfx.whistle();
          break;
        case "chest":
          popAt(`Treasure chest! +${e.coins}`, "#FFD23F", true);
          sfx.great();
          break;
        case "relic":
          held = null;
          sfx.great();
          vibrate(60);
          noteGoodMoment(1);
          await sheet(
            h("div", { class: "relic" },
              h("div", { class: "relic-star", html: ic.star }),
              h("p", { class: "eyebrow" }, `Buried treasure · ${e.count} of 12`),
              h("h2", {}, e.name),
              h("p", { class: "coins-line" }, h("span", { html: ic.coin }), ` +${e.coins} coins`),
              h("p", { class: "muted" }, "It's gone to the museum."),
            ),
            [{ label: "Brilliant", value: "ok", kind: "primary" }],
          );
          break;
        case "wrecked":
          held = null;
          sfx.bad();
          vibrate(150);
          await sheet(h("div", {}, h("h2", {}, "Wrecked!"), h("p", { class: "muted" }, `The digger couldn't take any more. It's been towed back up${e.lost ? `, and the ${e.lost} pieces of ore in the hold were lost` : ""}. Repair it at the workshop.`)), [
            { label: "OK", value: "ok", kind: "primary" },
          ]);
          await fetchRows(view!, 0);
          view!.jump(st.x, st.row);
          break;
        case "nofuel":
          void outOfFuel();
          break;
      }
    }
  }

  async function act(dir: Dir): Promise<void> {
    if (!view || paused) return;
    clearTimeout(dropTimer);
    if (dir !== "up") view.flying = false;
    const from = { x: Math.round(view.pos.x), row: Math.round(view.pos.y) };
    const r = await call<any>("act", { dir });
    if (gone) return;
    st = r.state;
    const target = { x: from.x + (dir === "left" ? -1 : dir === "right" ? 1 : 0), row: from.row + (dir === "down" ? 1 : dir === "up" ? -1 : 0) };
    if (r.kind === "dig") {
      view.drilling = dir === "up" ? null : dir;
      const cell = view.cell(target.x, target.row);
      view.dig(target.x, target.row);
      sfx.tick();
      await view.moveTo(target.x, target.row, r.time);
      if (r.got) {
        popAt(`+${r.got.ore}`, chipColor(r.got.cell, target.row));
        sfx.coin();
        vibrate(10);
      }
      void cell;
    } else if (r.kind === "move") {
      view.drilling = null;
      await view.moveTo(target.x, target.row, 0.16);
    } else if (r.kind === "fly") {
      view.flying = true;
      await view.moveTo(target.x, target.row, 0.2);
    } else if (r.kind === "empty") {
      void outOfFuel();
      return;
    }
    if (r.fell > 0) {
      view.drilling = null;
      await view.moveTo(r.x, r.row, Math.min(1.2, 0.12 + r.fell * 0.07), true);
    }
    if (r.kind !== "blocked") await fetchRows(view, r.row);
    // the server's place wins if the two ever differ
    if (Math.round(view.pos.x) !== st.x || Math.round(view.pos.y) !== st.row) view.jump(st.x, st.row);
    hud();
    await events(r.events);
  }

  async function loopAct(): Promise<void> {
    if (acting) return;
    acting = true;
    try {
      while (held && !gone && !paused) await act(held);
    } finally {
      acting = false;
    }
  }

  // letting go of ▲ leaves the digger hovering a moment, so it can still slip sideways onto
  // a ledge; then it drops to the next floor
  let dropTimer = 0;
  async function release(dir: Dir): Promise<void> {
    if (held === dir) held = null;
    if (dir !== "up" || !view) return;
    view.flying = false;
    clearTimeout(dropTimer);
    dropTimer = window.setTimeout(() => void drop(), 480);
  }

  async function drop(): Promise<void> {
    if (!view || held || gone) return;
    while (acting) await wait(30);
    if (held || gone) return;
    const r = await call<any>("drop");
    st = r.state;
    if (r.fell > 0) await view.moveTo(r.x, r.row, Math.min(1.2, 0.12 + r.fell * 0.07), true);
    hud();
    await events(r.events);
  }

  const pad = (dir: Dir) =>
    h("button", {
      class: `pad ${dir}`,
      id: `pad-${dir}`,
      "aria-label": dir,
      html: ic[dir],
      onpointerdown: (e: PointerEvent) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        held = dir;
        if (dir === "up" && view) view.flying = true;
        void loopAct();
      },
      onpointerup: () => void release(dir),
      onpointercancel: () => void release(dir),
    });

  const keys = (e: KeyboardEvent) => {
    const d = ({ ArrowLeft: "left", ArrowRight: "right", ArrowDown: "down", ArrowUp: "up" } as Record<string, Dir>)[e.key];
    if (!d) return;
    e.preventDefault();
    if (e.type === "keydown") {
      if (held === d) return;
      held = d;
      void loopAct();
    } else void release(d);
  };

  return {
    banner: true,
    render() {
      root = h("div", { class: "screen play game" },
        h("canvas", { id: "stage" }),
        h("div", { class: "hud" },
          h("button", { class: "icon-btn glass", "aria-label": "Back", html: icon.back, onclick: () => go(titleScreen()) }),
          h("div", { class: "depth", id: "depth" }),
          h("div", { class: "grow" }),
          h("div", { id: "coins" }),
        ),
        h("div", { class: "gauges" },
          h("div", { class: "gauge fuel", id: "fuel" }, h("span", { html: ic.fuel }), h("div", { class: "track" }, h("i")), h("em")),
          h("div", { class: "gauge hull", id: "hull" }, h("span", { html: ic.hull }), h("div", { class: "track" }, h("i")), h("em")),
          h("div", { class: "hold", id: "hold" }),
        ),
        h("button", { class: "beam", id: "btn-beam", hidden: true, onclick: () => beam() }, h("span", { html: ic.beam }), " Beam up · ", h("b", {}, "0")),
        h("div", { id: "surface" }),
        h("div", { class: "pads" },
          h("div", { class: "pad-group" }, pad("left"), pad("right")),
          h("div", { class: "pad-group" }, pad("up"), pad("down")),
        ),
      );
      return root;
    },
    async mounted() {
      keepAwake(true);
      window.addEventListener("keydown", keys);
      window.addEventListener("keyup", keys);
      st = await call<State>("state");
      if (webglOk()) {
        view = new MineView(root.querySelector<HTMLCanvasElement>("#stage")!);
        await fetchRows(view, Math.max(0, st.row));
        view.jump(st.x, st.row);
        view.lightRadius = st.light;
        loop = new Loop((dt) => view?.step(dt));
        loop.start();
      }
      hud();
      (window as any).__mine = { view, act, release, drop, get state() { return st; }, sell, service, beam, set held(d: Dir | null) { held = d; } };
      if (st.fuel <= 0 && !st.surface) void outOfFuel();
    },
    leave() {
      gone = true;
      keepAwake(false);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("keyup", keys);
      loop?.stop();
      view?.dispose();
      (window as any).__mine = null;
    },
    back: () => (go(titleScreen()), true),
  };
}

// ---- the workshop -------------------------------------------------------------------------

const UP_TEXT: Record<Up["what"], { name: string; note: (u: Up) => string }> = {
  drill: { name: "Drill", note: (u) => `Level ${u.now}: digs faster and through harder rock` },
  tank: { name: "Fuel tank", note: (u) => `${u.now} litres${u.next ? ` → ${u.next}` : ""}` },
  cargo: { name: "Cargo hold", note: (u) => `Holds ${u.now} ore${u.next ? ` → ${u.next}` : ""}` },
  hull: { name: "Hull", note: (u) => `Takes ${u.now} damage${u.next ? ` → ${u.next}` : ""}` },
  light: { name: "Headlight", note: (u) => `Lights ${u.now} cells round the digger${u.next ? ` → ${u.next}` : ""}` },
  miners: { name: "Hire miners", note: (u) => (u.now ? `${u.now} coins an hour while you're away` : "They dig while you're away") + (u.next ? ` → ${u.next}` : "") },
};

export function workshopScreen(back: () => void): Screen {
  let root: HTMLElement;
  const draw = async () => {
    const st = await call<State>("state");
    root.replaceChildren(
      backRow("Workshop", back, coinRow(st.coins)),
      ...st.upgrades.map((u) =>
        h("div", { class: "up-card" },
          h("div", { class: "grow" }, h("b", {}, UP_TEXT[u.what].name, h("small", { class: "lvl" }, ` · level ${u.level}`)), h("small", {}, UP_TEXT[u.what].note(u)), h("div", { class: "pips" }, Array.from({ length: 7 }, (_, i) => h("i", { class: i < u.level ? "on" : "" })))),
          u.price === null || u.price === undefined
            ? h("span", { class: "maxed" }, "Max")
            : h("button", {
                class: `btn ${st.coins >= u.price ? "primary" : ""}`,
                id: `up-${u.what}`,
                onclick: async () => {
                  try {
                    await call("upgrade", { what: u.what });
                    sfx.coin();
                    vibrate(20);
                    void draw();
                  } catch (e) {
                    sfx.bad();
                    toast(String((e as Error).message || e));
                  }
                },
              }, h("span", { html: ic.coin }), ` ${u.price.toLocaleString()}`),
        ),
      ),
      h("p", { class: "muted", style: { fontSize: "15px", marginTop: "8px" } }, `Each layer of rock needs a better drill: stone at level 2, granite 3, deep rock 4, magma 5, the core 6. Mine ${st.mine}: ores worth ${Math.round(st.multiplier * 100)}%.`),
    );
  };
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: () => void draw(),
    back: () => (back(), true),
  };
}

// ---- the museum ---------------------------------------------------------------------------

export function museumScreen(back: () => void): Screen {
  let root: HTMLElement;
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    async mounted() {
      const st = await call<State>("state");
      const found = st.relics.filter((r) => r.found).length;
      root.replaceChildren(
        backRow(`Museum · ${found} of 12`, back),
        h("p", { class: "muted" }, "One treasure is buried in each band of the mine. Dig one up for the museum; in later mines the same spot holds a chest of coins."),
        h("div", { class: "relics" },
          st.relics.map((r) =>
            h("div", { class: `relic-card ${r.found ? "found" : ""}` },
              h("div", { class: "relic-ico", html: ic.star }),
              h("b", {}, r.found ? r.name : "Not found yet"),
              h("small", {}, `around ${r.depth} m`),
            ),
          ),
        ),
      );
    },
    back: () => (back(), true),
  };
}
