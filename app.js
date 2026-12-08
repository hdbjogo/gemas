// Gemas: desenho, animações, toque, sons e progresso. A lógica pura está em game-core.js.
(() => {
  "use strict";
  const C = window.GemCore, N = C.N, S = C.S;
  const $ = (s) => document.querySelector(s);

  // ---------- pedras: cor + formato (formatos diferentes ajudam quem confunde cores) ----------
  const GEMS = [
    { color: "#ff3a55", shape: "square" },   // vermelho
    { color: "#ff9020", shape: "hex" },      // laranja
    { color: "#ffd41f", shape: "rhombus" },  // amarelo
    { color: "#25d56e", shape: "tri" },      // verde
    { color: "#2f8cff", shape: "circle" },   // azul
    { color: "#b55cff", shape: "emerald" },  // roxo
    { color: "#e4eaf6", shape: "star" },     // branco
  ];
  const polar = (n, rad, start = -Math.PI / 2, dy = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = start + (i * 2 * Math.PI) / n, r = typeof rad === "function" ? rad(i) : rad;
      return [Math.cos(a) * r, Math.sin(a) * r + dy];
    });
  const SHAPES = {
    square: [[-.62, -.84], [.62, -.84], [.84, -.62], [.84, .62], [.62, .84], [-.62, .84], [-.84, .62], [-.84, -.62]],
    hex: polar(6, 1),
    rhombus: [[0, -1.02], [.74, 0], [0, 1.02], [-.74, 0]],
    tri: polar(3, 1.14, -Math.PI / 2, .2),
    circle: polar(16, .93, -Math.PI / 2 + Math.PI / 16),
    emerald: [[-.38, -.96], [.38, -.96], [.68, -.66], [.68, .66], [.38, .96], [-.38, .96], [-.68, .66], [-.68, -.66]],
    star: polar(10, (i) => (i % 2 ? .5 : 1.06), -Math.PI / 2, .06),
  };

  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (h1, h2, t) => { const a = hexRgb(h1), b = hexRgb(h2); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`; };
  const rgba = (h, a) => `rgba(${hexRgb(h)},${a})`;
  const gemColor = (t) => (t >= 0 ? GEMS[t].color : "#ffffff");

  // ---------- aparência: tema (cores) e estilo das pedras ----------
  const THEMES = [
    { id: "noite", name: "Noite", top: "#2a1c62", bg: "#0d0a20", meta: "#140f30" },
    { id: "oceano", name: "Oceano", top: "#0b4f6c", bg: "#03121c", meta: "#062433" },
    { id: "floresta", name: "Floresta", top: "#1d5236", bg: "#06120b", meta: "#0c2a1a" },
    { id: "por-do-sol", name: "Pôr do sol", top: "#7c2b3b", bg: "#180710", meta: "#3a1220" },
    { id: "grafite", name: "Grafite", top: "#30333b", bg: "#0e0f11", meta: "#1a1b1f" },
    { id: "claro", name: "Claro", top: "#ffffff", bg: "#e4e0f3", meta: "#f3f1fb" },
    { id: "doce", name: "Doce", top: "#fff3f9", bg: "#f6c9de", meta: "#fde3ef" },
  ];
  const look = (() => {
    let v = {};
    try { v = JSON.parse(localStorage.getItem("gemas-look")) || {}; } catch {}
    return {
      theme: THEMES.some((t) => t.id === v.theme) ? v.theme : "noite",
      gems: ["vector", "jelly"].includes(v.gems) ? v.gems : "acrylic",
      fps: [30, 120].includes(v.fps) ? v.fps : 60,
    };
  })();
  let cellA = "", cellB = "";

  // ---------- canvas ----------
  const canvas = $("#board"), ctx = canvas.getContext("2d");
  let W = 0, cell = 0, dpr = 1, sprites = [], SP = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);  // 2x já fica nítido e alivia celulares mais simples
    W = Math.round(rect.width * dpr);
    canvas.width = canvas.height = W;
    cell = W / N;
    buildSprites();
  }

  function poly(g, P) {
    g.beginPath();
    P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  }

  // pedra lapidada: facetas iluminadas de cima/esquerda, mesa clara no meio e um brilho
  function drawFaceted(g, pts, R, base) {
    const P = pts.map(([x, y]) => [x * R, y * R]);
    const n = P.length, k = .5, ox = -R * .05, oy = -R * .07;
    const Q = P.map(([x, y]) => [x * k + ox, y * k + oy]);
    g.save();
    g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = R * .22; g.shadowOffsetY = R * .14;
    poly(g, P); g.fillStyle = mix(base, "#000000", .3); g.fill();
    g.restore();
    const L = [-.55, -.83];
    for (let i = 0; i < n; i++) {
      const p1 = P[i], p2 = P[(i + 1) % n], q1 = Q[i], q2 = Q[(i + 1) % n];
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy) || 1;
      const d = (dy / len) * L[0] + (-dx / len) * L[1];
      g.fillStyle = d > 0 ? mix(base, "#ffffff", d * .5) : mix(base, "#000000", -d * .45);
      poly(g, [p1, p2, q2, q1]);
      g.fill();
      g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke();
    }
    const grad = g.createLinearGradient(-R * .45, -R * .55, R * .35, R * .45);
    grad.addColorStop(0, mix(base, "#ffffff", .62));
    grad.addColorStop(.6, mix(base, "#ffffff", .15));
    grad.addColorStop(1, base);
    poly(g, Q); g.fillStyle = grad; g.fill();
    g.strokeStyle = "rgba(255,255,255,.3)"; g.lineWidth = Math.max(1, R * .025);
    g.beginPath();
    for (let i = 0; i < n; i++) { g.moveTo(P[i][0], P[i][1]); g.lineTo(Q[i][0], Q[i][1]); }
    g.stroke();
    poly(g, Q); g.stroke();
    poly(g, P); g.strokeStyle = mix(base, "#000000", .5); g.lineWidth = R * .06; g.lineJoin = "round"; g.stroke();
    g.save();
    g.translate(-R * .24, -R * .34); g.rotate(-.7);
    g.beginPath(); g.ellipse(0, 0, R * .17, R * .07, 0, 0, Math.PI * 2);
    g.fillStyle = "rgba(255,255,255,.8)"; g.fill();
    g.restore();
  }

  // pedras renderizadas no Blender: acrílico (blender/gems.py) e gelatina (blender/jelly.py). A imagem cobre
  // 3,5 raios, a mesma proporção do sprite vetorial (raio 0,4 casa num quadro de 1,4 casa).
  const imgSets = {};
  function imagesFor(style) {
    if (!imgSets[style]) {
      imgSets[style] = GEMS.map((_, i) => {
        const im = new Image();
        im.onload = () => { if (look.gems === style && imagesReady(style)) buildSprites(); };
        im.src = `gems/${style}-${i}.png`;
        return im;
      });
    }
    return imgSets[style];
  }
  const imagesReady = (style) => imagesFor(style).every((im) => im.complete && im.naturalWidth);

  function buildSprites() {
    if (!cell) return;
    SP = Math.ceil(cell * 1.4);
    const R = cell * .4;
    const useImg = look.gems !== "vector" && imagesReady(look.gems);
    sprites = GEMS.map((gm, i) => {
      const cv = document.createElement("canvas");
      cv.width = cv.height = SP;
      const g = cv.getContext("2d");
      g.translate(SP / 2, SP / 2);
      if (useImg) {
        g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = R * .25; g.shadowOffsetY = R * .16;
        g.imageSmoothingQuality = "high";
        g.drawImage(imagesFor(look.gems)[i], -SP / 2, -SP / 2, SP, SP);
      } else drawFaceted(g, SHAPES[gm.shape], R, gm.color);
      return cv;
    });
  }

  // ---------- estado ----------
  const SAVE = "gemas-save", BEST = "gemas-best", SOUND = "gemas-sound", LOOK = "gemas-look";
  const TIMED_SECONDS = 90;
  const load = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? def : v; } catch { return def; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  let best = Object.assign({ classic: 0, timed: 0, lucky: 0 }, load(BEST, {}));
  let state = null;          // { mode, score, level, moves, timeLeft, started, over }
  let grid = null;
  let paused = true;
  // motor de cascatas: roda sozinho; dá para trocar pedras paradas enquanto ele trabalha ("jogada turbo")
  let engineRunning = false, swapping = 0, locked = false, turbo = 0, enginePrefer = null;
  const pendingCombos = [];
  const isBusy = () => engineRunning || locked || swapping > 0;
  // sequência: jogadas que pontuam uma atrás da outra (até 5 s entre elas) aumentam os pontos dos combos
  const STREAK_WINDOW = 5000;
  let streak = 0, lastEngineEnd = 0;
  const streakMult = () => Math.min(3, 1 + .25 * streak);
  const streakAlive = () => streak > 0 && (engineRunning || swapping > 0 || performance.now() - lastEngineEnd < STREAK_WINDOW);
  let selected = null, hint = null, idle = 0, drag = null;
  let dying = [], particles = [], effects = [], texts = [], banner = null, shakeUntil = 0;
  let shownScore = 0, recordBeaten = false;

  // física de gelatina (soft.js): só no estilo Gelatina. A regra continua no grid; os corpos só desenham.
  let phys = null;
  const settleWaiters = [];
  const physWanted = () => look.gems === "jelly";
  function physStart() {
    phys = physWanted() && grid ? new GemSoft.SoftWorld(N) : null;
    if (phys) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const g = grid[r][c];
      if (!g) continue;
      phys.add(g, g.x + .5, g.y + .5);
      phys.setHome(g, r, c);
    }
  }
  function waitSettled(max = 1800) {
    if (!phys) return Promise.resolve();
    return new Promise((res) => settleWaiters.push({ res, t0: performance.now(), max }));
  }
  // empurrão de explosão: pedras em volta balançam e voltam para a casa
  function physBlast(cx, cy, radius, strength, axis) {
    if (!phys) return;
    for (const b of phys.bodies.values()) {
      let dx = b.cx - cx, dy = b.cy - cy;
      if (axis === "row") dx = 0; else if (axis === "col") dy = 0;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 1e-3) continue;
      const k = strength * (1 - d / radius);
      phys.impulse(b.gem, (dx / d) * k, (dy / d) * k);
    }
  }

  const nTypes = () => (state.mode === "classic" && state.level >= 6 ? 7 : 6);
  // modo Deusa da Sorte ("lucky"): níveis como o Clássico, mas os pontos vêm ~6x mais fácil → metas 5x maiores
  const levelGoal = (lv) => { let t = 0; for (let i = 1; i <= lv; i++) t += 800 + 500 * i; return state && state.mode === "lucky" ? t * 5 : t; };
  const hasLevels = () => state.mode !== "timed";
  // sorte das pedras novas: forte na 1ª cascata e menor a cada nível (as cascatas terminam sozinhas)
  const LUCK = 0.45;
  const luckFor = (combo) => (state.mode !== "lucky" || combo >= 7 ? 0 : LUCK * Math.pow(0.72, combo - 1));
  const canPlay = () => !paused && !state.over && !(state.mode === "timed" && state.timeLeft <= 0);

  function syncPositions() {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const x = grid[r][c];
      x.x = c; x.y = r; x.sc = 1; x.a = 1;
    }
  }

  function save() {
    if (!state || !grid || isBusy()) return;
    store(SAVE, { ...state, grid: C.serialize(grid) });
  }

  function addScore(pts) {
    state.score += pts;
    if (state.score > best[state.mode]) {
      if (best[state.mode] > 0 && !recordBeaten) recordBeaten = true;
      best[state.mode] = state.score;
      store(BEST, best);
    }
  }

  // ---------- animação ----------
  const tweens = new Set();
  const easeOut = (p) => 1 - (1 - p) * (1 - p);
  const easeInOut = (p) => (p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  const fallEase = (p) => (p < .82 ? (p / .82) ** 2 : 1 - Math.sin(((p - .82) / .18) * Math.PI) * .07);
  function tween(ms, fn, ease = easeOut, delay = 0) {
    return new Promise((res) => tweens.add({ t0: performance.now() + delay, ms, fn, ease, res }));
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const lerp = (a, b, t) => a + (b - a) * t;

  function runTweens(now) {
    for (const tw of tweens) {
      if (now < tw.t0) continue;
      const p = Math.min(1, (now - tw.t0) / tw.ms);
      tw.fn(tw.ease(p));
      if (p >= 1) { tweens.delete(tw); tw.res(); }
    }
  }

  async function animSwap(A, B, a, b, back) {
    const from = back ? [b, a] : [a, b], to = back ? [a, b] : [b, a];
    if (phys) { phys.hold(A, true); phys.hold(B, true); }
    await tween(170, (p) => {
      A.x = lerp(from[0][1], to[0][1], p); A.y = lerp(from[0][0], to[0][0], p);
      B.x = lerp(from[1][1], to[1][1], p); B.y = lerp(from[1][0], to[1][0], p);
    }, easeInOut);
    if (phys) {
      phys.hold(A, false); phys.hold(B, false);
      phys.setHome(A, to[0][0], to[0][1]); phys.setHome(B, to[1][0], to[1][1]);
      phys.squash(A, .14); phys.squash(B, .14);
    }
  }

  function playFall(moves, stagger = 0) {
    if (!moves.length) return Promise.resolve();
    if (phys) {
      for (const m of moves) {
        if (!phys.get(m.gem)) {
          m.gem.x = m.c; m.gem.y = m.from - (stagger ? m.c * .35 : 0); m.gem.sc = 1; m.gem.a = 1;
          phys.add(m.gem, m.gem.x + .5, m.gem.y + .5);
        }
        phys.setHome(m.gem, m.to, m.c);
      }
      for (const m of moves) m.gem.moving = true;
      return waitSettled().then(() => { for (const m of moves) m.gem.moving = false; sfx.land(); });
    }
    return Promise.all(moves.map((m) => {
      m.gem.x = m.c; m.gem.y = m.from; m.gem.sc = 1; m.gem.a = 1; m.gem.falling = true; m.gem.moving = true;
      const d = m.to - m.from;
      return tween(110 * Math.sqrt(d) + 90, (p) => { m.gem.y = m.from + d * p; }, fallEase, stagger ? m.c * stagger + (N - m.to) * stagger * .6 : 0)
        .then(() => { m.gem.falling = false; m.gem.moving = false; jiggle(m.gem, Math.min(.3, .12 + d * .025)); });
    })).then(() => sfx.land());
  }

  const COMBO_TEXT = ["", "", "Combo x2", "Combo x3!", "Incrível! x4", "Espetacular! x5"];

  async function playClear(plan, combo) {
    const now = performance.now();
    // multiplicador turbo: o maior bônus entre as pedras do grupo (jogadas feitas durante cascatas)
    const multOf = (cells) => Math.max(1, ...cells.map(([r, c]) => (grid[r][c] && grid[r][c].bonus) || 1));
    let total = 0, bestMult = 1;
    const sm = streakMult();
    for (const gr of plan.groups) {
      const mult = multOf(gr.cells);
      bestMult = Math.max(bestMult, mult);
      const pts = Math.round(gr.pts * combo * mult * sm);
      total += pts;
      const cx = gr.cells.reduce((s, [, c]) => s + c, 0) / gr.cells.length;
      const cy = gr.cells.reduce((s, [r]) => s + r, 0) / gr.cells.length;
      if (mult > 1) floatText(`TURBO ×${mult}  +${fmt(pts)}`, cx, cy, "#ffd54a", 1.25, true);
      else floatText(`+${pts}`, cx, cy, gemColor(gr.t), gr.cells.length >= 4 ? 1.25 : 1);
    }
    if (plan.bonus) {
      const e = plan.effects[0], m = plan.groups.length ? bestMult : multOf([...plan.clear.values()]);
      const bp = Math.round(plan.bonus * combo * m * sm);
      total += bp;
      floatText(m > 1 ? `TURBO ×${m}  +${fmt(bp)}` : `+${fmt(bp)}`, e ? e.c : 3.5, e ? e.r : 3.5, m > 1 ? "#ffd54a" : "#ffffff", 1.35, m > 1);
    }
    addScore(total);
    if (combo >= 2) {
      showBanner(combo < COMBO_TEXT.length ? COMBO_TEXT[combo] : `Lendário! x${combo}`);
    }

    // sons e efeitos
    sfx.match(combo);
    if (plan.created.length) sfx.create();
    let heavy = false;
    plan.effects.forEach((e, i) => {
      effects.push({ ...e, t0: now + i * 60, dur: e.kind === "all" ? 700 : 450 });
      setTimeout(() => {
        if (e.kind === "row" || e.kind === "col") sfx.line();
        else if (e.kind === "bomb") { sfx.bomb(); shake(); }
        else if (e.kind === "color") sfx.star();
        else if (e.kind === "all") { sfx.bomb(); sfx.star(); shake(); }
      }, Math.min(i * 60, 400));
      if (e.kind !== "row" && e.kind !== "col") heavy = true;
    });
    if (heavy || plan.effects.length > 2) buzz(25); else if (plan.created.length) buzz(12);

    // pedras que somem: as do grupo que cria especial deslizam até ela
    const spotOf = new Map();
    for (const gr of plan.groups) if (gr.spot) for (const [r, c] of gr.cells) spotOf.set(C.key(r, c), gr.spot);
    const list = [];
    for (const [r, c] of plan.clear.values()) {
      const g = grid[r][c];
      if (!g) continue;
      const spot = spotOf.get(C.key(r, c));
      list.push({ g, r, c, spot });
      burst(c, r, gemColor(g.t), spot ? 3 : 7);
    }
    const created = plan.created.map((cr) => grid[cr.r][cr.c]).filter(Boolean);
    if (phys) {
      for (const d of list) phys.remove(d.g);
      for (const g of created) phys.squash(g, .22);
      for (const e of plan.effects) {
        if (e.kind === "bomb") physBlast(e.c + .5, e.r + .5, e.rad + 1.8, 7);
        else if (e.kind === "row") physBlast(e.c + .5, e.r + .5, 2.2, 5, "row");
        else if (e.kind === "col") physBlast(e.c + .5, e.r + .5, 2.2, 5, "col");
        else if (e.kind === "all") physBlast(N / 2, N / 2, N, 6);
      }
    }
    C.applyClear(grid, plan);
    dying = list.map((d) => d.g);
    for (const g of dying) setMood(g, "happy", 1000);
    for (const g of created) setMood(g, "wow", 700);

    const dur = plan.effects.length ? 340 : 250;
    await tween(dur, (p) => {
      for (const d of list) {
        if (d.spot) {
          const q = p * p;
          d.g.x = lerp(d.c, d.spot[1], q); d.g.y = lerp(d.r, d.spot[0], q);
          d.g.sc = 1 - p * .5; d.g.a = 1 - q;
        } else {
          d.g.sc = p < .3 ? 1 + p * .6 : 1.18 * (1 - (p - .3) / .7);
          d.g.a = 1 - Math.max(0, (p - .45) / .55);
        }
      }
      for (const g of created) g.sc = 1 + Math.sin(p * Math.PI) * .35;
    }, (p) => p);
    dying = [];
  }

  // pedra parada: não está caindo, sumindo nem sendo trocada (só essas podem ser trocadas)
  function stable(g) {
    if (!g || g.moving || dying.includes(g)) return false;
    const b = phys && phys.get(g);
    if (b && (b.held || Math.abs(b.cx - b.hx) > .2 || Math.abs(b.cy - b.hy) > .2)) return false;
    return true;
  }
  const idleSwaps = async () => { while (swapping > 0) await sleep(16); };

  // motor: limpa sequências e faz cair até o tabuleiro parar. Trocas feitas no meio entram na mesma corrente.
  async function runEngine(prefer) {
    if (engineRunning) { enginePrefer = prefer; return; }
    engineRunning = true;
    let combo = 0;
    for (;;) {
      await idleSwaps();
      let plan = null;
      while (!plan && pendingCombos.length) {
        const pc = pendingCombos.shift();
        if (grid[pc.b[0]][pc.b[1]] === pc.A && grid[pc.a[0]][pc.a[1]] === pc.B) plan = C.planCombo(grid, pc.a, pc.b);
      }
      if (!plan) {
        const groups = C.findGroups(grid);
        if (!groups.length) break;
        plan = C.planMatches(grid, groups, enginePrefer || prefer);
      }
      enginePrefer = null; prefer = [];
      combo++;
      await playClear(plan, combo);
      await idleSwaps();
      await playFall(C.gravity(grid, nTypes(), luckFor(combo)));
    }
    engineRunning = false;
    turbo = 0;
    if (combo > 0) { streak = Math.min(streak + 1, 8); lastEngineEnd = performance.now(); }
    for (const row of grid) for (const g of row) if (g) g.bonus = 0;
    await afterTurn();
    checkTimeUp();
  }

  async function trySwap(a, b) {
    if (locked || !canPlay()) return;
    if (!C.inside(b[0], b[1])) return;
    const A = grid[a[0]][a[1]], B = grid[b[0]][b[1]];
    if (!stable(A) || !stable(B)) return;
    hint = null; idle = 0; selected = null;
    if (state.mode === "timed") state.started = true;
    const during = engineRunning;
    if (!engineRunning && !streakAlive()) streak = 0;
    A.moving = B.moving = true;
    swapping++;
    sfx.swap();
    await animSwap(A, B, a, b);
    const ok = grid[a[0]][a[1]] === A && grid[b[0]][b[1]] === B && C.validSwap(grid, a, b);
    if (!ok) {
      sfx.bad(); buzz(8);
      streak = 0;
      await animSwap(A, B, a, b, true);
      jiggle(A, .25); jiggle(B, .25);
      setMood(A, "oops", 900); setMood(B, "oops", 900);
      A.moving = B.moving = false;
      swapping--;
      return;
    }
    C.swap(grid, a, b);
    state.moves++;
    if (during || engineRunning) {
      // jogada turbo: feita durante uma cascata → multiplicador crescente nas sequências dela
      turbo = Math.min(turbo + 1, 4);
      A.bonus = B.bonus = 1 + turbo;
      sfx.turbo(turbo); buzz(15);
      floatText("TURBO!", b[1], b[0], "#ffd54a", 1.2, true);
    }
    if (C.isCombo(A, B)) pendingCombos.push({ a, b, A, B });
    A.moving = B.moving = false;
    swapping--;
    runEngine([b, a]);
  }

  async function afterTurn() {
    if (hasLevels()) {
      let up = false;
      while (state.score >= levelGoal(state.level)) { state.level++; up = true; }
      if (up) {
        showBanner(`Nível ${state.level}!`, "#ffcd3c"); sfx.level(); buzz(30);
        for (const row of grid) for (const g of row) { setMood(g, "happy", 1500); jiggle(g, .14); }
      }
    }
    if (!C.findMove(grid)) {
      showBanner("Sem jogadas! Embaralhando…", "#ffffff");
      locked = true;
      await sleep(800);
      await doShuffle();
      locked = false;
    }
    save();
  }

  async function doShuffle() {
    const old = new Map();
    for (const row of grid) for (const g of row) old.set(g, [g.x, g.y]);
    C.shuffle(grid, nTypes());
    sfx.swap();
    if (phys) for (const row of grid) for (const g of row) phys.hold(g, true);
    await tween(520, (p) => {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const g = grid[r][c], [ox, oy] = old.get(g);
        g.x = lerp(ox, c, p); g.y = lerp(oy, r, p);
      }
    }, easeInOut);
    if (phys) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const g = grid[r][c];
      phys.hold(g, false); phys.setHome(g, r, c); phys.squash(g, .12);
    }
  }

  function checkTimeUp() {
    if (state.mode !== "timed" || state.over || state.timeLeft > 0 || isBusy()) return;
    state.over = true;
    save();
    sfx.over();
    $("#overScore").textContent = fmt(state.score);
    $("#overRecord").textContent = recordBeaten ? "🏆 Novo recorde!" : `Recorde: ${fmt(best.timed)}`;
    setTimeout(() => { $("#over").hidden = false; paused = true; }, 500);
  }

  // ---------- efeitos visuais ----------
  function burst(c, r, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3.5;
      particles.push({ x: c + .5, y: r + .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5,
                       life: 0, max: .45 + Math.random() * .35, color, size: .05 + Math.random() * .06, rot: Math.random() * 3 });
    }
  }
  function floatText(text, c, r, color, size = 1, turbo = false) {
    const now = performance.now();
    let y = r + .5;
    if (turbo) {
      // letreiros turbo próximos não se sobrepõem: o novo sobe acima dos que ainda estão aparecendo
      for (let k = 0; k < 6; k++) {
        const near = texts.find((t) => t.turbo && now - t.t0 < 700 && Math.abs(t.y - y) < .75);
        if (!near) break;
        y = near.y - .8;
      }
      y = Math.max(.6, y);
    }
    texts.push({ text, x: c + .5, y, color, size, turbo, t0: now, dur: turbo ? 1400 : 900 });
  }
  function showBanner(text, color = "#ffffff") { banner = { text, color, t0: performance.now(), dur: 1200 }; }
  function shake() { shakeUntil = performance.now() + 260; }
  function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch {} }

  // ---------- desenho ----------
  function drawBoard() {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      ctx.fillStyle = (r + c) % 2 ? cellB : cellA;
      ctx.fillRect(c * cell, r * cell, cell, cell);
    }
  }

  function drawStar(cx, cy, R, now) {
    const rot = now / 650;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = "rgba(255,255,255,.7)"; ctx.shadowBlur = R * (.5 + .25 * Math.sin(now / 200));
    ctx.beginPath(); ctx.arc(0, 0, R * .9, 0, Math.PI * 2); ctx.fillStyle = "#1a1235"; ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.save(); ctx.clip();
    for (let i = 0; i < GEMS.length; i++) {
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, rot + (i * 2 * Math.PI) / GEMS.length, rot + ((i + 1) * 2 * Math.PI) / GEMS.length);
      ctx.closePath(); ctx.fillStyle = GEMS[i].color; ctx.fill();
    }
    const rg = ctx.createRadialGradient(-R * .2, -R * .25, 0, 0, 0, R * .95);
    rg.addColorStop(0, "rgba(255,255,255,.95)"); rg.addColorStop(.35, "rgba(255,255,255,.25)");
    rg.addColorStop(.8, "rgba(0,0,0,0)"); rg.addColorStop(1, "rgba(0,0,0,.4)");
    ctx.fillStyle = rg; ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();
    ctx.rotate(-rot * 1.5);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, rr = i % 2 ? R * .12 : R * .4;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R * .9, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = R * .07; ctx.stroke();
  }

  // ---------- carinhas (só nas gelatinas) ----------
  // por formato: [deslocamento vertical do rosto, distância dos olhos ao centro, tamanho] em raios
  const FACE = { square: [0, .3, 1], hex: [0, .3, 1], rhombus: [.06, .19, .78], tri: [.3, .21, .8],
                 circle: [0, .3, 1], emerald: [0, .23, .9], star: [.1, .17, .72] };
  let pointer = null, faceSel = null;
  function setMood(g, mood, ms) { if (g) { g.mood = mood; g.moodUntil = performance.now() + ms; } }

  function drawFace(g, cx, cy, R, now) {
    const [fdy, ex, fs] = FACE[GEMS[g.t].shape];
    const s = R * fs * 1.15, eyeX = ex * R * 1.08, eyeY = -.06 * s;
    let mood = g.mood && now < g.moodUntil ? g.mood : null;
    if (!mood && g === faceSel) mood = "happy";
    if (!mood && g.falling) mood = "wow";
    const blink = !mood && ((now / 1000 + g.id * .37) % (3.1 + (g.id % 5) * .55)) < .13;
    // para onde olha: segue o dedo por um tempo; senão passeia devagar
    let lx = Math.sin(now / 1700 + g.id) * .6, ly = Math.cos(now / 2300 + g.id * 2) * .35;
    if (pointer && now - pointer.t < 1800) {
      const dx = pointer.x - (g.x + .5), dy = pointer.y - (g.y + .5), d = Math.hypot(dx, dy);
      if (d > .3) { lx = dx / d; ly = dy / d; } else { lx = 0; ly = 0; }
    }
    const ink = "rgba(35,10,30,.88)";
    ctx.save();
    ctx.translate(cx, cy + fdy * R);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    // bochechas
    ctx.fillStyle = "rgba(255,140,185,.45)";
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(sx * (eyeX + .1 * s), .12 * s, .1 * s, .06 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
    // olhos
    ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = .075 * s;
    for (const sx of [-1, 1]) {
      const x = sx * eyeX;
      ctx.beginPath();
      if (mood === "happy") {                       // ^ ^
        ctx.arc(x, eyeY + .06 * s, .1 * s, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      } else if (mood === "oops") {                 // > <
        const k = .08 * s;
        ctx.moveTo(x - sx * k, eyeY - k); ctx.lineTo(x + sx * k * .6, eyeY); ctx.lineTo(x - sx * k, eyeY + k); ctx.stroke();
      } else if (blink) {                            // piscando
        ctx.moveTo(x - .09 * s, eyeY); ctx.quadraticCurveTo(x, eyeY + .05 * s, x + .09 * s, eyeY); ctx.stroke();
      } else {
        const big = mood === "wow" ? 1.25 : 1;
        const px = x + lx * .035 * s, py = eyeY + ly * .035 * s;
        ctx.ellipse(px, py, .085 * s * big, .12 * s * big, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.95)";
        ctx.beginPath(); ctx.arc(px - .03 * s, py - .045 * s, .035 * s * big, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ink;
      }
    }
    // boca
    ctx.beginPath();
    if (mood === "happy") {                          // sorrisão aberto com linguinha
      ctx.arc(0, .12 * s, .11 * s, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,120,150,.95)";
      ctx.beginPath(); ctx.ellipse(0, .19 * s, .055 * s, .03 * s, 0, 0, Math.PI * 2); ctx.fill();
    } else if (mood === "wow") {                     // o
      ctx.ellipse(0, .2 * s, .045 * s, .06 * s, 0, 0, Math.PI * 2); ctx.fill();
    } else if (mood === "oops") {                    // biquinho torto
      ctx.moveTo(-.07 * s, .22 * s); ctx.quadraticCurveTo(-.02 * s, .15 * s, .02 * s, .2 * s);
      ctx.quadraticCurveTo(.05 * s, .24 * s, .08 * s, .18 * s); ctx.lineWidth = .06 * s; ctx.stroke();
    } else {                                         // sorrisinho
      ctx.arc(0, .1 * s, .08 * s, Math.PI * .2, Math.PI * .8); ctx.lineWidth = .065 * s; ctx.stroke();
    }
    ctx.restore();
  }

  function drawGem(g, now, extraSc = 1, dx = 0) {
    const a = g.a === undefined ? 1 : g.a, sc = (g.sc === undefined ? 1 : g.sc) * extraSc;
    if (a <= 0 || sc <= 0) return;
    const cx = (g.x + .5 + dx) * cell, cy = (g.y + .5) * cell, R = cell * .4 * sc;
    if (cy < -cell) return;
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    const jelly = look.gems === "jelly";
    const body = jelly && phys ? phys.get(g) : null;
    if (body) {
      // gelatina com física: o desenho se deforma junto com o corpo (amassa, estica, inclina)
      const A = body.A;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.transform(A[0], A[1], A[2], A[3], 0, 0);
      ctx.translate(-cx, -cy);
    } else if (jelly) {
      // gelatina: respira devagar e, ao cair/ser tocada, amassa e balança apoiada na base
      const br = Math.sin(now / 650 + g.id * 1.7) * .025;
      let sx = 1 + br, sy = 1 - br;
      if (g.land) {
        const t = now - g.land;
        if (t < 900) { const w = Math.exp(-t / 170) * Math.cos(t / 50) * (g.wob || .22); sx += w; sy -= w; }
      }
      ctx.save();
      ctx.translate(cx, cy + (1 - sy) * R * .95);
      ctx.scale(sx, sy);
      ctx.translate(-cx, -cy);
    }
    if (g.s === S.BOMB) {
      const pulse = .5 + .5 * Math.sin(now / 170);
      const base = gemColor(g.t);
      const rg = ctx.createRadialGradient(cx, cy, R * .3, cx, cy, R * (1.3 + .15 * pulse));
      rg.addColorStop(0, rgba(base, .95)); rg.addColorStop(.55, "rgba(255,240,200,.45)"); rg.addColorStop(1, rgba(base, 0));
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.5, 0, Math.PI * 2); ctx.fill();
    }
    if (g.t < 0) drawStar(cx, cy, R, now);
    else {
      ctx.drawImage(sprites[g.t], cx - (SP / 2) * sc, cy - (SP / 2) * sc, SP * sc, SP * sc);
      if (jelly) drawFace(g, cx, cy, R, now);
    }
    if (g.s === S.ROW || g.s === S.COL) {
      const sh = .5 + .5 * Math.sin(now / 140);
      ctx.save();
      ctx.translate(cx, cy);
      if (g.s === S.COL) ctx.rotate(Math.PI / 2);
      ctx.shadowColor = "#ffffff"; ctx.shadowBlur = R * .6;
      ctx.fillStyle = `rgba(255,255,255,${.8 + .2 * sh})`;
      for (const off of [-R * .24, R * .24]) {
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-R * .78, off - R * .065, R * 1.56, R * .13, R * .065) : ctx.rect(-R * .78, off - R * .065, R * 1.56, R * .13);
        ctx.fill();
      }
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * R * (1.08 + .06 * sh), 0); ctx.lineTo(s * R * .8, -R * .2); ctx.lineTo(s * R * .8, R * .2);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    if (g.s === S.BOMB) {
      ctx.fillStyle = "#fff6d0";
      for (let i = 0; i < 3; i++) {
        const ang = now / 300 + (i * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * R * 1.02, cy + Math.sin(ang) * R * 1.02, R * .09, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (jelly) ctx.restore();
    ctx.globalAlpha = 1;
  }
  function jiggle(g, amount = .22) {
    if (!g) return;
    if (phys && phys.get(g)) phys.squash(g, amount * .6);
    else { g.land = performance.now(); g.wob = amount; }
  }

  function drawEffects(now) {
    effects = effects.filter((e) => now < e.t0 + e.dur);
    for (const e of effects) {
      if (now < e.t0) continue;
      const p = (now - e.t0) / e.dur, cx = (e.c + .5) * cell, cy = (e.r + .5) * cell;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      if (e.kind === "row" || e.kind === "col") {
        const span = W * Math.min(1, p / .3) * 1.1, th = cell * (.85 * (1 - p) + .08);
        ctx.globalAlpha = 1 - p;
        ctx.translate(cx, cy);
        if (e.kind === "col") ctx.rotate(Math.PI / 2);
        const lg = ctx.createLinearGradient(0, -th / 2, 0, th / 2);
        lg.addColorStop(0, "rgba(120,200,255,0)"); lg.addColorStop(.5, "rgba(255,255,255,1)"); lg.addColorStop(1, "rgba(120,200,255,0)");
        ctx.fillStyle = lg;
        ctx.fillRect(-span, -th / 2, span * 2, th);
      } else if (e.kind === "bomb") {
        const rad = cell * (.4 + (e.rad + .7) * p);
        ctx.globalAlpha = 1 - p;
        const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        rg.addColorStop(0, "rgba(255,255,255,.9)"); rg.addColorStop(.6, rgba(gemColor(e.t), .6)); rg.addColorStop(1, "rgba(255,200,120,0)");
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = cell * .18 * (1 - p);
        ctx.beginPath(); ctx.arc(cx, cy, rad * 1.05, 0, Math.PI * 2); ctx.stroke();
      } else if (e.kind === "color") {
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = rgba(gemColor(e.t), 1); ctx.lineWidth = cell * .07;
        ctx.shadowColor = "#ffffff"; ctx.shadowBlur = cell * .3;
        for (const [r, c] of e.targets) {
          const tx = (c + .5) * cell, ty = (r + .5) * cell, mx = (cx + tx) / 2 + (Math.random() - .5) * cell * .5, my = (cy + ty) / 2 + (Math.random() - .5) * cell * .5;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke();
        }
      } else if (e.kind === "all") {
        ctx.globalAlpha = (1 - p) * .85;
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, W);
      }
      ctx.restore();
    }
  }

  function drawParticles(dt) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    particles = particles.filter((q) => (q.life += dt) < q.max);
    for (const q of particles) {
      q.vy += 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += dt * 6;
      const k = 1 - q.life / q.max, s = q.size * cell * (0.5 + k);
      ctx.globalAlpha = k;
      ctx.fillStyle = q.color;
      ctx.save(); ctx.translate(q.x * cell, q.y * cell); ctx.rotate(q.rot);
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.restore();
  }

  // letreiro da jogada turbo: maior, dourado com brilho, pulsando e balançando
  function drawTurboText(t, p, now) {
    ctx.save();
    ctx.globalAlpha = p < .7 ? 1 : 1 - (p - .7) / .3;
    const pop = p < .12 ? .5 + (p / .12) * .75 : p < .22 ? 1.25 - ((p - .12) / .1) * .25 : 1 + .05 * Math.sin(now / 70);
    let size = cell * .5 * t.size;
    ctx.font = `900 ${size}px system-ui, -apple-system, sans-serif`;
    let w = ctx.measureText(t.text).width;
    if (w > W * .85) { size *= (W * .85) / w; ctx.font = `900 ${size}px system-ui, -apple-system, sans-serif`; w = W * .85; }
    // sempre inteiro dentro do tabuleiro, mesmo no tamanho máximo do pulo
    const half = (w / 2) * 1.25 + cell * .1;
    const x = Math.min(Math.max(t.x * cell, half), W - half), y = (t.y - p * .7) * cell;
    ctx.translate(x, y);
    ctx.rotate(Math.sin(now / 110 + t.t0) * .06);
    ctx.scale(pop, pop);
    const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    g.addColorStop(0, "#fff7b0"); g.addColorStop(.5, "#ffcf3a"); g.addColorStop(1, "#ff7a3d");
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(255,200,60,.95)"; ctx.shadowBlur = cell * .45;
    ctx.lineWidth = cell * .16; ctx.strokeStyle = "#3a0d2a"; ctx.strokeText(t.text, 0, 0);
    ctx.shadowBlur = 0;
    ctx.lineWidth = cell * .05; ctx.strokeStyle = "#ffffff"; ctx.strokeText(t.text, 0, 0);
    ctx.fillStyle = g; ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }

  function drawTexts(now) {
    texts = texts.filter((t) => now < t.t0 + t.dur);
    ctx.save();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const t of texts) {
      const p = (now - t.t0) / t.dur;
      if (t.turbo) { drawTurboText(t, p, now); continue; }
      ctx.globalAlpha = p < .6 ? 1 : 1 - (p - .6) / .4;
      ctx.font = `800 ${cell * .42 * t.size * (p < .15 ? .7 + p * 2 : 1)}px system-ui, -apple-system, sans-serif`;
      const x = t.x * cell, y = (t.y - p * .9) * cell;
      ctx.lineWidth = cell * .09; ctx.strokeStyle = "rgba(10,6,30,.85)"; ctx.strokeText(t.text, x, y);
      ctx.fillStyle = t.color; ctx.fillText(t.text, x, y);
    }
    if (banner) {
      const p = (now - banner.t0) / banner.dur;
      if (p >= 1) banner = null;
      else {
        const sc = p < .15 ? .6 + (p / .15) * .5 : p < .25 ? 1.1 - ((p - .15) / .1) * .1 : 1;
        ctx.globalAlpha = p > .75 ? 1 - (p - .75) / .25 : 1;
        let size = cell * .72;
        ctx.font = `900 ${size}px system-ui, -apple-system, sans-serif`;
        const w = ctx.measureText(banner.text).width;
        if (w > W * .9) size *= (W * .9) / w;
        ctx.font = `900 ${size * sc}px system-ui, -apple-system, sans-serif`;
        ctx.lineWidth = cell * .16; ctx.strokeStyle = "rgba(10,6,30,.9)"; ctx.lineJoin = "round";
        ctx.strokeText(banner.text, W / 2, W / 2);
        ctx.fillStyle = banner.color; ctx.fillText(banner.text, W / 2, W / 2);
      }
    }
    ctx.restore();
  }

  function drawHighlights(now) {
    if (selected) {
      const [r, c] = selected, pad = cell * .04;
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${.7 + .3 * Math.sin(now / 150)})`;
      ctx.lineWidth = cell * .06;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(c * cell + pad, r * cell + pad, cell - pad * 2, cell - pad * 2, cell * .18) : ctx.rect(c * cell + pad, r * cell + pad, cell - pad * 2, cell - pad * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (hint) {
      ctx.save();
      for (const [r, c] of hint) {
        const rg = ctx.createRadialGradient((c + .5) * cell, (r + .5) * cell, 0, (c + .5) * cell, (r + .5) * cell, cell * .6);
        rg.addColorStop(0, `rgba(255,240,170,${.35 + .25 * Math.sin(now / 160)})`); rg.addColorStop(1, "rgba(255,240,170,0)");
        ctx.fillStyle = rg; ctx.fillRect(c * cell, r * cell, cell, cell);
      }
      ctx.restore();
    }
  }

  // Limite de quadros (30/60/120 por segundo): o navegador chama frame() na taxa da tela
  // e só desenhamos quando chega a hora do próximo quadro. 120 só passa de 60 em telas de 120 Hz.
  let last = performance.now(), due = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const step = 1000 / look.fps;
    if (now < due - 1) return;
    due += step;
    if (due <= now) due = now + step;
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    runTweens(now);
    if (phys) {
      for (const b of phys.bodies.values()) if (b.held) phys.moveHeld(b.gem, b.gem.x + .5, b.gem.y + .5);
      phys.update(dt);
      for (const b of phys.bodies.values()) {
        if (b.held) continue;
        b.gem.x = b.cx - .5; b.gem.y = b.cy - .5;
        b.gem.falling = b.vy > 5;
      }
    }
    for (let i = settleWaiters.length - 1; i >= 0; i--) {
      const w = settleWaiters[i];
      if (!phys || phys.settled() || now - w.t0 > w.max) { settleWaiters.splice(i, 1); w.res(); }
    }

    if (state && !paused && !isBusy() && !state.over) idle += dt;
    if (state && canPlay() && !isBusy() && !hint && idle > (state.mode === "lucky" ? 4 : 7)) hint = C.findMove(grid);
    if (state && state.mode === "timed" && state.started && !paused && !state.over && state.timeLeft > 0) {
      const before = Math.ceil(state.timeLeft);
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      const after = Math.ceil(state.timeLeft);
      if (after !== before && after <= 5 && after > 0) sfx.tick();
      if (state.timeLeft <= 0) { selected = null; hint = null; checkTimeUp(); }
    }

    if (W && grid) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, W);
      if (now < shakeUntil) {
        const k = (shakeUntil - now) / 260 * cell * .07;
        ctx.translate((Math.random() - .5) * k * 2, (Math.random() - .5) * k * 2);
      }
      drawBoard();
      drawHighlights(now);
      const selGem = selected ? grid[selected[0]][selected[1]] : null;
      faceSel = selGem;
      const hintGems = hint ? hint.map(([r, c]) => grid[r][c]) : [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const g = grid[r][c];
        if (!g) continue;
        if (g === selGem) drawGem(g, now, 1.06 + .04 * Math.sin(now / 150));
        else if (hintGems.includes(g)) drawGem(g, now, 1, Math.sin(now / 90) * .04);
        else drawGem(g, now);
      }
      for (const g of dying) drawGem(g, now);
      drawEffects(now);
      drawParticles(dt);
      drawTexts(now);
    }
    if (state) updateHud(dt);
    if (menuPending && !isBusy()) openMenu();
  }

  // ---------- placar ----------
  const fmt = (n) => Math.round(n).toLocaleString("pt-BR");
  const hud = {};
  function setText(id, v) { if (hud[id] !== v) { hud[id] = v; $(id).textContent = v; } }
  function updateHud(dt) {
    shownScore += (state.score - shownScore) * Math.min(1, dt * 9);
    if (Math.abs(state.score - shownScore) < 1) shownScore = state.score;
    setText("#score", fmt(shownScore));
    setText("#bestInfo", `Recorde ${fmt(best[state.mode])}`);
    setText("#movesInfo", `Jogadas ${state.moves}`);
    const sOn = streakAlive();
    setText("#streakInfo", sOn ? `🔥 Sequência ×${streakMult().toLocaleString("pt-BR", { maximumFractionDigits: 2 })}` : "");
    $("#streakInfo").classList.toggle("on", sOn);
    let w;
    if (hasLevels()) {
      const lo = levelGoal(state.level - 1), hi = levelGoal(state.level);
      setText("#statusName", `Nível ${state.level}`);
      setText("#statusSide", `${fmt(hi)}`);
      w = Math.min(100, ((state.score - lo) / (hi - lo)) * 100);
      $("#status").classList.remove("low");
    } else {
      const s = Math.ceil(state.timeLeft);
      setText("#statusName", "Tempo");
      setText("#statusSide", `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
      w = (state.timeLeft / TIMED_SECONDS) * 100;
      $("#status").classList.toggle("low", state.timeLeft <= 10);
    }
    const ws = `${Math.max(0, w).toFixed(1)}%`;
    if (hud.bar !== ws) { hud.bar = ws; $("#barFill").style.width = ws; }
  }

  // ---------- toque ----------
  function cellAt(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * N, y = ((e.clientY - rect.top) / rect.height) * N;
    return { x, y, r: Math.floor(y), c: Math.floor(x) };
  }
  canvas.addEventListener("pointerdown", (e) => {
    sfx.unlock();
    if (locked || !canPlay()) return;
    const p = cellAt(e);
    if (!C.inside(p.r, p.c)) return;
    drag = { ...p, done: false };
    pointer = { x: p.x, y: p.y, t: performance.now() };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || drag.done) return;
    const p = cellAt(e), dx = p.x - drag.x, dy = p.y - drag.y;
    pointer = { x: p.x, y: p.y, t: performance.now() };
    if (Math.max(Math.abs(dx), Math.abs(dy)) < .4) return;
    drag.done = true;
    const [dr, dc] = Math.abs(dx) > Math.abs(dy) ? [0, Math.sign(dx)] : [Math.sign(dy), 0];
    trySwap([drag.r, drag.c], [drag.r + dr, drag.c + dc]);
  });
  const endDrag = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.done || e.type === "pointercancel" || locked || !canPlay()) return;
    idle = 0;
    if (selected && Math.abs(selected[0] - d.r) + Math.abs(selected[1] - d.c) === 1) trySwap(selected, [d.r, d.c]);
    else if (selected && selected[0] === d.r && selected[1] === d.c) selected = null;
    else { selected = [d.r, d.c]; sfx.select(); jiggle(grid[d.r][d.c], .16); }
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  // Android/iOS só liberam som depois de um toque completo (soltar o dedo), não no pointerdown
  document.addEventListener("pointerup", () => sfx.unlock(), { passive: true });
  document.addEventListener("touchend", () => sfx.unlock(), { passive: true });
  canvas.addEventListener("pointercancel", endDrag);

  // ---------- sons (sintetizados, sem arquivos) ----------
  const sfx = (() => {
    let ac = null, master = null, on = load(SOUND, true), noiseBuf = null;
    function unlock() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain(); master.gain.value = .55; master.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === "suspended") ac.resume();
    }
    function tone(f, d, { type = "sine", vol = .3, at = 0, to = null } = {}) {
      if (!on || !ac) return;
      const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g).connect(master); o.start(t); o.stop(t + d + .03);
    }
    function noise(d, { vol = .3, at = 0, f0 = 2000, f1 = 200 } = {}) {
      if (!on || !ac) return;
      const t = ac.currentTime + at, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noiseBuf; f.type = "lowpass";
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + d + .03);
    }
    const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
    return {
      unlock,
      get on() { return on; },
      toggle() { on = !on; store(SOUND, on); if (on) { unlock(); tone(880, .12, { vol: .15 }); } },
      select() { tone(900, .05, { vol: .06 }); },
      swap() { tone(380, .1, { type: "triangle", vol: .12, to: 620 }); },
      bad() { tone(190, .11, { type: "square", vol: .05 }); tone(150, .16, { type: "square", vol: .05, at: .1 }); },
      match(n) {
        const f = NOTES[Math.min(n - 1, NOTES.length - 1)];
        tone(f, .3, { vol: .2 }); tone(f * 1.5, .22, { vol: .06, at: .03 }); tone(f * 2, .16, { type: "triangle", vol: .05 });
      },
      turbo(n) { [0, 2, 4, 7].forEach((i, k) => tone(NOTES[Math.min(i + n, NOTES.length - 1)], .16, { type: "square", vol: .05, at: k * .045 })); tone(1568, .25, { vol: .08, at: .18 }); },
      create() { [0, 1, 2].forEach((i) => tone(660 * Math.pow(1.26, i), .18, { type: "triangle", vol: .1, at: .08 + i * .05 })); },
      line() { tone(1500, .3, { type: "sawtooth", vol: .05, to: 160 }); noise(.25, { vol: .12, f0: 5000, f1: 400 }); },
      bomb() { tone(150, .45, { vol: .4, to: 40 }); noise(.5, { vol: .3, f0: 1600, f1: 70 }); },
      star() { NOTES.slice(0, 8).forEach((f, i) => tone(f, .22, { type: "triangle", vol: .07, at: i * .035 })); },
      land() { tone(230, .05, { vol: .035 }); },
      tick() { tone(1000, .06, { type: "square", vol: .04 }); },
      level() { [0, 2, 4, 7].forEach((i, k) => tone(NOTES[i], .32, { vol: .16, at: k * .09 })); },
      over() { [4, 3, 2, 0].forEach((i, k) => tone(NOTES[i] / 2, .35, { type: "triangle", vol: .14, at: k * .14 })); },
    };
  })();

  // ---------- menu / jogos ----------
  function updateMenu() {
    $("#btnResume").hidden = !state || state.over;
    $("#recClassic").textContent = fmt(best.classic);
    $("#recTimed").textContent = fmt(best.timed);
    $("#recLucky").textContent = fmt(best.lucky);
    $("#btnSound").textContent = sfx.on ? "🔊 Som ligado" : "🔇 Som desligado";
  }
  let menuPending = false;
  function requestMenu() { if (isBusy()) menuPending = true; else openMenu(); }
  function applyLook() {
    const root = document.documentElement;
    if (look.theme === "noite") delete root.dataset.theme; else root.dataset.theme = look.theme;
    const th = THEMES.find((t) => t.id === look.theme);
    document.querySelector('meta[name="theme-color"]').setAttribute("content", th.meta);
    const cs = getComputedStyle(root);
    cellA = cs.getPropertyValue("--cell-a").trim();
    cellB = cs.getPropertyValue("--cell-b").trim();
    for (const b of document.querySelectorAll("#themes .swatch")) b.setAttribute("aria-pressed", String(b.dataset.v === look.theme));
    for (const b of document.querySelectorAll("#gemStyle button")) b.setAttribute("aria-pressed", String(b.dataset.v === look.gems));
    for (const b of document.querySelectorAll("#fpsSel button")) b.setAttribute("aria-pressed", String(+b.dataset.v === look.fps));
    buildSprites();
    if (physWanted() && !phys && grid) physStart();
    else if (!physWanted() && phys) {
      phys = null;
      if (!isBusy()) syncPositions();
    }
  }
  for (const th of THEMES) {
    const b = document.createElement("button");
    b.className = "swatch";
    b.dataset.v = th.id;
    b.title = th.name;
    b.setAttribute("aria-label", `Tema ${th.name}`);
    b.style.background = `linear-gradient(160deg, ${th.top}, ${th.bg})`;
    b.addEventListener("click", () => { look.theme = th.id; store(LOOK, look); applyLook(); sfx.select(); });
    $("#themes").appendChild(b);
  }
  for (const b of document.querySelectorAll("#gemStyle button")) {
    b.addEventListener("click", () => { look.gems = b.dataset.v; store(LOOK, look); applyLook(); sfx.select(); });
  }
  for (const b of document.querySelectorAll("#fpsSel button")) {
    b.addEventListener("click", () => { look.fps = +b.dataset.v; store(LOOK, look); applyLook(); sfx.select(); });
  }

  function openMenu() { menuPending = false; updateMenu(); $("#menu").hidden = false; paused = true; drag = null; }
  function closeMenu() { $("#menu").hidden = true; paused = false; idle = 0; }

  async function newGame(mode) {
    $("#menu").hidden = true; $("#over").hidden = true;
    state = { mode, score: 0, level: 1, moves: 0, timeLeft: TIMED_SECONDS, started: false, over: false };
    streak = 0;
    shownScore = 0; recordBeaten = false; selected = null; hint = null; idle = 0;
    tweens.clear(); dying = []; particles = []; effects = []; texts = []; banner = null;
    grid = C.newBoard(nTypes());
    syncPositions();
    phys = physWanted() ? new GemSoft.SoftWorld(N) : null;
    paused = false; locked = true;
    save();
    const moves = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) moves.push({ gem: grid[r][c], from: r - N - 1, to: r, c });
    await playFall(moves, 35);
    locked = false;
    showBanner(mode === "timed" ? "Valendo!" : mode === "lucky" ? "Boa sorte! 🍀" : "Nível 1", "#ffcd3c");
  }

  $("#btnMenu").addEventListener("click", () => { sfx.unlock(); requestMenu(); });
  $("#btnResume").addEventListener("click", () => { sfx.unlock(); closeMenu(); });
  $("#btnClassic").addEventListener("click", () => { sfx.unlock(); newGame("classic"); });
  $("#btnTimed").addEventListener("click", () => { sfx.unlock(); newGame("timed"); });
  $("#btnLucky").addEventListener("click", () => { sfx.unlock(); newGame("lucky"); });
  $("#btnAgain").addEventListener("click", () => { sfx.unlock(); newGame(state.mode); });
  $("#btnOverMenu").addEventListener("click", () => { $("#over").hidden = true; openMenu(); });
  $("#btnSound").addEventListener("click", () => { sfx.toggle(); updateMenu(); });
  $("#btnHint").addEventListener("click", () => {
    sfx.unlock();
    if (isBusy() || !canPlay()) return;
    selected = null; hint = C.findMove(grid); idle = 0;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if ($("#menu").hidden && $("#over").hidden) requestMenu(); else if (!$("#btnResume").hidden && $("#over").hidden) closeMenu(); }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      save();
      if (state && state.mode === "timed" && state.started && !state.over && $("#menu").hidden) requestMenu();
    }
  });
  addEventListener("pagehide", save);

  // Tamanho do tabuleiro pelo espaço que realmente sobra na tela. Só CSS não basta: com fonte grande
  // ou zoom de acessibilidade (comum no Android) o placar cresce e o tabuleiro era cortado nas bordas.
  const appEl = $(".app");
  function fitBoard() {
    const cs = getComputedStyle(appEl);
    const padH = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const padV = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const gap = parseFloat(cs.rowGap) || 12;
    const others = [".top", ".status", ".bottom"].reduce((s, q) => s + $(q).offsetHeight, 0) + gap * 3;
    const vh = window.visualViewport ? Math.min(innerHeight, visualViewport.height) : innerHeight;
    const b = Math.floor(Math.max(150, Math.min(innerWidth - padH, vh - padV - others, 600)));
    appEl.style.setProperty("--b", `${b}px`);
  }
  addEventListener("resize", fitBoard);
  addEventListener("orientationchange", () => setTimeout(fitBoard, 300));
  if (window.visualViewport) visualViewport.addEventListener("resize", fitBoard);
  fitBoard();

  // ---------- início ----------
  new ResizeObserver(resize).observe(canvas);
  resize();
  applyLook();

  const saved = load(SAVE, null);
  const savedGrid = saved && C.deserialize(saved.grid);
  if (savedGrid && (saved.mode === "classic" || saved.mode === "lucky" || (saved.mode === "timed" && saved.timeLeft > 0)) && !saved.over) {
    state = { mode: saved.mode, score: +saved.score || 0, level: +saved.level || 1, moves: +saved.moves || 0,
              timeLeft: Math.min(TIMED_SECONDS, Math.max(0, +saved.timeLeft || 0)), started: !!saved.started, over: false };
    grid = savedGrid;
    // garante um tabuleiro estável (sem sequências prontas e com jogada)
    if (C.findRuns(grid).length || !C.findMove(grid)) C.shuffle(grid, nTypes());
    syncPositions();
    physStart();
    shownScore = state.score;
    if (state.mode === "timed" && state.started) openMenu(); else paused = false;
  } else {
    state = { mode: "classic", score: 0, level: 1, moves: 0, timeLeft: TIMED_SECONDS, started: false, over: false };
    grid = C.newBoard(nTypes());
    syncPositions();
    openMenu();
    $("#btnResume").hidden = true;
    state.over = true; // nada para continuar até escolher um modo
  }
  requestAnimationFrame(frame);
})();
