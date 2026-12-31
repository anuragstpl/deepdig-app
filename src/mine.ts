// The mine seen from the side: blocks of earth, rock and ore (a slice of the mine around the
// digger), the dark back wall where it has been dug, the surface with its sky and buildings,
// the digger itself with its drill, headlight and thrusters, falling, chips and dust.
import * as THREE from "three";

export const W = 24;

export const C = {
  AIR: 0, DIRT: 1, CLAY: 2, STONE: 3, GRANITE: 4, DEEP: 5, MAGMA: 6, CORE: 7, BEDROCK: 8, GAS: 9, LAVA: 10,
  COAL: 11, COPPER: 12, IRON: 13, SILVER: 14, GOLD: 15, RUBY: 16, EMERALD: 17, DIAMOND: 18, STARSTONE: 19, RELIC: 20, BOULDER: 21,
} as const;

// rock colours by layer; ore colours
const ROCK: Record<number, [string, string]> = {
  1: ["#8A5A35", "#6E4426"],
  2: ["#B0683E", "#8E5130"],
  3: ["#8A8780", "#6C6A64"],
  4: ["#A3878A", "#7F686B"],
  5: ["#4D5566", "#383F4D"],
  6: ["#3A2626", "#281818"],
  7: ["#2E2238", "#1E1626"],
  8: ["#1A1A1C", "#0E0E10"],
};
const ORE: Record<number, string> = {
  11: "#1C1C1C",
  12: "#D9824A",
  13: "#C9B8A6",
  14: "#E6ECF2",
  15: "#FFD23F",
  16: "#E0245E",
  17: "#2BD47D",
  18: "#9FF3FF",
  19: "#FFB8F6",
};
/** The colour of chips from a cell. */
export function chipColor(cell: number, row: number): string {
  if (ORE[cell]) return ORE[cell];
  return ROCK[layerOf(row)]?.[0] ?? "#777";
}
export function layerOf(row: number): number {
  return row < 25 ? 1 : row < 70 ? 2 : row < 140 ? 3 : row < 220 ? 4 : row < 320 ? 5 : row < 440 ? 6 : 7;
}

function tex(draw: (c: CanvasRenderingContext2D) => void, size = 64): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

function rockTex(base: string, dark: string, seed: number): THREE.CanvasTexture {
  return tex((c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 64, 64);
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
      c.fillStyle = r() < 0.6 ? dark : "rgba(255,255,255,0.12)";
      const w = 2 + Math.floor(r() * 5);
      c.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), w, w);
    }
    // bevelled edge
    c.fillStyle = "rgba(255,255,255,0.12)";
    c.fillRect(0, 0, 64, 3);
    c.fillRect(0, 0, 3, 64);
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.fillRect(0, 61, 64, 3);
    c.fillRect(61, 0, 3, 64);
  });
}

function oreTex(base: string, dark: string, gem: string, seed: number, glow = false): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const spots: Array<[number, number, number]> = [];
  for (let i = 0; i < 5; i++) spots.push([10 + r() * 44, 10 + r() * 44, 6 + r() * 4]);
  const gems = (c: CanvasRenderingContext2D, col: string, edge = "") => {
    for (const [x, y, rr] of spots) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x, y - rr);
      c.lineTo(x + rr, y);
      c.lineTo(x, y + rr);
      c.lineTo(x - rr, y);
      c.closePath();
      c.fill();
      if (edge) {
        c.strokeStyle = edge;
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
  };
  const map = tex((c) => {
    const rt = rockTex(base, dark, seed).image as HTMLCanvasElement;
    c.drawImage(rt, 0, 0);
    gems(c, gem, "rgba(0,0,0,0.55)");
    c.fillStyle = "rgba(255,255,255,0.6)";
    for (const [x, y, rr] of spots) c.fillRect(x - rr * 0.3, y - rr * 0.5, 2, 2);
  });
  const emissive = tex((c) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, 64, 64);
    gems(c, glow ? gem : "#7a7a7a");
  });
  return { map, emissive };
}

interface Chip {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  col: THREE.Color;
  s: number;
}

export class MineView {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 1, 400);
  /** Cells by row (only the rows fetched). */
  rows = new Map<number, Uint8Array>();
  rover = new THREE.Group();
  /** Where the digger is drawn (in cells; x across, y = row). */
  pos = new THREE.Vector2(W / 2, -1);
  facing = 1;
  drilling: "left" | "right" | "down" | null = null;
  flying = false;
  lightRadius = 3;
  /** Title: no digger controls, the camera sits above the surface. */
  idle = false;
  private meshes = new Map<number, THREE.InstancedMesh>();
  private disposables: Array<{ dispose(): void }> = [];
  private anim: { from: THREE.Vector2; to: THREE.Vector2; t: number; dur: number; fall: boolean; done?: () => void } | null = null;
  private drill!: THREE.Mesh;
  private flame!: THREE.Mesh;
  private head!: THREE.PointLight;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private back!: THREE.Mesh;
  private backMat!: THREE.MeshLambertMaterial;
  private surface = new THREE.Group();
  private chips: Chip[] = [];
  private chipMesh: THREE.InstancedMesh;
  private shake = 0;
  private t = 0;
  private winTop = -999;
  private camX = 0;
  private camY = 0;
  private ro: ResizeObserver;
  private visRows = 15;
  private m4 = new THREE.Matrix4();

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.hemi = new THREE.HemisphereLight("#FFF8EC", "#6B5A48", 1.4);
    this.sun = new THREE.DirectionalLight("#FFF1DA", 1.3);
    this.sun.position.set(-8, 14, 12);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.buildBlocks();
    this.buildBack();
    this.buildSurface();
    this.buildRover();
    this.chipMesh = new THREE.InstancedMesh(this.add(new THREE.BoxGeometry(1, 1, 1)), this.add(new THREE.MeshLambertMaterial({ color: "#FFFFFF" })), 220);
    this.chipMesh.frustumCulled = false;
    for (let i = 0; i < 220; i++) {
      this.chipMesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      this.chipMesh.setColorAt(i, new THREE.Color("#fff"));
    }
    this.scene.add(this.chipMesh);
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(canvas);
    this.fit();
  }

  private add<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private fit(): void {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // about 10.5 columns across
    const vf = Math.tan((this.camera.fov * Math.PI) / 360);
    this.dist = 10.5 / (2 * vf * this.camera.aspect);
    this.visRows = Math.ceil(this.dist * vf) + 3;
  }

  private dist = 30;

  /** World position of a cell. */
  static at(x: number, row: number): THREE.Vector3 {
    return new THREE.Vector3(x - (W - 1) / 2, -row, 0);
  }

  private buildBlocks(): void {
    const box = this.add(new THREE.BoxGeometry(1, 1, 1));
    const cap = W * 40;
    const make = (id: number, mat: THREE.Material) => {
      const m = new THREE.InstancedMesh(box, mat, cap);
      m.count = 0;
      m.frustumCulled = false;
      this.meshes.set(id, m);
      this.scene.add(m);
    };
    for (let l = 1; l <= 8; l++) {
      const [a, b] = ROCK[l];
      make(l, this.add(new THREE.MeshLambertMaterial({ map: this.add(rockTex(a, b, l * 31)) })));
    }
    // ores sit in the rock of their own depth, so each has a rock look of its band
    for (const [id, gem] of Object.entries(ORE)) {
      const n = Number(id);
      const host = { 11: 1, 12: 2, 13: 3, 14: 4, 15: 4, 16: 5, 17: 6, 18: 6, 19: 7 }[n] ?? 3;
      const [a, b] = ROCK[host];
      const t = oreTex(a, b, gem, n * 17, n >= 15);
      make(n, this.add(new THREE.MeshLambertMaterial({ map: this.add(t.map), emissiveMap: this.add(t.emissive), emissive: "#FFFFFF", emissiveIntensity: n >= 15 ? 0.6 : 0.3 })));
    }
    make(C.GAS, this.add(new THREE.MeshLambertMaterial({ map: this.add(rockTex("#6E7A4E", "#4F5A36", 9)), emissive: "#2A3A10", emissiveIntensity: 0.5 })));
    const lava = tex((c) => {
      const g = c.createLinearGradient(0, 0, 64, 64);
      g.addColorStop(0, "#FF6A00");
      g.addColorStop(0.5, "#FFC23D");
      g.addColorStop(1, "#E23A00");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = "rgba(80,10,0,0.5)";
      for (let i = 0; i < 12; i++) c.fillRect(Math.random() * 64, Math.random() * 64, 8, 3);
    });
    this.lavaTex = lava;
    lava.wrapS = lava.wrapT = THREE.RepeatWrapping;
    make(C.LAVA, this.add(new THREE.MeshBasicMaterial({ map: this.add(lava) })));
    const relic = oreTex("#7A5A2A", "#5A3E18", "#FFE08A", 77, true);
    make(C.RELIC, this.add(new THREE.MeshLambertMaterial({ map: this.add(relic.map), emissiveMap: this.add(relic.emissive), emissive: "#FFFFFF", emissiveIntensity: 0.8 })));
    make(C.BOULDER, this.add(new THREE.MeshLambertMaterial({ map: this.add(rockTex("#5B5550", "#3F3A36", 21)), color: "#CCCCCC" })));
  }

  private lavaTex!: THREE.CanvasTexture;

  private buildBack(): void {
    const t = this.add(
      tex((c) => {
        c.fillStyle = "#3A2A1E";
        c.fillRect(0, 0, 64, 64);
        for (let i = 0; i < 90; i++) {
          c.fillStyle = Math.random() < 0.5 ? "#2A1E14" : "#4A3828";
          c.fillRect(Math.random() * 64, Math.random() * 64, 3, 3);
        }
      }),
    );
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(W, 700);
    this.backMat = this.add(new THREE.MeshLambertMaterial({ map: t }));
    this.back = new THREE.Mesh(this.add(new THREE.PlaneGeometry(W, 700)), this.backMat);
    this.back.position.set(0, -350 + 0.5, -0.5);
    this.scene.add(this.back);
    // bedrock walls at the sides
    const side = this.add(new THREE.MeshLambertMaterial({ map: this.add(rockTex("#1E1C1E", "#121012", 3)) }));
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(this.add(new THREE.BoxGeometry(6, 700, 1.2)), side);
      m.position.set(s * (W / 2 + 3), -350 + 0.5, 0);
      this.scene.add(m);
    }
  }

  private buildSurface(): void {
    const g = this.surface;
    const mat = (c: string, e = "#000000") => this.add(new THREE.MeshLambertMaterial({ color: c, emissive: e }));
    const box = this.add(new THREE.BoxGeometry(1, 1, 1));
    const put = (m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const o = new THREE.Mesh(box, m);
      o.position.set(x, y, z);
      o.scale.set(sx, sy, sz);
      g.add(o);
      return o;
    };
    // grass on top of the first row, and hills behind
    put(mat("#5FA046"), 0, 0.55, 0, W + 12, 0.1, 1.05);
    const hill = this.add(new THREE.SphereGeometry(1, 20, 10));
    const hillMats = [mat("#77B05C"), mat("#68A050"), mat("#8DBF6E")];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(hill, hillMats[i % 3]);
      const s = 5 + (i % 3) * 2.5;
      m.scale.set(s * 1.6, s * 0.7, 3);
      m.position.set(-W / 2 - 4 + i * 4.2, 0.4, -9 - (i % 2) * 4);
      g.add(m);
    }
    // the buildings: the assay office, the fuel station, the workshop, the museum
    const sign = (text: string, bg: string) => {
      const cv = document.createElement("canvas");
      cv.width = 256;
      cv.height = 64;
      const c = cv.getContext("2d")!;
      c.fillStyle = bg;
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = "#FFFFFF";
      c.font = "bold 40px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 128, 34);
      const t = this.add(new THREE.CanvasTexture(cv));
      t.colorSpace = THREE.SRGBColorSpace;
      return this.add(new THREE.MeshBasicMaterial({ map: t }));
    };
    const building = (x: number, w: number, h: number, wall: string, roof: string, label: string, labelBg: string) => {
      put(mat(wall), x, 0.6 + h / 2, -1.6, w, h, 1.8);
      put(mat(roof), x, 0.6 + h + 0.2, -1.6, w + 0.4, 0.4, 2.1);
      put(mat("#3B2F2A"), x, 0.6 + 0.8, -0.69, w * 0.3, 1.6, 0.05);
      put(mat("#9FD6F2", "#203040"), x - w * 0.3, 0.6 + h * 0.6, -0.69, w * 0.2, h * 0.25, 0.05);
      put(mat("#9FD6F2", "#203040"), x + w * 0.3, 0.6 + h * 0.6, -0.69, w * 0.2, h * 0.25, 0.05);
      const s = put(sign(label, labelBg), x, 0.6 + h - 0.35, -0.66, w * 0.8, w * 0.2, 0.05);
      s.renderOrder = 2;
    };
    building(-8.2, 3.6, 2.6, "#E9D8B8", "#B5402E", "ASSAY", "#B5402E");
    building(-3.2, 3.0, 2.2, "#F2F2F2", "#2E7DD1", "FUEL", "#2E7DD1");
    building(3.6, 4.2, 2.8, "#C9C2B8", "#5A5A60", "WORKSHOP", "#E0892A");
    building(8.6, 3.2, 2.6, "#EFE7DA", "#6B4BA3", "MUSEUM", "#6B4BA3");
    // a fuel pump and a little tree or two
    put(mat("#D33A2C"), -2.0, 1.15, -0.4, 0.45, 1.1, 0.4);
    const tree = this.add(new THREE.IcosahedronGeometry(1, 1));
    for (const [x, s] of [[-11.5, 1.0], [0.6, 0.8], [11.6, 1.1]]) {
      put(mat("#6B4A2E"), x, 1.1, -2.4, 0.25, 1.2, 0.25);
      const t = new THREE.Mesh(tree, mat("#4F8A3A"));
      t.scale.set(s, s, s);
      t.position.set(x, 2.2 + s * 0.3, -2.4);
      g.add(t);
    }
    // clouds
    const cloud = mat("#FFFFFF", "#888888");
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(tree, cloud);
      c.scale.set(2 + (i % 3), 0.7, 1);
      c.position.set(-12 + i * 5, 8 + (i % 2) * 2, -14);
      g.add(c);
    }
    this.scene.add(g);
  }

  private buildRover(): void {
    const r = this.rover;
    const mat = (c: string, e = "#000000") => this.add(new THREE.MeshLambertMaterial({ color: c, emissive: e }));
    const box = this.add(new THREE.BoxGeometry(1, 1, 1));
    const part = (m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const o = new THREE.Mesh(box, m);
      o.position.set(x, y, z);
      o.scale.set(sx, sy, sz);
      r.add(o);
      return o;
    };
    part(mat("#F2B019"), 0, -0.02, 0, 0.78, 0.34, 0.62);
    part(mat("#D08E0E"), 0, -0.2, 0, 0.82, 0.08, 0.66);
    part(mat("#6EC6F0", "#1A3A4A"), -0.08, 0.24, 0, 0.36, 0.22, 0.44);
    part(mat("#2A2A2E"), 0, -0.33, 0.24, 0.86, 0.16, 0.12);
    part(mat("#2A2A2E"), 0, -0.33, -0.24, 0.86, 0.16, 0.12);
    const lamp = part(mat("#FFF6C0", "#FFE680"), 0.38, 0.08, 0.2, 0.06, 0.1, 0.1);
    lamp.name = "lamp";
    this.drill = new THREE.Mesh(this.add(new THREE.ConeGeometry(0.17, 0.42, 8)), this.add(new THREE.MeshLambertMaterial({ color: "#B8BEC6", emissive: "#202428" })));
    r.add(this.drill);
    this.flame = new THREE.Mesh(this.add(new THREE.ConeGeometry(0.14, 0.5, 8)), this.add(new THREE.MeshBasicMaterial({ color: "#FF9A2E", transparent: true, opacity: 0.85 })));
    this.flame.rotation.z = Math.PI;
    this.flame.position.set(0, -0.62, 0);
    r.add(this.flame);
    this.head = new THREE.PointLight("#FFF2D6", 0, 10, 1);
    this.scene.add(this.head);
    r.scale.setScalar(0.92);
    this.scene.add(r);
    this.placeDrill();
  }

  private placeDrill(): void {
    const d = this.drill;
    // the digger turns to face left or right, so the drill sits at its front or underneath
    if (this.drilling === "down") {
      d.position.set(0, -0.48, 0);
      d.rotation.set(0, 0, Math.PI);
    } else {
      d.position.set(0.56, -0.02, 0);
      d.rotation.set(0, 0, -Math.PI / 2);
    }
  }

  // ---- the cells ---------------------------------------------------------------------------

  setRows(top: number, rows: number[][]): void {
    rows.forEach((r, i) => this.rows.set(top + i, Uint8Array.from(r)));
    this.winTop = -999;
  }

  hasRows(from: number, to: number): boolean {
    for (let r = from; r <= to; r++) if (r >= -6 && r < 600 && !this.rows.has(r)) return false;
    return true;
  }

  cell(x: number, row: number): number {
    return this.rows.get(row)?.[x] ?? (row < 0 ? 0 : 1);
  }

  /** A cell dug out: gone, with chips flying. */
  dig(x: number, row: number): void {
    const r = this.rows.get(row);
    if (!r) return;
    const was = r[x];
    r[x] = 0;
    this.winTop = -999;
    const p = MineView.at(x, row);
    const col = new THREE.Color(chipColor(was, row));
    for (let i = 0; i < 9; i++) this.chip(p, col);
  }

  private chip(p: THREE.Vector3, col: THREE.Color, up = 1): void {
    if (this.chips.length > 200) this.chips.shift();
    this.chips.push({
      p: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, 0.45)),
      v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3 * up, Math.random() * 1.5),
      life: 0.5 + Math.random() * 0.5,
      col,
      s: 0.08 + Math.random() * 0.1,
    });
  }

  /** Re-lays the blocks around the camera. */
  private layout(): void {
    const top = Math.floor(this.camY) - this.visRows;
    if (top === this.winTop) return;
    this.winTop = top;
    const counts = new Map<number, number>();
    for (const m of this.meshes.values()) m.count = 0;
    const bottom = top + this.visRows * 2 + 1;
    for (let row = Math.max(0, top); row <= bottom; row++) {
      const r = this.rows.get(row);
      for (let x = 0; x < W; x++) {
        let c = r ? r[x] : 1;
        if (c === 0) continue;
        // plain rock takes its layer's look
        if (c >= 1 && c <= 7) c = layerOf(row);
        const m = this.meshes.get(c);
        if (!m) continue;
        const n = counts.get(c) ?? 0;
        if (n >= m.instanceMatrix.count) continue;
        this.m4.makeTranslation(x - (W - 1) / 2, -row, 0);
        m.setMatrixAt(n, this.m4);
        counts.set(c, n + 1);
      }
    }
    for (const [c, m] of this.meshes) {
      m.count = counts.get(c) ?? 0;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  // ---- moving ------------------------------------------------------------------------------

  /** Moves the digger to a cell over `dur` seconds (a fall speeds up as it goes). */
  moveTo(x: number, row: number, dur: number, fall = false): Promise<void> {
    if (Math.round(x) !== Math.round(this.pos.x)) this.facing = x > this.pos.x ? 1 : -1;
    return new Promise((done) => {
      this.anim = { from: this.pos.clone(), to: new THREE.Vector2(x, row), t: 0, dur: Math.max(0.01, dur), fall, done };
    });
  }

  jump(x: number, row: number): void {
    this.pos.set(x, row);
    this.anim = null;
    this.camX = this.camTargetX();
    this.camY = row;
  }

  bump(strength = 0.4): void {
    this.shake = Math.min(1, this.shake + strength);
  }

  private camTargetX(): number {
    const half = 5.25;
    return Math.max(-(W / 2) + half - 0.5, Math.min(W / 2 - half + 0.5, this.pos.x - (W - 1) / 2));
  }

  toScreen(x: number, row: number): { x: number; y: number } {
    const p = MineView.at(x, row).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  // ---- the frame -----------------------------------------------------------------------------

  step(dt: number): void {
    this.t += dt;
    if (this.anim) {
      const a = this.anim;
      a.t += dt;
      let k = Math.min(1, a.t / a.dur);
      if (a.fall) k = k * k;
      this.pos.lerpVectors(a.from, a.to, k);
      if (a.t >= a.dur) {
        this.pos.copy(a.to);
        this.anim = null;
        a.done?.();
      }
    }
    const depth = Math.max(0, this.pos.y);
    // daylight fades with depth; the headlight takes over
    const day = Math.max(0, 1 - depth / 18);
    this.hemi.intensity = 0.22 + 1.2 * day;
    this.sun.intensity = 1.3 * day;
    // a better headlight lights further and brighter
    this.head.intensity = depth > 2 ? 8 + 3.4 * this.lightRadius : 0;
    this.head.distance = this.lightRadius * 2.2 + 1;
    const bg = new THREE.Color("#8FCBF0").lerp(new THREE.Color("#0B0806"), Math.min(1, (this.camY + 4) / 10));
    this.scene.background = bg;
    this.backMat.color.setScalar(0.5 + 0.5 * day);
    this.lavaTex.offset.x = this.t * 0.05;
    // the digger
    const wp = MineView.at(this.pos.x, this.pos.y);
    const busy = !!this.anim && !!this.drilling && !this.anim.fall;
    this.rover.position.set(wp.x + (busy ? (Math.random() - 0.5) * 0.05 : 0), wp.y + (busy ? (Math.random() - 0.5) * 0.04 : 0), 0.05);
    this.rover.rotation.y = this.facing > 0 ? 0 : Math.PI;
    this.head.position.set(this.rover.position.x + this.facing * 0.4, this.rover.position.y + 0.3, 1.3);
    this.placeDrill();
    this.drill.rotation.y += dt * (busy ? 40 : 0);
    this.flame.visible = this.flying;
    if (this.flying) this.flame.scale.set(1, 0.7 + Math.random() * 0.6, 1);
    if (busy && Math.random() < dt * 30) this.chip(wp, new THREE.Color(chipColor(this.cell(Math.round(this.pos.x), Math.round(this.pos.y)), Math.round(this.pos.y))));
    // chips
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 220; i++) {
      const c = this.chips[i];
      if (!c) {
        this.chipMesh.setMatrixAt(i, zero);
        continue;
      }
      c.life -= dt;
      c.v.y -= 9 * dt;
      c.p.addScaledVector(c.v, dt);
      const s = c.life > 0 ? c.s : 0;
      this.m4.makeScale(s, s, s).setPosition(c.p);
      this.chipMesh.setMatrixAt(i, this.m4);
      this.chipMesh.setColorAt(i, c.col);
    }
    this.chips = this.chips.filter((c) => c.life > 0);
    this.chipMesh.instanceMatrix.needsUpdate = true;
    if (this.chipMesh.instanceColor) this.chipMesh.instanceColor.needsUpdate = true;
    // the camera follows, a little behind
    const tx = this.idle ? 0 : this.camTargetX();
    const ty = this.idle ? -2.5 : this.pos.y;
    this.camX += (tx - this.camX) * Math.min(1, dt * 4);
    this.camY += (ty - this.camY) * Math.min(1, dt * 5);
    this.shake = Math.max(0, this.shake - dt * 2);
    const sh = this.shake * this.shake * 0.25;
    this.camera.position.set(this.camX + (Math.random() - 0.5) * sh, -this.camY + 2.4 + (Math.random() - 0.5) * sh, this.dist);
    this.camera.lookAt(this.camX, -this.camY - 0.6, 0);
    this.layout();
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.ro.disconnect();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
  }
}
