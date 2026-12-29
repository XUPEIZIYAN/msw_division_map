/* Data loading. All files are read with script tags, so index.html opens without a server. */
window.MSW = window.MSW || {};
(() => {
  'use strict';
  const M = window.MSW, bin = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  /* The version in index.html is passed on to the data files, so browsers do not keep old copies */
  const version = (document.currentScript.src.split('?')[1] || '');
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src + (version && '?' + version); s.onload = () => { s.remove(); ok(); }; s.onerror = () => no(new Error('Could not read ' + src)); document.head.appendChild(s); });
  M.MATS = [['dry', 'Paper, plastics, metals', '#1c5cab'], ['food', 'Food waste', '#eb6834'], ['glass', 'Glass', '#00a888'], ['cloth', 'Clothes', '#7a5cd6'], ['elec', 'Electrical items', '#c99700']];
  M.matName = Object.fromEntries(M.MATS.map(m => [m[0], m[1]])); M.matLow = { dry: 'paper, plastics or metals', food: 'food waste', glass: 'glass', cloth: 'clothes', elec: 'electrical items' }; M.matBit = { dry: 1, food: 2, glass: 4, cloth: 8, elec: 16 };
  M.SHARE = { dry: .1035, food: .335, glass: .0184, cloth: .036, elec: .0132 };
  M.GCOL = ['#1c5cab', '#eb6834', '#00a888', '#7a5cd6', '#c99700'];
  M.load = async () => {
    await Promise.all(['attrs', 'charts', 'land', 'points'].map(f => load('data/' + f + '.js')));
    const T = { u1: Uint8Array, u2: Uint16Array, f4: Float32Array }, A = M.attrs, C = A.cols, B = M.B = { n: A.n };
    for (const k in C) B[k] = new T[C[k][0]](bin(C[k][1]).buffer);
    A.cols = null; B.lng = new Float64Array(A.n); B.la = new Float64Array(A.n);
    for (let i = 0; i < A.n; i++) { B.lng[i] = 113.8 + B.lon[i] / 1e5; B.la[i] = 22.1 + B.lat[i] / 1e5; }
    M.dcStart = A.dc.map((_, d) => B.dc.indexOf(d)); M.dcStart.push(A.n);
    M.dcBox = A.dc.map((_, d) => { const b = [180, 90, -180, -90]; for (let i = M.dcStart[d]; i < M.dcStart[d + 1]; i++) { b[0] = Math.min(b[0], B.lng[i]); b[1] = Math.min(b[1], B.la[i]); b[2] = Math.max(b[2], B.lng[i]); b[3] = Math.max(b[3], B.la[i]); } return b; });
    const cnt = {}; for (let i = 0; i < A.n; i++) { const h = B.hma[i]; (cnt[h] = cnt[h] || new Float64Array(18))[B.dc[i]] += B.pop[i] + .01; }
    M.hmaDcs = A.hma.map((_, h) => cnt[h] ? [...cnt[h].keys()].filter(d => cnt[h][d] > 0) : []);
    M.hmaDc = A.hma.map((_, h) => cnt[h] ? cnt[h].indexOf(Math.max(...cnt[h])) : -1);
  };
  M.time = (m, i) => { const v = M.B['t' + m][i]; return v === 65535 ? Infinity : v / 10; };
  M.name = i => M.attrs.names[M.B.nm[i]] || M.attrs.bg[M.B.bg[i]].replace(/^\((?:[^()]|\([^()]*\))*\)\s*/, '') || (M.B.grp[i] === 4 ? 'Village house' : 'Unnamed building');
  M.newly = (i, k, tps) => { const B = M.B; return B.tfood[i] > 100 && ((B.rk[i] > 0 && B.rk[i] <= k) || (tps && B.grp[i] === 1)); };
  /* Building outlines: one file per district, loaded on first use */
  const cache = {};
  M.polys = d => cache[d] || (cache[d] = (async () => {
    const c = M.attrs.dc[d].c; await load('data/geom_' + c + '.js');
    const b = bin(M.geom[c]); delete M.geom[c]; let p = 0;
    const rd = () => { let r = 0, s = 1, v; do { v = b[p++]; r += (v & 127) * s; s *= 128; } while (v & 128); return r % 2 ? -(r + 1) / 2 : r / 2; };
    const out = []; let x = 114000000, y = 22300000;
    for (let i = M.dcStart[d]; i < M.dcStart[d + 1]; i++) {
      const np = rd(), polys = [];
      for (let a = 0; a < np; a++) { const nr = rd(), rings = []; for (let r = 0; r < nr; r++) { const nv = rd(), ring = []; for (let v = 0; v < nv; v++) { x += rd(); y += rd(); ring.push([x / 1e6, y / 1e6]); } ring.push(ring[0]); rings.push(ring); } polys.push(rings); }
      out.push(polys);
    }
    return out;
  })());
  /* Totals for any area. sel: {dc, hma}. A housing market area is always taken whole, even across districts. */
  M.stats = (sel, mat, k, tps) => {
    const B = M.B, t = B['t' + mat], one = sel.dc >= 0 && !(sel.hma >= 0), a = one ? M.dcStart[sel.dc] : 0, z = one ? M.dcStart[sel.dc + 1] : B.n, H = new Float64Array(601), sh = M.SHARE[mat];
    const g = Array.from({ length: 5 }, () => ({ pop: 0, w5: 0, w10: 0, plan: 0, out: 0 })), o = { pop: 0, w: 0, n: 0, w5: 0, w10: 0, plan: 0, out: 0, outPlan: 0, g, hist: H };
    for (let i = a; i < z; i++) {
      const p = B.pop[i]; if (!p || (sel.hma >= 0 && B.hma[i] !== sel.hma)) continue;
      const q = g[B.grp[i]], v = t[i], w = B.w[i] / 10000; o.pop += p; o.w += w; o.n++; q.pop += p; H[Math.min(600, v)] += p;
      if (v <= 50) { o.w5 += p; q.w5 += p; }
      if (v <= 100) { o.w10 += p; q.w10 += p; o.plan += p; q.plan += p; }
      else { o.out += w * sh; q.out += w * sh; if (mat === 'food' && M.newly(i, k, tps)) { o.plan += p; q.plan += p; } else o.outPlan += w * sh; }
    }
    let c = 0; o.med = NaN; for (let j = 0; j <= 600; j++) { c += H[j]; if (c >= o.pop / 2 && o.pop) { o.med = j / 10; break; } }
    return o;
  };
})();
