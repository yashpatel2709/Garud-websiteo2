/* GARUD safe-path planner, ported line for line from the Python project:
 *   garud_map/grid.py     SafetyGrid (block radius = clearance + half a cell diagonal,
 *                         cost 1 + k_clear * cell / margin near mines)
 *   garud_map/planner.py  A* on 8 moves, no corner cutting, goal = any exit-strip cell,
 *                         then greedy line-of-sight smoothing with exact segment checks
 *   garud_map/guide.py    look-ahead target that never crosses a safety circle
 * Works in the browser (window.GarudPlan) and in Node (module.exports) so it can be tested.
 */
(function (root) {
  const SQ2 = Math.SQRT2;
  const MOVES = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

  class Grid {
    constructor(o = {}) {
      this.length = o.length ?? 40; this.width = o.width ?? 10; this.cell = o.cell ?? 0.2;
      this.clearance = o.clearance ?? 1.0; this.startDepth = o.startDepth ?? 1; this.exitDepth = o.exitDepth ?? 1;
      this.kClear = o.kClear ?? 0.3;
      this.nx = Math.round(this.length / this.cell); this.ny = Math.round(this.width / this.cell);
      this.blockR = this.clearance + this.cell * SQ2 / 2;
      this.blocked = new Uint8Array(this.nx * this.ny);
      this.cost = new Float64Array(this.nx * this.ny).fill(1);
      this.mines = [];
    }
    id(i, j) { return i * this.ny + j; }
    setMines(ms) {
      this.mines = ms.map(m => [m[0], m[1]]);
      const c = this.cell;
      for (let i = 0; i < this.nx; i++) for (let j = 0; j < this.ny; j++) {
        const x = (i + 0.5) * c, y = (j + 0.5) * c;
        let d = Infinity;
        for (const [mx, my] of this.mines) d = Math.min(d, Math.hypot(x - mx, y - my));
        const k = this.id(i, j), b = d < this.blockR;
        this.blocked[k] = b ? 1 : 0;
        const margin = Math.max(d - this.blockR, 0) + c / 2;
        this.cost[k] = b ? Infinity : (this.kClear > 0 ? 1 + this.kClear * (c / margin) : 1);
      }
    }
    toCell(x, y) {
      return [Math.min(Math.max(Math.floor(x / this.cell), 0), this.nx - 1),
              Math.min(Math.max(Math.floor(y / this.cell), 0), this.ny - 1)];
    }
    toM(i, j) { return [(i + 0.5) * this.cell, (j + 0.5) * this.cell]; }
    inside(x, y) { return x >= 0 && x <= this.length && y >= 0 && y <= this.width; }
    isExit(i) { return (i + 0.5) * this.cell >= this.length - this.exitDepth; }
    exitX() { return this.length - this.exitDepth; }
    clearanceAt(x, y) {
      let d = Infinity;
      for (const [mx, my] of this.mines) d = Math.min(d, Math.hypot(x - mx, y - my));
      return d;
    }
    segDist(a, b, m) {
      const abx = b[0] - a[0], aby = b[1] - a[1], L2 = abx * abx + aby * aby;
      const t = L2 > 0 ? Math.min(1, Math.max(0, ((m[0] - a[0]) * abx + (m[1] - a[1]) * aby) / L2)) : 0;
      return Math.hypot(m[0] - (a[0] + t * abx), m[1] - (a[1] + t * aby));
    }
    segClear(a, b, min = this.clearance) {
      if (!this.inside(a[0], a[1]) || !this.inside(b[0], b[1])) return false;
      for (const m of this.mines) if (this.segDist(a, b, m) < min) return false;
      return true;
    }
    pathMinClear(pts) {
      let best = Infinity;
      if (!this.mines.length || !pts.length) return best;
      const segs = pts.length > 1 ? pts.slice(1).map((p, k) => [pts[k], p]) : [[pts[0], pts[0]]];
      for (const [a, b] of segs) for (const m of this.mines) best = Math.min(best, this.segDist(a, b, m));
      return best;
    }
  }

  // Small binary heap on [f, g, i, j]
  class Heap {
    constructor() { this.a = []; }
    get size() { return this.a.length; }
    push(v) {
      const a = this.a; a.push(v); let n = a.length - 1;
      while (n > 0) { const p = (n - 1) >> 1; if (a[p][0] <= a[n][0]) break; [a[p], a[n]] = [a[n], a[p]]; n = p; }
    }
    pop() {
      const a = this.a, top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last; let n = 0;
        for (;;) {
          const l = 2 * n + 1, r = l + 1; let s = n;
          if (l < a.length && a[l][0] < a[s][0]) s = l;
          if (r < a.length && a[r][0] < a[s][0]) s = r;
          if (s === n) break; [a[s], a[n]] = [a[n], a[s]]; n = s;
        }
      }
      return top;
    }
  }

  function startCell(g, p) {
    const x = Math.min(Math.max(p[0], 0), g.length), y = Math.min(Math.max(p[1], 0), g.width);
    const [i, j] = g.toCell(x, y), adjusted = !g.inside(p[0], p[1]);
    if (!g.blocked[g.id(i, j)]) return [[i, j], adjusted];
    let best = null, bd = Infinity;
    for (let a = 0; a < g.nx; a++) for (let b = 0; b < g.ny; b++) {
      if (g.blocked[g.id(a, b)]) continue;
      const d = Math.hypot(a - i, b - j);
      if (d < bd) { bd = d; best = [a, b]; }
    }
    return [best, true];
  }

  function smooth(g, pts) {
    if (pts.length <= 2) return pts.slice();
    const out = [pts[0]]; let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !g.segClear(pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }

  // opts.heuristic === false turns A* into Dijkstra (same route cost, more cells searched); the
  // default is the A* of garud_map/planner.py, checked by tests/check_planner_port.py.
  function plan(g, start, opts = {}) {
    const t0 = (root.performance || Date).now();
    const [s, adjusted] = startCell(g, start);
    const done = r => Object.assign(r, { ms: (root.performance || Date).now() - t0, startAdjusted: adjusted });
    if (!s) return done({ ok: false, reason: 'no free cell anywhere near the start', points: [], expanded: 0, closed: null });
    const c = g.cell, exitX = g.exitX();
    const h = opts.heuristic === false ? () => 0 : (i) => Math.max(0, exitX - (i + 0.5) * c);
    const N = g.nx * g.ny, gs = new Float64Array(N).fill(Infinity), par = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N), open = new Heap();
    const order = opts.order ? new Int32Array(N) : null;   // opts.order: keep the expansion order (for animation only)
    const sk = g.id(s[0], s[1]); gs[sk] = 0; open.push([h(s[0]), 0, s[0], s[1]]);
    let goal = -1, expanded = 0;
    while (open.size) {
      const [, gc, ci, cj] = open.pop(), ck = g.id(ci, cj);
      if (closed[ck]) continue;
      closed[ck] = 1; if (order) order[expanded] = ck; expanded++;
      if (g.isExit(ci)) { goal = ck; break; }
      for (const [di, dj, st] of MOVES) {
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.ny) continue;
        const nk = g.id(ni, nj);
        if (g.blocked[nk]) continue;
        if (di && dj && (g.blocked[g.id(ci + di, cj)] || g.blocked[g.id(ci, cj + dj)])) continue;
        const ng = gc + st * c * 0.5 * (g.cost[ck] + g.cost[nk]);
        if (ng < gs[nk]) { gs[nk] = ng; par[nk] = ck; open.push([ng + h(ni), ng, ni, nj]); }
      }
    }
    const ord = order ? order.subarray(0, expanded) : undefined;
    if (goal < 0) return done({ ok: false, reason: 'NO SAFE PATH: mines close off every route to the exit', points: [], expanded, closed, order: ord });
    const cells = [];
    for (let k = goal; k >= 0; k = par[k]) cells.push(k);
    cells.reverse();
    const raw = cells.map(k => g.toM(Math.floor(k / g.ny), k % g.ny));
    const points = smooth(g, raw);
    return done({ ok: true, reason: 'ok', points, raw, length: pathLength(points), minClear: g.pathMinClear(points), expanded, closed, order: ord });
  }

  function pathLength(p) { let s = 0; for (let k = 1; k < p.length; k++) s += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); return s; }

  function pointAt(p, s) {
    if (s <= 0) return p[0].slice();
    for (let k = 1; k < p.length; k++) {
      const L = Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
      if (s <= L) { const t = L ? s / L : 0; return [p[k - 1][0] + t * (p[k][0] - p[k - 1][0]), p[k - 1][1] + t * (p[k][1] - p[k - 1][1])]; }
      s -= L;
    }
    return p[p.length - 1].slice();
  }

  // distance from q to the path, and how far along the path its foot is
  function project(p, q) {
    let best = Infinity, along = 0, acc = 0;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1], b = p[k], abx = b[0] - a[0], aby = b[1] - a[1], L2 = abx * abx + aby * aby, L = Math.sqrt(L2);
      const t = L2 ? Math.min(1, Math.max(0, ((q[0] - a[0]) * abx + (q[1] - a[1]) * aby) / L2)) : 0;
      const d = Math.hypot(q[0] - (a[0] + t * abx), q[1] - (a[1] + t * aby));
      if (d < best) { best = d; along = acc + t * L; }
      acc += L;
    }
    return { d: best, along };
  }

  // guide.py _safe_target: shrink the look-ahead until the straight walk is safe
  function safeTarget(g, q, pts, along, look) {
    for (let s = look; s > 0.02; s -= 0.05) {
      const t = pointAt(pts, along + s);
      if (g.segClear(q, t, g.clearance)) return t;
    }
    return pointAt(pts, along);
  }

  const api = { Grid, plan, smooth, pathLength, pointAt, project, safeTarget };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GarudPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
