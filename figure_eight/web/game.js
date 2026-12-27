/*! Figure Eight by Johannes Rabauer. MIT license in LICENSE.txt. */

// rules.js
var DT = 1 / 60;
var POND = { a: 380, b: 560, n: 2.5 };
var LINE_LIFE = 17;
var PLATE_TIME = 240;
var TAU = Math.PI * 2;
var MAX_COMBO = 10;
var STEP = 8;
var BLADES = {
  classic: { speed: 1, turn: 1, air: 1, iceDrain: 1, cut: 1, door: 1, size: 1, flower: 1, window: 0 },
  long: { speed: 1.2, turn: 0.88, air: 1, iceDrain: 1, cut: 1, door: 1, size: 1, flower: 1, window: 1.2 },
  dancer: { speed: 0.93, turn: 1.32, air: 1, iceDrain: 1, cut: 1, door: 1, size: 1, flower: 2, window: 0 },
  diver: { speed: 1, turn: 1, air: 1.45, iceDrain: 1.3, cut: 1, door: 1, size: 1, flower: 1, window: 0 },
  ember: { speed: 1, turn: 1, air: 1, iceDrain: 1, cut: 1.6, door: 1.5, size: 1.25, flower: 1, window: 0 }
};
var SCHEDULE = [
  [20, "stone"],
  [40, "pike"],
  [56, "choice"],
  [74, "carp"],
  [92, "ducks"],
  [110, "current"],
  [128, "choice"],
  [148, "cold"],
  [164, "wels"],
  [184, "aurora"],
  [198, "choice"],
  [212, "pike2"],
  [226, "storm"],
  [PLATE_TIME, "plate"]
];
var ENCORE = ["choice", "cold", "wels", "ducks", "storm", "aurora", "carp"];
var SEAMS = 16;
var CHARMS = ["pick", "mirror", "seams", "lamp", "hunter", "whirl"];
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t2 = a;
    t2 = Math.imul(t2 ^ t2 >>> 15, t2 | 1);
    t2 ^= t2 + Math.imul(t2 ^ t2 >>> 7, t2 | 61);
    return ((t2 ^ t2 >>> 14) >>> 0) / 4294967296;
  };
}
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
var wrap = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
var clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
var dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
var edge = (x, y) => Math.abs(x / POND.a) ** POND.n + Math.abs(y / POND.b) ** POND.n;
function pull(x, y, m = 1) {
  const f = edge(x, y);
  if (f <= m) return { x, y };
  const k = (m / f) ** (1 / POND.n);
  return { x: x * k, y: y * k };
}
function rimPoint(ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return pull(c * 2e3, s * 2e3, 1);
}
function steerTo(p, x, y) {
  const dx = x - p.x, dy = y - p.y;
  if (dx * dx + dy * dy < 300) return 0;
  return steerDir(p, Math.atan2(dy, dx));
}
function steerDir(p, ang) {
  return clamp(wrap(ang - p.h) * 2.8 - p.om * 0.22, -1, 1);
}
function segHit(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t2 = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  if (t2 < 0 || t2 >= 1 || u < 0 || u >= 1) return null;
  return { x: ax + rx * t2, y: ay + ry * t2, sin: Math.abs(den) / (Math.hypot(rx, ry) * Math.hypot(sx, sy) || 1) };
}
function inPoly(x, y, pts, from) {
  let c = false;
  for (let i = from, j = pts.length - 1; i < pts.length; j = i++) {
    const p = pts[i], q = pts[j];
    if (p.y > y !== q.y > y && x < (q.x - p.x) * (y - p.y) / (q.y - p.y) + p.x) c = !c;
  }
  return c;
}
function createGame({ seed = 1, players = 1, blade = "classic", round: round2 = 0, charm = "" } = {}) {
  const g2 = {
    seed,
    players,
    round: round2,
    rnd: mulberry(seed + round2 * 7919),
    t: 0,
    clock: 0,
    over: null,
    events: [],
    strokes: [],
    holes: [],
    seams: [],
    flowers: [],
    lanterns: [],
    pikes: [],
    carps: [],
    stones: [],
    current: null,
    cold: null,
    aurora: null,
    sched: 0,
    encore: PLATE_TIME + 18,
    nextId: 1,
    stoneAt: players === 2 ? 26 : Infinity,
    stoneGap: 13,
    flowerAt: 0,
    lanternAt: 0,
    finished: false,
    sk: [],
    charms: charm ? [charm] : [],
    bag: [],
    ducks: null,
    wels: null
  };
  const B = BLADES[blade] || BLADES.classic;
  for (let i = 0; i < players; i++) {
    const s = i === 0 ? 1 : -1;
    g2.sk.push({
      i,
      x: players === 2 ? 40 * s : 0,
      y: 385 * s,
      h: -Math.PI / 2 * s,
      om: 0,
      v: 195,
      vx: 0,
      vy: -195 * s,
      boost: 0,
      steer: 0,
      side: 0,
      air: 1,
      ice: 1,
      score: 0,
      combo: 0,
      comboT: 0,
      lift: 0,
      ignore: 0,
      entry: null,
      spots: [],
      stroke: null,
      turned: 0,
      edgeTurn: 0,
      loopDir: 0,
      breaking: 0,
      breaks: 0,
      gasp: 0,
      hurt: 0,
      diveCross: 0,
      sideT: 0,
      picks: 0,
      B,
      stats: {
        cross: 0,
        below: 0,
        dives: 0,
        otherDoor: 0,
        eights: 0,
        flowers: 0,
        flowerMax: 0,
        lanterns: 0,
        pikes: 0,
        carps: 0,
        sunk: 0,
        maxCombo: 0,
        carried: 0,
        lowAir: 1,
        diveCross: 0,
        saved: 0,
        time: 0,
        charms: 0,
        ducks: 0,
        wels: 0
      }
    });
  }
  prelude(g2);
  for (const p of g2.sk) startStroke(g2, p);
  return g2;
}
function prelude(g2) {
  const eight = [], oval = [];
  for (let i = 0; i <= 90; i++) {
    const a = i / 90 * TAU;
    eight.push({ x: Math.sin(2 * a) * 118, y: -Math.cos(a - Math.PI / 2) * 232 });
  }
  for (let i = 0; i <= 90; i++) {
    const a = i / 90 * TAU, r = 1 + 0.07 * Math.cos(6 * a);
    oval.push({ x: Math.cos(a) * 235 * r, y: Math.sin(a) * 335 * r });
  }
  for (const pts of [eight, oval]) {
    g2.strokes.push({ owner: -2, side: 0, head: 0, pts: pts.map((q) => ({ x: q.x, y: q.y, t: 9, w: 0.5, z: 0 })) });
  }
  const m = g2.rnd() < 0.5 ? 1 : -1;
  if (g2.players === 1) {
    openHole(g2, 0, 0, -2, 21, true);
    openHole(g2, 205 * m, -175, -2, 23, true);
    openHole(g2, -215 * m, 150, -2, 25, true);
  } else {
    openHole(g2, 205, -150, -2, 20, true);
    openHole(g2, -205, 150, -2, 20, true);
  }
  for (let i = 0; i < 3; i++) spawnFlower(g2);
  for (let i = 0; i < 5; i++) spawnLantern(g2);
}
function startStroke(g2, p) {
  p.stroke = { owner: p.i, side: p.side, head: 0, pts: [{ x: p.x, y: p.y, t: g2.clock, w: 0, z: 0 }] };
  g2.strokes.push(p.stroke);
}
function openHole(g2, x, y, owner, life = 0, ready = false) {
  const B = g2.sk[0]?.B || BLADES.classic;
  const q = pull(x, y, 0.86);
  const cooler = Math.max(0.62, 1 - g2.t / 700);
  const h = {
    id: g2.nextId++,
    x: q.x,
    y: q.y,
    owner,
    age: ready ? 2 : 0,
    rem: life || 12.5 * cooler * B.door,
    max: 0,
    r: 0,
    R: 32 * B.size,
    dir: 0,
    born: g2.t,
    used: 0,
    spin: g2.rnd() * TAU
  };
  g2.flowers = g2.flowers.filter((f) => dist(f, h) > 46);
  h.max = h.rem;
  h.r = ready ? h.R * 0.9 : 0;
  g2.holes.push(h);
  return h;
}
function freeSpot(g2, m, gap) {
  for (let k = 0; k < 24; k++) {
    const x = (g2.rnd() * 2 - 1) * POND.a, y = (g2.rnd() * 2 - 1) * POND.b, q = { x, y };
    if (edge(x, y) > m) continue;
    if (g2.holes.some((h) => dist(h, q) < 75) || g2.sk.some((p) => dist(p, q) < gap)) continue;
    if (g2.flowers.some((f) => dist(f, q) < 60) || g2.lanterns.some((f) => dist(f, q) < 110)) continue;
    return q;
  }
  return null;
}
function spawnFlower(g2) {
  const near = g2.flowers.length && g2.rnd() < 0.4 ? g2.flowers[g2.rnd() * g2.flowers.length | 0] : null;
  let q = freeSpot(g2, 0.55, 110);
  if (near) {
    const a = g2.rnd() * TAU, n = { x: near.x + Math.cos(a) * 66, y: near.y + Math.sin(a) * 66 };
    if (edge(n.x, n.y) < 0.55 && !g2.holes.some((h) => dist(h, n) < 60)) q = n;
  }
  if (q) g2.flowers.push({ x: q.x, y: q.y, born: g2.t, a: g2.rnd() * TAU, id: g2.nextId++ });
}
function spawnLantern(g2) {
  const q = freeSpot(g2, 0.75, 120);
  if (q) g2.lanterns.push({ x: q.x, y: q.y, born: g2.t, a: g2.rnd() * TAU, id: g2.nextId++ });
}
var has = (g2, c) => g2.charms.includes(c);
var emit = (g2, type, p, data) => g2.events.push({ type, p: p ? p.i : -1, x: p?.x, y: p?.y, ...data });
var mult = (g2, p) => Math.min(MAX_COMBO, 1 + (Math.max(0, p.combo - 1) >> 1)) * (g2.aurora && g2.aurora.on ? 2 : 1);
function bump(p, by = 1) {
  p.combo = p.comboT > 0 ? p.combo + by : by;
  p.comboT = 3.4 + p.B.window;
  p.stats.maxCombo = Math.max(p.stats.maxCombo, p.combo);
}
function hold(p) {
  if (p.combo) p.comboT = Math.max(p.comboT, 3.4 + p.B.window);
}
function gain(g2, p, pts, x, y, kind) {
  const n = Math.round(pts * mult(g2, p));
  p.score += n;
  emit(g2, "gain", p, { n, x, y, kind, combo: p.combo });
}
function step(g2) {
  if (g2.over) return;
  g2.t += DT;
  g2.clock += g2.sk.every((p) => p.side) ? DT * 0.35 : DT;
  schedule(g2);
  for (const p of g2.sk) moveSkater(g2, p);
  if (g2.players === 2) bumpSkaters(g2);
  updateHoles(g2);
  updateWorld(g2);
  for (const p of g2.sk) if (!g2.over) {
    checkDoors(g2, p);
    meters(g2, p);
  }
}
function moveSkater(g2, p) {
  const below = p.side === 1, B = p.B;
  const omMax = (below ? 3.2 : 3.8) * B.turn;
  const want = clamp(p.steer, -1, 1) * omMax;
  p.om += (want - p.om) * (1 - Math.exp(-DT * (below ? 8 : 11)));
  const dh = p.om * DT;
  p.h = wrap(p.h + dh);
  p.turned += dh;
  if (Math.sign(dh) !== Math.sign(p.edgeTurn) && Math.abs(p.om) > 0.8) {
    if (Math.abs(p.edgeTurn) > 1.3) {
      p.boost = Math.min(80, p.boost + 62);
      emit(g2, "push", p);
    }
    p.edgeTurn = 0;
  }
  p.edgeTurn += dh;
  p.boost *= Math.exp(-DT * 0.8);
  const lazy = clamp((Math.abs(p.edgeTurn) - 5) / 8, 0, 1);
  const lean = p.om / omMax;
  let target = ((below ? 196 : 212) - 26 * lean * lean - 50 * lazy) * B.speed + p.boost;
  if (p.hurt > 0) {
    target *= 0.72;
    p.hurt -= DT;
  }
  if (p.gasp > 0) target *= 0.85;
  p.v += (target - p.v) * (1 - Math.exp(-DT * 3));
  const grip = 1 - Math.exp(-DT * (below ? 6 : 11));
  p.vx += (Math.cos(p.h) * p.v - p.vx) * grip;
  p.vy += (Math.sin(p.h) * p.v - p.vy) * grip;
  let nx = p.x + p.vx * DT, ny = p.y + p.vy * DT;
  if (below && g2.current?.on) {
    const c = g2.current, d = (nx - c.x) * -Math.sin(c.a) + (ny - c.y) * Math.cos(c.a);
    if (Math.abs(d) < c.w) {
      nx += Math.cos(c.a) * 78 * DT;
      ny += Math.sin(c.a) * 78 * DT;
    }
  }
  if (edge(nx, ny) > 0.955) {
    const e = 0.5, gx = edge(nx + e, ny) - edge(nx - e, ny), gy = edge(nx, ny + e) - edge(nx, ny - e);
    const l = Math.hypot(gx, gy) || 1, ux = gx / l, uy = gy / l;
    const out = p.vx * ux + p.vy * uy;
    if (out > 0) {
      if (out > 110) emit(g2, "bank", p);
      p.vx -= ux * out;
      p.vy -= uy * out;
      const tan = Math.atan2(uy, ux) + (Math.sin(p.h - Math.atan2(uy, ux)) >= 0 ? 1 : -1) * 1.72;
      const turn2 = clamp(wrap(tan - p.h), -7 * DT, 7 * DT);
      if (Math.cos(p.h - Math.atan2(uy, ux)) > -0.1) p.h = wrap(p.h + turn2);
    }
    const q = pull(nx, ny, 0.955);
    nx = q.x;
    ny = q.y;
  }
  const ox = p.x, oy = p.y;
  p.x = nx;
  p.y = ny;
  p.sideT += DT;
  if (p.lift > 0) p.lift -= DT;
  if (p.comboT > 0 && (p.comboT -= DT) <= 0) {
    if (p.combo > 2) emit(g2, "comboEnd", p, { combo: p.combo });
    p.combo = 0;
  }
  p.stats.time = g2.t;
  crossings(g2, p, ox, oy);
  const pts = p.stroke.pts, last2 = pts[pts.length - 1];
  if (Math.hypot(p.x - last2.x, p.y - last2.y) >= STEP) pts.push({ x: p.x, y: p.y, t: g2.clock, w: Math.abs(lean), z: 0 });
}
function crossings(g2, p, ox, oy) {
  const full = p.side === 0 && Math.abs(p.turned) > 5.3;
  for (const s of g2.strokes) {
    if (s.side !== 0) continue;
    const pts = s.pts;
    while (s.head < pts.length && g2.clock - pts[s.head].t > LINE_LIFE) s.head++;
    const own = s === p.stroke, end2 = pts.length - (own ? 14 : 1);
    for (let k = s.head; k < end2; k++) {
      const a = pts[k], b = pts[k + 1];
      if (a.z || Math.abs(a.x - p.x) > 24 || Math.abs(a.y - p.y) > 24) continue;
      let hit = segHit(ox, oy, p.x, p.y, a.x, a.y, b.x, b.y);
      if (!hit && full && own && Math.hypot(a.x - p.x, a.y - p.y) < 20) hit = { x: a.x, y: a.y };
      else if (!hit || hit.sin < 0.12) continue;
      if (p.side === 0 && g2.holes.some((h) => dist(h, hit) < h.R + 16)) continue;
      cross(g2, p, s, k, hit);
      return;
    }
  }
}
function isWorn(g2, p, hit) {
  p.spots = p.spots.filter((q) => g2.t - q.t < 11);
  const worn = p.spots.some((q) => q.side === p.side && dist(q, hit) < 85);
  p.spots.push({ x: hit.x, y: hit.y, t: g2.t, side: p.side });
  return worn;
}
function cross(g2, p, s, k, hit) {
  const worn = isWorn(g2, p, hit);
  const pts = s.pts;
  for (let i = Math.max(0, k - 5); i <= Math.min(pts.length - 1, k + 5); i++) pts[i].z = p.side ? 2 : 1;
  const rival = g2.players === 2 && s.owner >= 0 && s.owner !== p.i ? g2.sk[s.owner] : null;
  if (rival) {
    bump(p);
    gain(g2, p, 20, hit.x, hit.y, "rival");
    p.ice = Math.min(1, p.ice + 0.06);
    if (rival.side === 0) {
      const h2 = openHole(g2, rival.x + Math.cos(rival.h) * 165, rival.y + Math.sin(rival.h) * 165, p.i);
      h2.trap = rival.i;
      emit(g2, "trap", p, { x: h2.x, y: h2.y, victim: rival.i });
    } else {
      const d = nearestDoor(g2, rival);
      if (d) {
        d.rem = Math.min(d.rem, 2.6);
        emit(g2, "lid", p, { x: d.x, y: d.y, victim: rival.i });
      }
      rival.air = Math.max(0.05, rival.air - 0.08);
    }
    return;
  }
  if (p.side === 1) {
    p.stats.below++;
    p.diveCross++;
    p.stats.diveCross = Math.max(p.stats.diveCross, p.diveCross);
    if (worn) {
      if (!p.combo) bump(p);
    } else bump(p);
    p.ice = Math.min(1, p.ice + 0.03);
    gain(g2, p, worn ? 8 : 30, hit.x, hit.y, worn ? "worn" : "below");
    if (has(g2, "pick") && !worn && ++p.picks % 3 === 0) {
      const h2 = openHole(g2, hit.x, hit.y, p.i);
      emit(g2, "hole", p, { x: h2.x, y: h2.y });
    }
    return;
  }
  p.stats.cross++;
  let dir = 0, value = 10, caught = [];
  if (s === p.stroke) {
    let area = 0;
    for (let i = k + 1, j = pts.length - 1; i < pts.length; j = i++) area += pts[j].x * pts[i].y - pts[i].x * pts[j].y;
    dir = Math.sign(area);
    caught = encircle(g2, p, pts, k + 1);
    emit(g2, "loop", p, { from: k + 1, pts, dir });
  }
  const same = (worn || dir !== 0 && dir === p.loopDir) && !caught.length;
  if (dir) p.loopDir = dir;
  if (same) {
    hold(p);
    if (!p.combo) bump(p);
    value = worn ? 2 : 5;
  } else bump(p);
  gain(g2, p, value, hit.x, hit.y, same ? "worn" : "above");
  p.ice = Math.max(0, p.ice - 0.055 * p.B.cut * (has(g2, "mirror") ? 1.3 : 1));
  const h = openHole(g2, hit.x, hit.y, p.i);
  h.dir = dir;
  h.ang = p.h;
  p.turned = 0;
  emit(g2, "hole", p, { x: h.x, y: h.y });
  if (has(g2, "mirror") && Math.hypot(h.x, h.y) > 70 && !g2.holes.some((o) => Math.hypot(o.x + h.x, o.y + h.y) < 80)) {
    const m = openHole(g2, -h.x, -h.y, p.i);
    emit(g2, "hole", p, { x: m.x, y: m.y });
  }
}
function encircle(g2, p, pts, from) {
  const got = [];
  const inside = (o) => inPoly(o.x, o.y, pts, from);
  const fl = g2.flowers.filter(inside);
  if (fl.length) {
    g2.flowers = g2.flowers.filter((f) => !fl.includes(f));
    p.stats.flowers += fl.length;
    p.stats.flowerMax = Math.max(p.stats.flowerMax, fl.length);
    p.ice = Math.min(1, p.ice + 0.09 * fl.length);
    fl.forEach((f) => {
      gain(g2, p, 40 * fl.length * p.B.flower, f.x, f.y, "flower");
      got.push(f);
    });
  }
  for (const k of g2.pikes) if (k.state !== "caught" && inside(k)) {
    catchPike(g2, p, k);
    got.push(k);
  }
  for (const c of [...g2.carps]) if (inside(c)) {
    takeCarp(g2, p, c);
    got.push(c);
  }
  if (g2.wels && g2.wels.calm <= 0 && inside(g2.wels)) {
    loopWels(g2, p);
    got.push(g2.wels);
  }
  if (g2.players === 2) {
    for (const h of g2.holes) if (h.rem > 1.6 && h.age > 1 && inside(h)) {
      h.rem = 1.6;
      emit(g2, "lid", p, { x: h.x, y: h.y, victim: 1 - p.i });
    }
  }
  return got;
}
function takeCarp(g2, p, c) {
  g2.carps = g2.carps.filter((o) => o !== c);
  p.stats.carps++;
  bump(p);
  gain(g2, p, 150, c.x, c.y, "carp");
}
function catchPike(g2, p, k) {
  k.state = "caught";
  k.t = 13;
  k.chase = false;
  p.stats.pikes++;
  gain(g2, p, 120, k.x, k.y, "pike");
  emit(g2, "netted", p, { x: k.x, y: k.y });
}
function loopWels(g2, p) {
  const w = g2.wels;
  w.hp--;
  w.calm = 2.6;
  w.rest = 0;
  w.goal = null;
  bump(p);
  if (w.hp > 0) {
    gain(g2, p, 80, w.x, w.y, "welsHit");
    emit(g2, "welsHit", p, { x: w.x, y: w.y, left: w.hp });
    return;
  }
  g2.wels = null;
  p.stats.wels++;
  p.ice = 1;
  gain(g2, p, 400, w.x, w.y, "wels");
}
function takeCharm(g2, p, h) {
  g2.charms.push(h.charm);
  p.stats.charms++;
  emit(g2, "charm", p, { x: h.x, y: h.y, charm: h.charm });
  if (h.charm === "hunter") spawnPike(g2);
  h.charm = "";
  for (const o of g2.holes) if (o.charm) {
    o.charm = "";
    o.rem = Math.min(o.rem, 1.4);
  }
}
function whirl(g2, p, at2) {
  const near = (o) => dist(o, at2) < 270;
  for (const f of g2.flowers.filter(near)) {
    p.stats.flowers++;
    p.ice = Math.min(1, p.ice + 0.09);
    gain(g2, p, 40 * p.B.flower, f.x, f.y, "flower");
  }
  for (const l of g2.lanterns.filter(near)) {
    p.stats.lanterns++;
    gain(g2, p, 15, l.x, l.y, "lantern");
  }
  g2.flowers = g2.flowers.filter((o) => !near(o));
  g2.lanterns = g2.lanterns.filter((o) => !near(o));
  for (const s of g2.stones) if (s.warn <= 0 && near(s)) {
    s.gone = true;
    p.stats.sunk++;
    gain(g2, p, 60, s.x, s.y, "sunk");
  }
  emit(g2, "whirl", p, { x: at2.x, y: at2.y });
}
function nearestDoor(g2, p) {
  let best = null, bd = Infinity;
  for (const h of g2.holes) {
    if (h.r < 12 || h.plug) continue;
    const d = dist(h, p);
    if (d < bd && h.rem > (d - 30) / 215) {
      bd = d;
      best = h;
    }
  }
  return best;
}
function updateHoles(g2) {
  const rate = g2.cold?.on ? 2 : 1;
  for (const h of g2.holes) {
    h.age += DT;
    h.rem -= DT * (h.charm ? 1 : rate);
    h.plug = !!g2.wels && g2.wels.calm <= 0 && dist(g2.wels, h) < 46;
    const grow = clamp(h.age / 1.1, 0, 1), frz = clamp(h.rem / 2.6, 0, 1);
    h.r = h.R * (1 - (1 - grow) ** 2) * (1 + Math.min(0.32, h.age * 0.026)) * (0.45 + 0.55 * frz);
    if (h.rem <= 0) {
      g2.seams.push({ x: h.x, y: h.y, r: h.R, a: h.spin, paid: false });
      g2.events.push({ type: "sealed", p: -1, x: h.x, y: h.y, r: h.R, a: h.spin });
    }
  }
  g2.holes = g2.holes.filter((h) => h.rem > 0);
}
function checkDoors(g2, p) {
  let near = false;
  for (const h of g2.holes) {
    const d = dist(h, p);
    if (h.id === p.ignore) {
      if (d < h.r + 26) near = true;
      continue;
    }
    if (p.lift > 0 || h.r < 12 || h.age < 0.5 || h.plug) continue;
    if (p.side === 0 && d < h.r * 0.86) {
      dive(g2, p, h);
      return;
    }
    if (p.side === 1 && d < h.r + 12) {
      surface(g2, p, h);
      return;
    }
  }
  if (!near && p.ignore) p.ignore = 0;
}
function dive(g2, p, h) {
  const eight = h.owner === p.i && h.dir && h.dir * p.turned < -2.9;
  p.side = 1;
  p.sideT = 0;
  p.ignore = h.id;
  p.entry = h.id;
  p.entryAt = { x: h.x, y: h.y };
  p.diveCross = 0;
  p.stats.dives++;
  if (!h.used) h.rem = Math.max(h.rem, 4.5);
  h.used++;
  if (h.charm) takeCharm(g2, p, h);
  if (eight) {
    bump(p, 3);
    p.stats.eights++;
    p.air = 1;
    gain(g2, p, 100, h.x, h.y, "eight");
    if (has(g2, "whirl")) whirl(g2, p, h);
  } else hold(p);
  if (p.breaking > 0) {
    p.breaking = 0;
    p.stats.saved++;
    p.ice = 0.12;
    gain(g2, p, 80, h.x, h.y - 40, "saved");
  }
  if (h.trap === p.i) {
    p.air = Math.max(0.15, p.air - 0.25);
    h.trap = -1;
    emit(g2, "trapped", p);
  }
  if (p.combo >= 5) p.stats.carried = Math.max(p.stats.carried, p.combo);
  emit(g2, "dive", p, { x: h.x, y: h.y, eight });
  startStroke(g2, p);
}
function surface(g2, p, h) {
  const other = h.id !== p.entry, far = p.entryAt ? Math.hypot(h.x - p.entryAt.x, h.y - p.entryAt.y) : 0;
  p.side = 0;
  p.sideT = 0;
  p.ignore = h.id;
  p.lift = 0.45;
  p.turned = 0;
  p.gasp = 0;
  p.loopDir = 0;
  h.rem = Math.min(h.rem, h.used > 1 ? 2.5 : 5);
  h.used++;
  p.stats.lowAir = Math.min(p.stats.lowAir, p.air);
  if (h.charm) takeCharm(g2, p, h);
  if (other && far > 150) {
    p.stats.otherDoor++;
    bump(p);
    const brave = (1 - p.air) ** 2, before = p.air;
    gain(g2, p, far * 0.09 + 60 * brave, h.x, h.y, before < 0.15 ? "lastBreath" : "door");
    p.air = Math.max(p.air, 0.28);
  } else p.combo >>= 1;
  if (p.combo >= 5) p.stats.carried = Math.max(p.stats.carried, p.combo);
  emit(g2, "surface", p, { x: h.x, y: h.y, other, air: p.air });
  startStroke(g2, p);
}
function meters(g2, p) {
  const two = g2.players === 2;
  const hot = 1 + Math.max(0, g2.t - 15) / (two ? 42 : 190), thin = 1 + Math.max(0, g2.t - 15) / (two ? 70 : 330);
  const settle = clamp(p.sideT / 3, 0.1, 1) / (two ? 1 + Math.max(0, g2.t - 15) / 30 : 1);
  if (p.side === 0) {
    p.air = Math.min(1, p.air + DT / 6.5 * settle * (has(g2, "lamp") ? 0.6 : 1));
    p.ice = Math.max(0, p.ice - DT / 40 * hot * p.B.iceDrain * (g2.cold?.on ? 0.4 : 1));
    if (p.ice <= 0 && !p.breaking) {
      p.breaking = Math.max(1.8, 4 - p.breaks * 0.55);
      p.breaks++;
      emit(g2, "breaking", p);
      for (const a of [-0.9, 0, 0.9]) openHole(g2, p.x + Math.cos(p.h + a) * 215, p.y + Math.sin(p.h + a) * 215, -3);
    } else if (p.breaking > 0) {
      if (p.ice > 0.03) p.breaking = 0;
      else if ((p.breaking -= DT) <= 0) end(g2, p, "ice");
    }
  } else {
    p.ice = Math.min(1, p.ice + DT / 9 * settle);
    p.air = Math.max(0, p.air - DT / (10.5 * p.B.air) * thin);
    if (p.air <= 0) {
      p.gasp += DT;
      if (p.gasp > 1.3) end(g2, p, "air");
    } else p.gasp = 0;
  }
}
function end(g2, p, cause) {
  const d = nearestDoor(g2, p);
  g2.over = { loser: p.i, cause, doors: g2.holes.length, dist: d ? Math.round(dist(d, p) / 20) : -1, above: Math.round(p.sideT) };
  emit(g2, "over", p, { cause });
}
function bumpSkaters(g2) {
  const [a, b] = g2.sk, d = dist(a, b);
  if (a.side !== b.side || a.lift > 0 || b.lift > 0 || d > 34 || d < 0.01) return;
  const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, rel = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;
  if (rel <= 0) return;
  a.vx -= ux * rel * 1.1;
  a.vy -= uy * rel * 1.1;
  b.vx += ux * rel * 1.1;
  b.vy += uy * rel * 1.1;
  a.h = Math.atan2(a.vy, a.vx);
  b.h = Math.atan2(b.vy, b.vx);
  emit(g2, "bump", a);
}
function schedule(g2) {
  if (g2.players === 1) {
    while (g2.sched < SCHEDULE.length && g2.t >= SCHEDULE[g2.sched][0]) trigger(g2, SCHEDULE[g2.sched++][1]);
    if (g2.t >= g2.encore) {
      g2.encore += 20;
      if (!g2.bag.length) g2.bag = [...ENCORE];
      trigger(g2, g2.bag.splice(g2.rnd() * g2.bag.length | 0, 1)[0]);
    }
  } else if (g2.sched === 0 && g2.t > 40) {
    g2.sched = 1;
    trigger(g2, "pike");
  }
}
function spawnPike(g2) {
  const q = rimPoint(g2.rnd() * TAU);
  g2.pikes.push({ x: q.x * 0.85, y: q.y * 0.85, h: g2.rnd() * TAU, state: "shadow", t: 9, goal: null, a: g2.rnd() * 9 });
}
function offerCharms(g2) {
  const left = CHARMS.filter((c) => !has(g2, c)), pick = () => left.splice(g2.rnd() * left.length | 0, 1)[0];
  const two = [pick(), pick()], p = g2.sk[0];
  let y = (g2.rnd() * 2 - 1) * 200;
  if (Math.abs(p.y - y) < 150) y = p.y > 0 ? p.y - 230 : p.y + 230;
  two.forEach((c, i) => {
    const at2 = { x: i ? 185 : -185, y };
    for (const h2 of g2.holes) if (dist(h2, at2) < 105) h2.rem = Math.min(h2.rem, 0.5);
    const h = openHole(g2, at2.x, at2.y, -4, 17);
    h.charm = c;
    h.R = 38;
  });
  return two;
}
function trigger(g2, what) {
  if (what === "choice" && CHARMS.length - g2.charms.length < 2) what = "aurora";
  if (what === "wels" && g2.wels || what === "ducks" && g2.ducks) what = "storm";
  const pair = what === "choice" ? offerCharms(g2) : null;
  g2.events.push({ type: "news", what, p: -1, pair });
  if (what === "ducks") {
    const a = g2.rnd() * TAU, m = pull(Math.cos(a) * 2e3, Math.sin(a) * 2e3, 0.8);
    g2.ducks = { mom: m, t: 34, young: Array.from({ length: 3 }, () => ({ ...freeSpot(g2, 0.45, 100) || { x: 0, y: 0 }, state: "wait", side: 0, a: g2.rnd() * TAU })) };
  }
  if (what === "wels") {
    const q = rimPoint(g2.rnd() * TAU);
    g2.wels = { x: q.x * 0.8, y: q.y * 0.8, h: 0, hp: 3, t: 50, rest: 0, calm: 3, goal: null, last: 0, a: 0 };
  }
  if (what === "stone") {
    g2.stoneAt = g2.t + 0.6;
  }
  if (what === "storm") {
    for (let i = 0; i < 4; i++) throwStone(g2, 2.8 + i * 1.1);
    g2.stoneGap = 9;
  }
  if (what === "pike" || what === "pike2") spawnPike(g2);
  if (what === "carp") {
    const q = freeSpot(g2, 0.5, 200) || { x: 0, y: -200 };
    g2.carps.push({ x: q.x, y: q.y, h: g2.rnd() * TAU, t: 26, a: 0 });
  }
  if (what === "current") newCurrent(g2);
  if (what === "cold") g2.cold = { warn: 4, t: 13, on: false };
  if (what === "aurora") g2.aurora = { warn: 1.5, t: 15, on: false };
  if (what === "plate") {
    g2.finished = true;
    const p = g2.sk[0];
    p.score += 1e3;
    emit(g2, "gain", p, { n: 1e3, kind: "plate", combo: p.combo });
  }
}
function newCurrent(g2) {
  g2.current = { a: g2.rnd() * TAU, x: (g2.rnd() - 0.5) * 160, y: (g2.rnd() - 0.5) * 300, w: 105, warn: 3.5, t: 17, on: false };
}
function throwStone(g2, warn = 2.6) {
  const a = g2.rnd() * TAU, q = rimPoint(a), aim = g2.sk[g2.rnd() * g2.sk.length | 0];
  const tx = aim.side === 0 ? aim.x * 0.5 + (g2.rnd() - 0.5) * 300 : (g2.rnd() - 0.5) * 340, ty = aim.side === 0 ? aim.y * 0.5 + (g2.rnd() - 0.5) * 400 : (g2.rnd() - 0.5) * 500;
  const h = Math.atan2(ty - q.y, tx - q.x);
  g2.stones.push({ x: q.x * 0.97, y: q.y * 0.97, h, vx: Math.cos(h) * 265, vy: Math.sin(h) * 265, warn, warn0: warn, a: 0, stroke: null });
  g2.events.push({ type: "stoneWarn", p: -1, x: q.x, y: q.y });
}
function swim(o, goalA, v, turn2) {
  o.h = wrap(o.h + clamp(wrap(goalA - o.h), -turn2 * DT, turn2 * DT));
  const q = pull(o.x + Math.cos(o.h) * v * DT, o.y + Math.sin(o.h) * v * DT, 0.9);
  o.x = q.x;
  o.y = q.y;
}
function scatterDucks(g2, p) {
  if (!g2.ducks) return;
  for (const d of g2.ducks.young) if (d.state === "follow") {
    const q = pull(p.x + (g2.rnd() - 0.5) * 240, p.y + (g2.rnd() - 0.5) * 240, 0.6);
    Object.assign(d, { state: "wait", side: 0, x: q.x, y: q.y });
  }
}
function updateDucks(g2) {
  const D = g2.ducks, p = g2.sk[0];
  let lead = p, n = 0;
  for (const d of D.young) {
    d.a += DT;
    if (d.state === "wait" && p.side === 0 && p.lift <= 0 && dist(d, p) < 38) {
      d.state = "follow";
      emit(g2, "duck", p, { x: d.x, y: d.y });
    }
  }
  for (const d of D.young) if (d.state === "follow") {
    n++;
    d.side = p.side;
    const l = dist(d, lead) || 1, gap = lead === p ? 44 : 30;
    if (l > gap) {
      d.x = lead.x + (d.x - lead.x) / l * gap;
      d.y = lead.y + (d.y - lead.y) / l * gap;
    }
    lead = d;
  }
  if (n && p.side === 0 && dist(p, D.mom) < 62) {
    D.young = D.young.filter((d) => d.state !== "follow");
    p.stats.ducks = Math.max(p.stats.ducks, n);
    p.ice = Math.min(1, p.ice + 0.12 * n);
    bump(p);
    gain(g2, p, 50 * n * n, D.mom.x, D.mom.y, "ducks");
  }
  if (!n) D.t -= DT;
  if (!D.young.length || D.t <= 0) g2.ducks = null;
}
function updateWels(g2) {
  const w = g2.wels;
  w.t -= DT;
  w.a += DT;
  w.calm = Math.max(0, w.calm - DT);
  if (w.rest > 0) {
    if ((w.rest -= DT) <= 0) w.goal = null;
  } else {
    if (!w.goal) {
      const open = g2.holes.filter((h2) => h2.id !== w.last && h2.rem > 4 && !h2.charm).sort((a, b) => dist(a, w) - dist(b, w));
      const h = w.calm <= 0 && open[0];
      w.goal = h ? { x: h.x, y: h.y } : pull((g2.rnd() * 2 - 1) * 260, (g2.rnd() * 2 - 1) * 420, 0.6);
      w.last = h ? h.id : 0;
    }
    swim(w, Math.atan2(w.goal.y - w.y, w.goal.x - w.x), w.calm > 0 ? 120 : 66, 2.4);
    if (dist(w, w.goal) < 16) {
      if (w.last) w.rest = 3;
      else w.goal = null;
    }
  }
  for (const p of g2.sk) if (p.side === 1) {
    const d = dist(p, w) || 1;
    if (d < 58) {
      p.x = w.x + (p.x - w.x) / d * 58;
      p.y = w.y + (p.y - w.y) / d * 58;
      const q = pull(p.x, p.y, 0.955);
      p.x = q.x;
      p.y = q.y;
    }
  }
  if (w.t <= 0) g2.wels = null;
}
function collectSeams(g2) {
  const p = g2.sk[0];
  if (p.side || p.lift > 0) return;
  for (const s of g2.seams.slice(-SEAMS)) if (!s.paid && Math.hypot(s.x - p.x, s.y - p.y) < 24) {
    s.paid = true;
    bump(p);
    p.ice = Math.min(1, p.ice + 0.05);
    gain(g2, p, 35, s.x, s.y, "seam");
  }
}
function updateWorld(g2) {
  if (g2.ducks) updateDucks(g2);
  if (g2.wels) updateWels(g2);
  if (has(g2, "seams")) collectSeams(g2);
  if (g2.t > g2.flowerAt) {
    g2.flowerAt = g2.t + 4;
    if (g2.flowers.length < 4) spawnFlower(g2);
  }
  if (g2.t > g2.lanternAt) {
    g2.lanternAt = g2.t + 2.6;
    if (g2.lanterns.length < (has(g2, "lamp") ? 9 : 6)) spawnLantern(g2);
  }
  for (const l of g2.lanterns) {
    l.a += DT * 0.5;
    l.x += Math.cos(l.a) * 7 * DT;
    l.y += Math.sin(l.a * 0.8) * 7 * DT;
  }
  for (const p of g2.sk) if (p.side === 1) {
    const got = g2.lanterns.find((l) => dist(l, p) < 36);
    if (got) {
      g2.lanterns = g2.lanterns.filter((l) => l !== got);
      p.stats.lanterns++;
      hold(p);
      if (!p.combo) bump(p);
      p.air = Math.min(1, p.air + (has(g2, "lamp") ? 0.2 : 0.06));
      gain(g2, p, 15, got.x, got.y, "lantern");
    }
  }
  if (g2.t > g2.stoneAt) {
    throwStone(g2);
    g2.stoneAt = g2.t + Math.max(6, g2.stoneGap - g2.t / 60) * (0.8 + g2.rnd() * 0.5);
  }
  for (const s of g2.stones) {
    if (s.warn > 0) {
      if ((s.warn -= DT) <= 0) {
        s.stroke = { owner: -1, side: 0, head: 0, pts: [{ x: s.x, y: s.y, t: g2.clock, w: 1, z: 0 }] };
        g2.strokes.push(s.stroke);
        g2.events.push({ type: "stoneGo", p: -1, x: s.x, y: s.y });
      }
      continue;
    }
    s.x += s.vx * DT;
    s.y += s.vy * DT;
    s.a += DT * 2;
    const last2 = s.stroke.pts[s.stroke.pts.length - 1];
    if (dist(last2, s) > STEP) s.stroke.pts.push({ x: s.x, y: s.y, t: g2.clock, w: 1, z: 0 });
    if (edge(s.x, s.y) > 1.02) s.gone = true;
    const h = g2.holes.find((o) => o.r > 16 && dist(o, s) < o.r);
    if (h) {
      s.gone = true;
      g2.events.push({ type: "plop", p: h.owner, x: h.x, y: h.y });
      const o = g2.sk[h.owner];
      if (o && g2.players === 1) {
        o.stats.sunk++;
        gain(g2, o, 60, h.x, h.y, "sunk");
      }
    }
    for (const p of g2.sk) if (!s.gone && !s.hit && p.side === 0 && p.lift <= 0 && dist(p, s) < 31) {
      s.hit = true;
      p.hurt = 1;
      p.combo = 0;
      p.comboT = 0;
      p.ice = Math.max(0, p.ice - 0.14);
      p.vx += s.vx * 0.7;
      p.vy += s.vy * 0.7;
      emit(g2, "struck", p);
      scatterDucks(g2, p);
    }
  }
  g2.stones = g2.stones.filter((s) => !s.gone);
  for (const k of g2.pikes) {
    k.a += DT;
    k.t -= DT;
    if (k.state === "caught") {
      if (k.t <= 0) k.state = "hunt";
      continue;
    }
    if ((k.state === "shadow" || k.state === "sated") && k.t <= 0) k.state = "hunt";
    let prey = null, best = 340;
    if (has(g2, "hunter")) {
      const p = g2.sk[0], d = dist(p, k);
      if (p.side === 1 && d < 230 && k.state !== "shadow") {
        k.chase = false;
        k.flee = true;
        swim(k, Math.atan2(k.y - p.y, k.x - p.x) + Math.sin(k.a * 2) * 0.6, 146, 3);
        if (d < 38) catchPike(g2, p, k);
        continue;
      }
    }
    k.flee = false;
    if (k.state === "hunt" && !has(g2, "hunter")) {
      for (const p of g2.sk) if (p.side === 1 && p.sideT > 0.8 && dist(p, k) < best) {
        best = dist(p, k);
        prey = p;
      }
    }
    if (prey) {
      if (!k.chase) emit(g2, "hunted", prey, { x: k.x, y: k.y });
      k.chase = true;
      swim(k, Math.atan2(prey.y - k.y, prey.x - k.x), Math.min(178, 138 + g2.t * 0.12), 2.5);
      if (dist(prey, k) < 27) {
        prey.air = Math.max(0.04, prey.air - 0.24);
        prey.combo = 0;
        prey.comboT = 0;
        prey.hurt = 0.7;
        k.state = "sated";
        k.t = 6;
        k.chase = false;
        emit(g2, "bite", prey);
        scatterDucks(g2, prey);
      }
    } else {
      k.chase = false;
      if (!k.goal || dist(k, k.goal) < 60) {
        const q = pull((g2.rnd() * 2 - 1) * 300, (g2.rnd() * 2 - 1) * 460, 0.7);
        k.goal = q;
      }
      swim(k, Math.atan2(k.goal.y - k.y, k.goal.x - k.x), 74, 1.3);
    }
  }
  for (const c of [...g2.carps]) {
    c.t -= DT;
    c.a += DT;
    const p = g2.sk.find((o) => o.side === 1 && dist(o, c) < 170);
    if (p) swim(c, Math.atan2(c.y - p.y, c.x - p.x) + Math.sin(c.a * 2) * 0.7, 138, 3.4);
    else swim(c, c.h + Math.sin(c.a * 0.7) * 1.2 + (edge(c.x, c.y) > 0.7 ? 1.5 : 0), 52, 1.6);
    const q = g2.sk.find((o) => o.side === 1 && dist(o, c) < 34);
    if (q) takeCarp(g2, q, c);
    else if (c.t <= 0) g2.carps = g2.carps.filter((o) => o !== c);
  }
  for (const key of ["current", "cold", "aurora"]) {
    const w = g2[key];
    if (!w) continue;
    if (w.warn > 0) {
      if ((w.warn -= DT) <= 0) {
        w.on = true;
        g2.events.push({ type: key, p: -1 });
      }
    } else if ((w.t -= DT) <= 0) {
      w.on = false;
      if (key !== "current") g2[key] = null;
      else if (w.t < -12) newCurrent(g2);
    }
  }
}

// figures.js
var INK = "#2b1b33";
var TAU2 = Math.PI * 2;
var mix = (a, b, f) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join()})`;
function drawHat(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.lineJoin = "round";
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, -r * 1.45, r * 0.36, 0, TAU2);
  c.fillStyle = "#fff6e0";
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(-r * 1.04, -r * 0.3);
  c.bezierCurveTo(-r * 1.02, -r * 1.55, r * 1.02, -r * 1.55, r * 1.04, -r * 0.3);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.stroke();
  c.beginPath();
  c.roundRect(-r * 1.14, -r * 0.55, r * 2.28, r * 0.42, 4);
  c.fillStyle = "#fff6e0";
  c.fill();
  c.stroke();
  c.restore();
}
function drawFigure(c, { coat, hat, scarf, face, lx, ly, stride, lean, air, time, mark, flip }) {
  const line = (w, color) => {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  }, side = lx < 0 ? -1 : 1;
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const e of [-1, 1]) {
    const fx = e * 7 + e * stride * 0.9 * Math.abs(lx) + lean * e * 3, fy = -2 - Math.max(0, e * stride) * 0.5;
    c.beginPath();
    c.moveTo(e * 5, -24);
    c.lineTo(fx, fy - 4);
    line(11, INK);
    line(5.5, "#4a3a5c");
    c.beginPath();
    c.moveTo(fx - 5, fy + 2);
    c.lineTo(fx + 6 * side, fy + 2);
    line(3, INK);
  }
  const arms = face === "happy" || face === "wow" ? [[-25, -62], [25, -62]] : face === "scared" ? [[-19, -56], [19, -56]] : face === "dizzy" ? [[-24, -20], [26, -26]] : [[-23, -30 - lean * 12 + stride], [23, -30 - lean * 12 - stride]];
  for (const [i, [x, y2]] of arms.entries()) {
    const e = i ? 1 : -1;
    c.beginPath();
    c.moveTo(e * 9, -42);
    c.lineTo(x, y2);
    line(12, INK);
    line(6.5, coat);
    c.beginPath();
    c.arc(x, y2, 4.5, 0, TAU2);
    c.fillStyle = "#fff6e0";
    c.fill();
    line(2.5, INK);
  }
  c.beginPath();
  c.moveTo(-10, -47);
  c.lineTo(10, -47);
  c.quadraticCurveTo(15, -34, 17, -17);
  c.quadraticCurveTo(0, -11, -17, -17);
  c.quadraticCurveTo(-15, -34, -10, -47);
  c.closePath();
  c.fillStyle = coat;
  c.fill();
  line(3.4, INK);
  c.beginPath();
  c.arc(3 * lx, -35, 1.8, 0, TAU2);
  c.arc(3 * lx, -26, 1.8, 0, TAU2);
  c.fillStyle = "#fff6e0";
  c.fill();
  c.beginPath();
  c.moveTo(-11, -46);
  c.quadraticCurveTo(0, -40, 11, -46);
  line(12, INK);
  line(7, scarf);
  const r = 17, y = -62, hold2 = face === "breath" || flip && face === "scared", skin = flip ? mix([247, 211, 178], [150, 150, 225], Math.max(0, 0.75 - air) * 1.2) : face === "scared" ? "#fbe6d2" : "#f7d3b2";
  c.beginPath();
  c.arc(0, y, r, 0, TAU2);
  c.fillStyle = skin;
  c.fill();
  line(3.4, INK);
  if (hold2) for (const e of [-1, 1]) {
    c.beginPath();
    c.arc(e * 11 + lx * 4, y + 7, 6.5, 0, TAU2);
    c.fillStyle = skin;
    c.fill();
    line(2.4, INK);
  }
  const ex = lx * 6, ey = y + 1 + ly * 3;
  c.fillStyle = INK;
  c.fillStyle = "rgba(200,50,79,.35)";
  for (const e of [-1, 1]) {
    c.beginPath();
    c.arc(e * 9 + ex * 0.8, ey + 5, 3.2, 0, TAU2);
    c.fill();
  }
  for (const e of [-1, 1]) {
    const x = e * 6 + ex;
    c.beginPath();
    if (face === "happy") {
      c.arc(x, ey + 1, 3.4, Math.PI + 0.2, -0.2);
      line(2.8, INK);
    } else if (face === "dizzy") {
      c.moveTo(x - 3, ey - 3);
      c.lineTo(x + 3, ey + 3);
      c.moveTo(x + 3, ey - 3);
      c.lineTo(x - 3, ey + 3);
      line(2.8, INK);
    } else if (face === "scared" || face === "wow") {
      c.arc(x, ey, 4.8, 0, TAU2);
      c.fillStyle = "#fff";
      c.fill();
      line(2.2, INK);
      c.beginPath();
      c.arc(x + lx, ey + ly, 2, 0, TAU2);
      c.fillStyle = INK;
      c.fill();
    } else {
      c.arc(x, ey, 2.9, 0, TAU2);
      c.fillStyle = INK;
      c.fill();
      c.beginPath();
      c.arc(x - 1, ey - 1, 1, 0, TAU2);
      c.fillStyle = "#fff";
      c.fill();
    }
  }
  c.beginPath();
  const my = ey + 8;
  if (hold2) {
    c.moveTo(ex - 2, my);
    c.lineTo(ex + 2, my);
    line(2.6, INK);
  } else if (face === "happy") {
    c.arc(ex, my - 2, 5, 0, Math.PI);
    c.closePath();
    c.fillStyle = INK;
    c.fill();
  } else if (face === "scared" || face === "wow") {
    c.ellipse(ex, my, 3, 4, 0, 0, TAU2);
    c.fillStyle = INK;
    c.fill();
  } else if (face === "dizzy") {
    c.moveTo(ex - 5, my + 1);
    c.quadraticCurveTo(ex - 2, my - 3, ex, my + 1);
    c.quadraticCurveTo(ex + 2, my + 4, ex + 5, my);
    line(2.4, INK);
  } else {
    c.arc(ex, my - 4, 4.5, 0.35, Math.PI - 0.35);
    line(2.4, INK);
  }
  drawHat(c, 0, y, r, hat);
  if (face === "scared" && !flip) {
    c.beginPath();
    c.moveTo(-side * 20, y - 6);
    c.quadraticCurveTo(-side * 25, y + 3, -side * 20, y + 3);
    c.quadraticCurveTo(-side * 16, y + 3, -side * 20, y - 6);
    c.fillStyle = "#8fdcf5";
    c.fill();
    line(2, INK);
  }
  if (face === "dizzy") for (let i = 0; i < 3; i++) {
    const a = time * 5 + i * TAU2 / 3;
    c.beginPath();
    c.arc(Math.cos(a) * 22, y - 26 + Math.sin(a) * 6, 3.6, 0, TAU2);
    c.fillStyle = "#f5c13d";
    c.fill();
    line(2.2, INK);
  }
  if (mark) {
    const my2 = y - 40;
    c.beginPath();
    if (mark === 2) {
      c.moveTo(0, my2 - 10);
      c.lineTo(10, my2);
      c.lineTo(0, my2 + 10);
      c.lineTo(-10, my2);
      c.closePath();
    } else c.arc(0, my2, 8, 0, TAU2);
    c.fillStyle = coat;
    c.fill();
    line(3, INK);
  }
}
function charmIcon(c, id) {
  const line = (w, color = INK) => {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  };
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  if (id === "pick") {
    c.moveTo(-8, 10);
    c.lineTo(6, -7);
    line(7);
    line(3, "#e0a03a");
    c.beginPath();
    c.moveTo(-5, -11);
    c.quadraticCurveTo(7, -13, 12, 2);
    c.quadraticCurveTo(4, -6, -5, -11);
    c.fillStyle = "#a7a0ad";
    c.fill();
    line(2.5);
  }
  if (id === "mirror") {
    for (const e of [-1, 1]) {
      c.beginPath();
      c.ellipse(e * 7, 0, 5, 7, 0, 0, TAU2);
      c.fillStyle = "#2f62b5";
      c.fill();
      line(2.5);
    }
    c.beginPath();
    c.moveTo(0, -12);
    c.lineTo(0, 12);
    c.setLineDash([2, 5]);
    line(2.5, "#c8324f");
  }
  if (id === "seams") {
    c.moveTo(-13, 2);
    c.lineTo(-5, -6);
    c.lineTo(1, 4);
    c.lineTo(7, -5);
    c.lineTo(13, 1);
    c.moveTo(1, 4);
    c.lineTo(3, 12);
    line(7);
    line(3.5, "#f5b52e");
  }
  if (id === "lamp") {
    c.ellipse(0, 0, 9, 10, 0, 0, TAU2);
    c.fillStyle = "#ffd98a";
    c.fill();
    line(2.5);
    c.fillStyle = "#f07a3c";
    for (const y of [-14, 9]) {
      c.beginPath();
      c.rect(-5, y, 10, 5);
      c.fill();
      line(2.2);
    }
  }
  if (id === "hunter") {
    c.moveTo(14, 0);
    c.quadraticCurveTo(3, -10, -6, 0);
    c.lineTo(-13, -7);
    c.lineTo(-13, 7);
    c.lineTo(-6, 0);
    c.quadraticCurveTo(3, 10, 14, 0);
    c.closePath();
    c.fillStyle = "#7fae86";
    c.fill();
    line(2.5);
    c.beginPath();
    c.moveTo(4, -4);
    c.lineTo(8, 0);
    c.moveTo(8, -4);
    c.lineTo(4, 0);
    line(2);
  }
  if (id === "whirl") {
    for (let i = 0; i <= 40; i++) {
      const a = i * 0.32, r = 1 + i * 0.31;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    line(6.5);
    line(2.8, "#8fdcf5");
  }
  c.restore();
}

// render.js
var TAU3 = Math.PI * 2;
var INK2 = { line: "#2b1b33", paper: "#fff6e0", deep: "#1f4f8f", wash: "#a9c2e2", night: "#14204f", glow: "#fff6e0", gold: "#f5b52e", p1: "#c8324f", p2: "#1f6f96", p1lit: "#ff9fb1", p2lit: "#8fdcf5", green: "#5f9c86", lamp: "#ffd98a", orange: "#f07a3c" };
var DISPLAY = 'Rockwell,"Rockwell Nova","Roboto Slab","Noto Serif",Cambria,Georgia,serif';
var TEXT = '"Gill Sans","Gill Sans MT","Gill Sans Nova","Trebuchet MS","Noto Sans",system-ui,sans-serif';
var GLAZE = [
  { ink: "#1f4f8f", soft: "#a9c2e2", top: ["#d5e3f0", "#e8f0f6", "#f8fafa"], low: ["#15306b", "#1d428a", "#2856a5"] },
  { ink: "#6d3a7c", soft: "#d3b4d8", top: ["#e5d5ea", "#f0e6f3", "#fcf8fa"], low: ["#3a1f55", "#52306e", "#6a4188"] },
  { ink: "#1f6b58", soft: "#a9d2c0", top: ["#d2e8dc", "#e5f2ea", "#f8fbf7"], low: ["#0f3f3e", "#175550", "#236c62"] }
];
var rimPath = Array.from({ length: 145 }, (_, i) => rimPoint(i / 144 * TAU3));
var dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
var clamp2 = (v, a, b) => v < a ? a : v > b ? b : v;
function pondPath(c, k = 0) {
  c.beginPath();
  for (const [i, q] of rimPath.entries()) {
    const l = Math.hypot(q.x, q.y), f = (l + k) / l;
    c[i ? "lineTo" : "moveTo"](q.x * f, q.y * f);
  }
  c.closePath();
}
var rimSpots = (() => {
  const pts = Array.from({ length: 1441 }, (_, i) => rimPoint(i / 1440 * TAU3));
  let len = 0;
  const acc2 = [0];
  for (let i = 1; i < pts.length; i++) acc2.push(len += dist2(pts[i], pts[i - 1]));
  const n = 56, out = [];
  for (let k = 0, i = 0; k < n; k++) {
    while (acc2[i] < k / n * len) i++;
    const a = pts[Math.max(0, i - 1)], b = pts[i + 1], t2 = Math.atan2(b.y - a.y, b.x - a.x);
    out.push({ x: pts[i].x, y: pts[i].y, a: t2 - Math.PI / 2 });
  }
  return out;
})();
var crackSet = (() => {
  const r = mulberry(77), out = [];
  for (let i = 0; i < 26; i++) {
    let q = rimPoint(r() * TAU3), a = Math.atan2(-q.y, -q.x) + (r() - 0.5);
    const line = [q], n = 8 + (r() * 9 | 0);
    for (let k = 0; k < n; k++) {
      a += (r() - 0.5) * 1.1;
      q = { x: q.x + Math.cos(a) * 34, y: q.y + Math.sin(a) * 34 };
      line.push(q);
    }
    out.push(line);
  }
  return out;
})();
function paintPlate(c, side, glaze = 0) {
  const G = GLAZE[glaze % GLAZE.length], ink = side ? "#cfe0f5" : G.ink, soft = side ? "rgba(207,224,245,.35)" : G.soft;
  c.save();
  c.translate(7, 10);
  pondPath(c, 42);
  c.fillStyle = side ? "rgba(8,8,30,.45)" : "rgba(43,27,51,.22)";
  c.fill();
  c.restore();
  pondPath(c, 41);
  c.fillStyle = side ? G.low[0] : "#fffdf4";
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = INK2.line;
  c.stroke();
  for (const [i, m] of rimSpots.entries()) {
    c.save();
    c.translate(m.x, m.y);
    c.rotate(m.a);
    c.translate(20, 0);
    c.strokeStyle = ink;
    c.fillStyle = ink;
    c.lineWidth = 2;
    if (i % 4 === 0) {
      for (let k = 0; k < 5; k++) {
        c.rotate(TAU3 / 5);
        c.beginPath();
        c.ellipse(7, 0, 5.5, 4, 0, 0, TAU3);
        c.fillStyle = k % 2 ? ink : soft;
        c.fill();
      }
      c.beginPath();
      c.arc(0, 0, 3.4, 0, TAU3);
      c.fillStyle = INK2.gold;
      c.fill();
    } else if (i % 2) {
      c.beginPath();
      c.moveTo(-9, -22);
      c.bezierCurveTo(10, -14, 10, 14, -9, 22);
      c.stroke();
      for (const d of [-1, 1]) {
        c.beginPath();
        c.ellipse(4, d * 9, 8, 3.4, d * 0.9, 0, TAU3);
        c.fillStyle = soft;
        c.fill();
        c.stroke();
      }
    } else {
      c.beginPath();
      c.arc(0, 0, 9, 0, TAU3);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, 4, 0, TAU3);
      c.fill();
    }
    c.restore();
  }
  const tone = side ? G.low : G.top;
  pondPath(c, 3);
  c.fillStyle = tone[0];
  c.fill();
  c.save();
  c.clip();
  pondPath(c, side ? -70 : -16);
  c.fillStyle = tone[1];
  c.fill();
  pondPath(c, side ? -170 : -62);
  c.fillStyle = tone[2];
  c.fill();
  const r = mulberry(side ? 5 : 11);
  c.lineWidth = side ? 2 : 1.2;
  c.strokeStyle = side ? "rgba(255,246,224,.07)" : "rgba(31,79,143,.13)";
  if (side) for (let y = -POND.b, n = 0; y < POND.b; y += 42, n++) for (let x = -POND.a + (n & 1) * 37; x < POND.a; x += 74) {
    c.beginPath();
    c.arc(x, y, 30, 0.3, Math.PI - 0.3);
    c.stroke();
  }
  else {
    for (let i = 0; i < 34; i++) {
      let x = (r() * 2 - 1) * POND.a, y = (r() * 2 - 1) * POND.b, a = r() * TAU3;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        a += (r() - 0.5) * 1.3;
        x += Math.cos(a) * 34;
        y += Math.sin(a) * 34;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    c.strokeStyle = "rgba(255,255,255,.95)";
    c.lineWidth = 9;
    c.lineCap = "round";
    for (const [x, y, l] of [[-250, -400, 90], [-215, -385, 40], [120, 250, 70], [155, 262, 30], [-150, 60, 50], [190, -190, 56]]) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + l, y - l);
      c.stroke();
    }
  }
  c.restore();
  pondPath(c, 3);
  c.lineWidth = 5;
  c.strokeStyle = INK2.line;
  c.stroke();
}
function paintTiles(c, W, H, side) {
  c.fillStyle = side ? "#1b1a3d" : "#f3cf97";
  c.fillRect(0, 0, W, H);
  const z = 78;
  c.strokeStyle = side ? "rgba(255,246,224,.07)" : "rgba(43,27,51,.10)";
  c.fillStyle = c.strokeStyle;
  c.lineWidth = 2;
  for (let x = W % z / 2 - z; x < W + z; x += z) for (let y = H % z / 2 - z; y < H + z; y += z) {
    c.strokeRect(x, y, z, z);
    for (let k = 0; k < 4; k++) {
      c.save();
      c.translate(x, y);
      c.rotate(k * TAU3 / 4);
      c.beginPath();
      c.ellipse(11, 11, 8, 3, Math.PI / 4, 0, TAU3);
      c.fill();
      c.restore();
    }
  }
}
function strokeLine(c, s, from, color, scale) {
  c.strokeStyle = color;
  c.lineCap = "round";
  for (let i = Math.max(1, from); i < s.pts.length; i++) {
    const a = s.pts[i - 1], b = s.pts[i];
    c.lineWidth = (1.6 + 2.6 * (b.w || 0)) * scale;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  }
}
function drawKeepsake(canvas2, strokes, side, seams = [], { glaze = 0, duel = false } = {}) {
  const c = canvas2.getContext("2d"), s = canvas2.height / 1222;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas2.width, canvas2.height);
  c.setTransform(s, 0, 0, s, canvas2.width / 2, canvas2.height / 2 - 4 * s);
  paintPlate(c, side, glaze);
  for (const q of seams.slice(-30)) seam(c, q, 0.9);
  if (side) {
    c.globalAlpha = 0.22;
    for (const l of strokes) if (!l.side) strokeLine(c, l, 1, "#8db8ee", 1);
    c.globalAlpha = 1;
  }
  for (const l of strokes) if (l.side === side && l.owner !== -1) {
    c.globalAlpha = l.owner === -2 ? 0.3 : 0.85;
    strokeLine(c, l, 1, lineColor(l.owner, side, duel, glaze), 1.4);
  }
  c.globalAlpha = 1;
  c.setTransform(1, 0, 0, 1, 0, 0);
}
function lineColor(owner, side, duel, glaze = 0) {
  if (owner === -1 || duel && owner < 0) return side ? "#a9b7d8" : "#8a7f95";
  if (duel && owner >= 0) return owner ? side ? INK2.p2lit : INK2.p2 : side ? INK2.p1lit : INK2.p1;
  return side ? INK2.glow : GLAZE[glaze % GLAZE.length].ink;
}
function seam(c, q, alpha = 0.8) {
  c.save();
  c.translate(q.x, q.y);
  c.rotate(q.a);
  c.globalAlpha *= alpha;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(-q.r, 3);
  c.lineTo(-q.r * 0.45, -5);
  c.lineTo(0, 4);
  c.lineTo(q.r * 0.5, -6);
  c.lineTo(q.r, 2);
  c.moveTo(0, 4);
  c.lineTo(5, q.r * 0.7);
  c.moveTo(-q.r * 0.45, -5);
  c.lineTo(-q.r * 0.6, -q.r * 0.6);
  c.lineWidth = 6;
  c.strokeStyle = INK2.line;
  c.globalAlpha *= 0.5;
  c.stroke();
  c.globalAlpha /= 0.5;
  c.lineWidth = 3.4;
  c.strokeStyle = "#d99a1c";
  c.stroke();
  c.restore();
}
function createView(canvas2) {
  const ctx = canvas2.getContext("2d");
  const V2 = { W: 0, H: 0, dpr: 1, s: 1, cx: 0, cy: 0, rot: false, L: null, side: 0, shake: 0, reduce: false, time: 0, glaze: 0, up: { x: 0, y: -1 }, z: 1 };
  let base = [], scar = [], drawn = /* @__PURE__ */ new Map(), parts = [], floats = [], loops = [], wipe = null, skins = [], duel = false, cheer = 0;
  V2.resize = (W, H, dpr, safe, players) => {
    dpr = Math.min(dpr, 2, Math.sqrt(42e5 / (W * H)));
    Object.assign(V2, { W, H, dpr });
    canvas2.width = Math.round(W * dpr);
    canvas2.height = Math.round(H * dpr);
    const land = W > H;
    V2.rot = land;
    const pw = land ? 1206 : 846, ph = land ? 846 : 1206;
    let top, bot, side = safe.x;
    const short = land && H < 520;
    if (!land) {
      top = safe.t + (players === 2 ? 74 : 86);
      bot = safe.b + 78;
    } else {
      top = safe.t + 6;
      bot = short ? safe.b + 6 : safe.b + 74;
      side = safe.x + 132;
    }
    V2.s = Math.min((W - (land ? side * 2 : 4)) / pw, (H - top - bot) / ph);
    V2.cx = W / 2;
    V2.cy = top + (H - top - bot) / 2;
    V2.L = { land, short, top, bot, safe, left: V2.cx - pw * V2.s / 2, right: V2.cx + pw * V2.s / 2, pondTop: V2.cy - ph * V2.s / 2, pondBottom: V2.cy + ph * V2.s / 2 };
    V2.up = land ? { x: -1, y: 0 } : { x: 0, y: -1 };
    V2.z = clamp2(0.54 / V2.s, 0.95, 1.35);
    paintBase();
    scar = [layer(), layer()];
    for (const o of scar) world2(o.getContext("2d"));
    drawn = /* @__PURE__ */ new Map();
  };
  function paintBase() {
    base = [0, 1].map((sd) => {
      const o = layer(), c = o.getContext("2d");
      c.scale(V2.dpr, V2.dpr);
      paintTiles(c, V2.W, V2.H, sd);
      world2(c);
      paintPlate(c, sd, V2.glaze);
      return o;
    });
  }
  V2.setGlaze = (n) => {
    if (n !== V2.glaze) {
      V2.glaze = n;
      paintBase();
      wipeScars();
    }
  };
  const wipeScars = () => {
    for (const o of scar) {
      const c = o.getContext("2d");
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, o.width, o.height);
      c.restore();
    }
  };
  V2.cheer = (n = 1) => {
    cheer = Math.max(cheer, n);
  };
  V2.mood = (i, face, secs) => {
    const k = skins[i];
    if (k) {
      k.face = face;
      k.till = V2.time + secs;
    }
  };
  const layer = () => {
    const o = document.createElement("canvas");
    o.width = canvas2.width;
    o.height = canvas2.height;
    return o;
  };
  function world2(c, jx = 0, jy = 0) {
    const k = V2.s * V2.dpr, x = (V2.cx + jx) * V2.dpr, y = (V2.cy + jy) * V2.dpr;
    if (V2.rot) c.setTransform(0, k, -k, 0, x, y);
    else c.setTransform(k, 0, 0, k, x, y);
  }
  V2.toScreen = (x, y) => V2.rot ? { x: V2.cx - y * V2.s, y: V2.cy + x * V2.s } : { x: V2.cx + x * V2.s, y: V2.cy + y * V2.s };
  V2.toWorld = (x, y) => V2.rot ? { x: (y - V2.cy) / V2.s, y: (V2.cx - x) / V2.s } : { x: (x - V2.cx) / V2.s, y: (y - V2.cy) / V2.s };
  V2.dirToWorld = (a) => V2.rot ? a - Math.PI / 2 : a;
  V2.begin = (g2) => {
    parts = [];
    floats = [];
    loops = [];
    wipe = null;
    V2.side = 0;
    V2.shake = 0;
    cheer = 0;
    duel = g2.players === 2;
    V2.setGlaze(0);
    drawn = /* @__PURE__ */ new Map();
    skins = g2.sk.map((p) => ({ scarf: Array.from({ length: 6 }, () => ({ x: p.x, y: p.y })), lens: 0, phase: 0, face: "", till: 0, tilt: 0 }));
    wipeScars();
  };
  V2.wipeTo = (side, x, y) => {
    if (side === V2.side) return;
    wipe = V2.reduce ? null : { from: V2.side, x, y, t: 0 };
    V2.side = side;
  };
  V2.float = (x, y, text, size, side, color) => {
    if (floats.length > 14) floats.shift();
    floats.push({ x, y, text, size, side, color, t: 0 });
  };
  V2.burst = (x, y, n, side, kind, spread = 130) => {
    if (V2.reduce) n = Math.ceil(n / 3);
    for (let i = 0; i < n && parts.length < 260; i++) {
      const a = Math.random() * TAU3, v = spread * (0.3 + Math.random() * 0.9);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.4 + Math.random() * 0.5, side, kind, a });
    }
  };
  V2.loop = (pts, from, side) => {
    loops.push({ pts: pts.slice(from), t: 0, side });
  };
  function updateScars(g2) {
    for (const s of g2.strokes) {
      const from = drawn.get(s) || 1;
      if (from >= s.pts.length) continue;
      const c = scar[s.side].getContext("2d");
      c.globalAlpha = s.side ? 0.17 : 0.13;
      strokeLine(c, s, from, lineColor(s.owner, s.side, duel, V2.glaze), 0.8);
      c.globalAlpha = 1;
      drawn.set(s, s.pts.length);
    }
  }
  V2.frame = (g2, dt, info) => {
    V2.time += dt;
    cheer = Math.max(0, cheer - dt * 0.9);
    updateScars(g2);
    animate(g2, dt);
    const j = V2.reduce ? 0 : V2.shake;
    V2.shake *= Math.exp(-dt * 9);
    const jx = (Math.random() - 0.5) * j, jy = (Math.random() - 0.5) * j;
    if (wipe) {
      wipe.t += dt / 0.42;
      scene(g2, wipe.from, jx, jy);
      const e = 1 - (1 - Math.min(1, wipe.t)) ** 2, r = e * 1.15 * Math.hypot(V2.W, V2.H) / V2.s;
      ctx.save();
      world2(ctx, jx, jy);
      ctx.beginPath();
      ctx.arc(wipe.x, wipe.y, r, 0, TAU3);
      ctx.clip();
      scene(g2, V2.side, jx, jy);
      ctx.restore();
      world2(ctx, jx, jy);
      ctx.beginPath();
      ctx.arc(wipe.x, wipe.y, r, 0, TAU3);
      ctx.lineWidth = 16;
      ctx.strokeStyle = INK2.line;
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK2.gold;
      ctx.stroke();
      if (wipe.t >= 1) wipe = null;
    } else scene(g2, V2.side, jx, jy);
    if (g2.players === 2 && V2.side === 0) lenses(g2, jx, jy, dt);
    world2(ctx, jx, jy);
    for (const p of g2.sk) if (p.side) thread(g2, p);
    for (const l of loops) if (l.side === V2.side) loopGlow(l, dt);
    loops = loops.filter((l) => l.t < 1);
    if (info.pointer) aim(info.pointer);
    if (info.signs) sign(g2, info);
    drawFloats(dt);
    if (!info.demo) hud(g2, info);
  };
  function lenses(g2, jx, jy, dt) {
    for (const p of g2.sk) {
      const k = skins[p.i];
      k.lens += ((p.side ? 175 : 0) - k.lens) * Math.min(1, dt * 9);
      if (k.lens < 6) continue;
      ctx.save();
      world2(ctx, jx, jy);
      ctx.beginPath();
      ctx.arc(p.x, p.y, k.lens, 0, TAU3);
      ctx.clip();
      scene(g2, 1, jx, jy);
      ctx.restore();
      world2(ctx, jx, jy);
      ctx.beginPath();
      ctx.arc(p.x, p.y, k.lens, 0, TAU3);
      ctx.lineWidth = 13;
      ctx.strokeStyle = INK2.line;
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = p.i ? INK2.p2 : INK2.p1;
      ctx.stroke();
    }
  }
  function animate(g2, dt) {
    for (const p of g2.sk) {
      const k = skins[p.i];
      k.phase += dt * 7;
      const f = (p.side ? -1 : 1) * 40 * V2.z;
      let hx = p.x + V2.up.x * f, hy = p.y + V2.up.y * f;
      const sx = -Math.sin(p.h) * Math.sign(p.om), sy = Math.cos(p.h) * Math.sign(p.om);
      k.tilt += ((V2.rot ? -sy : sx) * Math.min(1, Math.abs(p.om) / 3.5) * 0.42 - k.tilt) * Math.min(1, dt * 10);
      for (const [i, q] of k.scarf.entries()) {
        const w = Math.sin(V2.time * 9 - i) * 1.6, dx = q.x - hx + Math.cos(p.h + Math.PI / 2) * w, dy = q.y - hy + Math.sin(p.h + Math.PI / 2) * w, l = Math.hypot(dx, dy) || 1, m = 10 * V2.z;
        q.x = hx + dx / l * m;
        q.y = hy + dy / l * m;
        hx = q.x;
        hy = q.y;
      }
      if (g2.over) continue;
      const lean = Math.abs(p.om) / 3.5;
      if (p.side === 0 && p.lift <= 0 && Math.random() < lean * 0.7 && !V2.reduce) {
        const a = p.h + Math.PI / 2 * -Math.sign(p.om) + (Math.random() - 0.5);
        parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * 90 + p.vx * 0.3, vy: Math.sin(a) * 90 + p.vy * 0.3, t: 0, life: 0.35, side: 0, kind: "ice", a });
      }
      if (p.side === 1 && Math.random() < 0.14) parts.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 24, vy: (Math.random() - 0.5) * 24, t: 0, life: 1.1, side: 1, kind: "bubble", a: 0 });
    }
    for (const q of parts) {
      q.t += dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= 0.96;
      q.vy *= 0.96;
    }
    parts = parts.filter((q) => q.t < q.life);
  }
  function scene(g2, side, jx, jy) {
    const c = ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(base[side], 0, 0);
    c.drawImage(scar[side], 0, 0);
    world2(c, jx, jy);
    const last2 = g2.seams.slice(-SEAMS);
    for (const [i, q] of last2.entries()) seam(c, q, Math.min(0.75, (i + 1 + SEAMS - last2.length) / SEAMS));
    if (side) below(c, g2);
    else above(c, g2);
    for (const q of parts) if (q.side === side) {
      const a = 1 - q.t / q.life;
      c.globalAlpha = a;
      if (q.kind === "bubble") {
        c.strokeStyle = INK2.glow;
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(q.x, q.y, 4 + q.t * 4, 0, TAU3);
        c.stroke();
      } else {
        c.fillStyle = q.kind === "gold" ? INK2.gold : q.kind === "light" ? INK2.lamp : side ? INK2.glow : "#86a9d6";
        c.save();
        c.translate(q.x, q.y);
        c.rotate(q.a + q.t * 5);
        const z = q.kind === "ice" ? 7 : 11;
        c.fillRect(-z / 2, -z / 3, z, z / 1.6);
        if (z > 7) {
          c.strokeStyle = INK2.line;
          c.lineWidth = 2;
          c.strokeRect(-z / 2, -z / 3, z, z / 1.6);
        }
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }
  function liveLines(c, g2, side) {
    c.lineCap = "round";
    for (const s of g2.strokes) if (s.side === 0) {
      const n = s.pts.length;
      for (let i = Math.max(1, s.head + 1); i < n; i++) {
        const a = s.pts[i - 1], b = s.pts[i], life = 1 - (g2.clock - b.t) / LINE_LIFE;
        if (life <= 0) continue;
        const f = Math.min(1, life * 2.4);
        if (b.z || a.z) {
          if (!side) continue;
          if (b.z !== 2) continue;
          c.globalAlpha = f * 0.7;
          c.strokeStyle = INK2.gold;
          c.lineWidth = 3;
        } else if (side) {
          c.globalAlpha = f * 0.16;
          c.strokeStyle = lineColor(s.owner, 1, duel);
          c.lineWidth = 17;
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          c.stroke();
          c.globalAlpha = f;
          c.strokeStyle = lineColor(s.owner, 1, duel);
          c.lineWidth = 4 + 2 * b.w;
        } else {
          c.globalAlpha = 0.15 + f * 0.85;
          c.strokeStyle = lineColor(s.owner, 0, duel, V2.glaze);
          c.lineWidth = 3 + 3 * b.w;
        }
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
        if (s.owner === 1 && i % 4 === 0) {
          c.fillStyle = c.strokeStyle;
          c.save();
          c.translate(b.x, b.y);
          c.rotate(Math.PI / 4);
          c.fillRect(-5, -5, 10, 10);
          c.restore();
        }
      }
    }
    c.globalAlpha = 1;
  }
  function holeShape(c, h, r) {
    c.beginPath();
    for (let i = 0; i <= 11; i++) {
      const a = h.spin + i / 11 * TAU3, k = r * (1 + 0.13 * Math.sin(i % 11 * 2.4 + h.spin * 5));
      c[i ? "lineTo" : "moveTo"](h.x + Math.cos(a) * k, h.y + Math.sin(a) * k);
    }
    c.closePath();
  }
  function timer(c, h, color) {
    const f = clamp2(h.rem / Math.max(12, h.max), 0, 1), soon = h.rem < 3;
    c.strokeStyle = color;
    c.lineCap = "butt";
    c.setLineDash(soon ? [8, 7] : []);
    c.beginPath();
    c.arc(h.x, h.y, h.R * 1.45, -Math.PI / 2, -Math.PI / 2 + TAU3 * f);
    c.lineWidth = 11;
    const col = c.strokeStyle;
    c.strokeStyle = INK2.line;
    if (!soon) c.stroke();
    c.lineWidth = 6;
    c.strokeStyle = col;
    c.stroke();
    c.setLineDash([]);
  }
  function current(c, g2, side) {
    const w = g2.current;
    if (!w || !w.on && w.warn <= 0) return;
    c.save();
    pondPath(c);
    c.clip();
    c.translate(w.x, w.y);
    c.rotate(w.a);
    c.strokeStyle = side ? "#bfe3ff" : INK2.deep;
    c.lineCap = "round";
    const al = (w.on ? 0.5 : 0.25) * (side ? 1 : 0.35);
    for (let i = 0; i < 26; i++) {
      const y = i * 53 % (w.w * 2) - w.w, sp = w.on ? 190 : 70, x = (i * 211 + V2.time * sp) % 1300 - 650;
      c.globalAlpha = al * (1 - Math.abs(x) / 700);
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + 18, y - 7, x + 36, y + 7, x + 54, y);
      c.lineTo(x + 46, y - 6);
      c.moveTo(x + 54, y);
      c.lineTo(x + 46, y + 6);
      c.stroke();
    }
    c.restore();
    c.globalAlpha = 1;
  }
  function sky(c, g2, side) {
    if (g2.aurora) {
      c.save();
      pondPath(c);
      c.clip();
      const al = g2.aurora.on ? Math.min(1, g2.aurora.t) : 0.3;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        const off = -330 + k * 260;
        for (let x = -400; x <= 400; x += 40) c.lineTo(x, off + Math.sin(x * 9e-3 + V2.time * 0.7 + k) * 60);
        for (let x = 400; x >= -400; x -= 40) c.lineTo(x, off + 150 + Math.sin(x * 0.011 + V2.time * 0.5 + k) * 50);
        c.globalAlpha = al * (side ? 0.2 : 0.24);
        c.fillStyle = ["#5fd1a4", "#a58be0", "#69c6df"][k];
        c.fill();
      }
      c.restore();
      c.globalAlpha = 1;
    }
    if (g2.cold) {
      const al = g2.cold.on ? 1 : 0.45;
      pondPath(c, -14);
      c.strokeStyle = side ? "rgba(220,240,255,.6)" : "#fff";
      c.globalAlpha = al;
      c.lineWidth = 38;
      c.stroke();
      c.lineWidth = 3;
      c.strokeStyle = side ? INK2.glow : INK2.deep;
      for (const [i, m] of rimSpots.entries()) {
        const l = 26 + i * 17 % 23;
        c.beginPath();
        c.moveTo(m.x, m.y);
        c.lineTo(m.x - Math.cos(m.a) * l, m.y - Math.sin(m.a) * l);
        for (const d of [-0.6, 0.6]) {
          c.moveTo(m.x - Math.cos(m.a) * l * 0.5, m.y - Math.sin(m.a) * l * 0.5);
          c.lineTo(m.x - Math.cos(m.a) * l * 0.5 - Math.cos(m.a + d) * 12, m.y - Math.sin(m.a) * l * 0.5 - Math.sin(m.a + d) * 12);
        }
        c.stroke();
      }
      c.globalAlpha = 1;
    }
  }
  const TINT = [[255, 255, 255, 0], [255, 226, 170, 0.26], [240, 178, 170, 0.28], [120, 140, 200, 0.3], [190, 225, 215, 0.24], [255, 255, 255, 0]];
  function above(c, g2) {
    const u = g2.t / 60 % 5, i = u | 0, f = u - i, q = TINT[i].map((v, k) => v + (TINT[i + 1][k] - v) * f);
    if (q[3] > 0.01) {
      pondPath(c);
      c.fillStyle = `rgba(${q[0] | 0},${q[1] | 0},${q[2] | 0},${q[3]})`;
      c.fill();
    }
    c.globalAlpha = 0.3;
    for (const k of g2.pikes) fish(c, k, 1.4, INK2.deep, k.state === "caught");
    c.globalAlpha = 0.6;
    for (const k of g2.carps) fish(c, k, 1.1, INK2.orange, false);
    if (g2.wels) {
      c.globalAlpha = 0.42;
      wels(c, g2.wels, true);
    }
    for (const l of g2.lanterns) {
      c.globalAlpha = 0.3;
      c.fillStyle = INK2.lamp;
      c.beginPath();
      c.arc(l.x, l.y, 13, 0, TAU3);
      c.fill();
    }
    c.globalAlpha = 1;
    current(c, g2, 0);
    const weak = 1 - Math.min(...g2.sk.map((p) => p.ice)), breaking = g2.sk.some((p) => p.breaking > 0);
    c.strokeStyle = INK2.line;
    c.lineJoin = "round";
    for (const [k, line] of crackSet.entries()) {
      const grow = clamp2(weak * 1.5 - 0.35 - k / 60, 0, 1), n = Math.ceil(line.length * grow);
      if (n < 2) continue;
      c.globalAlpha = breaking ? 0.95 : 0.55;
      c.lineWidth = breaking ? 5 : 1 + grow * 2;
      c.beginPath();
      for (let m = 0; m < n; m++) c.lineTo(line[m].x, line[m].y);
      c.stroke();
    }
    c.globalAlpha = 1;
    liveLines(c, g2, 0);
    for (const h of g2.holes) {
      holeShape(c, h, h.r + 7);
      c.fillStyle = "#fff";
      c.fill();
      c.strokeStyle = INK2.line;
      c.lineWidth = 4;
      c.stroke();
      holeShape(c, h, h.r);
      c.fillStyle = INK2.night;
      c.fill();
      c.save();
      holeShape(c, h, h.r);
      c.clip();
      c.translate(6, 8);
      holeShape(c, h, h.r);
      c.fillStyle = "#2f62b5";
      c.fill();
      c.restore();
      if (h.plug) {
        c.fillStyle = "#5a4152";
        holeShape(c, h, h.r * 0.8);
        c.fill();
      }
      if (h.charm) wreath(c, h, 0);
      else if (h.r > 12) timer(c, h, h.rem < 3 ? "#6c93c6" : INK2.gold);
    }
    if (V2.coach) {
      const p = g2.sk[0], h = g2.holes[g2.holes.length - 1];
      if (h && h.dir && h.owner === 0 && h.age < 2.6 && !p.side) {
        const a = h.ang - h.dir * Math.PI / 2, r = 60;
        c.strokeStyle = "#d99a1c";
        c.lineWidth = 7;
        c.lineCap = "round";
        c.setLineDash([2, 15]);
        c.lineDashOffset = h.dir * V2.time * 40;
        c.globalAlpha = Math.min(1, (2.6 - h.age) * 2);
        c.beginPath();
        c.arc(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, r, 0, TAU3);
        c.stroke();
        c.setLineDash([]);
        c.globalAlpha = 1;
      }
    }
    for (const o of g2.flowers) flower(c, o, g2.t);
    sky(c, g2, 0);
    for (const s of g2.stones) stone(c, s);
    if (has2(g2, "seams")) {
      for (const q2 of g2.seams.slice(-SEAMS)) if (!q2.paid) {
        const k = 1 + 0.12 * Math.sin(V2.time * 5 + q2.a);
        c.save();
        c.translate(q2.x, q2.y);
        c.rotate(V2.time + q2.a);
        c.scale(k, k);
        star(c, 13, INK2.gold);
        c.restore();
      }
    }
    crowd(c, g2);
    ducks(c, g2, 0);
    for (const p of [...g2.sk].sort((a, b) => (b.x - a.x) * V2.up.x + (b.y - a.y) * V2.up.y)) if (!p.side) skater(c, g2, p, 0);
  }
  function below(c, g2) {
    weeds(c);
    current(c, g2, 1);
    sky(c, g2, 1);
    liveLines(c, g2, 1);
    for (const h of g2.holes) {
      if (h.r < 6) continue;
      c.save();
      pondPath(c);
      c.clip();
      c.fillStyle = "rgba(255,233,170,.13)";
      for (const k of [2.6, 1.85]) {
        c.beginPath();
        c.arc(h.x, h.y, h.r * k, 0, TAU3);
        c.fill();
      }
      c.restore();
      holeShape(c, h, h.r);
      c.fillStyle = h.plug ? "#5a4152" : "#fff3cf";
      c.fill();
      c.strokeStyle = INK2.line;
      c.lineWidth = 4.5;
      c.stroke();
      if (h.charm) wreath(c, h, 1);
      else timer(c, h, h.rem < 3 ? "#cfe6ff" : INK2.gold);
    }
    for (const l of g2.lanterns) lantern(c, l);
    for (const k of g2.carps) fish(c, k, 1.2, INK2.orange, false, true);
    for (const k of g2.pikes) {
      if (k.chase) {
        c.strokeStyle = INK2.p1lit;
        c.lineWidth = 4;
        c.setLineDash([9, 9]);
        c.beginPath();
        c.arc(k.x, k.y, 54, 0, TAU3);
        c.stroke();
        c.setLineDash([]);
      }
      fish(c, k, 1.6, k.chase ? "#e0604f" : k.flee ? "#c9d59a" : "#7fae86", k.state === "caught", true, k.state === "shadow" ? 0.5 : 1);
    }
    if (g2.wels) wels(c, g2.wels, false);
    ducks(c, g2, 1);
    for (const p of g2.sk) if (p.side) skater(c, g2, p, 1);
    const need = V2.side ? g2.sk.find((p) => p.side && p.air < 0.3) : null;
    if (need) {
      const k = need.air / 0.3;
      for (const [f, a] of [[1, 0.3], [0.72, 0.4]]) {
        const R = (150 + 900 * k ** 1.2) * f;
        c.beginPath();
        c.arc(need.x, need.y, R, 0, TAU3);
        c.rect(1400, -1400, -2800, 2800);
        c.fillStyle = `rgba(16,12,40,${a * (1 - k)})`;
        c.fill("evenodd");
      }
    }
  }
  const has2 = (g2, id) => g2.charms.includes(id);
  function star(c, r, color) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * TAU3 / 8, k = i % 2 ? r * 0.42 : r;
      c.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = INK2.line;
    c.lineWidth = 3;
    c.lineJoin = "round";
    c.stroke();
  }
  function upright(c, x, y, z, flip) {
    c.save();
    c.translate(x, y);
    if (V2.rot) c.rotate(-Math.PI / 2);
    if (flip) c.rotate(Math.PI);
    c.scale(z, z);
  }
  function wreath(c, h) {
    const n = 14, R = h.R * 1.5;
    c.save();
    c.translate(h.x, h.y);
    c.rotate(V2.reduce ? 0 : V2.time * 0.25);
    c.strokeStyle = INK2.line;
    c.lineWidth = 3;
    for (let i = 0; i < n; i++) {
      c.rotate(TAU3 / n);
      c.save();
      c.translate(R, 0);
      c.rotate(1.1);
      c.beginPath();
      c.ellipse(0, 0, 15, 7.5, 0, 0, TAU3);
      c.fillStyle = i % 2 ? INK2.green : "#7fb596";
      c.fill();
      c.stroke();
      c.restore();
      if (i % 4 === 0) {
        c.beginPath();
        c.arc(R, 0, 6, 0, TAU3);
        c.fillStyle = INK2.p1;
        c.fill();
        c.stroke();
      }
    }
    c.restore();
    if (h.r > 16) {
      upright(c, h.x, h.y, 1.25, false);
      c.beginPath();
      c.arc(0, 0, 21, 0, TAU3);
      c.fillStyle = INK2.paper;
      c.fill();
      c.lineWidth = 3;
      c.stroke();
      charmIcon(c, h.charm);
      c.restore();
    }
    const f = clamp2(h.rem / 17, 0, 1);
    c.strokeStyle = INK2.gold;
    c.lineWidth = 6;
    c.beginPath();
    c.arc(h.x, h.y, R + 20, -Math.PI / 2, -Math.PI / 2 + TAU3 * f);
    c.stroke();
  }
  const FOLK = [[0.6, "#5f9c86", "#f5c13d"], [1.75, "#e0a03a", "#c8324f"], [2.9, "#3f63c8", "#fff6e0"], [4.05, "#c8324f", "#5f9c86"], [5.3, "#f08aa5", "#3f63c8"]];
  function crowd(c, g2) {
    const p = g2.sk[0], risk = g2.sk.some((q) => q.breaking > 0);
    for (const [i, [a, coat, hat]] of FOLK.entries()) {
      const q = rimPoint(a), l = Math.hypot(q.x, q.y), f = (l + 26) / l, x = q.x * f, y = q.y * f;
      const hop = V2.reduce ? 0 : Math.abs(Math.sin(V2.time * 9 + i)) * 16 * Math.min(1, cheer), s = V2.toScreen(p.x, p.y), me = V2.toScreen(x, y), d = Math.hypot(s.x - me.x, s.y - me.y) || 1;
      upright(c, x, y, V2.z * 0.95, false);
      c.translate(0, -hop);
      c.beginPath();
      c.moveTo(-17, 20);
      c.quadraticCurveTo(-17, 2, 0, 2);
      c.quadraticCurveTo(17, 2, 17, 20);
      c.closePath();
      c.fillStyle = coat;
      c.fill();
      c.strokeStyle = INK2.line;
      c.lineWidth = 3;
      c.lineJoin = "round";
      c.stroke();
      if (cheer > 0.2) for (const e of [-1, 1]) {
        c.beginPath();
        c.moveTo(e * 14, 10);
        c.lineTo(e * 24, -12);
        c.lineWidth = 8;
        c.strokeStyle = INK2.line;
        c.stroke();
        c.lineWidth = 3.5;
        c.strokeStyle = coat;
        c.stroke();
      }
      c.strokeStyle = INK2.line;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, -10, 14, 0, TAU3);
      c.fillStyle = "#f7d3b2";
      c.fill();
      c.stroke();
      const ex = (s.x - me.x) / d * 4.5, ey = (s.y - me.y) / d * 3;
      c.fillStyle = INK2.line;
      for (const e of [-1, 1]) {
        c.beginPath();
        c.arc(e * 5 + ex, -8 + ey, 2.3, 0, TAU3);
        c.fill();
      }
      c.beginPath();
      if (risk || cheer > 0.2) c.arc(ex, -1.5 + ey, 2.8, 0, TAU3);
      else c.arc(ex, -4 + ey, 3.4, 0.4, Math.PI - 0.4);
      if (risk || cheer > 0.2) c.fill();
      else {
        c.lineWidth = 2;
        c.stroke();
      }
      drawHat(c, 0, -10, 14, hat);
      c.restore();
    }
  }
  function duck(c, x, y, z, flip, look, baby, a) {
    upright(c, x, y, z, flip);
    c.scale(look < 0 ? -1 : 1, 1);
    c.translate(0, V2.reduce ? 0 : -Math.abs(Math.sin(V2.time * 8 + a)) * 3);
    c.strokeStyle = INK2.line;
    c.lineWidth = 3;
    c.lineJoin = "round";
    c.fillStyle = INK2.orange;
    c.beginPath();
    c.ellipse(-3, 1, 4, 2.5, 0, 0, TAU3);
    c.ellipse(5, 1, 4, 2.5, 0, 0, TAU3);
    c.fill();
    c.stroke();
    c.fillStyle = baby ? "#f5c13d" : "#b98a5e";
    c.beginPath();
    c.moveTo(-18, -14);
    c.quadraticCurveTo(-10, 0, 3, 0);
    c.quadraticCurveTo(15, 0, 14, -12);
    c.quadraticCurveTo(0, -18, -18, -14);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = INK2.orange;
    c.beginPath();
    c.moveTo(16, -24);
    c.lineTo(27, -20);
    c.lineTo(16, -17);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = baby ? "#f5c13d" : "#4f8a5f";
    c.beginPath();
    c.arc(9, -22, 9.5, 0, TAU3);
    c.fill();
    c.stroke();
    c.fillStyle = INK2.line;
    c.beginPath();
    c.arc(12, -24, 2.2, 0, TAU3);
    c.fill();
    c.restore();
  }
  function ducks(c, g2, side) {
    const D = g2.ducks;
    if (!D) return;
    if (!side) {
      if (D.t < 34 || D.young.some((d) => d.state === "follow")) {
        c.strokeStyle = INK2.gold;
        c.lineWidth = 5;
        c.setLineDash([9, 9]);
        c.beginPath();
        c.arc(D.mom.x, D.mom.y, 56, 0, TAU3);
        c.stroke();
        c.setLineDash([]);
      }
      duck(c, D.mom.x, D.mom.y, 1.5 * V2.z, false, V2.rot ? D.mom.y : -D.mom.x, false, 0);
    }
    for (const d of D.young) if (d.side === side) {
      const p = g2.sk[0], dx = (p.x - d.x) * -V2.up.y + (p.y - d.y) * V2.up.x;
      duck(c, d.x, d.y, 1.05 * V2.z, side === 1, side ? -dx : dx, true, d.a);
    }
  }
  function wels(c, w, shadow) {
    const sway = Math.sin(V2.time * 2.2) * 9;
    c.save();
    c.translate(w.x, w.y);
    c.rotate(w.h);
    c.lineJoin = "round";
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(58, 0);
    c.bezierCurveTo(56, -40, 10, -46, -34, -20 + sway * 0.3);
    c.quadraticCurveTo(-60, -10 + sway, -92, -20 + sway * 2);
    c.quadraticCurveTo(-82, sway * 1.6, -92, 20 + sway * 2);
    c.quadraticCurveTo(-60, 10 + sway, -34, 20 + sway * 0.3);
    c.bezierCurveTo(10, 46, 56, 40, 58, 0);
    c.closePath();
    c.fillStyle = shadow ? INK2.line : w.calm > 0 ? "#a37f95" : "#7d5a70";
    c.fill();
    if (!shadow) {
      c.strokeStyle = INK2.line;
      c.lineWidth = 5;
      c.stroke();
      c.lineWidth = 4;
      for (const e of [-1, 1]) {
        c.beginPath();
        c.moveTo(52, e * 14);
        c.quadraticCurveTo(84, e * 20, 78, e * (46 + sway));
        c.stroke();
      }
      for (const e of [-1, 1]) {
        c.beginPath();
        c.arc(34, e * 17, 7, 0, TAU3);
        c.fillStyle = INK2.paper;
        c.fill();
        c.lineWidth = 3;
        c.stroke();
        c.beginPath();
        if (w.calm > 0 && w.hp < 3) {
          c.moveTo(30, e * 17);
          c.lineTo(38, e * 17);
          c.stroke();
        } else {
          c.arc(36, e * 17, 3, 0, TAU3);
          c.fillStyle = INK2.line;
          c.fill();
        }
      }
      c.beginPath();
      c.arc(46, 0, 9, -1.1, 1.1);
      c.stroke();
    }
    c.restore();
    c.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      upright(c, w.x, w.y, V2.z, !shadow);
      c.beginPath();
      c.arc((i - 1) * 19, -62, 6.5, 0, TAU3);
      c.fillStyle = i < w.hp ? INK2.p1 : INK2.paper;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = INK2.line;
      c.stroke();
      c.restore();
    }
  }
  function weeds(c) {
    c.lineCap = "round";
    c.lineJoin = "round";
    for (const [i, m] of rimSpots.entries()) if (i % 2) {
      const n = 46 + i * 29 % 40, sw = V2.reduce ? 0 : Math.sin(V2.time * 1.3 + i) * 11, ux = -Math.cos(m.a), uy = -Math.sin(m.a), ex = m.x + ux * n - uy * sw, ey = m.y + uy * n + ux * sw;
      c.beginPath();
      c.moveTo(m.x, m.y);
      c.quadraticCurveTo(m.x + ux * n * 0.5 + uy * sw, m.y + uy * n * 0.5 - ux * sw, ex, ey);
      c.lineWidth = 16;
      c.strokeStyle = INK2.line;
      c.stroke();
      c.lineWidth = 9;
      c.strokeStyle = i % 4 === 1 ? "#3f8a72" : "#6fae7c";
      c.stroke();
    }
  }
  function flower(c, o, t2) {
    const k = Math.min(1, (t2 - o.born) * 2.5), pop = k < 1 && !V2.reduce ? 1 + Math.sin(k * Math.PI) * 0.25 : 1;
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.a);
    c.scale(k * 1.25 * pop, k * 1.25 * pop);
    c.strokeStyle = "rgba(200,50,79,.65)";
    c.lineWidth = 2.4;
    c.setLineDash([5, 6]);
    c.beginPath();
    c.arc(0, 0, 30 + Math.sin(t2 * 3) * 1.5, 0, TAU3);
    c.stroke();
    c.setLineDash([]);
    c.lineJoin = "round";
    for (let i = 0; i < 6; i++) {
      c.rotate(TAU3 / 6);
      c.beginPath();
      c.moveTo(3, 0);
      c.bezierCurveTo(8, -11, 21, -8, 22, 0);
      c.bezierCurveTo(21, 8, 8, 11, 3, 0);
      c.fillStyle = i % 2 ? "#f08aa5" : "#e0607c";
      c.fill();
      c.strokeStyle = INK2.line;
      c.lineWidth = 2.6;
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, 6.5, 0, TAU3);
    c.fillStyle = INK2.gold;
    c.fill();
    c.stroke();
    c.restore();
  }
  function lantern(c, l) {
    const p = 1 + Math.sin(V2.time * 2 + l.a) * 0.08;
    c.fillStyle = "rgba(255,217,138,.2)";
    c.beginPath();
    c.arc(l.x, l.y, 42 * p, 0, TAU3);
    c.fill();
    upright(c, l.x, l.y, 1.2, false);
    c.fillStyle = INK2.lamp;
    c.strokeStyle = INK2.line;
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(0, 0, 13, 14, 0, 0, TAU3);
    c.fill();
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(0, 0, 5, 14, 0, 0, TAU3);
    c.stroke();
    c.fillStyle = INK2.orange;
    c.lineWidth = 2.5;
    for (const y of [-18, 13]) {
      c.beginPath();
      c.rect(-7, y, 14, 5);
      c.fill();
      c.stroke();
    }
    c.restore();
  }
  function fish(c, k, z, color, net, full, alpha = 1) {
    const w = Math.sin(V2.time * (k.chase || k.flee ? 14 : 5) + (k.a || 0)) * 0.35;
    c.save();
    c.translate(k.x, k.y);
    c.rotate(k.h);
    c.scale(z, z);
    c.fillStyle = color;
    c.globalAlpha *= alpha;
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(30, 0);
    c.bezierCurveTo(14, -14, -14, -11, -24, w * 8);
    c.lineTo(-40, -11 + w * 26);
    c.lineTo(-34, w * 20);
    c.lineTo(-40, 11 + w * 26);
    c.lineTo(-24, w * 8);
    c.bezierCurveTo(-14, 11, 14, 14, 30, 0);
    c.closePath();
    c.fill();
    if (full) {
      c.strokeStyle = INK2.line;
      c.lineWidth = 3;
      c.stroke();
      c.lineWidth = 2;
      c.beginPath();
      for (const x of [-8, 0, 8]) {
        c.moveTo(x - 4, -5);
        c.quadraticCurveTo(x + 1, 0, x - 4, 5);
      }
      c.stroke();
      for (const e of [-1, 1]) {
        c.beginPath();
        c.arc(17, e * 5, 3.6, 0, TAU3);
        c.fillStyle = INK2.paper;
        c.fill();
        c.stroke();
        c.beginPath();
        c.arc(18, e * 5, 1.5, 0, TAU3);
        c.fillStyle = INK2.line;
        c.fill();
      }
      if (k.chase) {
        c.beginPath();
        c.moveTo(12, -11);
        c.lineTo(21, -7);
        c.moveTo(12, 11);
        c.lineTo(21, 7);
        c.stroke();
      }
    }
    if (net) {
      c.strokeStyle = INK2.gold;
      c.globalAlpha = 1;
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(-3, 0, 38, 0, TAU3);
      for (let i = -2; i < 3; i++) {
        const q = Math.sqrt(38 * 38 - (i * 14) ** 2);
        c.moveTo(i * 14 - 3, -q);
        c.lineTo(i * 14 - 3, q);
        c.moveTo(-q - 3, i * 14);
        c.lineTo(q - 3, i * 14);
      }
      c.stroke();
    }
    c.restore();
  }
  function stone(c, s) {
    if (s.warn > 0) {
      const f = 1 - s.warn / s.warn0;
      c.strokeStyle = INK2.p1;
      c.globalAlpha = 0.4 + 0.5 * f;
      c.lineWidth = 5;
      c.setLineDash([14, 14]);
      c.lineDashOffset = -V2.time * 60;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x + s.vx * (0.4 + 1.8 * f), s.y + s.vy * (0.4 + 1.8 * f));
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 1;
    }
    c.fillStyle = "rgba(43,27,51,.2)";
    c.beginPath();
    c.arc(s.x + 5, s.y + 8, 25, 0, TAU3);
    c.fill();
    c.save();
    c.translate(s.x, s.y);
    c.rotate(s.a);
    c.strokeStyle = INK2.line;
    c.lineWidth = 4;
    c.fillStyle = "#a7a0ad";
    c.beginPath();
    c.arc(0, 0, 24, 0, TAU3);
    c.fill();
    c.stroke();
    c.lineWidth = 3;
    c.fillStyle = INK2.orange;
    c.beginPath();
    c.arc(0, 0, 14, 0, TAU3);
    c.fill();
    c.stroke();
    c.lineCap = "round";
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(-8, 0);
    c.lineTo(11, 0);
    c.stroke();
    c.strokeStyle = INK2.paper;
    c.lineWidth = 5;
    c.stroke();
    c.restore();
  }
  function skater(c, g2, p, side) {
    const k = skins[p.i], lean = Math.min(1, Math.abs(p.om) / 3.5), up = p.lift > 0 ? Math.sin(p.lift / 0.45 * Math.PI) : 0, z = V2.z * 1.12, val = side ? p.air : p.ice, bad = val < 0.3;
    const suit = p.i ? { coat: INK2.p2, hat: "#fff6e0", scarf: INK2.orange } : { coat: INK2.p1, hat: INK2.gold, scarf: duel ? INK2.gold : INK2.green };
    if (side || val < 0.5 || p.breaking) {
      c.lineCap = "butt";
      c.lineWidth = 10;
      c.strokeStyle = INK2.line;
      c.globalAlpha = 0.85;
      c.beginPath();
      c.arc(p.x, p.y, 40, 0, TAU3);
      c.stroke();
      c.globalAlpha = 1;
      c.lineWidth = 5;
      c.strokeStyle = bad ? "#ff7d6b" : side ? "#bfe6ff" : "#fff";
      c.beginPath();
      c.arc(p.x, p.y, 40, -Math.PI / 2, -Math.PI / 2 + TAU3 * (p.breaking ? p.breaking / 4 : val));
      c.stroke();
    }
    c.fillStyle = side ? "rgba(255,246,224,.2)" : "rgba(43,27,51,.2)";
    c.beginPath();
    c.arc(p.x + 5 + up * 14, p.y + 7 + up * 20, 18 * V2.z, 0, TAU3);
    c.fill();
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.h);
    c.lineCap = "round";
    c.strokeStyle = side ? INK2.glow : INK2.line;
    c.lineWidth = 4;
    const st = V2.reduce ? 0 : Math.sin(k.phase) * 6 * (1 - lean * 0.7);
    c.beginPath();
    for (const e of [-1, 1]) {
      c.moveTo(-13 + e * st, e * 8);
      c.lineTo(17 + e * st, e * 8);
    }
    c.stroke();
    c.restore();
    c.lineCap = "round";
    c.lineJoin = "round";
    const jump = up * 26 * (side ? -1 : 1);
    const scarf = () => {
      c.beginPath();
      for (const q of k.scarf) c.lineTo(q.x + V2.up.x * jump, q.y + V2.up.y * jump);
      c.lineWidth = 13 * V2.z;
      c.strokeStyle = INK2.line;
      c.stroke();
      c.lineWidth = 7.5 * V2.z;
      c.strokeStyle = suit.scarf;
      c.stroke();
    };
    scarf();
    const face = V2.time < k.till ? k.face : g2.over?.loser === p.i ? "dizzy" : p.breaking || bad && !side || side && val < 0.22 ? "scared" : side ? "breath" : p.combo >= 10 ? "happy" : "calm";
    const dir = V2.rot ? p.h + Math.PI / 2 : p.h, flip = side === 1, lx = Math.cos(dir) * (flip ? -1 : 1), ly = Math.sin(dir) * (flip ? -1 : 1);
    upright(c, p.x + V2.up.x * jump, p.y + V2.up.y * jump, z, flip);
    c.rotate(k.tilt);
    drawFigure(c, { ...suit, face, lx, ly, stride: st, lean, air: p.air, time: V2.reduce ? 0 : V2.time, mark: duel ? p.i + 1 : 0, flip });
    c.restore();
  }
  function sign(g2, info) {
    const h = g2.holes.find((q2) => q2.owner === -2 && q2.x === 0 && q2.y === 0);
    if (!h) return;
    const q = V2.toScreen(h.x, h.y), c = ctx;
    c.setTransform(V2.dpr, 0, 0, V2.dpr, 0, 0);
    c.font = `700 16px ${TEXT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const w = c.measureText(info.signs).width + 24, y = q.y - h.R * V2.s * 1.6 - 34;
    c.lineJoin = "round";
    c.beginPath();
    c.roundRect(q.x - w / 2, y - 17, w, 34, 9);
    c.moveTo(q.x - 8, y + 17);
    c.lineTo(q.x, y + 28);
    c.lineTo(q.x + 8, y + 17);
    c.strokeStyle = INK2.line;
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = INK2.paper;
    c.fill();
    c.fillStyle = INK2.line;
    c.fillText(info.signs, q.x, y + 1);
  }
  function thread(g2, p) {
    const d = nearestDoor(g2, p);
    if (!d) return;
    const l = dist2(d, p);
    if (l < d.r + 44) return;
    const ux = (d.x - p.x) / l, uy = (d.y - p.y) / l, urgent = p.air < 0.35;
    ctx.strokeStyle = urgent ? "#ffc04a" : INK2.lamp;
    ctx.globalAlpha = urgent ? 1 : 0.75;
    ctx.lineWidth = urgent ? 7 : 4;
    ctx.setLineDash([3, 13]);
    ctx.lineDashOffset = -V2.time * 60;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x + ux * 44, p.y + uy * 44);
    ctx.lineTo(d.x - ux * (d.r + 6), d.y - uy * (d.r + 6));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.save();
    ctx.translate(p.x + ux * 52, p.y + uy * 52);
    ctx.rotate(Math.atan2(uy, ux));
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-5, -9);
    ctx.lineTo(-1, 0);
    ctx.lineTo(-5, 9);
    ctx.closePath();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK2.line;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function loopGlow(l, dt) {
    l.t += dt * 1.6;
    if (l.t >= 1) return;
    ctx.beginPath();
    for (const q of l.pts) ctx.lineTo(q.x, q.y);
    ctx.closePath();
    ctx.globalAlpha = 0.32 * (1 - l.t);
    ctx.fillStyle = V2.side ? INK2.glow : INK2.gold;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  function aim(q) {
    ctx.strokeStyle = V2.side ? INK2.glow : INK2.line;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(q.x, q.y, 13, 0, TAU3);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function drawFloats(dt) {
    ctx.setTransform(V2.dpr, 0, 0, V2.dpr, 0, 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const f of floats) {
      f.t += dt;
      const life = f.size > 22 ? 1.4 : 0.9, a = clamp2((life - f.t) * 3, 0, 1), q = V2.toScreen(f.x, f.y), pop = V2.reduce ? 1 : 1 + Math.max(0, 0.14 - f.t) * 3;
      const night = V2.side === 1 || f.side === 1 && V2.side === 1;
      ctx.globalAlpha = a;
      ctx.font = `900 ${Math.max(14, f.size) * pop}px ${DISPLAY}`;
      const w = ctx.measureText(f.text).width / 2 + 6, x = clamp2(q.x, w, V2.W - w), y = Math.max(q.y - (f.side ? 22 : 24 + 84 * V2.z * V2.s) - f.t * 26, V2.L.land ? 22 : V2.L.safe.t + 100);
      ctx.strokeStyle = night ? INK2.line : INK2.paper;
      ctx.lineWidth = 6;
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color ? night ? "#ff9d8c" : INK2.p1 : night ? INK2.lamp : INK2.line;
      ctx.fillText(f.text, x, y);
    }
    floats = floats.filter((f) => f.t < 1.4);
    ctx.globalAlpha = 1;
  }
  function gauge(x, y, r, p, t2, horizontal) {
    const c = ctx, night = V2.side === 1;
    [[p.ice, t2("ice"), 0], [p.air, t2("air"), 1]].forEach(([v, name, sd]) => {
      const active = p.side === sd, bad = v < 0.3, d = sd ? 1 : -1, gx = horizontal ? x + d * r * 1.08 : x, gy = horizontal ? y : y + d * r * 1.08, beat = active && bad && !V2.reduce ? 1 + 0.05 * Math.sin(V2.time * 11) : 1, q = r * 0.8 * beat;
      c.beginPath();
      c.arc(gx, gy, q, 0, TAU3);
      c.fillStyle = active ? INK2.paper : night ? "#34305c" : "#e6bd80";
      c.fill();
      c.lineCap = "butt";
      c.lineWidth = r * 0.44;
      c.strokeStyle = INK2.line;
      c.stroke();
      c.lineWidth = r * 0.44 - 6;
      c.strokeStyle = night ? "#57527f" : "#c9a673";
      c.stroke();
      const s0 = horizontal ? sd ? Math.PI : 0 : sd ? -Math.PI / 2 : Math.PI / 2;
      c.strokeStyle = bad ? "#f0553f" : sd ? "#8fdcf5" : "#ffffff";
      c.beginPath();
      c.arc(gx, gy, q, s0, s0 + TAU3 * v);
      c.stroke();
      c.fillStyle = active || !night ? INK2.line : INK2.paper;
      c.font = `700 ${Math.max(14, r * 0.42)}px ${TEXT}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(name, gx, gy + 1);
    });
  }
  function hud(g2, info) {
    const c = ctx, L = V2.L, t2 = info.t, night = V2.side === 1, ink = night ? INK2.paper : INK2.line;
    c.textBaseline = "middle";
    if (g2.players === 1) {
      const p = g2.sk[0], m = mult(g2, p), left = L.safe.x + 12, size = L.short || !L.land ? 27 : 34, y0 = L.safe.t + (L.land && !L.short ? 34 : 26);
      c.textAlign = "left";
      c.fillStyle = ink;
      c.font = `900 ${size}px ${DISPLAY}`;
      c.fillText(info.shown, left, y0);
      const sm = L.land && !L.short ? 16 : 14;
      c.font = `700 ${sm}px ${TEXT}`;
      c.fillText(L.land || !info.best ? info.time : `${t2("best")} ${info.best}`, left, y0 + size * 0.5 + 11);
      const gx = L.land ? Math.max(left + 44, L.left / 2) : V2.W / 2 - 6, gy = L.land ? V2.cy + (L.short ? 0 : 0) : L.safe.t + 38, r = L.land ? L.short ? 34 : 44 : V2.W < 380 ? 27 : 30;
      gauge(gx, gy, r, p, t2, !L.land);
      const cx = L.land ? gx : left, cy = L.land ? gy + (L.short ? 96 : 128) : L.safe.t + 72;
      if (p.combo > 1) {
        const w = L.land ? 90 : 96, bx = L.land ? cx - w / 2 : cx, pop = L.land ? 28 : 19;
        c.textAlign = "left";
        c.font = `900 ${pop}px ${DISPLAY}`;
        const label = `×${m}`;
        const tw = c.measureText(label).width;
        c.fillStyle = night ? INK2.lamp : INK2.p1;
        c.fillText(label, bx, cy);
        c.fillStyle = ink;
        c.font = `700 14px ${TEXT}`;
        c.fillText(`${t2("combo")} ${p.combo}`, bx + tw + 7, cy + 1);
        const by = cy + (L.land ? 18 : 11);
        c.fillStyle = INK2.line;
        c.fillRect(bx, by, w, 8);
        c.fillStyle = INK2.gold;
        c.fillRect(bx + 2, by + 2, (w - 4) * clamp2(p.comboT / 3.4, 0, 1), 4);
      }
      g2.charms.forEach((id, i) => {
        const x = L.land ? (L.right + V2.W) / 2 + (i % 3 - 1) * 40 : V2.W - L.safe.x - 22 - i * 30, y = L.land ? (L.short ? 82 : V2.cy - 30) + (i / 3 | 0) * 40 : L.safe.t + 74;
        c.save();
        c.translate(x, y);
        const z = L.land ? 0.85 : 0.62;
        c.scale(z, z);
        c.beginPath();
        c.arc(0, 0, 20, 0, TAU3);
        c.fillStyle = INK2.paper;
        c.fill();
        c.lineWidth = 3;
        c.strokeStyle = INK2.line;
        c.stroke();
        charmIcon(c, id);
        c.restore();
      });
    } else for (const p of g2.sk) {
      const col = p.i ? night ? INK2.p2lit : INK2.p2 : night ? INK2.p1lit : INK2.p1;
      let x, y;
      if (L.land) {
        x = p.i ? (L.right + V2.W) / 2 : L.left / 2;
        y = V2.cy + (L.short ? 36 : 0);
        gauge(x, y, L.short ? 32 : 42, p, t2, false);
      } else {
        x = V2.W / 2 + (V2.W < 380 ? -4 : 0);
        y = p.i ? L.safe.t + 38 : V2.H - L.safe.b - 38;
        gauge(x, y, V2.W < 380 ? 27 : 29, p, t2, true);
      }
      const nx = L.land ? x : 14, ny = L.land ? y - (L.short ? 104 : 132) : y - 11;
      c.fillStyle = ink;
      c.font = `700 ${L.land ? 17 : 15}px ${TEXT}`;
      const name = t2(p.i ? "player2" : "player1"), w = c.measureText(name).width, x0 = L.land ? x - (w + 20) / 2 : nx;
      c.textAlign = "left";
      mark(c, x0 + 7, ny, 7, p.i, col);
      c.fillStyle = ink;
      c.fillText(name, x0 + 20, ny);
      for (let k = 0; k < 3; k++) {
        const wx = (L.land ? x - 20 : nx + 7) + k * 20;
        mark(c, wx, ny + 23, 6, p.i, k < info.wins[p.i] ? col : night ? "#34305c" : "#f3cf97");
      }
    }
  }
  function mark(c, x, y, r, i, color) {
    c.beginPath();
    if (i) {
      const k = r * 1.3;
      c.moveTo(x, y - k);
      c.lineTo(x + k, y);
      c.lineTo(x, y + k);
      c.lineTo(x - k, y);
      c.closePath();
    } else c.arc(x, y, r, 0, TAU3);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = V2.side ? INK2.paper : INK2.line;
    c.stroke();
  }
  return V2;
}

// series.js
var read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
var write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
  }
};
function getLang(own) {
  const saved = read("series.lang") ?? own;
  if (saved === "de" || saved === "en") return saved;
  return (navigator.language || "en").toLowerCase().startsWith("de") ? "de" : "en";
}
var setLang = (lang2) => write("series.lang", lang2);
var getMuted = (own) => {
  const saved = read("series.mute");
  return saved === null ? Boolean(own) : saved === "1";
};
var setMuted = (muted3) => write("series.mute", muted3 ? "1" : "0");
var WORDS = {
  de: {
    play: "Spielen",
    two: "Zu zweit",
    daily: "Tagesrunde",
    goals: "Ziele",
    help: "So geht's",
    again: "Nochmal",
    menu: "Menü",
    resume: "Weiter",
    pause: "Pause",
    score: "Punkte",
    best: "Rekord",
    newBest: "Neuer Rekord",
    copy: "Ergebnis kopieren",
    copied: "Kopiert",
    soundOn: "Ton an",
    soundOff: "Ton aus",
    more: "Mehr Spiele",
    close: "Schließen",
    player1: "Spieler 1",
    player2: "Spieler 2"
  },
  en: {
    play: "Play",
    two: "Two players",
    daily: "Daily run",
    goals: "Goals",
    help: "How to play",
    again: "Play again",
    menu: "Menu",
    resume: "Resume",
    pause: "Pause",
    score: "Score",
    best: "Best",
    newBest: "New best",
    copy: "Copy result",
    copied: "Copied",
    soundOn: "Sound on",
    soundOff: "Sound off",
    more: "More games",
    close: "Close",
    player1: "Player 1",
    player2: "Player 2"
  }
};
var icon = (body2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body2}</svg>`;
var ICONS = {
  pause: icon('<path d="M8 5v14M16 5v14" stroke-width="4"/>'),
  play: icon('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  soundOn: icon('<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11"/>'),
  soundOff: icon('<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z" fill="currentColor"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  player1: icon('<circle cx="12" cy="12" r="7" fill="#c8324f" stroke="#2b1b33"/>'),
  player2: icon('<path d="M12 3.500l8.500 8.500-8.500 8.500L3.500 12z" fill="#1f6f96" stroke="#2b1b33"/>')
};
var RATINGS = {
  twang: [6, "Zeitdruck", "time pressure"],
  lag: [6, "Zeitdruck", "time pressure"],
  periapsis: [6, "Zeitdruck", "time pressure"],
  "figure-eight": [6, "Zeitdruck", "time pressure"],
  "fighter-kite": [6, "Zeitdruck", "time pressure"],
  "same-sheep": [6, "Zeitdruck", "time pressure"],
  matador: [6, "Zeitdruck, Slapstick-Gewalt", "time pressure, slapstick violence"],
  swapfall: [6, "Slapstick-Gewalt", "slapstick violence"],
  "time-loan": [6, "Zeitdruck, Comic-Gewalt", "time pressure, cartoon violence"],
  "powder-trail": [6, "Zeitdruck, Comic-Explosionen", "time pressure, cartoon explosions"],
  dibs: [12, "Gewalt, Blut (abschaltbar)", "violence, blood (can be turned off)"]
};
var LEGAL = "https://rabauer.dev/";
if (globalThis.customElements && !customElements.get("gs-legal")) customElements.define("gs-legal", class extends HTMLElement {
  connectedCallback() {
    const [age, de, en] = RATINGS[this.getAttribute("game")];
    const line = (lang2, rating, by, privacy) => `<span lang="${lang2}"><b>${rating}</b> ${by} <a href="${LEGAL}impressum/" target="_blank" rel="noopener">Impressum</a> <a href="${LEGAL}datenschutz/" target="_blank" rel="noopener">${privacy}</a></span>`;
    this.innerHTML = line("de", `Ab ${age} Jahren`, `${de} (Einstufung durch Anbieter)`, "Datenschutz") + line("en", `Ages ${age}+`, `${en} (rated by the provider)`, "Privacy");
    for (const type of ["pointerdown", "touchstart", "mousedown", "click"]) this.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    this.addEventListener("keydown", (e) => {
      if (e.key === "Enter") e.stopPropagation();
    });
  }
});

// i18n.js
var STRINGS = {
  en: {
    ...WORDS.en,
    title: "Figure Eight",
    pageTitle: "Figure Eight: skate on both sides of the ice",
    tagline: "The pond has two sides.",
    language: "Language",
    restart: "Start over",
    save: "Save plate",
    turnPlate: "Turn the plate over",
    next: "Next round",
    newMatch: "New match",
    canvas: "The pond. Steer with the mouse, a finger, or the left and right arrow keys.",
    front: "On the ice",
    back: "Under the ice",
    time: "Time",
    dailyBest: "Best today",
    today: "Today's charm: {charm}",
    howMouse: "You skate towards the mouse, or steer with ← →.",
    howTouch: "Hold a finger on the ice and you skate towards it.",
    howDrag: "Drag anywhere: that is the way you skate.",
    howDuel: "Two players: A D and ← →",
    howDuelTouch: "Two players: drag in your own half",
    help1: "Cross your own line and a hole opens.",
    help2: "Holes lead under the ice. Up here the ice wears thin, down there your air runs out. Switch sides in time!",
    help3: "Under the ice your lines glow. Crossing them pays three times as much.",
    help4: "Best move: close a loop, curve back the other way and dive through your own hole.",
    touchMode: "Steering",
    touchFollow: "skate to finger",
    touchDrag: "drag anywhere",
    ice: "Ice",
    air: "Air",
    combo: "Combo",
    signHole: "This way under the ice",
    h_steerMouse: "You glide by yourself. Steer with the mouse or ← →",
    h_steerTouch: "You glide by yourself. Hold a finger where you want to go",
    t_dive: "Under the ice!",
    h_dive: "You went through the hole, and it's not over. Cross the glowing lines!",
    h_exit: "Out of air soon? The golden thread leads to the nearest hole.",
    h_surface: "Up here you breathe, but the ice wears thin. Cross your own line!",
    h_hole: "Now curve back the other way, through your own hole: a figure eight!",
    h_flower: "Draw a loop around the flowers to pick them.",
    h_iceLow: "The ice is wearing thin. Go through a hole and it heals!",
    h_airLow: "Air is running out. Follow the golden thread!",
    h_worn: "This spot is worn out. Fresh ice pays more.",
    n_stone: "Curling stone!",
    d_stone: "Dodge it, or let it drop into a hole.",
    n_pike: "The pike!",
    d_pike: "It hunts under the ice. Draw a loop above it to net it.",
    n_carp: "A golden carp!",
    d_carp: "Chase it below, or draw a loop around it from above.",
    n_current: "Current!",
    d_current: "Under the ice, the stream carries you along.",
    n_cold: "Cold snap!",
    d_cold: "Holes freeze twice as fast, but the ice lasts longer.",
    n_aurora: "Northern lights!",
    d_aurora: "Everything counts double.",
    n_pike2: "Another pike!",
    d_pike2: "Two hunters now. Keep your dives short.",
    n_storm: "Stones everywhere!",
    d_storm: "Four are coming. Under the ice they can't hit you.",
    n_plate: "Plate finished!",
    d_plate: "+1000, and a fresh plate to skate on.",
    n_breaking: "The ice is breaking!",
    d_breaking: "Into a hole, quick!",
    n_choice: "Pick a hole!",
    d_choice: "Each wreath holds a charm. You can only take one.",
    n_ducks: "Lost ducklings!",
    d_ducks: "Collect them and bring them to their mother. All at once pays most.",
    n_wels: "The old catfish!",
    d_wels: "It lies down under the holes. Three loops around it, and it leaves.",
    choiceGone: "The wreaths have frozen over.",
    c_pick: "Ice pick",
    cd_pick: "Under the ice, every third fresh crossing opens a hole.",
    c_mirror: "Mirror holes",
    cd_mirror: "Every hole gets a twin on the far side, but the ice wears faster.",
    c_seams: "Golden seams",
    cd_seams: "Skate over healed holes: each one pays once.",
    c_lamp: "Lantern light",
    cd_lamp: "Lanterns give you lots of air, breathing up top takes longer.",
    c_hunter: "Pike hunter",
    cd_hunter: "Now the pike flees from you. Touch it to catch it.",
    c_whirl: "Whirl",
    cd_whirl: "A figure eight sweeps up everything nearby.",
    f_eight: "Figure eight!",
    f_lastBreath: "Last breath!",
    f_door: "New way out",
    f_saved: "Saved!",
    f_pike: "Got it!",
    f_carp: "Golden carp!",
    f_sunk: "Sunk!",
    f_plate: "Plate finished!",
    f_struck: "Ouch!",
    f_bite: "Bitten!",
    f_trap: "Trap!",
    f_trapped: "Fell for it!",
    f_lid: "Frozen shut!",
    f_ducks: "Home safe!",
    f_duck: "Quack!",
    f_wels: "Catfish gone!",
    f_welsHit: "Again!",
    f_seam: "Gold!",
    f_whirl: "Whirl!",
    over_air: "Out of air",
    over_ice: "Ice broken",
    why_airNear: "You ran out of air, {n} {n?metre:metres} from the nearest hole.",
    why_airNone: "You ran out of air, and every hole was frozen shut.",
    why_ice: "The ice broke after {n} {n?second:seconds} on top.",
    near_best: "Only {n} {n?point:points} short of your best.",
    near_plate: "{n} more {n?second:seconds} and the plate would have been finished.",
    near_goal: "Next goal: {goal}",
    wins: "{who} wins the round",
    winsMatch: "{who} wins the match!",
    duelAir: "{who} ran out of air.",
    duelIce: "The ice broke under {who}.",
    firstTo: "First to win 3 rounds",
    d_h1: "Cross your rival's line: a trap opens in front of them.",
    d_h2: "Draw a loop around a hole and it freezes shut.",
    d_h3: "If your rival is below, crossing their line freezes their nearest hole.",
    goalDone: "Goal reached:",
    more_n: "and {n} more",
    unlocked: "New blades",
    blades: "Blades",
    locked: "Opens at {n} goals",
    chosen: "Wearing these",
    yourPlates: "Your best plates",
    noPlates: "Your best runs will hang here.",
    b_classic: "Wooden skates",
    bd_classic: "Good at everything.",
    b_long: "Fen runners",
    bd_long: "Much faster, wider curves, combos last longer.",
    b_dancer: "Dancing blades",
    bd_dancer: "Very tight curves. Flowers count double.",
    b_diver: "Diving blades",
    bd_diver: "Far more air, but the ice wears faster.",
    b_ember: "Ember blades",
    bd_ember: "Bigger holes that stay open longer, but each costs more ice.",
    g_door: "Come up through a different hole twice in one run",
    g_flower: "Pick 3 flowers in one run",
    g_eight: "Skate a figure eight and dive through its middle",
    g_combo: "Reach a combo of 15",
    g_breath: "Come up with less than 15% air",
    g_carry: "Take a combo of 12 through a hole",
    g_dive: "Cross 8 lines in one dive",
    g_twin: "Pick 2 flowers with one loop",
    g_pike: "Catch a pike",
    g_sunk: "Sink a curling stone in your own hole",
    g_score: "Score 8,000 points",
    g_saved: "Escape the breaking ice after 45 seconds or more",
    g_eights: "Skate 3 figure eights in one run",
    g_deep: "Cross 14 lines in one dive",
    g_combo2: "Reach a combo of 35",
    g_score2: "Score 30,000 points",
    g_plate: "Finish a plate (4 minutes)",
    g_ducks: "Bring all 3 ducklings home at once",
    g_charms: "Collect 3 charms in one run",
    g_wels: "Drive off the old catfish",
    g_glaze: "Skate the second plate for a full minute",
    copyText: "Figure Eight{daily}: {score} {score?point:points} in {time}, best combo {combo}",
    copyDaily: ", daily run {date}"
  },
  de: {
    ...WORDS.de,
    title: "Figure Eight",
    pageTitle: "Figure Eight: Eislaufen auf beiden Seiten",
    tagline: "Der Teich hat zwei Seiten.",
    language: "Sprache",
    restart: "Neu starten",
    save: "Teller speichern",
    turnPlate: "Teller umdrehen",
    next: "Nächste Runde",
    newMatch: "Neues Duell",
    canvas: "Der Teich. Lenke mit der Maus, dem Finger oder den Pfeiltasten links und rechts.",
    front: "Auf dem Eis",
    back: "Unter dem Eis",
    time: "Zeit",
    dailyBest: "Tagesrekord",
    today: "Glücksbringer heute: {charm}",
    howMouse: "Du läufst zur Maus oder lenkst mit ← →.",
    howTouch: "Halte den Finger aufs Eis, dann läufst du dorthin.",
    howDrag: "Zieh irgendwo: In diese Richtung läufst du.",
    howDuel: "Zu zweit: A D und ← →",
    howDuelTouch: "Zu zweit: Jeder zieht in seiner Hälfte",
    help1: "Kreuze deine eigene Linie, und ein Loch geht auf.",
    help2: "Löcher führen unter das Eis. Oben wird das Eis dünn, unten wird die Luft knapp. Wechsle rechtzeitig die Seite!",
    help3: "Unter dem Eis leuchten deine Linien. Dort bringt jede Kreuzung dreimal so viel.",
    help4: "Das Beste: Schließ eine Schleife, lauf andersherum zurück und tauch durch dein eigenes Loch.",
    touchMode: "Steuerung",
    touchFollow: "zum Finger laufen",
    touchDrag: "irgendwo ziehen",
    ice: "Eis",
    air: "Luft",
    combo: "Kombo",
    signHole: "Hier geht’s unters Eis",
    h_steerMouse: "Du gleitest von allein. Lenk mit der Maus oder ← →",
    h_steerTouch: "Du gleitest von allein. Halte den Finger dorthin, wo du hinwillst",
    t_dive: "Unter dem Eis!",
    h_dive: "Du bist ins Loch gerutscht, aber es geht weiter. Kreuze die leuchtenden Linien!",
    h_exit: "Luft knapp? Der goldene Faden führt zum nächsten Loch.",
    h_surface: "Hier oben atmest du, aber das Eis wird dünn. Kreuze deine eigene Linie!",
    h_hole: "Jetzt andersherum zurück, durch dein eigenes Loch: Das wird eine Acht!",
    h_flower: "Zieh eine Schleife um die Blumen, um sie zu pflücken.",
    h_iceLow: "Das Eis wird dünn. Tauch durch ein Loch, dann heilt es!",
    h_airLow: "Die Luft wird knapp. Folge dem goldenen Faden!",
    h_worn: "Hier ist alles zerkratzt. Frisches Eis bringt mehr.",
    n_stone: "Ein Curlingstein!",
    d_stone: "Weich ihm aus oder lass ihn in ein Loch plumpsen.",
    n_pike: "Der Hecht!",
    d_pike: "Er jagt unter dem Eis. Zieh oben eine Schleife um ihn, und er sitzt im Netz.",
    n_carp: "Ein Goldkarpfen!",
    d_carp: "Jag ihn unten, oder zieh von oben eine Schleife um ihn.",
    n_current: "Strömung!",
    d_current: "Unter dem Eis trägt dich das Wasser mit.",
    n_cold: "Kälteeinbruch!",
    d_cold: "Löcher frieren doppelt so schnell zu, dafür hält das Eis länger.",
    n_aurora: "Polarlicht!",
    d_aurora: "Alles zählt doppelt.",
    n_pike2: "Noch ein Hecht!",
    d_pike2: "Jetzt jagen zwei. Bleib nicht lange unten.",
    n_storm: "Steine von überall!",
    d_storm: "Vier sind unterwegs. Unter dem Eis treffen sie dich nicht.",
    n_plate: "Teller fertig!",
    d_plate: "+1000, und ein frischer Teller für dich.",
    n_breaking: "Das Eis bricht!",
    d_breaking: "Schnell in ein Loch!",
    n_choice: "Such dir ein Loch aus!",
    d_choice: "In jedem Kranz steckt ein Glücksbringer. Du bekommst nur einen.",
    n_ducks: "Verirrte Küken!",
    d_ducks: "Sammle sie ein und bring sie zu ihrer Mutter. Alle auf einmal bringt am meisten.",
    n_wels: "Der alte Wels!",
    d_wels: "Er legt sich unter die Löcher. Zieh drei Schleifen um ihn, dann verschwindet er.",
    choiceGone: "Die Kränze sind zugefroren.",
    c_pick: "Eispickel",
    cd_pick: "Unter dem Eis öffnet jede dritte frische Kreuzung ein Loch.",
    c_mirror: "Spiegellöcher",
    cd_mirror: "Jedes Loch bekommt einen Zwilling gegenüber, dafür wird das Eis schneller dünn.",
    c_seams: "Goldnähte",
    cd_seams: "Lauf über zugefrorene Löcher: Jedes bringt einmal Punkte.",
    c_lamp: "Laternenlicht",
    cd_lamp: "Laternen geben dir viel Luft, dafür atmest du oben langsamer.",
    c_hunter: "Hechtjäger",
    cd_hunter: "Jetzt flieht der Hecht vor dir. Berühr ihn, und du hast ihn.",
    c_whirl: "Wirbel",
    cd_whirl: "Eine Acht fegt alles in der Nähe zusammen.",
    f_eight: "Eine Acht!",
    f_lastBreath: "Letzter Atemzug!",
    f_door: "Neuer Ausgang",
    f_saved: "Gerettet!",
    f_pike: "Gefangen!",
    f_carp: "Goldkarpfen!",
    f_sunk: "Versenkt!",
    f_plate: "Teller fertig!",
    f_struck: "Autsch!",
    f_bite: "Gebissen!",
    f_trap: "Falle!",
    f_trapped: "Reingefallen!",
    f_lid: "Zugefroren!",
    f_ducks: "Wieder daheim!",
    f_duck: "Piep!",
    f_wels: "Der Wels ist weg!",
    f_welsHit: "Weiter so!",
    f_seam: "Gold!",
    f_whirl: "Wirbel!",
    over_air: "Keine Luft mehr",
    over_ice: "Eingebrochen",
    why_airNear: "Dir ging die Luft aus, {n} Meter vor dem nächsten Loch.",
    why_airNone: "Dir ging die Luft aus, und alle Löcher waren zugefroren.",
    why_ice: "Nach {n} {n?Sekunde:Sekunden} oben ist das Eis gebrochen.",
    near_best: "Zum Rekord {n?fehlte:fehlten} nur {n} {n?Punkt:Punkte}.",
    near_plate: "Noch {n} {n?Sekunde:Sekunden}, und der Teller wäre fertig gewesen.",
    near_goal: "Nächstes Ziel: {goal}",
    wins: "{who} gewinnt die Runde",
    winsMatch: "{who} gewinnt das Duell!",
    duelAir: "{who} ging die Luft aus.",
    duelIce: "Unter {who} ist das Eis gebrochen.",
    firstTo: "Wer zuerst 3 Runden gewinnt, hat das Duell",
    d_h1: "Kreuze die Linie des anderen: Vor ihm geht eine Falle auf.",
    d_h2: "Zieh eine Schleife um ein Loch, und es friert zu.",
    d_h3: "Ist der andere unten, friert beim Kreuzen seiner Linie sein nächstes Loch zu.",
    goalDone: "Ziel erreicht:",
    more_n: "und {n} weitere",
    unlocked: "Neue Kufen",
    blades: "Kufen",
    locked: "Ab {n} Zielen",
    chosen: "Hast du an",
    yourPlates: "Deine besten Teller",
    noPlates: "Hier hängen bald deine besten Runden.",
    b_classic: "Holzkufen",
    bd_classic: "Können alles gut.",
    b_long: "Langlaufkufen",
    bd_long: "Viel schneller, weitere Bögen, Kombos halten länger.",
    b_dancer: "Tanzkufen",
    bd_dancer: "Ganz enge Bögen. Blumen zählen doppelt.",
    b_diver: "Taucherkufen",
    bd_diver: "Viel mehr Luft, aber das Eis wird schneller dünn.",
    b_ember: "Glutkufen",
    bd_ember: "Größere Löcher, die länger offen bleiben, aber mehr Eis kosten.",
    g_door: "Tauch in einer Runde zweimal durch ein anderes Loch auf",
    g_flower: "Pflücke 3 Blumen in einer Runde",
    g_eight: "Lauf eine Acht und tauch durch ihre Mitte",
    g_combo: "Schaffe eine 15er-Kombo",
    g_breath: "Tauch mit weniger als 15 % Luft auf",
    g_carry: "Nimm eine 12er-Kombo mit durch ein Loch",
    g_dive: "Kreuze 8 Linien in einem Tauchgang",
    g_twin: "Pflücke 2 Blumen mit einer Schleife",
    g_pike: "Fang einen Hecht",
    g_sunk: "Versenke einen Curlingstein in deinem eigenen Loch",
    g_score: "Hol 8.000 Punkte",
    g_saved: "Rette dich nach mindestens 45 Sekunden aus brechendem Eis",
    g_eights: "Schaffe 3 Achten in einer Runde",
    g_deep: "Kreuze 14 Linien in einem Tauchgang",
    g_combo2: "Schaffe eine 35er-Kombo",
    g_score2: "Hol 30.000 Punkte",
    g_plate: "Mach einen Teller fertig (4 Minuten)",
    g_ducks: "Bring alle 3 Küken auf einmal nach Hause",
    g_charms: "Sammle 3 Glücksbringer in einer Runde",
    g_wels: "Vertreib den alten Wels",
    g_glaze: "Halte auf dem zweiten Teller eine ganze Minute durch",
    copyText: "Figure Eight{daily}: {score} {score?Punkt:Punkte} in {time}, beste Kombo {combo}",
    copyDaily: ", Tagesrunde vom {date}"
  }
};
var fill = (s, v = {}) => s.replace(/\{(\w+)\?([^:}]*):([^}]*)\}/g, (m, k, one, many) => String(v[k]) === "1" ? one : many).replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m);

// goals.js
var GOALS = [
  ["door", (s) => s.otherDoor >= 2],
  ["flower", (s) => s.flowers >= 3],
  ["eight", (s) => s.eights >= 1],
  ["combo", (s) => s.maxCombo >= 15],
  ["dive", (s) => s.diveCross >= 8],
  ["breath", (s) => s.lowAir < 0.15],
  ["twin", (s) => s.flowerMax >= 2],
  ["carry", (s) => s.carried >= 12],
  ["saved", (s) => s.saved >= 1 && s.time > 45],
  ["score", (s, p) => p.score >= 8e3],
  ["pike", (s) => s.pikes >= 1],
  ["sunk", (s) => s.sunk >= 1],
  ["eights", (s) => s.eights >= 3],
  ["deep", (s) => s.diveCross >= 14],
  ["plate", (s) => s.time >= 240],
  ["combo2", (s) => s.maxCombo >= 35],
  ["score2", (s, p) => p.score >= 3e4],
  ["ducks", (s) => s.ducks >= 3],
  ["charms", (s) => s.charms >= 3],
  ["wels", (s) => s.wels >= 1],
  ["glaze", (s) => s.time >= 300]
];
var UNLOCK = { classic: 0, long: 2, dancer: 5, diver: 8, ember: 11 };
var newlyReached = (p, done) => GOALS.filter(([id, ok]) => !done.includes(id) && ok(p.stats, p)).map(([id]) => id);
var nextGoals = (done, n = 3) => GOALS.map(([id]) => id).filter((id) => !done.includes(id)).slice(0, n);

// storage.js
var KEY = "figure-eight-1";
var fresh = () => ({ lang: "", mute: false, touch: "follow", best: 0, goals: [], blade: "classic", daily: { date: "", best: 0 }, plates: [], runs: 0 });
function load() {
  const d = fresh();
  try {
    const o = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const k of Object.keys(d)) if (typeof o[k] === typeof d[k] && Array.isArray(o[k]) === Array.isArray(d[k]) && o[k] !== null) d[k] = o[k];
  } catch {
  }
  return d;
}
function save(d) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
  }
}
function packDrawing(strokes) {
  return strokes.filter((s) => s.pts.length > 3).map((s) => {
    const step2 = 4, q = [];
    for (let i = 0; i < s.pts.length; i += step2) q.push(Math.round(s.pts[i].x), Math.round(s.pts[i].y));
    return [s.owner, s.side, q];
  });
}
var unpackDrawing = (d) => d.map(([owner, side, q]) => ({ owner, side, pts: Array.from({ length: q.length / 2 }, (_, i) => ({ x: q[i * 2], y: q[i * 2 + 1], w: 0.4 })) }));

// audio.js
var audio;
var noise;
var output;
var muted = false;
var underwater = false;
var nextCut = 0;
function wake() {
  if (muted || !window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    output = audio.createGain();
    output.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  if (audio.state === "suspended") audio.resume().catch(() => {
  });
}
function sleep() {
  if (audio?.state === "running") audio.suspend().catch(() => {
  });
}
function setMuted2(value) {
  muted = value;
  if (output) output.gain.value = muted ? 0 : 1;
  if (!muted && audio) wake();
}
function world(below) {
  underwater = below;
}
function burst(duration, cutoff, level) {
  if (!audio || muted || audio.state !== "running") return;
  const now = audio.currentTime;
  const source = audio.createBufferSource();
  source.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = underwater ? cutoff * 0.32 : cutoff;
  const gain2 = audio.createGain();
  gain2.gain.setValueAtTime(0, now);
  gain2.gain.linearRampToValueAtTime(level, now + 6e-3);
  gain2.gain.exponentialRampToValueAtTime(1e-4, now + duration);
  source.connect(filter).connect(gain2).connect(output);
  source.start(now, Math.random() * (0.5 - duration), duration);
}
function skate(turn2, speed, side, active) {
  if (!active || !audio || side || !speed || turn2 < 0.15 || audio.currentTime < nextCut) return;
  nextCut = audio.currentTime + 0.095;
  burst(0.15, 2600, Math.min(0.025, turn2 * 0.012));
}
var tap = () => burst(0.07, 4100, 0.08);
var crack = () => burst(0.16, 1900, 0.24);
var spray = () => burst(0.38, 1e3, 0.22);
var bump2 = () => burst(0.23, 480, 0.22);
var sfx = {
  cross: tap,
  below: tap,
  flower: tap,
  lantern: tap,
  worn: tap,
  ui: tap,
  news: tap,
  crack,
  big: crack,
  sealed: crack,
  hole: crack,
  eight: crack,
  dive: spray,
  surface: spray,
  plop: spray,
  push: spray,
  struck: bump2,
  warn: bump2,
  over: bump2
};

// main.js
var $ = (id) => document.getElementById(id);
var body = document.body;
var store = load();
var lang = getLang(store.lang);
var muted2 = getMuted(store.mute);
var t = (k, v) => fill(STRINGS[lang][k] ?? k, v);
var canvas = $("pond");
var V = createView(canvas);
var rm = matchMedia("(prefers-reduced-motion: reduce)");
V.reduce = rm.matches;
rm.addEventListener("change", () => {
  V.reduce = rm.matches;
});
var screen = "menu";
var g = null;
var mode = "solo";
var wins = [0, 0];
var round = 0;
var acc = 0;
var last = 0;
var freeze = 0;
var shown = 0;
var seen = {};
var reached = [];
var startBest = 0;
var endAt = 0;
var wornCount = 0;
var demo = true;
var goalTick = 0;
var cameDaily = "";
var slow = 0;
var input = { keys: {}, kind: "none", mouse: null, touches: /* @__PURE__ */ new Map(), ref: null };
var today = () => {
  const d = /* @__PURE__ */ new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
var clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
var num = (n) => Math.round(n).toLocaleString(lang);
function layout() {
  const px = (n) => {
    const d = document.createElement("i");
    d.style.cssText = `position:fixed;height:var(${n})`;
    body.append(d);
    const h = d.offsetHeight;
    d.remove();
    return h;
  };
  const safe = { t: px("--st"), b: px("--sb"), x: Math.max(px("--sl"), px("--sr")) }, duel = mode === "duel" && !demo;
  V.resize(innerWidth, innerHeight, devicePixelRatio || 1, safe, mode === "duel" ? 2 : 1);
  const L = V.L, box = (left, top, width, height) => Object.assign($("note").style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  body.classList.toggle("land", L.land);
  body.classList.toggle("short", L.short);
  body.classList.toggle("tight", V.W < 480);
  body.classList.toggle("pill", duel);
  const under = V.H - safe.b - L.pondBottom;
  if (L.short && !duel) box(L.right - 6, 104, V.W - L.right - safe.x + 2, V.H - 112);
  else if (L.short) box(V.W / 2 - 275, V.H - safe.b - 48, 550, 44);
  else if (duel && !L.land) box(10, L.pondBottom + Math.min(0, under - 78 - 56), V.W - 20, Math.max(56, under - 80));
  else box(10, L.pondBottom, V.W - 20, under - 4);
}
function draw(dt = 0) {
  const ptr = !demo && input.kind === "mouse" && mode !== "duel" && input.mouse ? V.toWorld(input.mouse.x, input.mouse.y) : null;
  V.frame(g, dt, { t, demo, shown: num(shown), best: startBest ? num(startBest) : "", time: clockText(g.t), wins, pointer: ptr, signs: !demo && mode !== "duel" && store.runs < 3 && !g.sk[0].stats.dives && g.t < 4 ? t("signHole") : "" });
}
function applyLang() {
  document.documentElement.lang = lang;
  document.title = t("pageTitle");
  document.querySelectorAll("[data-t]").forEach((e) => {
    e.textContent = t(e.dataset.t);
  });
  document.querySelectorAll("[data-aria]").forEach((e) => e.setAttribute("aria-label", t(e.dataset.aria)));
  canvas.setAttribute("aria-label", t("canvas"));
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === lang));
  const touch = matchMedia("(pointer: coarse)").matches;
  body.classList.toggle("touch", touch);
  $("how").textContent = `${t(touch ? store.touch === "drag" ? "howDrag" : "howTouch" : "howMouse")} ${t(touch ? "howDuelTouch" : "howDuel")}.`;
  document.querySelectorAll(".touchmode").forEach((b) => {
    b.textContent = `${t("touchMode")}: ${t(store.touch === "drag" ? "touchDrag" : "touchFollow")}`;
  });
  $("btnShelf").textContent = `${t("goals")} ${store.goals.length}/${GOALS.length}`;
  $("btnBlades").style.display = store.goals.length >= UNLOCK.long ? "" : "none";
  $("btnBlades").textContent = `${t("blades")}: ${t("b_" + myBlade())}`;
  $("today").textContent = t("today", { charm: t("c_" + dailyCharm(today())) });
  steps();
  muteUi();
}
var myBlade = () => store.goals.length >= (UNLOCK[store.blade] ?? 99) ? store.blade : "classic";
var dailyCharm = (date) => CHARMS[hashSeed("charm-" + date) % CHARMS.length];
function muteUi() {
  document.querySelectorAll(".mute").forEach((b) => {
    b.innerHTML = muted2 ? ICONS.soundOff : ICONS.soundOn;
    b.setAttribute("aria-label", t(muted2 ? "soundOff" : "soundOn"));
    b.setAttribute("aria-pressed", muted2);
  });
  setMuted2(muted2);
}
function steps() {
  const pics = [
    (c) => {
      trail(c, "#1f4f8f");
      hole(c, 38, 40);
    },
    (c) => {
      c.fillStyle = "#1d428a";
      c.fillRect(0, 38, 76, 38);
      c.fillStyle = INK2.line;
      c.fillRect(0, 36.5, 76, 3);
      guy(c, 20, 36, false);
      guy(c, 54, 40, true);
    },
    (c) => {
      c.fillStyle = "#1d428a";
      c.fillRect(0, 0, 76, 76);
      trail(c, INK2.glow);
      guy(c, 38, 26, true);
    },
    (c) => {
      trail(c, "#1f4f8f");
      hole(c, 38, 38);
      c.strokeStyle = INK2.p1;
      c.lineWidth = 4;
      c.lineCap = "round";
      c.beginPath();
      c.arc(38, 55, 17, 2.4, 4.5);
      c.stroke();
      c.beginPath();
      c.moveTo(26, 34);
      c.lineTo(35, 38.5);
      c.lineTo(27, 45);
      c.stroke();
    }
  ];
  const trail = (c, col) => {
    c.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = i / 60 * Math.PI * 2;
      c.lineTo(38 + Math.sin(2 * a) * 21, 38 - Math.cos(a - Math.PI / 2) * 30);
    }
    c.strokeStyle = col;
    c.lineWidth = 4;
    c.stroke();
  };
  const hole = (c, x, y) => {
    c.beginPath();
    c.ellipse(x, y, 11, 10, 0, 0, 7);
    c.fillStyle = INK2.night;
    c.fill();
    c.strokeStyle = INK2.line;
    c.lineWidth = 2.5;
    c.stroke();
  };
  const guy = (c, x, y, flip) => {
    c.save();
    c.translate(x, y);
    if (flip) c.rotate(Math.PI);
    c.scale(0.4, 0.4);
    drawFigure(c, { coat: INK2.p1, hat: INK2.gold, scarf: INK2.green, face: flip ? "breath" : "calm", lx: 0.4, ly: 0, stride: 3, lean: 0.2, air: 1, time: 0, mark: 0, flip });
    c.restore();
  };
  $("steps").innerHTML = "";
  pics.forEach((pic, i) => {
    const li = document.createElement("li"), k = document.createElement("canvas"), c = k.getContext("2d");
    k.width = k.height = 152;
    c.scale(2, 2);
    c.beginPath();
    c.roundRect(1.5, 1.5, 73, 73, 12);
    c.save();
    c.clip();
    c.fillStyle = "#e8f0f6";
    c.fill();
    pic(c);
    c.restore();
    c.beginPath();
    c.roundRect(1.5, 1.5, 73, 73, 12);
    c.strokeStyle = INK2.line;
    c.lineWidth = 3;
    c.stroke();
    li.append(k, Object.assign(document.createElement("span"), { textContent: t("help" + (i + 1)) }));
    $("steps").append(li);
  });
}
function show(name, focus) {
  screen = name;
  body.dataset.screen = name;
  if (name !== "play") {
    body.classList.remove("dragging");
    skate(0, 0, 0, false);
    hideNote();
  }
  if (focus) $(focus).focus({ preventScroll: true });
  else canvas.focus({ preventScroll: true });
}
var listGoals = (ids, fresh2 = []) => ids.map((id) => `<li class="${store.goals.includes(id) ? "done" : ""}${fresh2.includes(id) ? " new" : ""}">${t("g_" + id)}</li>`).join("");
var ui = 0;
var noteTill = 0;
var notePrio = 0;
var queue = [];
function note(title, text, secs, prio = 0, alarm = false, weight = prio) {
  const now = ui;
  if (now < noteTill && weight <= notePrio) {
    if (prio > 0) queue.push([title, text, secs, prio, alarm, now]);
    return false;
  }
  const n = $("note"), h = n.firstElementChild;
  h.firstElementChild.textContent = title;
  h.lastElementChild.textContent = text;
  n.classList.add("show");
  n.classList.toggle("alarm", alarm);
  noteTill = now + secs;
  notePrio = weight;
  return true;
}
function hideNote() {
  noteTill = 0;
  queue = [];
  $("note").classList.remove("show");
}
function tickNote() {
  const now = ui;
  if (noteTill && now > noteTill) {
    noteTill = 0;
    const q = queue.shift();
    if (q && now - q[5] < 5) note(...q.slice(0, 5));
    else $("note").classList.remove("show");
  }
}
function hint(key, secs = 4, prio = 0) {
  if (seen[key] || demo || mode === "duel" || store.runs > 3) return;
  if (note(key === "h_dive" ? t("t_dive") : "", t(key), secs, 0, false, prio)) seen[key] = true;
}
function start(kind, keepWins = false) {
  mode = kind;
  demo = false;
  wake();
  if (kind === "duel") {
    if (!keepWins) {
      wins = [0, 0];
      round = 0;
    } else round++;
  }
  cameDaily = kind === "daily" ? today() : "";
  const seed = kind === "daily" ? hashSeed("fe-" + cameDaily) : Math.random() * 2 ** 32 >>> 0;
  g = createGame({ seed, players: kind === "duel" ? 2 : 1, blade: kind === "solo" ? myBlade() : "classic", round, charm: kind === "daily" ? dailyCharm(cameDaily) : "" });
  if (kind === "daily" && store.daily.date !== cameDaily) store.daily = { date: cameDaily, best: 0 };
  startBest = kind === "daily" ? store.daily.best : store.best;
  reached = [];
  seen = {};
  shown = 0;
  slow = kind !== "duel" && store.runs < 3 ? 2.6 : 0;
  acc = 0;
  freeze = 0;
  endAt = 0;
  wornCount = 0;
  input.kind = "none";
  input.ref = null;
  input.touches.clear();
  input.keys = {};
  show("play");
  hideNote();
  layout();
  V.begin(g);
  world(false);
  body.classList.remove("under");
  if (kind === "duel") {
    note("", round === 0 ? t("d_h1") : t(round % 2 ? "d_h2" : "d_h3"), 4.5, 1);
    if (round === 0) {
      queue.push(["", t("d_h2"), 4, 1, false, ui + 4.5]);
      queue.push(["", t("d_h3"), 4, 1, false, ui + 8.5]);
    }
  } else if (kind === "daily") note(`${t("c_" + g.charms[0])}:`, t("cd_" + g.charms[0]), 4, 1);
  else hint(body.classList.contains("touch") ? "h_steerTouch" : "h_steerMouse", 2.4);
}
function startDemo() {
  demo = true;
  mode = "solo";
  g = createGame({ seed: Math.random() * 1e9 | 0 });
  layout();
  V.begin(g);
  body.classList.remove("under");
}
function toMenu() {
  startDemo();
  applyLang();
  show("menu", "btnPlay");
}
function pause() {
  if (screen !== "play" || g.over) return;
  $("pause").classList.toggle("duel", mode === "duel");
  $("pauseCharms").innerHTML = "";
  for (const id of g.charms) {
    const li = document.createElement("li"), k = document.createElement("canvas"), c = k.getContext("2d");
    k.width = k.height = 76;
    c.translate(38, 38);
    c.scale(1.8, 1.8);
    charmIcon(c, id);
    li.append(k, Object.assign(document.createElement("span"), { innerHTML: `<b>${t("c_" + id)}:</b> ${t("cd_" + id)}` }));
    $("pauseCharms").append(li);
  }
  $("pauseGoals").innerHTML = mode === "duel" ? "" : listGoals(nextGoals(store.goals));
  show("pause", "btnResume");
  sleep();
}
function resume() {
  wake();
  show("play");
  freeze = 0.35;
  last = performance.now();
}
function finish() {
  const p = g.sk[0], o = g.over, duel = mode === "duel", glaze = V.glaze;
  let why, best = "", near = "", main = t("again");
  $("endGoals").innerHTML = "";
  if (duel) {
    const w = 1 - o.loser, who = t(w ? "player2" : "player1"), l = t(w ? "player1" : "player2"), match = wins[w] >= 3;
    why = `${t(o.cause === "air" ? "duelAir" : "duelIce", { who: l })} ${t(match ? "winsMatch" : "wins", { who })}${match ? "" : "."}`;
    main = t(match ? "newMatch" : "next");
    $("endScore").innerHTML = `<span class="pair">${ICONS.player1}${wins[0]} : ${wins[1]}${ICONS.player2}</span>`;
    near = match ? "" : t("firstTo");
  } else {
    store.runs++;
    const isBest = p.score > startBest && p.score > 0;
    if (mode === "daily") store.daily.best = Math.max(store.daily.best, p.score);
    else store.best = Math.max(store.best, p.score);
    why = o.cause === "ice" ? t("why_ice", { n: Math.max(1, o.above) }) : o.dist >= 0 ? t("why_airNear", { n: Math.max(1, o.dist) }) : t("why_airNone");
    const goal = nextGoals(store.goals, 1)[0], gap = startBest - p.score;
    if (!isBest && gap > 0 && gap < startBest * 0.25) near = t("near_best", { n: num(gap) });
    else if (g.t < PLATE_TIME && g.t > PLATE_TIME - 45) near = t("near_plate", { n: Math.ceil(PLATE_TIME - g.t) });
    else if (goal) near = t("near_goal", { goal: t("g_" + goal) });
    $("endScore").textContent = num(p.score);
    best = isBest ? `<span class="gs-new">${t(mode === "daily" ? "dailyBest" : "newBest")}</span>` : `${t(mode === "daily" ? "dailyBest" : "best")}: ${num(startBest)}`;
    const blade = Object.entries(UNLOCK).filter(([, n]) => n > store.goals.length - reached.length && n <= store.goals.length).map(([b2]) => b2);
    const lines = [...blade.map((b2) => `${t("unlocked")}: ${t("b_" + b2)}`), ...reached.map((id) => t("g_" + id))], room = V.H < 720 ? 2 : 4;
    if (lines.length > room) lines.splice(room - 1, 99, t("more_n", { n: lines.length - room + 1 }));
    $("endGoals").innerHTML = lines.map((s) => `<li class="done new">${s}</li>`).join("");
    if (lines.length && V.L.short) near = "";
    store.plates.push({ s: p.score, d: today(), l: packDrawing(g.strokes) });
    store.plates.sort((a2, b2) => b2.s - a2.s);
    store.plates.length = Math.min(4, store.plates.length);
    save(store);
  }
  $("endWhy").textContent = why;
  $("endBest").innerHTML = best;
  $("endNear").textContent = near;
  $("btnAgain").textContent = main;
  $("btnCopy").style.display = duel ? "none" : "";
  $("btnCopy").textContent = t("copy");
  const [a, b] = $("plate").querySelectorAll("canvas");
  drawKeepsake(a, g.strokes, 0, g.seams, { glaze, duel });
  drawKeepsake(b, g.strokes, 1, g.seams, { glaze, duel });
  turn(false);
  clearTimeout(turnTimer);
  if (!V.reduce) turnTimer = setTimeout(() => screen === "end" && turn(true), 2200);
  show("end", "btnAgain");
  $("end").firstElementChild.scrollTop = 0;
}
var turnTimer = 0;
var turn = (back) => {
  $("plate").classList.toggle("turned", back);
  $("plateSide").innerHTML = `${t(back ? "back" : "front")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-3-6.200M17.500 2v4.500H13"/></svg>`;
};
var FLOAT = { eight: 30, lastBreath: 28, saved: 28, pike: 28, carp: 28, plate: 34, sunk: 26, door: 20, ducks: 32, wels: 34, welsHit: 26, seam: 20 };
function react(e) {
  const p = e.p >= 0 ? g.sk[e.p] : null, side = p ? p.side : 0, quiet = demo;
  const S = quiet ? new Proxy({}, { get: () => () => {
  } }) : sfx;
  switch (e.type) {
    case "gain": {
      if (e.x === void 0) {
        e.x = p.x;
        e.y = p.y;
      }
      const big = FLOAT[e.kind];
      if (mode === "duel" && !demo) {
      } else if (big) V.float(e.x, e.y - 18, `${t("f_" + e.kind)} +${num(e.n)}`, big, side);
      else if (e.kind === "worn") V.float(e.x, e.y, `+${e.n}`, 14, side);
      else V.float(e.x, e.y, `+${num(e.n)}`, 15 + Math.min(9, e.combo * 0.7), side);
      if (e.kind === "above" || e.kind === "rival") S.cross(e.combo);
      else if (e.kind === "below") {
        S.below(e.combo);
        V.burst(e.x, e.y, 9, 1, "gold");
      } else if (e.kind === "worn") {
        S.worn();
        if (++wornCount === 4) hint("h_worn", 4);
      } else if (e.kind === "flower") {
        S.flower(e.combo % 4);
        V.burst(e.x, e.y, 12, 0, "gold");
        V.mood(e.p, "happy", 0.7);
      } else if (e.kind === "lantern") {
        S.lantern();
        V.burst(e.x, e.y, 9, 1, "light");
      } else if (e.kind === "seam") {
        S.flower(e.combo % 4);
        V.burst(e.x, e.y, 8, 0, "gold");
      } else if (e.kind === "eight") {
        S.eight();
        V.cheer(1.6);
        V.mood(e.p, "happy", 1.6);
        if (!quiet) {
          freeze = 0.15;
          V.shake = 11;
        }
        V.burst(e.x, e.y, 24, 1, "gold", 230);
      } else if (big && e.kind !== "door") {
        S.big();
        V.cheer();
        V.mood(e.p, "happy", 1.2);
        if (!quiet) freeze = 0.09;
        V.burst(e.x, e.y, 20, side, "gold", 200);
      }
      break;
    }
    case "loop":
      V.loop(e.pts, e.from, 0);
      break;
    case "hole":
      S.hole();
      V.burst(e.x, e.y, 8, 0, "ice");
      if (p?.stats.dives) hint("h_hole", 4.5, 0.3);
      break;
    case "dive":
    case "surface": {
      const down = e.type === "dive";
      S[e.type]();
      if (!e.eight) V.mood(e.p, "wow", 0.7);
      V.burst(e.x, e.y, 22, down ? 1 : 0, down ? "bubble" : "ice", 220);
      if (!quiet) {
        freeze = Math.max(freeze, 0.07);
        V.shake = 9;
        world(g.sk.every((q) => q.side));
      }
      const all2 = g.sk.every((q) => q.side === 1);
      V.wipeTo(all2 ? 1 : 0, e.x, e.y);
      if (mode !== "duel") {
        if (down) {
          if (!demo && p.stats.dives === 1 && store.runs < 3) {
            slow = 2.4;
            hideNote();
          }
          hint("h_dive", 4.4, 0.6);
        } else hint("h_surface", 4.2, 0.6);
      }
      break;
    }
    case "news": {
      if (demo) break;
      S.news();
      if (e.what === "choice") {
        slow = 2.8;
        const [a, b] = e.pair.map((c) => ({ c, q: V.toScreen(...at(c)) })).sort((u, v) => V.rot ? u.q.y - v.q.y : u.q.x - v.q.x);
        picks = [a, b].map((o) => o.c);
        note(t("n_choice"), t("d_choice"), 3, 2.5);
        queue.unshift([`${t("c_" + picks[0])}:`, t("cd_" + picks[0]), 4, 2.5, false, ui + 3], [`${t("c_" + picks[1])}:`, t("cd_" + picks[1]), 4, 2.5, false, ui + 7]);
      } else note(t("n_" + e.what), t("d_" + e.what), 4.4, 2);
      if (e.what === "plate") {
        V.burst(0, 0, 60, side, "gold", 420);
        S.big();
        V.cheer(3);
        V.setGlaze(1);
        freeze = 0.25;
      }
      break;
    }
    case "charm":
      if (demo) break;
      S.big();
      V.cheer(1.4);
      V.mood(e.p, "happy", 1.4);
      freeze = 0.14;
      queue = queue.filter((q) => q[3] !== 2.5);
      noteTill = 0;
      V.burst(e.x, e.y, 26, 1 - side, "gold", 230);
      V.burst(e.x, e.y, 26, side, "gold", 230);
      note(`${t("c_" + e.charm)}:`, t("cd_" + e.charm), 4.2, 2.6);
      break;
    case "duck":
      S.lantern();
      V.float(e.x, e.y, t("f_duck"), 22, 0);
      V.mood(e.p, "happy", 0.8);
      break;
    case "whirl":
      V.float(e.x, e.y - 50, t("f_whirl"), 30, 1);
      V.burst(e.x, e.y, 40, 1, "light", 420);
      V.shake = 14;
      break;
    case "breaking":
      if (demo) break;
      S.crack();
      V.shake = 16;
      if (mode === "duel") V.float(p.x, p.y, t("n_breaking"), 24, 0, true);
      else {
        noteTill = 0;
        note(t("n_breaking"), t("d_breaking"), 3.2, 3, true);
      }
      ;
      break;
    case "stoneWarn":
      S.warn();
      break;
    case "struck":
      S.struck();
      V.shake = 14;
      if (!quiet) freeze = 0.08;
      V.mood(e.p, "dizzy", 1.3);
      V.float(p.x, p.y, t("f_struck"), 22, 0, true);
      break;
    case "bite":
      S.struck();
      V.shake = 14;
      if (!quiet) freeze = 0.08;
      V.mood(e.p, "dizzy", 1.3);
      V.float(p.x, p.y, t("f_bite"), 24, 1, true);
      break;
    case "hunted":
      S.warn();
      break;
    case "trap":
      S.crack();
      V.float(e.x, e.y, t("f_trap"), 22, 0);
      break;
    case "trapped":
      S.struck();
      V.shake = 12;
      V.float(p.x, p.y, `${t("f_trapped")} −25${lang === "de" ? " " : ""}% ${t("air")}`, 24, 0, true);
      break;
    case "lid":
      S.sealed();
      V.float(e.x, e.y, t("f_lid"), 22, 0);
      break;
    case "plop":
      S.plop();
      V.burst(e.x, e.y, 16, 0, "ice", 180);
      break;
    case "push":
      S.push();
      V.burst(p.x, p.y, 5, side, side ? "bubble" : "ice", 110);
      break;
    case "bump":
      S.struck();
      V.shake = 6;
      break;
    case "sealed":
      S.sealed();
      break;
    case "over":
      if (demo) break;
      S.over();
      S.crack();
      V.shake = 18;
      endAt = performance.now() + 1150;
      hideNote();
      if (mode === "duel") wins[1 - g.over.loser]++;
      V.float(p.x, p.y, t(e.cause === "air" ? "over_air" : "over_ice"), 28, side, true);
      break;
  }
}
var picks = [];
var at = (c) => {
  const h = g.holes.find((o) => o.charm === c);
  return h ? [h.x, h.y] : [0, 0];
};
function coach() {
  if (mode === "duel") return;
  const p = g.sk[0];
  const glaze = Math.floor(g.t / PLATE_TIME);
  if (glaze !== V.glaze) {
    V.setGlaze(glaze);
    V.cheer(2);
  }
  if (p.side && p.stats.dives === 1 && p.sideT > 3.5) hint("h_exit", 3, 0.7);
  if (!p.side && p.stats.dives && p.stats.cross > 1 && p.sideT > 5 && !p.stats.flowers) hint("h_flower", 4.5);
  if (!p.side && p.ice < 0.32 && !p.breaking) hint("h_iceLow", 3.2, 0.8);
  if (p.side && p.air < 0.34) hint("h_airLow", 2.6, 0.8);
  if ((goalTick += DT) > 0.3) {
    goalTick = 0;
    for (const id of newlyReached(p, store.goals)) {
      store.goals.push(id);
      reached.push(id);
      save(store);
      sfx.big();
      note(t("goalDone"), t("g_" + id), 2.8, 1);
    }
  }
}
function steering(p) {
  const k = input.keys;
  if (!demo && window.fe?.auto) return window.fe.auto(g, p);
  if (demo) return Math.sin(g.t * 1.45) > 0 ? 0.9 : -0.9;
  if (mode === "duel") {
    const s2 = p.i ? (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0) : (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    if (s2) return s2;
    for (const q of input.touches.values()) if (q.who === p.i && q.dir !== null) return steerDir(p, V.dirToWorld(q.dir));
    return 0;
  }
  const s = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
  if (s) return s;
  if (input.kind === "touch") {
    const q = [...input.touches.values()].pop();
    if (!q) return 0;
    if (store.touch === "drag") return q.dir === null ? 0 : steerDir(p, V.dirToWorld(q.dir));
    const w = V.toWorld(q.x, q.y);
    return steerTo(p, w.x, w.y);
  }
  if (input.kind === "mouse" && input.mouse) {
    const w = V.toWorld(input.mouse.x, input.mouse.y);
    return steerTo(p, w.x, w.y);
  }
  return 0;
}
addEventListener("pointerdown", (e) => {
  if (screen !== "play" || e.target.closest("button")) return;
  wake();
  if (e.pointerType === "mouse" && mode !== "duel") {
    input.kind = "mouse";
    input.mouse = { x: e.clientX, y: e.clientY };
    return;
  }
  input.kind = "touch";
  const who = mode === "duel" ? V.L.land ? +(e.clientX > V.W / 2) : +(e.clientY < V.H / 2) : 0;
  input.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, ax: e.clientX, ay: e.clientY, dir: null, who });
  e.preventDefault();
}, { passive: false });
addEventListener("pointermove", (e) => {
  const q = input.touches.get(e.pointerId);
  if (q) {
    q.x = e.clientX;
    q.y = e.clientY;
    const dx = q.x - q.ax, dy = q.y - q.ay, l = Math.hypot(dx, dy);
    if (l > 9) q.dir = Math.atan2(dy, dx);
    if (l > 46) {
      q.ax = q.x - dx / l * 46;
      q.ay = q.y - dy / l * 46;
    }
    return;
  }
  if (e.pointerType !== "mouse" || screen !== "play" || mode === "duel") return;
  input.ref ??= { x: e.clientX, y: e.clientY };
  if (input.kind === "mouse" || Math.hypot(e.clientX - input.ref.x, e.clientY - input.ref.y) > 12) {
    input.kind = "mouse";
    body.classList.add("dragging");
    input.mouse = { x: e.clientX, y: e.clientY };
  }
});
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => input.touches.delete(e.pointerId));
for (const n of ["touchmove", "gesturestart", "contextmenu", "dblclick"]) document.addEventListener(n, (e) => {
  if (screen === "play" || n !== "touchmove") e.preventDefault();
}, { passive: false });
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Escape" || e.code === "KeyP") {
    if (screen === "play") pause();
    else if (screen === "pause") resume();
    else if (screen === "shelf" || screen === "help") closeShelf();
    else if (screen === "end") toMenu();
    return;
  }
  if (e.code === "KeyR" && ["play", "pause", "end"].includes(screen) && mode !== "duel") {
    start(mode);
    return;
  }
  if (e.code === "KeyM") {
    toggleMute();
    return;
  }
  if (screen !== "play") return;
  if (/^(Arrow|Key[AD]$|Space)/.test(e.code)) {
    e.preventDefault();
    input.keys[e.code] = true;
    if (e.code !== "Space") {
      if (input.kind === "mouse") {
        input.kind = "keys";
        input.ref = null;
      }
    }
  }
});
addEventListener("keyup", (e) => {
  input.keys[e.code] = false;
});
addEventListener("blur", () => {
  input.keys = {};
  if (screen === "play") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pause();
    sleep();
  }
});
var rz = 0;
addEventListener("resize", () => {
  cancelAnimationFrame(rz);
  rz = requestAnimationFrame(relayout);
});
function relayout() {
  layout();
  if (screen !== "play" && screen !== "menu") draw();
}
var on = (id, f) => $(id).addEventListener("click", () => {
  wake();
  sfx.ui();
  f();
});
on("btnPlay", () => start("solo"));
on("btnDaily", () => start("daily"));
on("btnDuel", () => start("duel"));
on("btnPause", pause);
on("btnResume", resume);
on("btnRestart", () => start(mode));
on("btnQuit", toMenu);
on("btnEndMenu", toMenu);
on("btnAgain", () => start(mode, mode === "duel" && Math.max(...wins) < 3));
function toggleMute() {
  muted2 = store.mute = !muted2;
  setMuted(muted2);
  save(store);
  muteUi();
}
var all = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.addEventListener("click", () => {
  wake();
  f(b);
  sfx.ui();
}));
all(".mute", toggleMute);
all("[data-lang]", (b) => {
  lang = store.lang = b.dataset.lang;
  setLang(lang);
  save(store);
  applyLang();
});
on("btnHelp", () => show("help", "btnHelpClose"));
on("btnHelpClose", closeShelf);
on("btnBlades", openShelf);
all(".touchmode", () => {
  store.touch = store.touch === "drag" ? "follow" : "drag";
  save(store);
  applyLang();
});
on("plate", () => {
  clearTimeout(turnTimer);
  turn(!$("plate").classList.contains("turned"));
});
on("btnShelf", openShelf);
on("btnShelfClose", closeShelf);
on("btnCopy", async () => {
  const p = g.sk[0], s = t("copyText", { daily: mode === "daily" ? t("copyDaily", { date: (/* @__PURE__ */ new Date(cameDaily + "T12:00")).toLocaleDateString(lang === "de" ? "de-DE" : "en-GB") }) : "", score: num(p.score), time: clockText(g.t), combo: p.stats.maxCombo });
  try {
    await navigator.clipboard.writeText(s);
  } catch {
    const a = document.createElement("textarea");
    a.value = s;
    body.append(a);
    a.select();
    document.execCommand("copy");
    a.remove();
  }
  $("btnCopy").textContent = t("copied");
});
on("btnSave", () => {
  const c = document.createElement("canvas");
  c.width = 1240;
  c.height = 1e3;
  const x = c.getContext("2d");
  x.fillStyle = "#f3cf97";
  x.fillRect(0, 0, 1240, 1e3);
  for (const sd of [0, 1]) {
    const k = document.createElement("canvas");
    k.width = 590;
    k.height = 850;
    drawKeepsake(k, g.strokes, sd, g.seams, { glaze: V.glaze, duel: mode === "duel" });
    x.drawImage(k, 20 + sd * 610, 20);
  }
  x.fillStyle = INK2.line;
  x.textAlign = "center";
  x.font = `900 46px ${DISPLAY}`;
  x.fillText(mode === "duel" ? `Figure Eight   ${wins[0]} : ${wins[1]}` : `Figure Eight   ${num(g.sk[0].score)}`, 620, 942);
  c.toBlob((b) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = "figure-eight.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
  });
});
function openShelf() {
  $("blades").innerHTML = "";
  for (const [b, need] of Object.entries(UNLOCK)) {
    const el = document.createElement("button"), open = store.goals.length >= need, mine = myBlade() === b;
    el.className = "gs-btn";
    el.type = "button";
    el.disabled = !open;
    el.setAttribute("aria-pressed", mine);
    el.innerHTML = `<b>${t("b_" + b)}</b>${t("bd_" + b)}<i>${open ? mine ? t("chosen") : "" : t("locked", { n: need })}</i>`;
    el.addEventListener("click", () => {
      store.blade = b;
      save(store);
      sfx.ui();
      openShelf();
    });
    $("blades").append(el);
  }
  $("goalsT").textContent = `${store.goals.length} / ${GOALS.length}`;
  $("allGoals").innerHTML = listGoals(GOALS.map(([id]) => id));
  const box = $("plates");
  box.innerHTML = store.plates.length ? "" : t("noPlates");
  for (const q of store.plates) try {
    const f = document.createElement("figure"), l = unpackDrawing(q.l);
    for (const sd of [0, 1]) {
      const c = document.createElement("canvas");
      c.width = 204;
      c.height = 300;
      drawKeepsake(c, l, sd);
      f.append(c);
    }
    f.append(document.createElement("br"), num(q.s));
    box.append(f);
  } catch {
  }
  if (screen !== "shelf") show("shelf", "btnShelfClose"), $("shelf").firstElementChild.scrollTop = 0;
}
function closeShelf() {
  applyLang();
  show("menu", "btnPlay");
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1e3 || 0);
  last = now;
  if (innerWidth !== V.W || innerHeight !== V.H) relayout();
  if (screen === "pause" || screen === "end") return;
  tick(dt, now);
}
function tick(dt, now = performance.now()) {
  const real = dt;
  if (slow > 0 && !demo) {
    slow -= dt;
    dt *= 0.45;
  }
  if (freeze > 0) freeze -= dt;
  else if (!g.over) {
    acc += dt;
    while (acc >= DT && !g.over && freeze <= 0) {
      acc -= DT;
      for (const p2 of g.sk) p2.steer = steering(p2);
      step(g);
      const ev = g.events;
      g.events = [];
      for (const e of ev) react(e);
      if (!demo) coach();
    }
  }
  if (demo && g.over) startDemo();
  const p = g.sk[0];
  shown += (p.score - shown) * Math.min(1, dt * 12);
  if (p.score - shown < 1) shown = p.score;
  if (!demo) {
    body.classList.toggle("under", V.side === 1);
    skate(Math.abs(p.om) / 3.5, p.v, p.side, !g.over);
  }
  ui += real;
  tickNote();
  V.coach = demo || mode !== "duel" && !store.goals.includes("eight");
  draw(dt);
  if (endAt && now > endAt) {
    endAt = 0;
    finish();
  }
}
if (location.hash === "#test") window.fe = { trigger, get g() {
  return g;
}, get lang() {
  return lang;
}, V, store, tick, input, start, react };
$("btnPause").innerHTML = ICONS.pause;
startDemo();
applyLang();
show("menu", "btnPlay");
requestAnimationFrame(frame);
