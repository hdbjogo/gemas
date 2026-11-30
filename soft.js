// Física de gelatina para as pedras (estilo Gelatina). Só visual: a regra do jogo continua no grid
// (game-core.js). Cada pedra é uma "almofada" mole do tamanho da casa: cai com gravidade, bate, amassa,
// empurra as vizinhas e é puxada (com força limitada) para o centro da sua casa. Unidade = 1 casa.
(function (root) {
  "use strict";

  const DT = 1 / 120;
  const P = {
    gravity: 60,       // casas/s²
    damping: 0.992,
    stiffness: 0.22,   // volta ao formato
    upright: 0.8,      // fração do giro que sobra a cada passo (puxa para ficar em pé)
    iterations: 2,
    friction: 0.15,
    maxStep: 0.16,     // casas por passo (≈ 19 casas/s)
    spacing: 0.94,     // distância mínima entre centros na mesma coluna (amassa até aqui, nunca atravessa)
    homeX: 0.03,       // empurrão lateral máximo para a coluna (por passo de restrição)
    homeY: 0.012,      // ajuste vertical fino perto da casa
    support: 0.03,     // abaixo da casa (amassada pelo peso/impacto): volta para cima com esta força
    restWeight: 3,     // pedra parada é mais pesada nas colisões
    sleepSpeed: 0.004, // casas por passo
    sleepNear: 0.04,   // distância da casa para dormir
  };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // contorno arredondado (quadrado de cantos bem redondos) + anel interno + centro
  const HW = 0.47, HH = 0.5, OUT = 12;
  const REST = (() => {
    const pts = [];
    for (let i = 0; i < OUT; i++) {
      const t = (i / OUT) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      pts.push(Math.sign(c) * Math.pow(Math.abs(c), 0.5) * HW, Math.sign(s) * Math.pow(Math.abs(s), 0.5) * HH);
    }
    for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; pts.push(Math.cos(t) * 0.24, Math.sin(t) * 0.26); }
    pts.push(0, 0);
    return Float64Array.from(pts);
  })();
  const NP = REST.length / 2;
  // (Σ q qᵀ)⁻¹ para extrair a deformação (matriz afim) do corpo
  const AQQ = (() => {
    let a = 0, b = 0, d = 0;
    for (let i = 0; i < NP; i++) { const x = REST[2 * i], y = REST[2 * i + 1]; a += x * x; b += x * y; d += y * y; }
    const det = a * d - b * b;
    return [d / det, -b / det, -b / det, a / det];
  })();

  function pointIn(b, x, y) {
    const p = b.pos;
    let inside = false;
    for (let k = 0, l = OUT - 1; k < OUT; l = k++) {
      const xi = p[2 * k], yi = p[2 * k + 1], xj = p[2 * l], yj = p[2 * l + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  class SoftWorld {
    constructor(size) {
      this.size = size;
      this.bodies = new Map();   // pedra → corpo
      this.time = 0;
      this.acc = 0;
    }

    add(gem, cx, cy) {
      const pos = new Float64Array(NP * 2);
      for (let i = 0; i < NP; i++) { pos[2 * i] = cx + REST[2 * i]; pos[2 * i + 1] = cy + REST[2 * i + 1]; }
      const b = { gem, pos, prev: Float64Array.from(pos), cx, cy, angle: 0, hx: cx, hy: cy,
                  aabb: [0, 0, 0, 0], held: false, asleep: false, calm: 0, vy: 0, A: [1, 0, 0, 1] };
      this.bodies.set(gem, b);
      this.aabb(b);
      return b;
    }
    remove(gem) { this.bodies.delete(gem); }
    get(gem) { return this.bodies.get(gem); }

    setHome(gem, r, c) {
      const b = this.bodies.get(gem);
      if (!b) return;
      if (b.hx !== c + 0.5 || b.hy !== r + 0.5) { b.hx = c + 0.5; b.hy = r + 0.5; this.wake(b); }
    }
    wake(b) { b.asleep = false; b.calm = 0; }

    // segura (cinemático): a pedra segue a animação e atravessa as outras (trocas, embaralhar)
    hold(gem, on) {
      const b = this.bodies.get(gem);
      if (!b) return;
      b.held = on;
      this.wake(b);
      if (!on) b.prev.set(b.pos);
    }
    moveHeld(gem, cx, cy) {
      const b = this.bodies.get(gem);
      if (!b || !b.held) return;
      const dx = cx - b.cx, dy = cy - b.cy;
      for (let i = 0; i < NP; i++) { b.pos[2 * i] += dx; b.pos[2 * i + 1] += dy; }
      b.prev.set(b.pos);
      b.cx = cx; b.cy = cy;
      this.aabb(b);
    }
    impulse(gem, vx, vy) {
      const b = this.bodies.get(gem);
      if (!b || b.held) return;
      for (let i = 0; i < NP; i++) { b.prev[2 * i] -= vx * DT; b.prev[2 * i + 1] -= vy * DT; }
      this.wake(b);
    }
    // amassadinha (ex.: ao terminar uma troca): achata e alarga, depois volta sozinha
    squash(gem, k) {
      const b = this.bodies.get(gem);
      if (!b || b.held) return;
      for (let i = 0; i < NP; i++) {
        const x = b.pos[2 * i] - b.cx, y = b.pos[2 * i + 1] - b.cy;
        b.pos[2 * i] = b.cx + x * (1 + k); b.pos[2 * i + 1] = b.cy + y * (1 - k);
      }
      b.prev.set(b.pos);
      this.wake(b);
    }

    aabb(b) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < OUT; i++) {
        const x = b.pos[2 * i], y = b.pos[2 * i + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      b.aabb[0] = x0; b.aabb[1] = y0; b.aabb[2] = x1; b.aabb[3] = y1;
    }

    match(b) {
      const p = b.pos, n = NP;
      let cx = 0, cy = 0;
      for (let i = 0; i < n; i++) { cx += p[2 * i]; cy += p[2 * i + 1]; }
      cx /= n; cy /= n;
      let sc = 0, ss = 0, a00 = 0, a01 = 0, a10 = 0, a11 = 0;
      for (let i = 0; i < n; i++) {
        const px = p[2 * i] - cx, py = p[2 * i + 1] - cy, qx = REST[2 * i], qy = REST[2 * i + 1];
        sc += qx * px + qy * py; ss += qx * py - qy * px;
        a00 += px * qx; a01 += px * qy; a10 += py * qx; a11 += py * qy;
      }
      b.cx = cx; b.cy = cy;
      // deformação para o desenho: A = Apq · Aqq⁻¹ (limitada para não exagerar)
      const A = b.A;
      A[0] = clamp(a00 * AQQ[0] + a01 * AQQ[2], 0.55, 1.5); A[1] = clamp(a10 * AQQ[0] + a11 * AQQ[2], -0.45, 0.45);
      A[2] = clamp(a00 * AQQ[1] + a01 * AQQ[3], -0.45, 0.45); A[3] = clamp(a10 * AQQ[1] + a11 * AQQ[3], 0.55, 1.5);
      const a = Math.atan2(ss, sc) * P.upright;
      b.angle = a;
      // casa: puxa para a coluna (limitado) e, perto dela, ajusta a altura bem de leve
      let gx = cx + clamp(b.hx - cx, -P.homeX, P.homeX), gy = cy;
      if (cy > b.hy) gy -= Math.min(cy - b.hy, P.support);          // apoiada na casa: não afunda
      else if (b.hy - cy < 0.3) gy += Math.min(b.hy - cy, P.homeY); // chegando: assenta de leve
      const c = Math.cos(a), s = Math.sin(a), k = P.stiffness;
      for (let i = 0; i < n; i++) {
        const qx = REST[2 * i], qy = REST[2 * i + 1];
        p[2 * i] += (gx + c * qx - s * qy - p[2 * i]) * k;
        p[2 * i + 1] += (gy + s * qx + c * qy - p[2 * i + 1]) * k;
      }
    }

    walls(b) {
      const p = b.pos, q = b.prev, N = this.size;
      for (let i = 0; i < NP; i++) {
        const xi = 2 * i, yi = xi + 1;
        if (p[xi] < 0) { p[xi] = 0; q[yi] = p[yi] - (p[yi] - q[yi]) * (1 - P.friction); }
        else if (p[xi] > N) { p[xi] = N; q[yi] = p[yi] - (p[yi] - q[yi]) * (1 - P.friction); }
        if (p[yi] > N) { p[yi] = N; q[xi] = p[xi] - (p[xi] - q[xi]) * (1 - P.friction); }
      }
    }

    weight(b) { return b.asleep || b.calm > 0.15 ? 1 / P.restWeight : 1; }

    // mesma coluna: empurra os corpos inteiros para manter a distância mínima entre centros
    spacer(A, B) {
      if (Math.abs(A.cx - B.cx) > 0.6) return false;
      const dy = B.cy - A.cy, gap = P.spacing - Math.abs(dy);
      if (gap <= 0) return false;
      const ma = this.weight(A), mb = this.weight(B), dir = dy >= 0 ? 1 : -1;
      const sa = -dir * gap * ma / (ma + mb), sb = dir * gap * mb / (ma + mb);
      for (let i = 0; i < NP; i++) { A.pos[2 * i + 1] += sa; B.pos[2 * i + 1] += sb; }
      A.cy += sa; B.cy += sb;
      // tira a velocidade de aproximação (sem quicar)
      for (const [X, sgn] of [[A, -dir], [B, dir]]) {
        for (let i = 0; i < NP; i++) {
          const v = X.pos[2 * i + 1] - X.prev[2 * i + 1];
          if (v * sgn < 0) X.prev[2 * i + 1] = X.pos[2 * i + 1] - v * 0.3;
        }
      }
      return true;
    }

    collide(A, B) {
      const pa = A.pos, qa = A.prev, pb = B.pos;
      const x0 = B.aabb[0], y0 = B.aabb[1], x1 = B.aabb[2], y1 = B.aabb[3];
      const ma = this.weight(A), mb = this.weight(B), wa = ma / (ma + mb), wb = mb / (ma + mb);
      let hit = false;
      for (let t = 0; t < OUT; t++) {
        const x = pa[2 * t], y = pa[2 * t + 1];
        if (x < x0 || x > x1 || y < y0 || y > y1 || !pointIn(B, x, y)) continue;
        let best = Infinity, bk = 0, bt = 0, cxp = 0, cyp = 0;
        for (let k = 0; k < OUT; k++) {
          const c2 = (k + 1) % OUT, ax = pb[2 * k], ay = pb[2 * k + 1], ex = pb[2 * c2] - ax, ey = pb[2 * c2 + 1] - ay;
          const u = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1e-9), 0, 1);
          const px = ax + ex * u, py = ay + ey * u, d = (px - x) * (px - x) + (py - y) * (py - y);
          if (d < best) { best = d; bk = k; bt = u; cxp = px; cyp = py; }
        }
        const dx = cxp - x, dy = cyp - y;
        pa[2 * t] += dx * wa; pa[2 * t + 1] += dy * wa;
        const e1 = (bk + 1) % OUT, s = wb / ((1 - bt) * (1 - bt) + bt * bt);
        pb[2 * bk] -= dx * (1 - bt) * s; pb[2 * bk + 1] -= dy * (1 - bt) * s;
        pb[2 * e1] -= dx * bt * s; pb[2 * e1 + 1] -= dy * bt * s;
        const dl = Math.sqrt(dx * dx + dy * dy) || 1e-9, nx = dx / dl, ny = dy / dl;
        let vx = pa[2 * t] - qa[2 * t], vy = pa[2 * t + 1] - qa[2 * t + 1];
        const vn = vx * nx + vy * ny;
        vx = (vx - vn * nx) * (1 - P.friction) + vn * nx; vy = (vy - vn * ny) * (1 - P.friction) + vn * ny;
        qa[2 * t] = pa[2 * t] - vx; qa[2 * t + 1] = pa[2 * t + 1] - vy;
        hit = true;
      }
      return hit;
    }

    step() {
      this.time += DT;
      const list = [...this.bodies.values()];
      const g = P.gravity * DT * DT, ms = P.maxStep;
      for (const b of list) {
        if (b.held || b.asleep) continue;
        const p = b.pos, q = b.prev;
        for (let i = 0; i < NP; i++) {
          const vx = clamp((p[2 * i] - q[2 * i]) * P.damping, -ms, ms);
          const vy = clamp((p[2 * i + 1] - q[2 * i + 1]) * P.damping + g, -ms, ms);
          q[2 * i] = p[2 * i]; q[2 * i + 1] = p[2 * i + 1];
          p[2 * i] += vx; p[2 * i + 1] += vy;
        }
      }
      const live = list.filter((b) => !b.held);
      // pares: só pedras em colunas vizinhas e com caixas se tocando
      live.sort((a, b) => a.hx - b.hx);
      for (let it = 0; it < P.iterations; it++) {
        for (const b of live) { if (b.asleep) continue; this.match(b); this.walls(b); this.aabb(b); }
        for (let i = 0; i < live.length; i++) {
          const A = live[i];
          for (let j = i + 1; j < live.length; j++) {
            const B = live[j];
            if (B.hx - A.hx > 1.01) break;
            if (A.asleep && B.asleep) continue;
            const sp = this.spacer(A, B);
            if (A.aabb[0] > B.aabb[2] || A.aabb[2] < B.aabb[0] || A.aabb[1] > B.aabb[3] || A.aabb[3] < B.aabb[1]) continue;
            const h1 = this.collide(A, B), h2 = this.collide(B, A);
            if (h1 || h2 || sp) {
              // pedra dormindo atingida por uma acordada que está se mexendo: acorda
              if (A.asleep && !B.asleep && B.calm < 0.1) this.wake(A);
              if (B.asleep && !A.asleep && A.calm < 0.1) this.wake(B);
              this.aabb(A); this.aabb(B);
            }
          }
        }
      }
      // sono: parada perto da casa por um tempinho
      for (const b of live) {
        if (b.asleep) continue;
        let v = 0;
        for (let i = 0; i < NP; i++) v = Math.max(v, Math.abs(b.pos[2 * i] - b.prev[2 * i]) + Math.abs(b.pos[2 * i + 1] - b.prev[2 * i + 1]));
        b.vy = (b.pos[2 * (NP - 1) + 1] - b.prev[2 * (NP - 1) + 1]) / DT;
        const near = Math.abs(b.cx - b.hx) < P.sleepNear && Math.abs(b.cy - b.hy) < P.sleepNear;
        b.calm = v < P.sleepSpeed && near ? b.calm + DT : 0;
        if (b.calm > 0.35) {
          b.asleep = true;
          b.prev.set(b.pos);
        }
      }
    }

    update(dt) {
      this.acc = Math.min(this.acc + dt, 10 * DT);
      while (this.acc >= DT) { this.step(); this.acc -= DT; }
    }

    // todas (menos as seguradas) perto da casa e quase paradas
    settled(tol = 0.12) {
      for (const b of this.bodies.values()) {
        if (b.held) continue;
        if (b.asleep) continue;
        if (Math.abs(b.cx - b.hx) > tol || Math.abs(b.cy - b.hy) > tol || Math.abs(b.vy) > 1.2) return false;
      }
      return true;
    }
  }

  const api = { SoftWorld, P, DT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GemSoft = api;
})(this);
