// Lógica do jogo (sem desenho): tabuleiro 8x8, sequências, pedras especiais, queda e embaralhar.
// Cada pedra é { id, t, s }: t = cor (0..6, ou -1 para a estrela), s = especial (veja S).
(function (root) {
  "use strict";

  const N = 8;
  const RAINBOW = -1;
  const S = { NONE: 0, ROW: 1, COL: 2, BOMB: 3, STAR: 4 };

  let nextId = 1;
  const gem = (t, s = 0) => ({ id: nextId++, t, s });
  const rnd = (n) => Math.floor(Math.random() * n);
  const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
  const key = (r, c) => r * N + c;
  const color = (g, r, c) => (inside(r, c) && g[r][c] ? g[r][c].t : -2);
  const emptyGrid = () => Array.from({ length: N }, () => Array(N).fill(null));

  function swap(g, a, b) {
    const x = g[a[0]][a[1]];
    g[a[0]][a[1]] = g[b[0]][b[1]];
    g[b[0]][b[1]] = x;
  }

  // ---------- sequências ----------
  function findRuns(g) {
    const runs = [];
    for (let pass = 0; pass < 2; pass++) {
      const h = pass === 0;
      for (let i = 0; i < N; i++) {
        let j = 0;
        while (j < N) {
          const t = h ? color(g, i, j) : color(g, j, i);
          let e = j + 1;
          if (t >= 0) while (e < N && (h ? color(g, i, e) : color(g, e, i)) === t) e++;
          if (t >= 0 && e - j >= 3) {
            const cells = [];
            for (let x = j; x < e; x++) cells.push(h ? [i, x] : [x, i]);
            runs.push({ dir: h ? "h" : "v", t, cells });
          }
          j = e;
        }
      }
    }
    return runs;
  }

  // junta sequências que se cruzam (formatos L, T, +) num grupo só
  function findGroups(g) {
    const runs = findRuns(g);
    const parent = runs.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map();
    runs.forEach((run, i) => run.cells.forEach(([r, c]) => {
      const k = key(r, c);
      if (owner.has(k)) parent[find(i)] = find(owner.get(k)); else owner.set(k, i);
    }));
    const byRoot = new Map();
    runs.forEach((run, i) => {
      const root = find(i);
      if (!byRoot.has(root)) byRoot.set(root, { runs: [], cells: new Map(), t: run.t });
      const gr = byRoot.get(root);
      gr.runs.push(run);
      run.cells.forEach(([r, c]) => gr.cells.set(key(r, c), [r, c]));
    });
    return [...byRoot.values()].map((gr) => ({ runs: gr.runs, t: gr.t, cells: [...gr.cells.values()] }));
  }

  function groupSpecial(gr) {
    const maxLen = Math.max(...gr.runs.map((r) => r.cells.length));
    const hasH = gr.runs.some((r) => r.dir === "h"), hasV = gr.runs.some((r) => r.dir === "v");
    if (maxLen >= 5) return S.STAR;
    if (hasH && hasV) return S.BOMB;
    if (maxLen === 4) return gr.runs[0].dir === "h" ? S.ROW : S.COL;
    return S.NONE;
  }

  // onde nasce a pedra especial: na pedra que o jogador moveu, senão no cruzamento, senão no meio
  function groupSpot(gr, prefer) {
    for (const p of prefer) if (gr.cells.some(([r, c]) => r === p[0] && c === p[1])) return p;
    if (gr.runs.length > 1) {
      const count = new Map();
      for (const run of gr.runs) for (const [r, c] of run.cells) count.set(key(r, c), (count.get(key(r, c)) || 0) + 1);
      for (const [r, c] of gr.cells) if (count.get(key(r, c)) > 1) return [r, c];
    }
    const run = gr.runs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
    return run.cells[Math.floor((run.cells.length - 1) / 2)];
  }

  // pontos por grupo: quanto maior a sequência, mais vale
  function groupPoints(n) {
    if (n <= 3) return 50;
    if (n === 4) return 120;
    if (n === 5) return 250;
    return 250 + (n - 5) * 120;
  }

  // ---------- planos de limpeza ----------
  const newPlan = () => ({ clear: new Map(), seen: new Set(), created: [], effects: [], groups: [], base: 0, bonus: 0 });

  function cellsOfColor(g, t) {
    const out = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (g[r][c] && g[r][c].t === t) out.push([r, c]);
    return out;
  }

  function mostCommonColor(g, plan) {
    const count = new Map();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const x = g[r][c];
      if (x && x.t >= 0 && !plan.clear.has(key(r, c))) count.set(x.t, (count.get(x.t) || 0) + 1);
    }
    let best = -1, n = 0;
    for (const [t, k] of count) if (k > n) { best = t; n = k; }
    return best;
  }

  // o que uma pedra especial atinge quando é acionada
  function trigger(g, plan, r, c, x) {
    const out = [];
    if (x.s === S.ROW) {
      plan.effects.push({ kind: "row", r, c });
      for (let i = 0; i < N; i++) out.push([r, i]);
    } else if (x.s === S.COL) {
      plan.effects.push({ kind: "col", r, c });
      for (let i = 0; i < N; i++) out.push([i, c]);
    } else if (x.s === S.BOMB) {
      plan.effects.push({ kind: "bomb", r, c, rad: 1, t: x.t });
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) out.push([r + dr, c + dc]);
    } else if (x.s === S.STAR) {
      const t = mostCommonColor(g, plan);
      const targets = t >= 0 ? cellsOfColor(g, t) : [];
      plan.effects.push({ kind: "color", r, c, t, targets });
      out.push(...targets);
    }
    return out;
  }

  // limpa as casas e dispara em cadeia as especiais atingidas; "protect" = casas onde nasce especial nova
  function expand(g, plan, seeds, protect) {
    const queue = seeds.slice();
    while (queue.length) {
      const [r, c] = queue.shift();
      if (!inside(r, c)) continue;
      const k = key(r, c);
      if (plan.seen.has(k)) continue;
      plan.seen.add(k);
      const x = g[r][c];
      if (!x) continue;
      if (!protect.has(k)) plan.clear.set(k, [r, c]);
      if (x.s) queue.push(...trigger(g, plan, r, c, x));
    }
  }

  function planMatches(g, groups, prefer = []) {
    const plan = newPlan();
    const protect = new Set();
    const inGroup = new Set();
    const seeds = [];
    for (const gr of groups) {
      const s = groupSpecial(gr);
      let spot = null;
      if (s) {
        spot = groupSpot(gr, prefer);
        protect.add(key(spot[0], spot[1]));
        plan.created.push({ r: spot[0], c: spot[1], t: s === S.STAR ? RAINBOW : gr.t, s });
      }
      const pts = groupPoints(gr.cells.length);
      plan.base += pts;
      plan.groups.push({ cells: gr.cells, spot, pts, t: gr.t, special: s });
      gr.cells.forEach(([r, c]) => inGroup.add(key(r, c)));
      seeds.push(...gr.cells);
    }
    expand(g, plan, seeds, protect);
    let extra = 0;
    for (const k of plan.clear.keys()) if (!inGroup.has(k)) extra++;
    plan.bonus = extra * 20;
    return plan;
  }

  const isLine = (s) => s === S.ROW || s === S.COL;
  const isCombo = (A, B) => A.s === S.STAR || B.s === S.STAR || (A.s > 0 && B.s > 0);

  // troca envolvendo especiais (já trocadas no tabuleiro): a pedra movida foi de "a" para "b"
  function planCombo(g, a, b) {
    const A = g[b[0]][b[1]], B = g[a[0]][a[1]];
    const plan = newPlan();
    const [r, c] = b;
    const seeds = [];
    const pre = ([pr, pc]) => { const k = key(pr, pc); plan.seen.add(k); plan.clear.set(k, [pr, pc]); };
    pre(a); pre(b);
    let bonus = 0;

    if (A.s === S.STAR && B.s === S.STAR) {
      plan.effects.push({ kind: "all", r, c });
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) seeds.push([i, j]);
      bonus = 2000;
    } else if (A.s === S.STAR || B.s === S.STAR) {
      const star = A.s === S.STAR ? b : a;
      const other = A.s === S.STAR ? B : A;
      const targets = cellsOfColor(g, other.t);
      if (other.s) {
        // estrela + especial: todas as pedras daquela cor viram especiais e explodem
        for (const [tr, tc] of targets) {
          const x = g[tr][tc];
          if (x !== other && !x.s) x.s = other.s === S.BOMB ? S.BOMB : Math.random() < 0.5 ? S.ROW : S.COL;
        }
        bonus = 800;
      } else bonus = 300;
      plan.effects.push({ kind: "color", r: star[0], c: star[1], t: other.t, targets });
      seeds.push(...targets);
    } else if (isLine(A.s) && isLine(B.s)) {
      plan.effects.push({ kind: "row", r, c }, { kind: "col", r, c });
      for (let i = 0; i < N; i++) seeds.push([r, i], [i, c]);
      bonus = 300;
    } else if (A.s === S.BOMB && B.s === S.BOMB) {
      plan.effects.push({ kind: "bomb", r, c, rad: 2, t: A.t });
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) seeds.push([r + dr, c + dc]);
      bonus = 500;
    } else {
      // linha + bomba: 3 linhas e 3 colunas
      for (let d = -1; d <= 1; d++) {
        if (inside(r + d, c)) plan.effects.push({ kind: "row", r: r + d, c });
        if (inside(r, c + d)) plan.effects.push({ kind: "col", r, c: c + d });
        for (let i = 0; i < N; i++) seeds.push([r + d, i], [i, c + d]);
      }
      bonus = 600;
    }
    expand(g, plan, seeds, new Set());
    plan.bonus = bonus + plan.clear.size * 20;
    return plan;
  }

  function applyClear(g, plan) {
    for (const [r, c] of plan.clear.values()) g[r][c] = null;
    for (const cr of plan.created) {
      const x = g[cr.r][cr.c];
      if (x) { x.t = cr.t; x.s = cr.s; }
    }
  }

  // pedras caem; novas entram por cima. Devolve os movimentos para animar.
  // luck (0..1, modo Deusa da Sorte): chance de cada pedra nova "escolher" uma cor que já fecha uma sequência
  function gravity(g, nTypes, luck = 0) {
    const moves = [];
    for (let c = 0; c < N; c++) {
      let w = N - 1;
      for (let r = N - 1; r >= 0; r--) {
        const x = g[r][c];
        if (!x) continue;
        if (w !== r) { g[w][c] = x; g[r][c] = null; moves.push({ gem: x, from: r, to: w, c }); }
        w--;
      }
      const k = w + 1;
      for (let r = w; r >= 0; r--) {
        const x = gem(rnd(nTypes));
        g[r][c] = x;
        moves.push({ gem: x, from: r - k, to: r, c, spawn: true });
      }
    }
    if (luck > 0) lucky(g, moves.filter((m) => m.spawn).map((m) => [m.to, m.c]), luck, nTypes);
    return moves;
  }

  function lucky(g, cells, luck, nTypes) {
    for (let i = cells.length - 1; i > 0; i--) { const j = rnd(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    for (const [r, c] of cells) {
      const x = g[r][c];
      if (x.s || Math.random() >= luck || matchAt(g, r, c)) continue;
      const old = x.t, good = [];
      for (let t = 0; t < nTypes; t++) {
        if (t === old) continue;
        x.t = t;
        if (matchAt(g, r, c)) good.push(t);
      }
      x.t = good.length ? good[rnd(good.length)] : old;
    }
  }

  // ---------- jogadas possíveis ----------
  function matchAt(g, r, c) {
    const t = color(g, r, c);
    if (t < 0) return false;
    let n = 1;
    for (let i = c - 1; color(g, r, i) === t; i--) n++;
    for (let i = c + 1; color(g, r, i) === t; i++) n++;
    if (n >= 3) return true;
    n = 1;
    for (let i = r - 1; color(g, i, c) === t; i--) n++;
    for (let i = r + 1; color(g, i, c) === t; i++) n++;
    return n >= 3;
  }

  function validSwap(g, a, b) {
    if (!inside(a[0], a[1]) || !inside(b[0], b[1])) return false;
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return false;
    const A = g[a[0]][a[1]], B = g[b[0]][b[1]];
    if (!A || !B) return false;
    if (isCombo(A, B)) return true;
    swap(g, a, b);
    const ok = matchAt(g, a[0], a[1]) || matchAt(g, b[0], b[1]);
    swap(g, a, b);
    return ok;
  }

  function allMoves(g) {
    const out = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (c + 1 < N && validSwap(g, [r, c], [r, c + 1])) out.push([[r, c], [r, c + 1]]);
      if (r + 1 < N && validSwap(g, [r, c], [r + 1, c])) out.push([[r, c], [r + 1, c]]);
    }
    return out;
  }

  function findMove(g) {
    const m = allMoves(g);
    return m.length ? m[rnd(m.length)] : null;
  }

  function newBoard(nTypes) {
    for (;;) {
      const g = emptyGrid();
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        let t;
        do t = rnd(nTypes);
        while ((c >= 2 && g[r][c - 1].t === t && g[r][c - 2].t === t) ||
               (r >= 2 && g[r - 1][c].t === t && g[r - 2][c].t === t));
        g[r][c] = gem(t);
      }
      if (allMoves(g).length >= 3) return g;
    }
  }

  // embaralha mantendo as mesmas pedras (e especiais), sem sequências prontas e com jogada possível
  function shuffle(g, nTypes) {
    const gems = g.flat();
    for (let tries = 0; tries < 400; tries++) {
      for (let i = gems.length - 1; i > 0; i--) { const j = rnd(i + 1); [gems[i], gems[j]] = [gems[j], gems[i]]; }
      gems.forEach((x, i) => { g[Math.floor(i / N)][i % N] = x; });
      if (!findRuns(g).length && allMoves(g).length) return;
    }
    const fresh = newBoard(nTypes);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const old = g[r][c];
      old.t = fresh[r][c].t; old.s = 0;
    }
  }

  const serialize = (g) => g.map((row) => row.map((x) => [x.t, x.s]));
  function deserialize(d) {
    if (!Array.isArray(d) || d.length !== N) return null;
    const g = emptyGrid();
    for (let r = 0; r < N; r++) {
      if (!Array.isArray(d[r]) || d[r].length !== N) return null;
      for (let c = 0; c < N; c++) {
        const v = d[r][c];
        if (!Array.isArray(v) || !Number.isInteger(v[0]) || !Number.isInteger(v[1])) return null;
        g[r][c] = gem(v[0], v[1]);
      }
    }
    return g;
  }

  const api = { N, S, RAINBOW, inside, key, swap, findRuns, findGroups, planMatches, planCombo, isCombo,
                applyClear, gravity, validSwap, allMoves, findMove, newBoard, shuffle, serialize, deserialize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GemCore = api;
})(this);
