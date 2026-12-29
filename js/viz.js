/* Small SVG chart helpers */
(() => {
  'use strict';
  const M = window.MSW, NS = 'http://www.w3.org/2000/svg', V = M.V = {};
  V.el = (tag, a, ...kids) => { const e = document.createElement(tag); for (const k in a || {}) { const v = a[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c); return e; };
  const el = V.el, sv = (p, t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; p.appendChild(e); return e; };
  V.f = (v, d = 0) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  V.key = items => el('div', { class: 'key' }, items.map(([c, t]) => el('span', null, el('i', { style: 'background:' + c }), t)));
  function base(w, h, label) { const box = el('div', { class: 'chart' }), s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label || ''); box.append(s); const tip = el('div', { class: 'ctip' }); box.append(tip);
    const show = (e, html) => { tip.replaceChildren(...html.map((x, i) => i ? el('div', { text: x }) : el('b', { text: x }))); tip.classList.add('show'); const r = box.getBoundingClientRect(); let x = e.clientX - r.left + 12, y = e.clientY - r.top + 12; if (x + tip.offsetWidth > r.width) x = Math.max(0, x - tip.offsetWidth - 24); tip.style.transform = `translate(${x}px,${y}px)`; };
    return { box, s, show, hide: () => tip.classList.remove('show') }; }
  /* Bars: rows [{name, parts:[{v,c,t}], label, ci:[a,b], tip:[...], on}] */
  V.bars = (rows, o) => {
    const w = o.w || 560, rh = o.rh || 22, L = o.left || 120, R = o.right || 60, top = 4, ax = o.axis ? 20 : 2, h = top + rows.length * rh + ax, c = base(w, h, o.label), mx = o.max || Math.max(...rows.map(r => r.parts.reduce((a, p) => a + p.v, 0))), X = v => L + v / mx * (w - L - R);
    for (const t of o.axis || []) { sv(c.s, 'line', { x1: X(t), x2: X(t), y1: top, y2: h - ax, stroke: '#d3d8d2' }); sv(c.s, 'text', { x: X(t), y: h - 5, 'text-anchor': 'middle' }, V.f(t) + (o.axisUnit || '')); }
    rows.forEach((r, i) => {
      const y = top + i * rh, bh = Math.min(14, rh - 7), by = y + (rh - bh) / 2; sv(c.s, 'text', { x: L - 8, y: y + rh / 2 + 4, 'text-anchor': 'end', class: 's' }, r.name);
      let a = 0; r.parts.forEach((p, j) => { const x0 = X(a), x1 = X(a + p.v), last = j === r.parts.length - 1; a += p.v; if (p.v > 0) sv(c.s, 'rect', { x: x0, y: by, width: Math.max(1, x1 - x0 - (last ? 0 : 2)), height: bh, rx: last ? 3 : 0, fill: p.c }); });
      if (r.ci) { const m = by + bh / 2; sv(c.s, 'path', { d: `M${X(r.ci[0])} ${m}H${X(r.ci[1])}M${X(r.ci[0])} ${m - 3}v6M${X(r.ci[1])} ${m - 3}v6`, stroke: '#16211f', 'stroke-width': 1.4, fill: 'none' }); }
      if (r.mark != null) sv(c.s, 'line', { x1: X(r.mark), x2: X(r.mark), y1: by - 3, y2: by + bh + 3, stroke: '#16211f', 'stroke-width': 2 });
      if (r.label != null) sv(c.s, 'text', { x: X(Math.max(a, r.ci ? r.ci[1] : 0, r.mark || 0)) + 6, y: y + rh / 2 + 4 }, r.label);
      const hit = sv(c.s, 'rect', { x: 0, y, width: w, height: rh, fill: 'transparent' }); if (r.tip) { hit.addEventListener('pointermove', e => c.show(e, r.tip)); hit.addEventListener('pointerleave', c.hide); } if (r.on) { hit.style.cursor = 'pointer'; hit.addEventListener('click', r.on); }
    });
    return c.box;
  };
  /* Lines: series [{name,c,pts:[[x,y]],dash,end}] */
  V.lines = (series, o) => {
    const w = o.w || 560, h = o.h || 270, L = o.left || 40, R = o.right || 138, T = 10, Bm = 34, c = base(w, h, o.label), [x0, x1] = o.x, [y0, y1] = o.y, lg = o.log ? Math.log10 : v => v;
    const X = v => L + (lg(v) - lg(x0)) / (lg(x1) - lg(x0)) * (w - L - R), Y = v => T + (y1 - v) / (y1 - y0) * (h - T - Bm);
    for (const t of o.yt) { sv(c.s, 'line', { x1: L, x2: w - R, y1: Y(t), y2: Y(t), stroke: '#dfe3dd' }); sv(c.s, 'text', { x: L - 6, y: Y(t) + 4, 'text-anchor': 'end' }, V.f(t) + (o.yu || '')); }
    for (const t of o.xt) sv(c.s, 'text', { x: X(t), y: h - 18, 'text-anchor': 'middle' }, o.xf ? o.xf(t) : V.f(t));
    if (o.xl) sv(c.s, 'text', { x: (L + w - R) / 2, y: h - 3, 'text-anchor': 'middle' }, o.xl);
    for (const m of o.vl || []) sv(c.s, 'line', { x1: X(m), x2: X(m), y1: T, y2: h - Bm, stroke: '#68736f', 'stroke-dasharray': '3 3' });
    const ends = [];
    for (const s of series) { sv(c.s, 'path', { d: 'M' + s.pts.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L'), fill: 'none', stroke: s.c, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-dasharray': s.dash || 'none' }); if (o.dots) for (const p of s.pts) sv(c.s, 'circle', { cx: X(p[0]), cy: Y(p[1]), r: 4, fill: s.c, stroke: '#fcfcfb', 'stroke-width': 2 }); const e = s.pts[s.pts.length - 1]; ends.push({ y: Y(e[1]), y0: Y(e[1]), x: X(e[0]), s }); }
    if (o.ends !== false) { ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14); let over = ends.length ? ends[ends.length - 1].y - (h - Bm + 4) : 0; for (let i = ends.length - 1; i >= 0 && over > 0; i--) { ends[i].y -= over; over = i ? ends[i - 1].y - (ends[i].y - 14) : 0; } for (const e of ends) { sv(c.s, 'line', { x1: e.x + 4, y1: e.y0, x2: e.x + 12, y2: e.y, stroke: e.s.c, 'stroke-width': 1.5 }); sv(c.s, 'text', { x: e.x + 15, y: e.y + 4, class: 's' }, e.s.name); } }
    if (o.mark) o.mark(c.s, X, Y, sv);
    const cur = sv(c.s, 'line', { y1: T, y2: h - Bm, stroke: '#16211f', opacity: 0 }), hit = sv(c.s, 'rect', { x: L, y: T, width: w - L - R, height: h - T - Bm, fill: 'transparent' });
    hit.addEventListener('pointermove', e => { const r = c.s.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * w, base = series[0].pts; let bi = 0, bd = 1e9; base.forEach((p, i) => { const d = Math.abs(X(p[0]) - px); if (d < bd) { bd = d; bi = i; } }); const x = X(base[bi][0]); cur.setAttribute('x1', x); cur.setAttribute('x2', x); cur.setAttribute('opacity', .5); c.show(e, o.tip ? o.tip(bi) : [(o.xf ? o.xf(base[bi][0]) : base[bi][0]) + (o.tipU || ''), ...series.map(s => s.name + '  ' + V.f(s.pts[bi][1], 1) + (o.yu || ''))]); });
    hit.addEventListener('pointerleave', () => { c.hide(); cur.setAttribute('opacity', 0); });
    return c.box;
  };
  /* Dots and intervals: rows [{name, dots:[{v,c}], ci, label, tip}] */
  V.dots = (rows, o) => {
    const w = o.w || 560, rh = o.rh || 26, L = o.left || 150, R = o.right || 120, h = rows.length * rh + 30, c = base(w, h, o.label), lg = o.log ? Math.log : v => v, [a, b] = o.x, X = v => L + (lg(v) - lg(a)) / (lg(b) - lg(a)) * (w - L - R);
    for (const t of o.xt) { sv(c.s, 'line', { x1: X(t), x2: X(t), y1: 4, y2: h - 24, stroke: t === o.ref ? '#16211f' : '#dfe3dd' }); sv(c.s, 'text', { x: X(t), y: h - 8, 'text-anchor': 'middle' }, String(t) + (o.xu || '')); }
    rows.forEach((r, i) => { const y = 4 + i * rh + rh / 2; sv(c.s, 'text', { x: L - 10, y: y + 4, 'text-anchor': 'end', class: 's' }, r.name);
      if (r.ci) sv(c.s, 'line', { x1: X(Math.max(a, r.ci[0])), x2: X(Math.min(b, r.ci[1])), y1: y, y2: y, stroke: r.dots[0].c, 'stroke-width': 2 }); else if (r.dots.length > 1) { const xs = r.dots.map(d => X(d.v)); sv(c.s, 'line', { x1: Math.min(...xs), x2: Math.max(...xs), y1: y, y2: y, stroke: '#b9c1bb', 'stroke-width': 2 }); }
      for (const d of r.dots) sv(c.s, 'circle', { cx: X(d.v), cy: y, r: 5, fill: d.c, stroke: '#fcfcfb', 'stroke-width': 2 });
      if (r.label) sv(c.s, 'text', { x: w - R + 10, y: y + 4 }, r.label);
      const hit = sv(c.s, 'rect', { x: 0, y: y - rh / 2, width: w, height: rh, fill: 'transparent' }); if (r.tip) { hit.addEventListener('pointermove', e => c.show(e, r.tip)); hit.addEventListener('pointerleave', c.hide); } });
    return c.box;
  };
  V.table = (head, rows) => el('details', null, el('summary', { text: 'Show data table' }), el('div', { class: 'tw' }, el('table', null, el('tr', null, head.map(h => el('th', { text: h }))), rows.map(r => el('tr', null, r.map(x => el('td', { text: x == null ? '' : typeof x === 'number' ? V.f(x, Number.isInteger(x) ? 0 : Math.abs(x) < 1 ? 3 : 1) : x })))))));
})();
