(() => {
  'use strict';
  const M = window.MSW, V = M.V, el = V.el, f = V.f, K = M.K, $ = id => document.getElementById(id);
  const S = M.S = { dc: -1, hma: -1, metric: 'time', mat: 'food', persp: 'iso', shape: 'bld', groups: new Set([0, 1, 2, 3, 4]), pts: false,  line: true, base: 'basemap', k: 100, tps: false, sel: -1, tab: 'area', view: 'map' };
  const METRICS = [['time', '步行时间', K.TIME], ['acc', '供需可达性', K.SEQ], ['waste', '住户垃圾量', K.SEQ], ['type', '房屋类别', M.GCOL], ['plan', '加点后的变化', K.PLAN]];
  const tmin = v => isFinite(v) ? f(v, 1) + ' 分钟' : '走不到', area = () => S.hma >= 0 ? M.attrs.hma[S.hma] : S.dc >= 0 ? M.attrs.dc[S.dc].n : '全港';
  let st, all;
  function kpis() {
    const mn = M.matName[S.mat], plan = S.metric === 'plan', a = [['居民', f(st.pop), '人', f(st.n) + ' 栋有人住'], ['住户垃圾', f(st.w, st.w < 100 ? 1 : 0), '吨/日', st.pop ? '人均 ' + f(st.w / st.pop * 1000, 2) + ' 公斤' : ''], [mn + '中位时间', f(st.med, 1), '分钟', '从家门起算'], ['5 分钟内', f(100 * st.w5 / st.pop, 1), '%', '居民'], ['10 分钟内', f(100 * st.w10 / st.pop, 1), '%', plan ? '加点后 ' + f(100 * st.plan / st.pop, 1) + '%' : '居民'], ['10 分钟外的' + (S.mat === 'dry' ? '量' : mn), f(st.out, 1), '吨/日', plan ? '加点后 ' + f(st.outPlan, 1) : '']];
    $('kpis').replaceChildren(...a.map(x => el('div', { class: 'kpi' }, el('dt', { text: x[0] }), el('dd', null, el('span', { class: 'val', text: st.pop ? x[1] : '–' }), el('span', { class: 'unit', text: x[2] })), el('dd', { class: 'sub', text: x[3] }))));
  }
  const ramp = (cols, labs) => el('div', { class: 'ramp' }, cols.map((c, i) => el('div', null, el('i', { style: 'background:' + c }), el('span', { text: labs[i] }))));
  const cats = xs => el('div', { class: 'cats' }, xs.map(x => el('span', null, el('i', { style: 'background:' + x[0] }), x[1])));
  function legend() {
    const L = $('legend'), mn = M.matName[S.mat]; let k;
    if (S.shape === 'hex') k = [el('h3', { text: '10 分钟外的' + mn }), ramp(K.HEXC, ['<10%', '10–30%', '30–60%', '60–90%', '≥90%']), el('p', { text: '柱高是够不着的量，最高一格 ' + f(K.hexMax || 0, 1) + ' 吨/日。颜色是格内住在 10 分钟外的居民比例。每格宽约 550 米。' })];
    else if (S.metric === 'time') k = [el('h3', { text: '从家门到最近' + mn + '回收点' }), ramp(K.TIME, ['≤3 分', '3–5', '5–10', '10–15', '15–20', '>20 分']), el('p', { text: '蓝色在 10 分钟内，红色超过 10 分钟。' })];
    else if (S.metric === 'acc') { const b = K.breaks(S.mat); k = [el('h3', { text: mn + '：每日每吨垃圾对应的回收点数' }), ramp(['#e9d8d4', ...K.SEQ.slice(1)], ['0', '<' + b[0], b[0] + '–' + b[1], b[1] + '–' + b[2], '≥' + b[2]]), el('p', { text: '两步移动搜寻法，10 分钟范围，已计入和邻近楼栋的竞争。只宜比较高低。' })]; }
    else if (S.metric === 'waste') k = [el('h3', { text: '每栋楼的住户垃圾，公斤/日' }), ramp(K.SEQ, ['<10', '10–50', '50–200', '200–500', '≥500'])];
    else if (S.metric === 'type') k = [el('h3', { text: '房屋类别' }), cats(M.GCOL.map((c, i) => [c, M.attrs.groups[i]]))];
    else k = [el('h3', { text: '加点后，10 分钟内能不能到厨余点' }), cats([[K.PLAN[0], '原本就能到'], [K.PLAN[1], '加点后能到'], [K.PLAN[2], '仍然不能'], ['#ffc21a', '加收厨余的点']])];
    if (S.shape === 'bld' && S.metric !== 'type') k.push(el('p', { text: '灰色的楼没有居民记录。' }));
    if (S.pts) k.push(el('p', { text: '回收点：黑点对所有人开放，白点只限屋苑住户。' }));
    L.replaceChildren(...k);
  }
  function pArea() {
    const p = $('p-area'), mn = M.matName[S.mat], out = [];
    out.push(el('h2', { text: area() }), el('p', { class: 'lead', text: st.pop ? `${f(st.pop)} 人里，${f(100 * st.w10 / st.pop, 1)}% 在 10 分钟内能到${mn}回收点${st === all ? '' : `，全港是 ${f(100 * all.w10 / all.pop, 1)}%`}。够不着的有 ${f(st.out, 1)} 吨/日。` : '这个范围没有居民记录。' }));
    out.push(el('h3', { text: '各类房屋，10 分钟内能到的比例' }), V.bars(st.g.map((g, i) => ({ g, i })).filter(x => x.g.pop).map(({ g, i }) => ({ name: M.attrs.groups[i], parts: [{ v: 100 * g.w10 / g.pop, c: M.GCOL[i] }], mark: 100 * g.w5 / g.pop, label: f(100 * g.w10 / g.pop, 1) + '%', tip: [M.attrs.groups[i], f(g.pop) + ' 人', '5 分钟内 ' + f(100 * g.w5 / g.pop, 1) + '%', '10 分钟外 ' + f(g.out, 1) + ' 吨/日'] })), { w: 320, left: 88, right: 52, rh: 26, max: 100, label: '各类房屋覆盖率' }), el('p', { class: 'note', text: '黑线是 5 分钟内的比例。' }));
    const cs = M.CASES.find(c => c.h === S.hma); if (cs) out.splice(2, 0, el('p', { text: '论文案例，' + cs.kind + '。' + cs.why }));
    const cum = s => { const r = []; let c = 0, j = 0; for (let t = 0; t <= 30; t++) { while (j <= t * 10) c += s.hist[j++]; r.push([t, 100 * c / s.pop]); } return r; };
    if (st.pop) { const ser = [{ name: area(), c: '#2a78d6', pts: cum(st) }]; if (st !== all) ser.push({ name: '全港', c: '#68736f', dash: '4 3', pts: cum(all) }); out.push(el('h3', { text: '走多久能到' + mn + '回收点' }), V.lines(ser, { w: 320, h: 190, left: 34, right: 62, x: [0, 30], y: [0, 100], yt: [0, 50, 100], xt: [0, 10, 20, 30], yu: '%', xl: '分钟', tipU: ' 分钟内', vl: [10], label: '累计曲线' })); }
    const B = M.B, t = B['t' + S.mat], m = new Map(); for (let i = 0; i < B.n; i++) if (B.pop[i] && t[i] > 100 && (S.dc < 0 || B.dc[i] === S.dc)) m.set(B.hma[i], (m.get(B.hma[i]) || 0) + B.w[i] / 10000 * M.SHARE[S.mat]);
    out.push(el('h3', { text: (S.dc >= 0 ? M.attrs.dc[S.dc].n : '全港') + '缺口最大的片区，吨/日' }), ...[...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, v]) => el('button', { class: 'rowbtn', type: 'button', onclick: () => set({ dc: S.dc >= 0 ? S.dc : M.hmaDc[h], hma: h }, true) }, el('span', { text: M.attrs.hma[h] || '未分片区' }), el('span', { text: f(v, 1) }))));
    p.replaceChildren(...out);
  }
  function pBld() {
    const p = $('p-bld'), i = S.sel, B = M.B; if (i < 0) return p.replaceChildren(el('h2', { text: '还没选楼栋' }), el('p', { class: 'lead', text: '在地图上点一栋楼，或在左边按楼名查找。' }));
    const w = B.w[i] / 10, tv = B.tv[i] / 10, bg = M.attrs.bg[B.bg[i]], ow = B.own[i], facts = [['位置', M.attrs.dc[B.dc[i]].n + '，' + M.attrs.hma[B.hma[i]]], ['房屋类别', M.attrs.groups[B.grp[i]]], ['高度', f(B.h[i] / 10, 1) + ' 米' + (B.st[i] ? '，' + B.st[i] + ' 层' : '')], ['落成年份', B.yr[i] || '没有记录'], ['居民（2021）', f(B.pop[i]) + ' 人'], ['离开楼栋', ow & 32 ? '按乘升降机计' : '按走楼梯计']];
    const out = [el('h2', { text: M.name(i) }), el('dl', { class: 'facts' }, facts.map(x => [el('dt', { text: x[0] }), el('dd', { text: x[1] })]))];
    if (B.pop[i]) {
      const mx = Math.max(12, ...M.MATS.map(m => Math.min(40, M.time(m[0], i) === Infinity ? 0 : M.time(m[0], i))));
      out.push(el('h3', { text: '从家门到最近回收点，分钟' }), V.key([['#9aa39f', '楼内'], ['#2a78d6', '街上']]), V.bars(M.MATS.map((m, j) => { const t = M.time(m[0], i), a = Math.min(tv, t), T = Math.min(t, mx); return { name: m[1], parts: isFinite(t) ? [{ v: Math.min(a, T), c: '#9aa39f' }, { v: Math.max(0, T - a), c: '#2a78d6' }] : [], label: isFinite(t) ? f(t, 1) : '走不到', tip: [m[1], tmin(t), ow & (1 << j) ? '最近的是本屋苑的点' : '最近的是公众点'] }; }), { w: 320, left: 92, right: 44, rh: 26, max: mx, label: '到各类回收点的时间' }), el('p', { class: 'note', text: '楼内一段取各出口中最短的，是近似拆分。' }));
      out.push(el('h3', { text: '每天的住户垃圾（估算）' }), el('div', { class: 'big' }, f(w, 1), el('small', { text: '公斤' })), V.bars(M.charts.comp.filter(r => r[4] > 80).sort((a, b) => b[3] - a[3]).slice(0, 8).map(r => ({ name: r[1].replace(/（.*）/, ''), parts: [{ v: r[3] / 100 * w, c: r[0] === 'food' ? '#eb6834' : '#9ec5f4' }], label: f(r[3] / 100 * w, 1) })), { w: 320, left: 108, right: 46, rh: 20, label: '垃圾构成' }), el('p', { class: 'note', text: '各楼按同一成分比例拆分。' }));
      if (B.tfood[i] > 100) out.push(el('h3', { text: '厨余缺口' }), el('p', { text: B.rk[i] ? `名单上的第 ${B.rk[i]} 个点加收厨余后，这栋楼就在 10 分钟内。` : '400 个优先点都不能把这栋楼带进 10 分钟。' }));
    }
    if (bg) out.push(el('p', { class: 'note', text: '普查楼宇组群：' + bg }));
    p.replaceChildren(...out);
  }
  function planOut() {
    const s = M.stats({ dc: S.dc, hma: S.hma }, 'food', S.k, S.tps), o = $('planOut'); if (!o) return;
    $('planK').textContent = S.k;
    o.replaceChildren(el('p', { class: 'lead', text: `${area()}的厨余缺口由 ${f(s.out, 1)} 降到 ${f(s.outPlan, 1)} 吨/日，10 分钟内能到的居民由 ${f(100 * s.w10 / s.pop, 1)}% 升到 ${f(100 * s.plan / s.pop, 1)}%。` }), el('h3', { text: '各类房屋，10 分钟内能到的比例' }), V.key([['#9ec5f4', '现有'], ['#00a888', '加点后增加']]), V.bars(s.g.map((g, i) => ({ g, i })).filter(x => x.g.pop).map(({ g, i }) => ({ name: M.attrs.groups[i], parts: [{ v: 100 * g.w10 / g.pop, c: '#9ec5f4' }, { v: 100 * (g.plan - g.w10) / g.pop, c: '#00a888' }], label: f(100 * g.plan / g.pop, 1) + '%' })), { w: 320, left: 88, right: 52, rh: 26, max: 100, label: '加点后覆盖率' }));
  }
  function pPlan() {
    const p = $('p-plan'), dn = S.dc >= 0 ? M.attrs.dc[S.dc].n : null, list = M.charts.up.filter(u => !dn || u[4] === dn);
    const r = el('input', { type: 'range', min: 0, max: 400, step: 1, value: S.k, 'aria-label': '加收厨余的点数' }); let tm; r.addEventListener('input', () => { S.k = +r.value; planOut(); clearTimeout(tm); tm = setTimeout(() => set({ metric: 'plan', mat: 'food', keep: true }), 120); });
    const c = el('input', { type: 'checkbox' }); c.checked = S.tps; c.addEventListener('change', () => set({ tps: c.checked, metric: 'plan', mat: 'food', keep: true }));
    p.replaceChildren(el('h2', { text: '让现有回收点也收厨余' }), el('p', { class: 'lead', text: '名单按每个点能多覆盖多少厨余排序。拖动滑块，看地图上哪些楼变绿。' }), el('div', { class: 'big', style: 'margin-top:12px' }, el('span', { id: 'planK' }), el('small', { text: '个点加收厨余' })), r, el('div', { class: 'presets' }, [0, 25, 50, 100, 200, 400].map(k => el('button', { class: 'btn small', type: 'button', text: k, onclick: () => set({ k, metric: 'plan', mat: 'food' }) }))), el('label', { class: 'check', style: 'margin-top:10px' }, c, '租置屋邨每座放一个厨余桶'), el('div', { id: 'planOut' }), el('h3', { text: dn ? dn + '的优先点' : '优先点' }), ...list.slice(0, 40).map(u => el('button', { class: 'rowbtn', type: 'button', onclick: () => { if (S.k < u[0]) set({ k: u[0], metric: 'plan', mat: 'food' }); K.goto(u[5], u[6]); } }, el('span', null, u[0] + '. ' + u[1], el('small', { text: u[2] + '，' + (dn ? '' : u[4] + '，') + (u[3] === '公众' ? '公众可用' : '只限住户') })), el('span', { text: '+' + f(u[7], 2) }))), el('p', { class: 'note', text: (list.length > 40 ? '只列前 40 个，共 ' + list.length + ' 个。' : '') + '右侧是按次序新增覆盖的厨余，吨/日。场地、卫生和收运要逐个核实。' }));
    planOut();
  }
  function left() {
    const btn = (on, t, sw, cb) => el('button', { class: 'layer', type: 'button', 'aria-pressed': String(on), onclick: cb }, el('span', { class: 'sw' }, sw.map(c => el('i', { style: 'background:' + c }))), t);
    $('metrics').replaceChildren(...METRICS.map(m => btn(S.metric === m[0], m[1], m[2], () => set({ metric: m[0], ...(m[0] === 'plan' ? { mat: 'food', tab: 'plan' } : {}) }))));
    $('mats').replaceChildren(...M.MATS.map(m => btn(S.mat === m[0], m[1], [m[2]], () => set({ mat: m[0], ...(S.metric === 'plan' && m[0] !== 'food' ? { metric: 'time' } : {}) }))));
    $('groups').replaceChildren(...M.attrs.groups.map((g, i) => { const c = el('input', { type: 'checkbox' }); c.checked = S.groups.has(i); c.addEventListener('change', () => { c.checked ? S.groups.add(i) : S.groups.delete(i); K.paint(); }); return el('label', { class: 'check' }, c, el('i', { style: 'background:' + M.GCOL[i] }), g); }));
    $('selDc').value = S.dc; const hs = M.attrs.hma.map((h, i) => [h, i]).filter(x => x[0] && (S.dc < 0 || M.hmaDc[x[1]] === S.dc || x[1] === S.hma)).sort((a, b) => a[0].localeCompare(b[0], 'zh-Hant'));
    $('selHma').replaceChildren(el('option', { value: -1, text: '全部' }), ...hs.map(x => el('option', { value: x[1], text: x[0] }))); $('selHma').value = S.hma; $('selCase').value = M.CASES.findIndex(c => c.h === S.hma); $('ovPts').checked = S.pts;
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
    if (h.kind === 'h') a = [f(h.p.t, 2) + ' 吨/日够不着', f(h.p.s) + '% 的居民在 10 分钟外', f(h.p.pop) + ' 人'];
    else if (h.kind === 'p') { const r = M.points.rows[h.id]; a = [r[7], M.points.types[r[2]] + (r[3] === 1 ? '，公众可用' : r[3] === 2 ? '，只限住户' : ''), '收：' + M.MATS.filter((m, j) => r[4] >> j & 1).map(m => m[1]).join('；'), S.metric === 'plan' && r[6] ? '优先次序第 ' + r[6] : '']; }
    else { const i = h.id, B = M.B; a = [M.name(i), B.pop[i] ? (S.metric === 'waste' ? f(B.w[i] / 10, 1) + ' 公斤/日' : S.metric === 'type' ? M.attrs.groups[B.grp[i]] : S.metric === 'acc' ? '供需比 ' + (+B['a' + S.mat][i].toPrecision(2)) : M.matName[S.mat] + ' ' + tmin(M.time(S.mat, i))) : '没有居民记录', f(B.pop[i]) + ' 人，高 ' + f(B.h[i] / 10) + ' 米']; }
    t.replaceChildren(...a.filter(Boolean).map((x, i) => el(i ? 'small' : 'b', { text: x }))); t.classList.add('show'); const bx = $('mapBox'); let x = pt.x + 14, y = pt.y + 14; if (x + t.offsetWidth > bx.clientWidth) x = pt.x - t.offsetWidth - 10; if (y + t.offsetHeight > bx.clientHeight) y = pt.y - t.offsetHeight - 10; t.style.transform = `translate(${x}px,${y}px)`;
  };
  function wire() {
    $('selCase').replaceChildren(el('option', { value: -1, text: '选一个' }), ...M.CASES.map((c, i) => el('option', { value: i, text: c.zh })));
    $('selDc').replaceChildren(el('option', { value: -1, text: '全港' }), ...M.attrs.dc.map((d, i) => el('option', { value: i, text: d.n }))); $('selDc').onchange = e => set({ dc: +e.target.value }, true);
    $('selCase').onchange = e => { const c = M.CASES[+e.target.value]; if (c) set({ dc: M.hmaDc[c.h], hma: c.h, metric: 'time', mat: 'food', pts: true, shape: 'bld', tab: 'area' }, true); }; $('selHma').onchange = e => { const h = +e.target.value; set({ hma: h, ...(h >= 0 && S.dc < 0 ? { dc: M.hmaDc[h] } : {}) }, true); };
    $('persp').onclick = e => e.target.dataset.p && set({ persp: e.target.dataset.p, keep: true }); $('shape').onclick = e => e.target.dataset.s && set({ shape: e.target.dataset.s, keep: true });
    $('ovPts').onchange = e => { S.pts = e.target.checked; K.paint(); legend(); }; $('ovLine').onchange = e => { S.line = e.target.checked; K.paint(); }; $('selBase').onchange = e => { S.base = e.target.value; K.base(S.base); K.paint(); };
    $('btnOrbit').onclick = e => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', String(on)); K.orbit(on); }; $('btnHome').onclick = () => set({ dc: -1 }, true);
    $('btnMethod').onclick = () => $('dlg').showModal(); $('dlgX').onclick = () => $('dlg').close(); $('lands').onerror = e => e.target.remove();
    for (const b of document.querySelectorAll('.tab')) b.onclick = () => { S.tab = b.dataset.tab; tabs(); }; for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => view(b.dataset.view);
    let tm; $('q').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { const q = e.target.value.trim(), r = []; if (q) { const A = M.attrs, B = M.B, ok = A.names.map(n => n.includes(q)), bk = A.bg.map(n => n.includes(q)); for (let i = 0; i < B.n && r.length < 400; i++) if (ok[B.nm[i]] || bk[B.bg[i]]) r.push(i); r.sort((a, b) => ok[B.nm[b]] - ok[B.nm[a]] || B.pop[b] - B.pop[a]); }
      $('hits').replaceChildren(...(q && !r.length ? [el('small', { text: '没有找到，试试繁体写法。' })] : r.slice(0, 8).map(i => el('button', { type: 'button', onclick: () => { K.onPick(i); K.goto(M.B.lng[i], M.B.la[i]); } }, M.name(i), el('small', { text: M.attrs.dc[M.B.dc[i]].n + '，' + f(M.B.pop[i]) + ' 人' }))))); }, 180); };
  }
  (async () => {
    try { await M.load(); } catch (e) { $('loading').replaceChildren(el('b', { text: '数据没有读到' }), el('span', { text: e.message + '。请确认 data 文件夹和 index.html 在一起。' })); return; }
    M.CASES.forEach(c => { c.h = M.attrs.hma.indexOf(c.zh); }); wire(); M.buildCharts(o => { view('map'); set({ shape: 'bld', tab: 'area', ...o }, true); }); pBld();
    K.init(S, () => { K.persp(S.persp, false); set({}); K.fit(); $('loading').classList.add('off'); window.MSW.ready = true; });
  })();
})();
