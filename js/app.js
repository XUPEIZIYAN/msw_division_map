(() => {
  'use strict';
  const M = window.MSW, V = M.V, el = V.el, f = V.f, K = M.K, $ = id => document.getElementById(id);
  const S = M.S = { dc: -1, hma: -1, metric: 'time', mat: 'food', persp: 'iso', shape: 'bld', groups: new Set([0, 1, 2, 3, 4]), pts: false,  line: true, base: 'basemap', k: 100, tps: false, sel: -1, tab: 'area', view: 'map' };
  const METRICS = [['time', 'Walking time', K.TIME], ['acc', 'Supply per tonne', K.SEQ], ['waste', 'Household waste', K.SEQ], ['type', 'Housing type', M.GCOL], ['plan', 'Change after upgrades', K.PLAN]];
  const tmin = v => isFinite(v) ? f(v, 1) + ' min' : 'no route', area = () => S.hma >= 0 ? M.attrs.hma[S.hma] : S.dc >= 0 ? M.attrs.dc[S.dc].n : 'Hong Kong';
  let st, all;
  function kpis() {
    const mn = M.matLow[S.mat], plan = S.metric === 'plan', a = [['Residents', f(st.pop), 'people', f(st.n) + ' inhabited buildings'], ['Household waste', f(st.w, st.w < 100 ? 1 : 0), 't/day', st.pop ? f(st.w / st.pop * 1000, 2) + ' kg per person' : ''], ['Median time, ' + (S.mat === 'dry' ? 'paper etc.' : mn), f(st.med, 1), 'min', 'from the home door'], ['Within 5 min', f(100 * st.w5 / st.pop, 1), '%', 'of residents'], ['Within 10 min', f(100 * st.w10 / st.pop, 1), '%', plan ? 'after upgrades ' + f(100 * st.plan / st.pop, 1) + '%' : 'of residents'], ['Beyond 10 min', f(st.out, 1), 't/day', plan ? 'after upgrades ' + f(st.outPlan, 1) : '']];
    $('kpis').replaceChildren(...a.map(x => el('div', { class: 'kpi' }, el('dt', { text: x[0] }), el('dd', null, el('span', { class: 'val', text: st.pop ? x[1] : '–' }), el('span', { class: 'unit', text: x[2] })), el('dd', { class: 'sub', text: x[3] }))));
  }
  const ramp = (cols, labs) => el('div', { class: 'ramp' }, cols.map((c, i) => el('div', null, el('i', { style: 'background:' + c }), el('span', { text: labs[i] }))));
  const cats = xs => el('div', { class: 'cats' }, xs.map(x => el('span', null, el('i', { style: 'background:' + x[0] }), x[1])));
  function legend() {
    const L = $('legend'), mn = M.matLow[S.mat]; let k;
    if (S.shape === 'hex') k = [el('h3', { text: 'More than 10 minutes from a point for ' + mn }), ramp(K.HEXC, ['<10%', '10–30%', '30–60%', '60–90%', '≥90%']), el('p', { text: 'Column height is the waste out of reach, up to ' + f(K.hexMax || 0, 1) + ' t/day in one cell. Colour is the share of residents beyond 10 minutes. Cells are about 550 m wide.' })];
    else if (S.metric === 'time') k = [el('h3', { text: 'From the home door to the nearest point: ' + mn }), ramp(K.TIME, ['≤3 min', '3–5', '5–10', '10–15', '15–20', '>20 min']), el('p', { text: 'Blue is within 10 minutes, red is beyond.' })];
    else if (S.metric === 'acc') { const b = K.breaks(S.mat); k = [el('h3', { text: M.matName[S.mat] + ': recycling points per tonne of waste per day' }), ramp(['#e9d8d4', ...K.SEQ.slice(1)], ['0', '<' + b[0], b[0] + '–' + b[1], b[1] + '–' + b[2], '≥' + b[2]]), el('p', { text: 'Two-step floating catchment area within 10 minutes, with competition from nearby buildings. Use it to compare buildings only.' })]; }
    else if (S.metric === 'waste') k = [el('h3', { text: 'Household waste of each building, kg/day' }), ramp(K.SEQ, ['<10', '10–50', '50–200', '200–500', '≥500'])];
    else if (S.metric === 'type') k = [el('h3', { text: 'Housing type' }), cats(M.GCOL.map((c, i) => [c, M.attrs.groups[i]]))];
    else k = [el('h3', { text: 'Within 10 minutes of a food waste point after upgrades?' }), cats([[K.PLAN[0], 'Already within'], [K.PLAN[1], 'Within after upgrades'], [K.PLAN[2], 'Still beyond'], ['#ffc21a', 'Upgraded point']])];
    if (S.shape === 'bld' && S.metric !== 'type') k.push(el('p', { text: 'Grey buildings have no recorded residents.' }));
    if (S.pts) k.push(el('p', { text: 'Recycling points: black is open to everyone, white is for estate residents only.' }));
    L.replaceChildren(...k);
  }
  function pArea() {
    const p = $('p-area'), mn = M.matLow[S.mat], out = [];
    out.push(el('h2', { text: area() }), el('p', { class: 'lead', text: st.pop ? `${f(100 * st.w10 / st.pop, 1)}% of ${f(st.pop)} residents are within 10 minutes of a point for ${mn}${st === all ? '' : `, against ${f(100 * all.w10 / all.pop, 1)}% in all of Hong Kong`}. ${f(st.out, 1)} t/day is out of reach.` : 'No residents are recorded in this area.' }));
    out.push(el('h3', { text: 'Residents within 10 minutes, by housing type' }), V.bars(st.g.map((g, i) => ({ g, i })).filter(x => x.g.pop).map(({ g, i }) => ({ name: M.attrs.groups[i], parts: [{ v: 100 * g.w10 / g.pop, c: M.GCOL[i] }], mark: 100 * g.w5 / g.pop, label: f(100 * g.w10 / g.pop, 1) + '%', tip: [M.attrs.groups[i], f(g.pop) + ' residents', 'Within 5 min: ' + f(100 * g.w5 / g.pop, 1) + '%', 'Beyond 10 min: ' + f(g.out, 1) + ' t/day'] })), { w: 320, left: 122, right: 48, rh: 26, max: 100, label: 'Coverage by housing type' }), el('p', { class: 'note', text: 'The black line marks the share within 5 minutes.' }));
    const cs = M.CASES.find(c => c.h === S.hma); if (cs) out.splice(2, 0, el('p', { text: 'Case in the paper: ' + cs.kind + '. ' + cs.why }));
    const cum = s => { const r = []; let c = 0, j = 0; for (let t = 0; t <= 30; t++) { while (j <= t * 10) c += s.hist[j++]; r.push([t, 100 * c / s.pop]); } return r; };
    if (st.pop) { const ser = [{ name: area(), c: '#2a78d6', pts: cum(st) }]; if (st !== all) ser.push({ name: 'Hong Kong', c: '#68736f', dash: '4 3', pts: cum(all) }); out.push(el('h3', { text: 'Time to a point for ' + mn }), V.lines(ser, { w: 320, h: 190, left: 34, right: 84, x: [0, 30], y: [0, 100], yt: [0, 50, 100], xt: [0, 10, 20, 30], yu: '%', xl: 'min', tipU: ' min', vl: [10], label: 'Cumulative curve' })); }
    const B = M.B, t = B['t' + S.mat], m = new Map(); for (let i = 0; i < B.n; i++) if (B.pop[i] && t[i] > 100 && (S.dc < 0 || B.dc[i] === S.dc)) m.set(B.hma[i], (m.get(B.hma[i]) || 0) + B.w[i] / 10000 * M.SHARE[S.mat]);
    out.push(el('h3', { text: (S.dc >= 0 ? M.attrs.dc[S.dc].n : 'Hong Kong') + ': areas with most waste beyond 10 min, t/day' }), ...[...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, v]) => el('button', { class: 'rowbtn', type: 'button', onclick: () => set({ dc: S.dc >= 0 ? S.dc : M.hmaDc[h], hma: h }, true) }, el('span', { text: M.attrs.hma[h] || 'No area assigned' }), el('span', { text: f(v, 1) }))));
    p.replaceChildren(...out);
  }
  function pBld() {
    const p = $('p-bld'), i = S.sel, B = M.B; if (i < 0) return p.replaceChildren(el('h2', { text: 'No building selected' }), el('p', { class: 'lead', text: 'Click a building on the map, or search by name on the left.' }));
    const w = B.w[i] / 10, tv = B.tv[i] / 10, bg = M.attrs.bg[B.bg[i]], ow = B.own[i], facts = [['Location', M.attrs.dc[B.dc[i]].n + ', ' + M.attrs.hma[B.hma[i]]], ['Housing type', M.attrs.groups[B.grp[i]]], ['Height', f(B.h[i] / 10, 1) + ' m' + (B.st[i] ? ', ' + B.st[i] + ' storeys' : '')], ['Completed', B.yr[i] || 'not recorded'], ['Residents (2021)', f(B.pop[i]) + ' residents'], ['Trip inside', ow & 32 ? 'lift assumed' : 'stairs assumed']];
    const out = [el('h2', { text: M.name(i) }), el('dl', { class: 'facts' }, facts.map(x => [el('dt', { text: x[0] }), el('dd', { text: x[1] })]))];
    if (B.pop[i]) {
      const mx = Math.max(12, ...M.MATS.map(m => Math.min(40, M.time(m[0], i) === Infinity ? 0 : M.time(m[0], i))));
      out.push(el('h3', { text: 'From the home door to the nearest point, minutes' }), V.key([['#9aa39f', 'Inside the building'], ['#2a78d6', 'Outside']]), V.bars(M.MATS.map((m, j) => { const t = M.time(m[0], i), a = Math.min(tv, t), T = Math.min(t, mx); return { name: m[1], parts: isFinite(t) ? [{ v: Math.min(a, T), c: '#9aa39f' }, { v: Math.max(0, T - a), c: '#2a78d6' }] : [], label: isFinite(t) ? f(t, 1) : 'no route', tip: [m[1], tmin(t), ow & (1 << j) ? 'nearest point is for estate residents only' : 'nearest point is open to everyone'] }; }), { w: 320, left: 128, right: 44, rh: 26, max: mx, label: 'Time to each type of point' }), el('p', { class: 'note', text: 'The part inside the building uses the exit with the shortest trip, so the split is approximate.' }));
      out.push(el('h3', { text: 'Household waste per day (estimate)' }), el('div', { class: 'big' }, f(w, 1), el('small', { text: 'kg' })), V.bars(M.charts.comp.filter(r => r[4] > 80).sort((a, b) => b[3] - a[3]).slice(0, 8).map(r => ({ name: r[1].replace(/ \(.*\)/, ''), parts: [{ v: r[3] / 100 * w, c: r[0] === 'food' ? '#eb6834' : '#9ec5f4' }], label: f(r[3] / 100 * w, 1) })), { w: 320, left: 128, right: 46, rh: 20, label: 'Waste composition' }), el('p', { class: 'note', text: 'All buildings are given the same composition.' }));
      if (B.tfood[i] > 100) out.push(el('h3', { text: 'Food waste access' }), el('p', { text: B.rk[i] ? `This building comes within 10 minutes once point ${B.rk[i]} in the ranking takes food waste.` : 'None of the 400 ranked points brings this building within 10 minutes.' }));
    }
    if (bg) out.push(el('p', { class: 'note', text: 'Census building group: ' + bg }));
    p.replaceChildren(...out);
  }
  function planOut() {
    const s = M.stats({ dc: S.dc, hma: S.hma }, 'food', S.k, S.tps), o = $('planOut'); if (!o) return;
    $('planK').textContent = S.k;
    o.replaceChildren(el('p', { class: 'lead', text: `${area()}: uncovered food waste falls from ${f(s.out, 1)} to ${f(s.outPlan, 1)} t/day, and residents within 10 minutes rise from ${f(100 * s.w10 / s.pop, 1)}% to ${f(100 * s.plan / s.pop, 1)}%.` }), el('h3', { text: 'Residents within 10 minutes, by housing type' }), V.key([['#9ec5f4', 'At present'], ['#00a888', 'Added by upgrades']]), V.bars(s.g.map((g, i) => ({ g, i })).filter(x => x.g.pop).map(({ g, i }) => ({ name: M.attrs.groups[i], parts: [{ v: 100 * g.w10 / g.pop, c: '#9ec5f4' }, { v: 100 * (g.plan - g.w10) / g.pop, c: '#00a888' }], label: f(100 * g.plan / g.pop, 1) + '%' })), { w: 320, left: 122, right: 48, rh: 26, max: 100, label: 'Coverage after upgrades' }));
  }
  function pPlan() {
    const p = $('p-plan'), dn = S.dc >= 0 ? M.attrs.dc[S.dc].n : null, list = M.charts.up.filter(u => !dn || u[4] === dn);
    const r = el('input', { type: 'range', min: 0, max: 400, step: 1, value: S.k, 'aria-label': 'Number of upgraded points' }); let tm; r.addEventListener('input', () => { S.k = +r.value; planOut(); clearTimeout(tm); tm = setTimeout(() => set({ metric: 'plan', mat: 'food', keep: true }), 120); });
    const c = el('input', { type: 'checkbox' }); c.checked = S.tps; c.addEventListener('change', () => set({ tps: c.checked, metric: 'plan', mat: 'food', keep: true }));
    p.replaceChildren(el('h2', { text: 'Collect food waste at existing points' }), el('p', { class: 'lead', text: 'Points are ranked by the uncovered food waste that each one brings within 10 minutes. Move the slider and watch buildings turn green.' }), el('div', { class: 'big', style: 'margin-top:12px' }, el('span', { id: 'planK' }), el('small', { text: 'points upgraded' })), r, el('div', { class: 'presets' }, [0, 25, 50, 100, 200, 400].map(k => el('button', { class: 'btn small', type: 'button', text: k, onclick: () => set({ k, metric: 'plan', mat: 'food' }) }))), el('label', { class: 'check', style: 'margin-top:10px' }, c, 'One food waste bin in each TPS block'), el('div', { id: 'planOut' }), el('h3', { text: dn ? dn + ': ranked points' : 'Ranked points' }), ...list.slice(0, 40).map(u => el('button', { class: 'rowbtn', type: 'button', onclick: () => { if (S.k < u[0]) set({ k: u[0], metric: 'plan', mat: 'food' }); K.goto(u[5], u[6]); } }, el('span', null, u[0] + '. ' + u[1], el('small', { text: u[2] + ', ' + (dn ? '' : u[4] + ', ') + (u[3] === 'Everyone' ? 'open to everyone' : 'estate residents only') })), el('span', { text: '+' + f(u[7], 2) }))), el('p', { class: 'note', text: (list.length > 40 ? 'The first 40 of ' + list.length + ' are listed. ' : '') + 'Figures on the right are the food waste newly covered at each step, t/day. Hygiene, space and collection routes need checking at every site.' }));
    planOut();
  }
  function left() {
    const btn = (on, t, sw, cb) => el('button', { class: 'layer', type: 'button', 'aria-pressed': String(on), onclick: cb }, el('span', { class: 'sw' }, sw.map(c => el('i', { style: 'background:' + c }))), t);
    $('metrics').replaceChildren(...METRICS.map(m => btn(S.metric === m[0], m[1], m[2], () => set({ metric: m[0], ...(m[0] === 'plan' ? { mat: 'food', tab: 'plan' } : {}) }))));
    $('mats').replaceChildren(...M.MATS.map(m => btn(S.mat === m[0], m[1], [m[2]], () => set({ mat: m[0], ...(S.metric === 'plan' && m[0] !== 'food' ? { metric: 'time' } : {}) }))));
    $('groups').replaceChildren(...M.attrs.groups.map((g, i) => { const c = el('input', { type: 'checkbox' }); c.checked = S.groups.has(i); c.addEventListener('change', () => { c.checked ? S.groups.add(i) : S.groups.delete(i); K.paint(); }); return el('label', { class: 'check' }, c, el('i', { style: 'background:' + M.GCOL[i] }), g); }));
    $('selDc').value = S.dc; const hs = M.attrs.hma.map((h, i) => [h, i]).filter(x => x[0] && (S.dc < 0 || M.hmaDc[x[1]] === S.dc || x[1] === S.hma)).sort((a, b) => a[0].localeCompare(b[0], 'en'));
    $('selHma').replaceChildren(el('option', { value: -1, text: 'All' }), ...hs.map(x => el('option', { value: x[1], text: x[0] }))); $('selHma').value = S.hma; $('selCase').value = M.CASES.findIndex(c => c.h === S.hma); $('ovPts').checked = S.pts;
    for (const [id, k, d] of [['persp', 'persp', 'p'], ['shape', 'shape', 's']]) for (const b of $(id).children) b.setAttribute('aria-pressed', String(b.dataset[d] === S[k]));
  }
  function tabs() { for (const b of document.querySelectorAll('.tab')) b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)); for (const k of ['area', 'bld', 'plan']) $('p-' + k).classList.toggle('on', S.tab === k); }
  function set(o, fly) {
    const { keep, ...x } = o,  pp = S.persp; if ('dc' in x && !('hma' in x)) x.hma = -1; Object.assign(S, x);
    if (S.persp !== pp) K.persp(S.persp, !fly); all = M.stats({ dc: -1, hma: -1 }, S.mat, S.k, S.tps); st = S.dc < 0 && S.hma < 0 ? all : M.stats({ dc: S.dc, hma: S.hma }, S.mat, S.k, S.tps);
    K.paint(); left(); kpis(); legend(); tabs(); pArea(); if (keep) planOut(); else pPlan(); if (fly) K.fit();
  }
  M.set = set;
  function view(v) { S.view = v; document.body.classList.toggle('v-charts', v === 'charts'); for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === v)); if (v === 'map') K.map.resize(); }
  K.onPick = i => { K.select(i); S.tab = 'bld'; tabs(); pBld(); };
  K.tip = (h, pt) => {
    const t = $('tip'); if (!h) return t.classList.remove('show'); let a;
    if (h.kind === 'h') a = [f(h.p.t, 2) + ' t/day out of reach', f(h.p.s) + '% of residents beyond 10 min', f(h.p.pop) + ' residents'];
    else if (h.kind === 'p') { const r = M.points.rows[h.id]; a = [r[7], M.points.types[r[2]] + (r[3] === 1 ? ', open to everyone' : r[3] === 2 ? ', estate residents only' : ''), 'Accepts: ' + M.MATS.filter((m, j) => r[4] >> j & 1).map(m => m[1]).join('; '), S.metric === 'plan' && r[6] ? 'Rank ' + r[6] : '']; }
    else { const i = h.id, B = M.B; a = [M.name(i), B.pop[i] ? (S.metric === 'waste' ? f(B.w[i] / 10, 1) + ' kg/day' : S.metric === 'type' ? M.attrs.groups[B.grp[i]] : S.metric === 'acc' ? 'Points per t/day: ' + (+B['a' + S.mat][i].toPrecision(2)) : M.matName[S.mat] + ' ' + tmin(M.time(S.mat, i))) : 'No recorded residents', f(B.pop[i]) + ' residents, height ' + f(B.h[i] / 10) + ' m']; }
    t.replaceChildren(...a.filter(Boolean).map((x, i) => el(i ? 'small' : 'b', { text: x }))); t.classList.add('show'); const bx = $('mapBox'); let x = pt.x + 14, y = pt.y + 14; if (x + t.offsetWidth > bx.clientWidth) x = pt.x - t.offsetWidth - 10; if (y + t.offsetHeight > bx.clientHeight) y = pt.y - t.offsetHeight - 10; t.style.transform = `translate(${x}px,${y}px)`;
  };
  function wire() {
    $('selCase').replaceChildren(el('option', { value: -1, text: 'Choose one' }), ...M.CASES.map((c, i) => el('option', { value: i, text: c.en })));
    $('selDc').replaceChildren(el('option', { value: -1, text: 'Hong Kong' }), ...M.attrs.dc.map((d, i) => el('option', { value: i, text: d.n }))); $('selDc').onchange = e => set({ dc: +e.target.value }, true);
    $('selCase').onchange = e => { const c = M.CASES[+e.target.value]; if (c) set({ dc: M.hmaDc[c.h], hma: c.h, metric: 'time', mat: 'food', pts: true, shape: 'bld', tab: 'area' }, true); }; $('selHma').onchange = e => { const h = +e.target.value; set({ hma: h, ...(h >= 0 && S.dc < 0 ? { dc: M.hmaDc[h] } : {}) }, true); };
    $('persp').onclick = e => e.target.dataset.p && set({ persp: e.target.dataset.p, keep: true }); $('shape').onclick = e => e.target.dataset.s && set({ shape: e.target.dataset.s, keep: true });
    $('ovPts').onchange = e => { S.pts = e.target.checked; K.paint(); legend(); }; $('ovLine').onchange = e => { S.line = e.target.checked; K.paint(); }; $('selBase').onchange = e => { S.base = e.target.value; K.base(S.base); K.paint(); };
    $('btnOrbit').onclick = e => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', String(on)); K.orbit(on); }; $('btnHome').onclick = () => set({ dc: -1 }, true);
    $('btnMethod').onclick = () => $('dlg').showModal(); $('dlgX').onclick = () => $('dlg').close(); $('lands').onerror = e => e.target.remove();
    for (const b of document.querySelectorAll('.tab')) b.onclick = () => { S.tab = b.dataset.tab; tabs(); }; for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => view(b.dataset.view);
    let tm; $('q').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { const q = e.target.value.trim().toLowerCase(), r = []; if (q) { const A = M.attrs, B = M.B, ok = A.names.map(n => n.toLowerCase().includes(q)), bk = A.bg.map(n => n.toLowerCase().includes(q)); for (let i = 0; i < B.n && r.length < 400; i++) if (ok[B.nm[i]] || bk[B.bg[i]]) r.push(i); r.sort((a, b) => ok[B.nm[b]] - ok[B.nm[a]] || B.pop[b] - B.pop[a]); }
      $('hits').replaceChildren(...(q && !r.length ? [el('small', { text: 'No match.' })] : r.slice(0, 8).map(i => el('button', { type: 'button', onclick: () => { K.onPick(i); K.goto(M.B.lng[i], M.B.la[i]); } }, M.name(i), el('small', { text: M.attrs.dc[M.B.dc[i]].n + ', ' + f(M.B.pop[i]) + ' residents' }))))); }, 180); };
  }
  (async () => {
    try { await M.load(); } catch (e) { $('loading').replaceChildren(el('b', { text: 'The data could not be read' }), el('span', { text: e.message + '. Keep the data folder next to index.html.' })); return; }
    M.CASES.forEach(c => { c.h = M.attrs.hma.indexOf(c.en); }); wire(); M.buildCharts(o => { view('map'); set({ shape: 'bld', tab: 'area', ...o }, true); }); pBld();
    K.init(S, () => { K.persp(S.persp, false); set({}); K.fit(); $('loading').classList.add('off'); window.MSW.ready = true; });
  })();
})();
