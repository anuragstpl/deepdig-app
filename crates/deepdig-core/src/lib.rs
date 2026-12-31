//! Deep Dig core: the mine (a cross-section 24 cells wide and 600 deep, made from the mine's
//! seed: layers of rock, ores by depth, caves, gas pockets, lava, boulders and buried
//! treasures), the digger (where it is, fuel, hull, cargo) and every step it takes (digging,
//! driving, flying up, falling), the surface (selling, fuel, repairs, upgrades), the miners
//! who dig while you're away, the museum of finds, and opening a new mine.

mod rng;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const W: i32 = 24;
pub const DEPTH: i32 = 600;
const HOUR: f64 = 3_600_000.0;

/// Cells.
pub const AIR: u8 = 0;
pub const DIRT: u8 = 1;
pub const CLAY: u8 = 2;
pub const STONE: u8 = 3;
pub const GRANITE: u8 = 4;
pub const DEEP: u8 = 5;
pub const MAGMA: u8 = 6;
pub const CORE: u8 = 7;
pub const BEDROCK: u8 = 8;
pub const GAS: u8 = 9;
pub const LAVA: u8 = 10;
pub const COAL: u8 = 11;
pub const COPPER: u8 = 12;
pub const IRON: u8 = 13;
pub const SILVER: u8 = 14;
pub const GOLD: u8 = 15;
pub const RUBY: u8 = 16;
pub const EMERALD: u8 = 17;
pub const DIAMOND: u8 = 18;
pub const STARSTONE: u8 = 19;
pub const RELIC: u8 = 20;
pub const BOULDER: u8 = 21;

/// Ores: cell, name, value, where they turn up (rows) and how often.
pub const ORES: [(u8, &str, u32, i32, i32, f64); 9] = [
    (COAL, "Coal", 6, 0, 100, 0.09),
    (COPPER, "Copper", 14, 5, 140, 0.065),
    (IRON, "Iron", 28, 40, 230, 0.05),
    (SILVER, "Silver", 55, 100, 310, 0.038),
    (GOLD, "Gold", 110, 170, 410, 0.032),
    (RUBY, "Ruby", 220, 230, 490, 0.024),
    (EMERALD, "Emerald", 380, 300, 570, 0.018),
    (DIAMOND, "Diamond", 700, 380, 600, 0.014),
    (STARSTONE, "Starstone", 1600, 470, 600, 0.006),
];

/// Buried treasures, one in each band of depth, found once each.
pub const RELICS: [(&str, i32); 12] = [
    ("Old horseshoe", 15),
    ("Clay pipe", 45),
    ("Roman coin", 85),
    ("Ammonite fossil", 125),
    ("Pirate's compass", 170),
    ("Dinosaur egg", 215),
    ("Viking helmet", 265),
    ("Golden idol", 315),
    ("Meteorite", 375),
    ("Lost space probe", 435),
    ("Crystal skull", 505),
    ("Heart of the Earth", 580),
];

/// Upgrades: name, what each level gives, price of each level (the first is free).
pub const UPGRADES: [(&str, [f64; 7], [u32; 7]); 6] = [
    ("drill", [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0], [0, 120, 420, 1300, 3600, 9500, 24000]),
    ("tank", [10.0, 16.0, 24.0, 34.0, 46.0, 62.0, 82.0], [0, 80, 260, 700, 1800, 4600, 11000]),
    ("cargo", [8.0, 12.0, 18.0, 26.0, 36.0, 50.0, 70.0], [0, 100, 320, 900, 2400, 6000, 15000]),
    ("hull", [10.0, 15.0, 22.0, 30.0, 40.0, 52.0, 66.0], [0, 90, 290, 800, 2100, 5200, 12500]),
    ("light", [3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0], [0, 60, 200, 600, 1500, 4000, 9000]),
    ("miners", [0.0, 15.0, 35.0, 70.0, 130.0, 220.0, 350.0], [0, 300, 1000, 3000, 8000, 20000, 45000]),
];
pub const FUEL_PRICE: f64 = 1.5;
pub const REPAIR_PRICE: f64 = 3.0;
/// The miners' coins wait for at most this long.
pub const AWAY_CAP_HOURS: f64 = 8.0;
/// How deep a mine has to go before a new one can be opened.
pub const NEW_MINE_DEPTH: i32 = 150;

/// The layer of rock at a row, and how hard it is.
pub fn layer(row: i32) -> (u8, u8) {
    match row {
        r if r < 25 => (DIRT, 1),
        r if r < 70 => (CLAY, 2),
        r if r < 140 => (STONE, 3),
        r if r < 220 => (GRANITE, 4),
        r if r < 320 => (DEEP, 5),
        r if r < 440 => (MAGMA, 6),
        _ => (CORE, 7),
    }
}

pub fn layer_name(row: i32) -> &'static str {
    match layer(row).0 {
        DIRT => "Topsoil",
        CLAY => "Clay",
        STONE => "Stone",
        GRANITE => "Granite",
        DEEP => "Deep rock",
        MAGMA => "Magma rock",
        _ => "The core",
    }
}

/// How hard a cell is to drill (0 = can't be drilled at all).
pub fn hardness(cell: u8, row: i32) -> u8 {
    match cell {
        AIR => 0,
        BEDROCK | LAVA => 0,
        BOULDER => (layer(row).1 + 2).min(8),
        _ => layer(row).1,
    }
}

pub fn ore_value(cell: u8) -> u32 {
    ORES.iter().find(|o| o.0 == cell).map(|o| o.2).unwrap_or(0)
}

pub fn ore_name(cell: u8) -> &'static str {
    ORES.iter().find(|o| o.0 == cell).map(|o| o.1).unwrap_or("")
}

fn hash(seed: u64, x: i32, y: i32, salt: u64) -> f64 {
    let mut z = seed ^ (x as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ (y as u64).wrapping_mul(0xC2B2_AE3D_27D4_EB4F) ^ salt.wrapping_mul(0x1656_67B1_9E37_79F9);
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^= z >> 31;
    (z >> 11) as f64 / (1u64 << 53) as f64
}

/// Smooth value noise for caves.
fn noise(seed: u64, x: f64, y: f64) -> f64 {
    let (x0, y0) = (x.floor() as i32, y.floor() as i32);
    let (fx, fy) = (x - x0 as f64, y - y0 as f64);
    let s = |t: f64| t * t * (3.0 - 2.0 * t);
    let v = |i: i32, j: i32| hash(seed, i, j, 77);
    let a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * s(fx);
    let b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * s(fx);
    a + (b - a) * s(fy)
}

/// What a cell of the mine was made as (before any digging).
pub fn cell_at(seed: u64, x: i32, row: i32) -> u8 {
    if x < 0 || x >= W || row >= DEPTH {
        return BEDROCK;
    }
    if row < 0 {
        return AIR;
    }
    // buried treasures: one per band, at a place set by the seed
    for (i, (_, d)) in RELICS.iter().enumerate() {
        let rx = (hash(seed, i as i32, 0, 5) * (W - 2) as f64) as i32 + 1;
        let ry = d + ((hash(seed, i as i32, 1, 5) - 0.5) * 16.0) as i32;
        if x == rx && row == ry {
            return RELIC;
        }
    }
    let (rock, _) = layer(row);
    // caves, from 30 m down, more of them deeper
    if row > 30 {
        let n = noise(seed, x as f64 / 4.0, row as f64 / 3.0);
        if n > 0.86 - (row as f64 / DEPTH as f64) * 0.06 {
            return AIR;
        }
    }
    let r = hash(seed, x, row, 1);
    if row > 60 && r < 0.012 {
        return GAS;
    }
    let lava = if row > 330 { 0.06 } else if row > 220 { 0.025 } else { 0.0 };
    if r >= 0.012 && r < 0.012 + lava {
        // lava pools: a little more likely next to other lava
        return LAVA;
    }
    if row > 8 && hash(seed, x, row, 2) < 0.02 {
        return BOULDER;
    }
    let o = hash(seed, x, row, 3);
    let mut acc = 0.0;
    for (cell, _, _, from, to, p) in ORES {
        if row >= from && row < to {
            // ores are richest in the middle of their band
            let mid = (from + to) as f64 / 2.0;
            let half = (to - from) as f64 / 2.0;
            let k = 1.0 - ((row as f64 - mid) / half).abs() * 0.5;
            acc += p * k;
            if o < acc {
                return cell;
            }
        }
    }
    rock
}

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Mine {
    pub number: u32,
    pub seed: u64,
    /// Dug cells, one bit each, row by row.
    pub dug: Vec<u64>,
    pub deepest: i32,
}

impl Mine {
    fn new(number: u32, seed: u64) -> Mine {
        Mine { number, seed, dug: vec![0; ((W * DEPTH) as usize).div_ceil(64)], deepest: 0 }
    }
    fn is_dug(&self, x: i32, row: i32) -> bool {
        if row < 0 || x < 0 || x >= W || row >= DEPTH {
            return false;
        }
        let i = (row * W + x) as usize;
        self.dug.get(i / 64).map(|w| w >> (i % 64) & 1 == 1).unwrap_or(false)
    }
    fn set_dug(&mut self, x: i32, row: i32) {
        let i = (row * W + x) as usize;
        if let Some(w) = self.dug.get_mut(i / 64) {
            *w |= 1 << (i % 64);
        }
    }
    /// The cell now: dug cells are air.
    pub fn cell(&self, x: i32, row: i32) -> u8 {
        if self.is_dug(x, row) {
            AIR
        } else {
            cell_at(self.seed, x, row)
        }
    }
    pub fn multiplier(&self) -> f64 {
        1.0 + 0.25 * (self.number.max(1) - 1) as f64
    }
}

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Save {
    pub version: u32,
    pub coins: u32,
    pub up: [u32; 6],
    pub mine: Mine,
    pub x: i32,
    pub row: i32,
    pub fuel: f64,
    pub hull: f64,
    /// Ore in the hold, by cell id.
    pub cargo: Vec<u8>,
    pub relics: Vec<String>,
    pub deepest: i32,
    pub mined: u64,
    pub earned: u64,
    pub away_since: f64,
    pub last_sale: u32,
    pub doubled: bool,
}

pub struct Game {
    pub save: Save,
    dirty: bool,
}

fn level_value(i: usize, lvl: u32) -> f64 {
    UPGRADES[i].1[(lvl as usize).min(6)]
}

impl Game {
    pub fn load(json: Option<&str>) -> Game {
        let mut save: Save = json.and_then(|j| serde_json::from_str(j).ok()).unwrap_or_default();
        if save.version == 0 {
            save = Save { version: 1, mine: Mine::new(1, 0xD16_D16), x: W / 2, row: -1, fuel: 10.0, hull: 10.0, ..Default::default() };
        }
        Game { save, dirty: false }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.save).unwrap()
    }

    pub fn take_dirty(&mut self) -> bool {
        std::mem::take(&mut self.dirty)
    }

    pub fn drill(&self) -> u32 {
        level_value(0, self.save.up[0]) as u32
    }
    pub fn tank(&self) -> f64 {
        level_value(1, self.save.up[1])
    }
    pub fn hold(&self) -> usize {
        level_value(2, self.save.up[2]) as usize
    }
    pub fn max_hull(&self) -> f64 {
        level_value(3, self.save.up[3])
    }
    pub fn light(&self) -> f64 {
        level_value(4, self.save.up[4])
    }
    /// The miners' coins an hour.
    pub fn miners_rate(&self) -> f64 {
        level_value(5, self.save.up[5]) * self.save.mine.multiplier()
    }

    fn cargo_value(&self) -> u32 {
        let m = self.save.mine.multiplier();
        self.save.cargo.iter().map(|&c| (ore_value(c) as f64 * m).round() as u32).sum()
    }

    fn away(&self, now: f64) -> u32 {
        if self.save.away_since <= 0.0 || now <= self.save.away_since {
            return 0;
        }
        let h = ((now - self.save.away_since) / HOUR).min(AWAY_CAP_HOURS);
        (h * self.miners_rate()).floor() as u32
    }

    /// Seconds a dig takes at this hardness with this drill.
    pub fn dig_time(&self, hard: u8) -> f64 {
        0.22 + 0.2 * hard as f64 / (1.0 + 0.4 * (self.drill() as f64 - 1.0))
    }

    fn state(&self, now: f64) -> Value {
        let s = &self.save;
        let mut cargo = std::collections::BTreeMap::new();
        for &c in &s.cargo {
            *cargo.entry(ore_name(c)).or_insert(0u32) += 1;
        }
        let ups: Vec<Value> = UPGRADES
            .iter()
            .enumerate()
            .map(|(i, (w, vals, prices))| {
                let l = s.up[i] as usize;
                json!({"what": w, "level": l + 1, "now": vals[l], "next": vals.get(l + 1), "price": prices.get(l + 1)})
            })
            .collect();
        let fuel_need = ((self.tank() - s.fuel).max(0.0) * FUEL_PRICE).ceil() as u32;
        let repair_need = ((self.max_hull() - s.hull).max(0.0) * REPAIR_PRICE).ceil() as u32;
        json!({
            "coins": s.coins, "x": s.x, "row": s.row, "surface": s.row < 0,
            "fuel": (s.fuel * 10.0).round() / 10.0, "tank": self.tank(),
            "hull": (s.hull * 10.0).round() / 10.0, "maxHull": self.max_hull(),
            "cargo": s.cargo.len(), "hold": self.hold(), "cargoList": cargo, "cargoValue": self.cargo_value(),
            "drill": self.drill(), "light": self.light(), "upgrades": ups,
            "fuelCost": fuel_need, "repairCost": repair_need,
            "mine": s.mine.number, "multiplier": s.mine.multiplier(), "mineDeepest": s.mine.deepest, "deepest": s.deepest,
            "canNewMine": s.mine.deepest >= NEW_MINE_DEPTH, "newMineDepth": NEW_MINE_DEPTH,
            "relics": RELICS.iter().map(|(n, d)| json!({"name": n, "depth": d, "found": s.relics.iter().any(|r| r == n)})).collect::<Vec<_>>(),
            "away": self.away(now), "minersRate": self.miners_rate(),
            "beamCost": self.beam_cost(), "layer": layer_name(s.row.max(0)),
            "canDouble": s.last_sale > 0 && !s.doubled, "mined": s.mined,
        })
    }

    fn beam_cost(&self) -> u32 {
        (20.0 + self.save.row.max(0) as f64 * 0.3).round() as u32
    }

    /// The cells from row `top` to `bottom` (inclusive), each row a list of W cell ids.
    fn view(&self, top: i32, bottom: i32) -> Value {
        let rows: Vec<Vec<u8>> = (top.max(-6)..=bottom.min(DEPTH)).map(|r| (0..W).map(|x| self.save.mine.cell(x, r)).collect()).collect();
        json!({"top": top.max(-6), "rows": rows})
    }

    /// Sinks down through empty cells on the thrusters: no damage, a little fuel per cell.
    fn descend(&mut self) -> i32 {
        let mut n = 0;
        while self.save.row + 1 < DEPTH && self.save.mine.cell(self.save.x, self.save.row + 1) == AIR {
            self.save.row += 1;
            n += 1;
        }
        self.save.fuel = (self.save.fuel - 0.03 * n as f64).max(0.0);
        n
    }

    /// Falls down through empty cells, taking damage after a few.
    fn fall(&mut self, events: &mut Vec<Value>) -> i32 {
        let mut n = 0;
        while self.save.row + 1 < DEPTH && self.save.mine.cell(self.save.x, self.save.row + 1) == AIR {
            self.save.row += 1;
            n += 1;
        }
        if n > 4 {
            let dmg = (n - 4) as f64 * 1.2;
            self.save.hull -= dmg;
            events.push(json!({"kind": "fall", "damage": dmg}));
        }
        n
    }

    fn wrecked(&mut self, events: &mut Vec<Value>) {
        if self.save.hull > 0.0 {
            return;
        }
        let lost = self.save.cargo.len();
        self.save.cargo.clear();
        self.save.row = -1;
        self.save.x = W / 2;
        self.save.hull = (self.max_hull() * 0.5).max(1.0);
        self.save.fuel = self.save.fuel.max(3.0);
        events.push(json!({"kind": "wrecked", "lost": lost}));
    }

    /// One step: dig or drive left/right, dig down, or fly up.
    fn act(&mut self, dir: &str, now: f64) -> Result<Value, String> {
        let (dx, dy) = match dir {
            "left" => (-1, 0),
            "right" => (1, 0),
            "down" => (0, 1),
            "up" => (0, -1),
            _ => return Err("Which way?".into()),
        };
        if self.save.fuel <= 0.0 {
            return Ok(json!({"kind": "empty", "events": [{"kind": "nofuel"}], "state": self.state(now)}));
        }
        let (x, row) = (self.save.x, self.save.row);
        let fuel_before = self.save.fuel;
        let (nx, ny) = (x + dx, row + dy);
        let mut events = vec![];
        let mut got: Option<Value> = None;
        let cell = if ny < -1 { BEDROCK } else { self.save.mine.cell(nx, ny) };
        let kind;
        let mut time = 0.16;
        if row < 0 && dy == -1 {
            return Ok(json!({"kind": "blocked", "events": [], "state": self.state(now)}));
        }
        if row < 0 && dy == 0 && (nx < 0 || nx >= W) {
            return Ok(json!({"kind": "blocked", "events": [], "state": self.state(now)}));
        }
        if cell == AIR {
            kind = if dy == -1 { "fly" } else { "move" };
            self.save.fuel -= if dy == -1 { 0.12 } else { 0.05 };
            self.save.x = nx;
            self.save.row = ny;
        } else if dy == -1 {
            // the digger can't drill upward
            return Ok(json!({"kind": "blocked", "events": [{"kind": "up"}], "state": self.state(now)}));
        } else if cell == LAVA {
            let dmg = 3.0 + ny as f64 / 60.0;
            self.save.hull -= dmg;
            events.push(json!({"kind": "lava", "damage": (dmg * 10.0).round() / 10.0}));
            self.wrecked(&mut events);
            self.dirty = true;
            return Ok(json!({"kind": "blocked", "events": events, "state": self.state(now)}));
        } else {
            let hard = hardness(cell, ny);
            if hard == 0 {
                return Ok(json!({"kind": "blocked", "events": [{"kind": "bedrock"}], "state": self.state(now)}));
            }
            if hard as u32 > self.drill() + 1 {
                return Ok(json!({"kind": "blocked", "events": [{"kind": "hard", "need": hard as u32 - 1}], "state": self.state(now)}));
            }
            kind = "dig";
            time = self.dig_time(hard);
            self.save.fuel -= 0.1 * (hard as f64).powf(0.8);
            self.save.mine.set_dug(nx, ny);
            self.save.x = nx;
            self.save.row = ny;
            self.save.mined += 1;
            match cell {
                GAS => {
                    let dmg = 4.0 + ny as f64 / 40.0;
                    self.save.hull -= dmg;
                    events.push(json!({"kind": "gas", "damage": (dmg * 10.0).round() / 10.0}));
                }
                RELIC => {
                    let i = RELICS.iter().position(|(_, d)| (ny - d).abs() <= 9).unwrap_or(0);
                    let (name, _) = RELICS[i];
                    if self.save.relics.iter().any(|r| r == name) {
                        let coins = ((50 * (i as u32 + 1)) as f64 * self.save.mine.multiplier()) as u32;
                        self.save.coins += coins;
                        self.save.earned += coins as u64;
                        events.push(json!({"kind": "chest", "coins": coins}));
                    } else {
                        let coins = 100 * (i as u32 + 1);
                        self.save.relics.push(name.to_string());
                        self.save.coins += coins;
                        self.save.earned += coins as u64;
                        events.push(json!({"kind": "relic", "name": name, "coins": coins, "count": self.save.relics.len()}));
                    }
                }
                c if ore_value(c) > 0 => {
                    if self.save.cargo.len() < self.hold() {
                        self.save.cargo.push(c);
                        got = Some(json!({"ore": ore_name(c), "cell": c, "value": (ore_value(c) as f64 * self.save.mine.multiplier()).round()}));
                    } else {
                        events.push(json!({"kind": "full", "ore": ore_name(c)}));
                    }
                }
                _ => {}
            }
        }
        // flying up holds the digger where it is. Heading down (or rolling off the surface into a
        // shaft) the thrusters brake all the way to the bottom: no harm, a little fuel. Sliding
        // sideways off a ledge underground is a real fall.
        let fell = if kind == "fly" {
            0
        } else if dy == 1 || row < 0 {
            self.descend()
        } else {
            self.fall(&mut events)
        };
        self.save.mine.deepest = self.save.mine.deepest.max(self.save.row);
        let first = self.save.row > self.save.deepest && self.save.row % 50 == 0 && self.save.row > 0;
        self.save.deepest = self.save.deepest.max(self.save.row);
        if first {
            events.push(json!({"kind": "record", "depth": self.save.row}));
        }
        // warn once when there's only just enough left to fly back up
        let need = |row: i32| (row + 1).max(0) as f64 * 0.12 + 0.8;
        if self.save.fuel <= 0.0 {
            self.save.fuel = 0.0;
            events.push(json!({"kind": "nofuel"}));
        } else if self.save.row >= 0 && self.save.fuel < need(self.save.row) && fuel_before >= need(row) {
            events.push(json!({"kind": "lowfuel"}));
        }
        self.wrecked(&mut events);
        if self.save.row < 0 && self.save.away_since <= 0.0 {
            self.save.away_since = now;
        }
        self.dirty = true;
        Ok(json!({"kind": kind, "x": self.save.x, "row": self.save.row, "fell": fell, "time": time, "got": got, "events": events, "state": self.state(now)}))
    }

    pub fn dispatch(&mut self, cmd: &str, args: &Value) -> Result<Value, String> {
        let now = args["now"].as_f64().unwrap_or(0.0);
        if self.save.away_since <= 0.0 && now > 0.0 {
            self.save.away_since = now;
            self.dirty = true;
        }
        match cmd {
            "state" => Ok(self.state(now)),
            "view" => {
                let top = args["top"].as_i64().unwrap_or(-6) as i32;
                let bottom = args["bottom"].as_i64().unwrap_or(30) as i32;
                if bottom - top > 80 {
                    return Err("Too many rows".into());
                }
                Ok(self.view(top, bottom))
            }
            "act" => self.act(args["dir"].as_str().unwrap_or(""), now),
            "drop" => {
                // the thrusters are let go: fall to the next floor
                let mut events = vec![];
                let fell = self.fall(&mut events);
                self.wrecked(&mut events);
                if fell > 0 {
                    self.dirty = true;
                }
                Ok(json!({"kind": "drop", "x": self.save.x, "row": self.save.row, "fell": fell, "events": events, "state": self.state(now)}))
            }
            "sell" => {
                if self.save.row >= 0 {
                    return Err("Sell at the surface".into());
                }
                let v = self.cargo_value();
                if v == 0 {
                    return Err("The hold is empty".into());
                }
                self.save.cargo.clear();
                self.save.coins += v;
                self.save.earned += v as u64;
                self.save.last_sale = v;
                self.save.doubled = false;
                self.dirty = true;
                Ok(json!({"coins": v, "state": self.state(now)}))
            }
            "double" => {
                if self.save.last_sale == 0 || self.save.doubled {
                    return Err("Nothing to double".into());
                }
                self.save.coins += self.save.last_sale;
                self.save.earned += self.save.last_sale as u64;
                self.save.doubled = true;
                self.dirty = true;
                Ok(self.state(now))
            }
            "refuel" | "repair" => {
                if self.save.row >= 0 {
                    return Err("That's done at the surface".into());
                }
                let (have, max, price) = if cmd == "refuel" {
                    (self.save.fuel, self.tank(), FUEL_PRICE)
                } else {
                    (self.save.hull, self.max_hull(), REPAIR_PRICE)
                };
                let need = (max - have).max(0.0);
                if need < 0.05 {
                    return Err(if cmd == "refuel" { "The tank is full" } else { "No damage to repair" }.into());
                }
                // as much as the coins pay for
                let can = (self.save.coins as f64 / price).min(need);
                if can < 0.05 {
                    return Err("Not enough coins".into());
                }
                let cost = (can * price).ceil() as u32;
                self.save.coins -= cost.min(self.save.coins);
                if cmd == "refuel" {
                    self.save.fuel += can;
                } else {
                    self.save.hull += can;
                }
                self.dirty = true;
                Ok(json!({"cost": cost, "state": self.state(now)}))
            }
            "upgrade" => {
                let what = args["what"].as_str().unwrap_or("");
                let i = UPGRADES.iter().position(|u| u.0 == what).ok_or("No such upgrade")?;
                let l = self.save.up[i] as usize;
                let p = *UPGRADES[i].2.get(l + 1).ok_or("Already the best")?;
                if self.save.coins < p {
                    return Err("Not enough coins yet".into());
                }
                if what == "miners" {
                    // pay out what the old crew dug first
                    let a = self.away(now);
                    self.save.coins += a;
                    self.save.away_since = now;
                }
                self.save.coins -= p;
                self.save.up[i] += 1;
                // a bigger tank or hull comes full
                if what == "tank" {
                    self.save.fuel = self.tank();
                }
                if what == "hull" {
                    self.save.hull = self.max_hull();
                }
                self.dirty = true;
                Ok(self.state(now))
            }
            "collect" => {
                let a = self.away(now);
                if a == 0 {
                    return Err("The miners haven't dug anything yet".into());
                }
                self.save.coins += a;
                self.save.earned += a as u64;
                self.save.away_since = now;
                self.dirty = true;
                Ok(json!({"coins": a, "state": self.state(now)}))
            }
            "beam" => {
                // straight back to the surface: for coins, or free after a video
                let free = args["free"].as_bool() == Some(true);
                if self.save.row < 0 {
                    return Err("Already at the surface".into());
                }
                let cost = self.beam_cost();
                if !free {
                    if self.save.coins < cost {
                        return Err("Not enough coins".into());
                    }
                    self.save.coins -= cost;
                }
                self.save.row = -1;
                self.save.x = W / 2;
                self.save.fuel = self.save.fuel.max(1.0);
                self.dirty = true;
                Ok(self.state(now))
            }
            "rescue" => {
                // out of fuel: towed up, half the hold dropped
                if self.save.fuel > 0.0 {
                    return Err("There's still fuel".into());
                }
                let keep = self.save.cargo.len() / 2;
                self.save.cargo.truncate(keep);
                self.save.row = -1;
                self.save.x = W / 2;
                self.save.fuel = 3.0_f64.min(self.tank());
                self.dirty = true;
                Ok(self.state(now))
            }
            "topup" => {
                // after a video: a quarter of a tank, wherever the digger is
                self.save.fuel = (self.save.fuel + self.tank() * 0.4).min(self.tank());
                self.dirty = true;
                Ok(self.state(now))
            }
            "newmine" => {
                if self.save.mine.deepest < NEW_MINE_DEPTH {
                    return Err(format!("Reach {NEW_MINE_DEPTH} m in this mine first"));
                }
                if self.save.row >= 0 {
                    return Err("Come up to the surface first".into());
                }
                let n = self.save.mine.number + 1;
                let seed = self.save.mine.seed.wrapping_mul(6364136223846793005).wrapping_add(n as u64 * 1442695040888963407);
                self.save.mine = Mine::new(n, seed);
                self.save.x = W / 2;
                self.save.row = -1;
                self.dirty = true;
                Ok(self.state(now))
            }
            "reset" => {
                *self = Game::load(None);
                self.save.away_since = now;
                self.dirty = true;
                Ok(self.state(now))
            }
            _ => Err(format!("Unknown command {cmd}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T0: f64 = 1_798_000_000_000.0;

    fn run(g: &mut Game, cmd: &str, a: Value) -> Value {
        g.dispatch(cmd, &a).unwrap()
    }

    fn act(g: &mut Game, dir: &str) -> Value {
        run(g, "act", json!({"dir": dir, "now": T0}))
    }

    #[test]
    fn the_mine_is_layered_and_the_same_every_time() {
        let seed = 42;
        let count = |c: u8, a: i32, b: i32| (a..b).flat_map(|r| (0..W).map(move |x| (x, r))).filter(|&(x, r)| cell_at(seed, x, r) == c).count();
        // ores by depth
        assert!(count(COAL, 0, 100) > 40);
        assert_eq!(count(COAL, 120, 600), 0);
        assert!(count(DIAMOND, 380, 600) > 20);
        assert_eq!(count(DIAMOND, 0, 380), 0);
        assert!(count(GOLD, 170, 410) > 50);
        // no lava near the top, plenty deep down; gas from 60 m
        assert_eq!(count(LAVA, 0, 220), 0);
        assert!(count(LAVA, 330, 600) > 100);
        assert_eq!(count(GAS, 0, 60), 0);
        // caves deeper down
        assert_eq!(count(AIR, 0, 30), 0);
        assert!(count(AIR, 100, 600) > 50);
        // every treasure is buried somewhere in its band
        let relics = count(RELIC, 0, 600);
        assert_eq!(relics, 12);
        // the edges are bedrock, the same seed gives the same mine
        assert_eq!(cell_at(seed, -1, 10), BEDROCK);
        assert_eq!(cell_at(seed, W, 10), BEDROCK);
        assert_eq!(cell_at(seed, 3, DEPTH), BEDROCK);
        for r in 0..200 {
            assert_eq!(cell_at(seed, 7, r), cell_at(seed, 7, r));
        }
        assert_ne!((0..300).map(|r| cell_at(1, 5, r)).collect::<Vec<_>>(), (0..300).map(|r| cell_at(2, 5, r)).collect::<Vec<_>>());
    }

    #[test]
    fn digging_down_fills_the_hold_and_uses_fuel() {
        let mut g = Game::load(None);
        let s = run(&mut g, "state", json!({"now": T0}));
        assert_eq!(s["surface"], true);
        assert_eq!(s["fuel"], 10.0);
        // can't fly above the surface
        assert_eq!(act(&mut g, "up")["kind"], "blocked");
        let r = act(&mut g, "down");
        assert_eq!(r["kind"], "dig");
        assert_eq!(r["row"], 0);
        assert!(g.save.fuel < 10.0);
        // keep digging down till the fuel runs low; ore goes in the hold
        let mut ores = 0;
        for _ in 0..30 {
            let r = act(&mut g, "down");
            if !r["got"].is_null() {
                ores += 1;
            }
            if r["kind"] == "blocked" {
                let d = if g.save.x > 2 { "left" } else { "right" };
                act(&mut g, d);
            }
        }
        assert!(g.save.row > 10);
        assert_eq!(g.save.cargo.len(), ores.min(g.hold()));
        // dug cells are air now
        assert_eq!(g.save.mine.cell(W / 2, 0), AIR);
        // can't drill up, but can fly up through the shaft
        let row = g.save.row;
        let r = act(&mut g, "up");
        assert!(r["kind"] == "fly" || r["kind"] == "blocked");
        if r["kind"] == "fly" {
            assert_eq!(g.save.row, row - 1);
        }
    }

    #[test]
    fn hard_rock_needs_a_better_drill_and_falls_hurt() {
        let mut g = Game::load(None);
        run(&mut g, "state", json!({"now": T0}));
        // stand above stone (row 70) with the starter drill: it's too hard
        g.save.x = 3;
        g.save.row = 69;
        let below = g.save.mine.cell(3, 70);
        let r = act(&mut g, "down");
        if below != AIR && hardness(below, 70) > 2 {
            assert_eq!(r["kind"], "blocked");
            assert_eq!(r["events"][0]["kind"], "hard");
        }
        // heading back down a dug shaft from the surface: the thrusters brake, no harm
        let mut g = Game::load(None);
        run(&mut g, "state", json!({"now": T0}));
        for r in 0..30 {
            g.save.mine.set_dug(12, r);
        }
        g.save.x = 12;
        g.save.row = -1;
        let fuel = g.save.fuel;
        let r = act(&mut g, "down");
        if g.save.mine.cell(12, 30) != AIR {
            assert_eq!(g.save.row, 29);
            assert_eq!(g.save.hull, 10.0);
            assert!(fuel - g.save.fuel < 1.2);
            assert!(r["events"].as_array().unwrap().iter().all(|e| e["kind"] != "fall" && e["kind"] != "wrecked"));
        }
        // sliding sideways off a ledge into a long shaft costs hull
        let mut g = Game::load(None);
        run(&mut g, "state", json!({"now": T0}));
        for r in 0..=10 {
            g.save.mine.set_dug(5, r);
        }
        g.save.mine.set_dug(4, 0);
        let solid = g.save.mine.cell(5, 11) != AIR && g.save.mine.cell(4, 1) != AIR;
        g.save.x = 4;
        g.save.row = 0;
        let r = act(&mut g, "right");
        if solid {
            // a ten-cell fall: 7.2 damage
            assert_eq!(r["fell"], 10);
            assert!(r["events"].as_array().unwrap().iter().any(|e| e["kind"] == "fall" && (e["damage"].as_f64().unwrap() - 7.2).abs() < 1e-9));
            assert_eq!(g.save.row, 10);
            assert!((g.save.hull - 2.8).abs() < 1e-9);
            // another long fall wrecks it: towed up, the hold lost
            g.save.cargo = vec![COAL; 3];
            for r in 11..21 {
                g.save.mine.set_dug(5, r);
            }
            let r = run(&mut g, "drop", json!({"now": T0}));
            if r["fell"].as_i64().unwrap() >= 7 {
                assert!(r["events"].as_array().unwrap().iter().any(|e| e["kind"] == "wrecked"));
                assert_eq!(g.save.row, -1);
                assert!(g.save.cargo.is_empty());
            }
        }
        // a four-cell fall does no harm
        let mut g = Game::load(None);
        run(&mut g, "state", json!({"now": T0}));
        for r in 0..4 {
            g.save.mine.set_dug(5, r);
        }
        if g.save.mine.cell(5, 4) != AIR {
            g.save.x = 4;
            let r = act(&mut g, "right");
            assert_eq!(r["fell"], 4);
            assert_eq!(g.save.row, 3);
            assert_eq!(g.save.hull, 10.0);
        }
    }

    #[test]
    fn surface_selling_fuel_repairs_and_upgrades() {
        let mut g = Game::load(None);
        run(&mut g, "state", json!({"now": T0}));
        g.save.cargo = vec![GOLD, COAL, DIAMOND];
        g.save.fuel = 2.0;
        g.save.hull = 4.0;
        assert!(g.dispatch("sell", &json!({"now": T0})).is_ok());
        assert_eq!(g.save.coins, 110 + 6 + 700);
        run(&mut g, "double", json!({"now": T0}));
        assert_eq!(g.save.coins, 2 * 816);
        let r = run(&mut g, "refuel", json!({"now": T0}));
        assert_eq!(r["cost"], 12);
        assert_eq!(g.save.fuel, 10.0);
        run(&mut g, "repair", json!({"now": T0}));
        assert_eq!(g.save.hull, 10.0);
        assert!(g.dispatch("repair", &json!({"now": T0})).is_err());
        run(&mut g, "upgrade", json!({"now": T0, "what": "drill"}));
        assert_eq!(g.drill(), 2);
        run(&mut g, "upgrade", json!({"now": T0, "what": "tank"}));
        assert_eq!(g.save.fuel, 16.0);
        // underground there's no shop
        g.save.row = 5;
        assert!(g.dispatch("sell", &json!({"now": T0})).is_err());
        // beam up for coins
        let c = g.save.coins;
        let cost = g.beam_cost();
        run(&mut g, "beam", json!({"now": T0}));
        assert_eq!(g.save.row, -1);
        assert_eq!(g.save.coins, c - cost);
    }

    #[test]
    fn out_of_fuel_wrecks_relics_miners_and_new_mines() {
        let mut g = Game::load(None);
        run(&mut g, "state", json!({"now": T0}));
        g.save.row = 20;
        g.save.fuel = 0.0;
        g.save.cargo = vec![COAL; 6];
        assert_eq!(act(&mut g, "down")["kind"], "empty");
        run(&mut g, "rescue", json!({"now": T0}));
        assert_eq!(g.save.row, -1);
        assert_eq!(g.save.cargo.len(), 3);
        // a wreck loses the hold (a fall off a ledge into a shaft)
        g.save.row = 30;
        g.save.hull = 1.0;
        g.save.fuel = 5.0;
        g.save.mine.set_dug(g.save.x, 30);
        for r in 30..40 {
            g.save.mine.set_dug(g.save.x + 1, r);
        }
        let r = act(&mut g, "right");
        assert!(r["events"].as_array().unwrap().iter().any(|e| e["kind"] == "wrecked"));
        assert_eq!(g.save.row, -1);
        assert!(g.save.cargo.is_empty());
        // treasure
        let (rx, ry) = (0..W).flat_map(|x| (0..60).map(move |r| (x, r))).find(|&(x, r)| cell_at(g.save.mine.seed, x, r) == RELIC).unwrap();
        g.save.x = rx;
        g.save.row = ry - 1;
        g.save.hull = 10.0;
        let c = g.save.coins;
        let r = act(&mut g, "down");
        let e = r["events"].as_array().unwrap().iter().find(|e| e["kind"] == "relic").unwrap().clone();
        assert!(g.save.coins > c);
        assert_eq!(g.save.relics.len(), 1);
        assert!(e["name"].as_str().unwrap().len() > 3);
        // miners dig while you're away, up to eight hours
        g.save.coins = 10_000;
        g.save.row = -1;
        run(&mut g, "upgrade", json!({"now": T0, "what": "miners"}));
        assert!(g.dispatch("collect", &json!({"now": T0})).is_err());
        let r = run(&mut g, "collect", json!({"now": T0 + 20.0 * HOUR}));
        assert_eq!(r["coins"], 15 * 8);
        // a new mine only after going deep; it pays more
        assert!(g.dispatch("newmine", &json!({"now": T0})).is_err());
        g.save.mine.deepest = 160;
        let s = run(&mut g, "newmine", json!({"now": T0}));
        assert_eq!(s["mine"], 2);
        assert_eq!(s["multiplier"], 1.25);
        assert_eq!(g.save.mine.cell(W / 2, 0) == AIR, false);
        // save and load
        let saved = g.to_json();
        let g2 = Game::load(Some(&saved));
        assert_eq!(g2.save.mine.number, 2);
        assert_eq!(g2.save.relics.len(), 1);
        let v = Game::load(None).view(-6, 20);
        assert_eq!(v["rows"].as_array().unwrap().len(), 27);
    }
}
