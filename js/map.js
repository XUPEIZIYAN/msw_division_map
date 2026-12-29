/* Map. MapLibre handles zoom, tilt and extrusion. The basemap uses Lands Department tiles; offline, only district limits are drawn. */
(() => {
  'use strict';
  const M = window.MSW, K = M.K = {}, TIME = ['#184f95', '#3987e5', '#9ec5f4', '#f7aba4', '#e14c4a', '#902123'], SEQ = ['#cde2fb', '#86b6ef', '#3987e5', '#1c5cab', '#0d366b'], NONE = '#d6d9d3', TILE = 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/';
  const PLAN = ['#b9d3ea', '#00a888', '#902123'];
  let map, S, accBreaks = {}; const loaded = new Set(), HK = [[113.83, 22.19], [114.41, 22.56]];
  const step = (g, cols, br) => ['step', g, cols[0], ...br.flatMap((b, i) => [b, cols[i + 1]])];
  const T_BR = [30.5, 50.5, 100.5, 150.5, 200.5], W_BR = [10, 50, 200, 500];
  K.TIME = TIME; K.SEQ = SEQ; K.PLAN = PLAN;
  K.breaks = m => { if (!accBreaks[m]) { const a = M.B['a' + m], v = []; for (let i = 0; i < a.length; i += 3) if (a[i] > 0 && M.B.pop[i]) v.push(a[i]); v.sort((x, y) => x - y); accBreaks[m] = [.25, .5, .75].map(q => +v[Math.floor(v.length * q)].toPrecision(2)); } return accBreaks[m]; };
  function color() {
    const m = S.mat; let c;
    if (S.metric === 'time') c = step(['get', 't' + m], TIME, T_BR);
    else if (S.metric === 'acc') c = step(['get', 'a' + m], ['#e9d8d4', ...SEQ.slice(1)], [1e-9, ...K.breaks(m)]);
    else if (S.metric === 'waste') c = step(['get', 'w'], SEQ, W_BR);
    else if (S.metric === 'type') c = ['match', ['get', 'grp'], 0, M.GCOL[0], 1, M.GCOL[1], 2, M.GCOL[2], 3, M.GCOL[3], M.GCOL[4]];
    else c = ['case', ['<=', ['get', 'tfood'], 100], PLAN[0], ['any', ['all', ['>', ['get', 'rk'], 0], ['<=', ['get', 'rk'], S.k]], ['all', S.tps, ['==', ['get', 'grp'], 1]]], PLAN[1], PLAN[2]];
    return ['case', ['==', ['get', 'pop'], 0], NONE, c];
  }
  const colSel = () => ['case', ['boolean', ['feature-state', 'sel'], false], '#ffc21a', color()];
  const grpF = () => ['in', ['get', 'grp'], ['literal', [...S.groups]]];
  const props = i => { const B = M.B, p = { grp: B.grp[i], pop: B.pop[i], w: B.w[i] / 10, rk: B.rk[i], h: B.h[i] / 10, dc: B.dc[i] }; for (const [m] of M.MATS) { p['t' + m] = B['t' + m][i]; p['a' + m] = B['a' + m][i]; } return p; };
  const fc = f => ({ type: 'FeatureCollection', features: f });
  const focus = () => S.hma >= 0 ? M.hmaDcs[S.hma] : S.dc >= 0 ? [S.dc] : [];
  const lid = d => 'b' + d, show = d => S.shape === 'bld' && (big || focus().includes(d)); let big = false;
  /* From zoom 13, dots give way to extruded buildings. Visibility is switched here and not by layer zoom range, because tiles of a tilted view have mixed zoom levels. */
  function level() { const b = map.getZoom() >= 13; if (b === big) return; big = b; vis(); }
  function vis() { const v = (l, on) => map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none'); for (const d of loaded) if (map.getLayer(lid(d))) v(lid(d), show(d)); v('dots', S.shape === 'bld' && !big); }
  async function addDc(d) {
    if (loaded.has(d)) return; loaded.add(d);
    const P = await M.polys(d), a = M.dcStart[d];
    map.addSource('s' + d, { type: 'geojson', data: fc(P.map((g, j) => ({ type: 'Feature', id: a + j, properties: props(a + j), geometry: { type: 'MultiPolygon', coordinates: g } })).filter(f => f.geometry.coordinates.length)), maxzoom: 15, tolerance: .25 });
    map.addLayer({ id: lid(d), type: 'fill-extrusion', source: 's' + d, layout: { visibility: show(d) ? 'visible' : 'none' }, filter: grpF(), paint: { 'fill-extrusion-color': colSel(), 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-vertical-gradient': false } }, 'pts');
    if (S.sel >= 0 && M.B.dc[S.sel] === d) map.setFeatureState({ source: 's' + d, id: S.sel }, { sel: true });
  }
  function need() {
    focus().forEach(addDc);
    if (S.shape !== 'bld' || map.getZoom() < 12.7) return;
    const b = map.getBounds(); M.dcBox.forEach((q, d) => { if (q[0] < b.getEast() && q[2] > b.getWest() && q[1] < b.getNorth() && q[3] > b.getSouth()) addDc(d); });
  }
  /* Hexagon summary: height is waste beyond 10 minutes, colour is the share of residents beyond 10 minutes */
  const HR = 320, MX = 102900, MY = 110750, S3 = Math.sqrt(3);
  function hexes() {
    const B = M.B, t = B['t' + S.mat], sh = M.SHARE[S.mat], bins = new Map(), plan = S.metric === 'plan';
    for (let i = 0; i < B.n; i++) {
      const p = B.pop[i]; if (!p || !S.groups.has(B.grp[i]) || (S.hma >= 0 ? B.hma[i] !== S.hma : S.dc >= 0 && B.dc[i] !== S.dc)) continue;
      const x = (B.lng[i] - 114) * MX, y = (B.la[i] - 22.3) * MY, q = (S3 / 3 * x - y / 3) / HR, r = (2 / 3 * y) / HR; let rq = Math.round(q), rr = Math.round(r); const rs = Math.round(-q - r), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs + q + r); if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
      const k = rq + ',' + rr; let b = bins.get(k); if (!b) bins.set(k, b = { q: rq, r: rr, pop: 0, out: 0, t: 0 }); b.pop += p; if (t[i] > 100 && !(plan && M.newly(i, S.k, S.tps))) { b.out += p; b.t += B.w[i] / 10000 * sh; }
    }
    let mx = 0; for (const b of bins.values()) mx = Math.max(mx, b.t); K.hexMax = mx;
    const fs = []; for (const b of bins.values()) { const cx = HR * (S3 * b.q + S3 / 2 * b.r), cy = HR * 1.5 * b.r, ring = []; for (let a = 0; a <= 6; a++) { const w = Math.PI / 3 * a + Math.PI / 6; ring.push([114 + (cx + HR * .94 * Math.cos(w)) / MX, 22.3 + (cy + HR * .94 * Math.sin(w)) / MY]); } fs.push({ type: 'Feature', properties: { t: b.t, pop: b.pop, s: 100 * b.out / b.pop, h: b.t / (S.hexRef[S.mat] || 1) * 4500 }, geometry: { type: 'Polygon', coordinates: [ring] } }); }
    return fc(fs);
  }
  K.HEXC = ['#cde2fb', '#9ec5f4', '#f7aba4', '#e14c4a', '#902123'];
  K.init = (state, cb) => {
    S = state; S.hexRef = {}; const L = M.land;
    map = K.map = new maplibregl.Map({ container: 'map', bounds: HK, fitBoundsOptions: { padding: 20 }, maxBounds: [[113.4, 21.9], [114.9, 22.85]], minZoom: 8.5, maxZoom: 19, maxPitch: 75, attributionControl: false, canvasContextAttributes: { antialias: true, preserveDrawingBuffer: true },
      style: { version: 8, sources: { land: { type: 'geojson', data: L } }, layers: [{ id: 'sea', type: 'background', paint: { 'background-color': '#dbe6ea' } }, { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#eef0ea' } }] } });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right'); map.addControl(new maplibregl.ScaleControl({ maxWidth: 110 }), 'bottom-right');
    map.on('error', e => { if (!/hkmapservice/.test((e.error && (e.error.url || e.error.message)) || '')) console.warn('map', e.error); });
    map.on('load', () => {
      map.setLight({ anchor: 'viewport', color: '#ffffff', intensity: .28, position: [1.2, 200, 25] });
      map.addSource('base', { type: 'raster', tiles: [TILE + 'basemap/WGS84/{z}/{x}/{y}.png'], tileSize: 256, minzoom: 10, maxzoom: 20 }); map.addSource('lab', { type: 'raster', tiles: [TILE + 'label/hk/tc/WGS84/{z}/{x}/{y}.png'], tileSize: 256, minzoom: 10, maxzoom: 20 });
      map.addLayer({ id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': -.8, 'raster-opacity': .7, 'raster-contrast': -.1 } }); map.addLayer({ id: 'lab', type: 'raster', source: 'lab', paint: { 'raster-opacity': .85 } });
      map.addLayer({ id: 'line', type: 'line', source: 'land', paint: { 'line-color': '#68736f', 'line-width': 1, 'line-opacity': .6 } }); map.addLayer({ id: 'lineSel', type: 'line', source: 'land', filter: ['==', ['get', 'c'], ''], paint: { 'line-color': '#16211f', 'line-width': 2 } });
      const fs = []; for (let i = 0; i < M.B.n; i++) if (M.B.pop[i]) fs.push({ type: 'Feature', id: i, properties: props(i), geometry: { type: 'Point', coordinates: [M.B.lng[i], M.B.la[i]] } });
      map.addSource('dots', { type: 'geojson', data: fc(fs), maxzoom: 13, buffer: 16 });
      const r = k => ['*', k, ['max', .9, ['*', .075, ['sqrt', ['get', 'pop']]]]];
      map.addLayer({ id: 'dots', type: 'circle', source: 'dots', paint: { 'circle-pitch-alignment': 'map', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, r(.55), 11, r(1.1), 13, r(2.2)], 'circle-color': color(), 'circle-opacity': .9 } });
      map.addSource('hex', { type: 'geojson', data: fc([]) }); map.addLayer({ id: 'hex', type: 'fill-extrusion', source: 'hex', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': step(['get', 's'], K.HEXC, [10, 30, 60, 90]), 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .92 } });
      map.addSource('pts', { type: 'geojson', data: fc(M.points.rows.map((p, i) => ({ type: 'Feature', id: i, properties: { i, ty: p[2], ac: p[3], bits: p[4], dy: p[5], rk: p[6] }, geometry: { type: 'Point', coordinates: [p[0], p[1]] } }))) });
      const pr = k => ['interpolate', ['linear'], ['zoom'], 9, 1.4 * k, 13, 3 * k, 16, 6 * k];
      map.addLayer({ id: 'pts', type: 'circle', source: 'pts', layout: { visibility: 'none' }, paint: { 'circle-radius': pr(1), 'circle-color': ['match', ['get', 'ac'], 1, '#16211f', '#ffffff'], 'circle-stroke-color': ['match', ['get', 'ac'], 1, '#ffffff', '#16211f'], 'circle-stroke-width': 1.2 } });
      map.addLayer({ id: 'ups', type: 'circle', source: 'pts', layout: { visibility: 'none' }, filter: ['==', ['get', 'rk'], -1], paint: { 'circle-radius': pr(1.5), 'circle-color': '#ffc21a', 'circle-stroke-color': '#16211f', 'circle-stroke-width': 1.6 } });
      for (const [m] of M.MATS) { const o = [S.mat, S.dc, S.hma]; S.mat = m; S.dc = S.hma = -1; hexes(); S.hexRef[m] = K.hexMax; [S.mat, S.dc, S.hma] = o; }
      map.on('zoom', level); map.on('moveend', need); map.on('mousemove', hover); map.on('mouseout', () => K.tip(null)); map.on('click', e => { const f = top(e.point); if (f && f.kind === 'b') K.onPick(f.id); });
      cb();
    });
  };
  function top(pt) {
    const ls = ['ups', 'pts', 'hex', 'dots', ...[...loaded].map(lid)].filter(l => map.getLayer(l) && map.getLayoutProperty(l, 'visibility') !== 'none'), f = map.queryRenderedFeatures([[pt.x - 1, pt.y - 1], [pt.x + 1, pt.y + 1]], { layers: ls })[0]; if (!f) return null;
    return f.layer.id === 'hex' ? { kind: 'h', p: f.properties } : f.layer.id === 'pts' || f.layer.id === 'ups' ? { kind: 'p', id: f.properties.i } : { kind: 'b', id: f.id };
  }
  let last = 0; function hover(e) { const n = performance.now(); if (n - last < 40 || map.isMoving()) return; last = n; const f = top(e.point); map.getCanvas().style.cursor = f && f.kind === 'b' ? 'pointer' : ''; K.tip(f, e.point); }
  /* Redraw after any change of state */
  K.paint = () => {
    const bld = S.shape === 'bld', on = (l, v) => map.setLayoutProperty(l, 'visibility', v ? 'visible' : 'none');
    for (const d of loaded) if (map.getLayer(lid(d))) { map.setPaintProperty(lid(d), 'fill-extrusion-color', colSel()); map.setFilter(lid(d), grpF()); }
    vis(); map.setPaintProperty('dots', 'circle-color', color()); map.setFilter('dots', ['all', grpF(), ['!', ['in', ['get', 'dc'], ['literal', focus()]]]]);
    on('hex', !bld); if (!bld) map.getSource('hex').setData(hexes());
    on('pts', S.pts); const bit = M.matBit[S.metric === 'plan' ? 'food' : S.mat]; map.setFilter('pts', ['all', ['==', ['get', 'dy'], 1], ['!=', ['get', 'ac'], 3], S.metric === 'waste' || S.metric === 'type' ? true : ['==', ['%', ['floor', ['/', ['get', 'bits'], bit]], 2], 1]]);
    on('ups', S.metric === 'plan'); map.setFilter('ups', ['all', ['>', ['get', 'rk'], 0], ['<=', ['get', 'rk'], S.k]]);
    on('line', S.line); map.setFilter('lineSel', ['==', ['get', 'c'], S.dc >= 0 ? M.attrs.dc[S.dc].c : '']);
    on('base', S.base !== 'none'); on('lab', S.base !== 'none');
    need();
  };
  K.base = b => { if (b === 'none') return; map.getSource('base').setTiles([TILE + b + '/WGS84/{z}/{x}/{y}.png']); map.setPaintProperty('base', 'raster-saturation', b === 'imagery' ? -.35 : -.8); map.setPaintProperty('base', 'raster-opacity', b === 'imagery' ? .85 : .7); };
  K.persp = (p, fly) => { const c = { '2d': [0, 0, 8], iso: [55, -28, 4], '3d': [62, -28, 36.87] }[p]; map.setVerticalFieldOfView(c[2]); if (fly !== false) map.easeTo({ pitch: c[0], bearing: c[1], duration: 700 }); };
  const cam = p => ({ pitch: p === '2d' ? 0 : p === 'iso' ? 55 : 62, bearing: p === '2d' ? 0 : -28 });
  K.fit = () => {
    let b = HK; if (S.dc >= 0 || S.hma >= 0) { const xs = [], ys = [], B = M.B; for (let i = 0; i < B.n; i++) if (B.pop[i] && (S.hma >= 0 ? B.hma[i] === S.hma : S.dc < 0 || B.dc[i] === S.dc)) { const r = Math.ceil(B.pop[i] / 100); for (let j = 0; j < r; j++) { xs.push(B.lng[i]); ys.push(B.la[i]); } } xs.sort((a, c) => a - c); ys.sort((a, c) => a - c); const q = (v, f) => v[Math.floor((v.length - 1) * f)], e = .015; if (xs.length) b = [[q(xs, e) - .002, q(ys, e) - .002], [q(xs, 1 - e) + .002, q(ys, 1 - e) + .002]]; }
    const c = map.cameraForBounds(b, { padding: { top: 60, bottom: 90, left: 30, right: 30 }, maxZoom: 16, ...cam(S.persp) }); map.flyTo({ ...c, zoom: Math.min(16.2, c.zoom + (S.persp === '2d' ? 0 : .45)), ...cam(S.persp), duration: 1400 });
  };
  K.goto = (x, y, z = 16.2) => map.flyTo({ center: [x, y], zoom: z, ...cam(S.persp), duration: 1400 });
  K.select = i => { const set = (j, v) => { const s = 's' + M.B.dc[j]; if (j >= 0 && map.getSource(s)) map.setFeatureState({ source: s, id: j }, { sel: v }); }; if (S.sel >= 0) set(S.sel, false); S.sel = i; if (i >= 0) set(i, true); };
  let raf = 0; K.orbit = on => { cancelAnimationFrame(raf); if (!on) return; const f = () => { map.setBearing(map.getBearing() + .12); raf = requestAnimationFrame(f); }; f(); };
})();
