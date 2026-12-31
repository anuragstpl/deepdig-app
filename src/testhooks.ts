// Hooks for the emulator smoke test and store screenshots.
import { core } from "./kit/core";
import { go, wait } from "./kit/ui";
import { mineScreen, museumScreen, titleScreen, workshopScreen } from "./screens";

type W = Window & Record<string, any>;
const text = () => (document.querySelector("#app .screen") as HTMLElement | null)?.innerText.slice(0, 500) ?? "";

export function installTestHooks(): void {
  const w = window as W;
  w.__g = {
    core,
    text,
    go: { title: () => go(titleScreen()), mine: () => go(mineScreen()), workshop: () => go(workshopScreen(() => go(titleScreen()))), museum: () => go(museumScreen(() => go(titleScreen()))) },
    /** Digs: a list of directions, one step each, waiting for each to finish. */
    async dig(dirs: string[]) {
      if (!w.__mine) return "no mine";
      // finds and mishaps show a card: tests take its main button
      const auto = setInterval(() => (document.querySelector(".sheet-wrap.on .btn.primary") as HTMLElement | null)?.click(), 400);
      for (const d of dirs) {
        if (!w.__mine) break;
        await w.__mine.act(d);
        if (d === "up") await w.__mine.release("up");
        await wait(40);
      }
      clearInterval(auto);
      const s = w.__mine?.state;
      return JSON.stringify({ x: s?.x, row: s?.row, fuel: s?.fuel, cargo: s?.cargo, coins: s?.coins });
    },
    /** Back to the surface, free (as after a video). */
    async up() {
      await w.__mine?.beam(true);
      return w.__mine?.state.row;
    },
    /** A simple run: straight down until the fuel is down to a third, then beams up and sells. */
    async run(maxSteps = 60) {
      if (!w.__mine) return "no mine";
      const auto = setInterval(() => (document.querySelector(".sheet-wrap.on .btn.primary") as HTMLElement | null)?.click(), 400);
      for (let i = 0; i < maxSteps; i++) {
        const s = w.__mine.state;
        if (!s || s.fuel < (s.row + 1) * 0.12 + 2 || s.cargo >= s.hold) break;
        const before = s.row;
        await w.__mine.act("down");
        if (w.__mine.state.row === before) await w.__mine.act(i % 2 ? "left" : "right");
        await wait(30);
      }
      clearInterval(auto);
      return JSON.stringify({ row: w.__mine.state.row, fuel: w.__mine.state.fuel, cargo: w.__mine.state.cargo });
    },
  };
}
