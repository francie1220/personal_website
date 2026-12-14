// Beyond Prices return chart: draws itself from the first observation to today (eased),
// legend returns step calmly alongside the pen and settle on exact values, then the chart
// can be explored by pointer or keyboard. Shared by the home page and the Performance page.
window.BPChart = (function () {
  const NS = 'http://www.w3.org/2000/svg';
  const DURATION = 3400;          // full draw, ms
  const NUMBER_STEP_MS = 450;     // legend numbers update at most this often while drawing
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(name, attrs, parent) {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  /**
   * opts: root, wrap, readout, valueEls (one element per series for the live value),
   *       dates, series [{name, color, values (cumulative %), fill (0..1)}],
   *       geom {W,H,L,R,T,B}, scale(all) -> {lo, hi, ticks:[v]}, xTicks(ts, x) -> [{t, label, anchor}],
   *       gap (bool: first segment is the inception→first-observation gap, drawn dashed),
   *       gridColor, zeroColor, labelDx, xLabelY, strokeWidth, title, ariaLabel
   */
  function draw(o) {
    const { root, wrap, readout: read, dates, geom } = o;
    const { W, H, L, R, T, B } = geom;
    const last = dates.length - 1;
    const ts = dates.map(d => Date.parse(d + 'T00:00:00Z'));
    const series = o.series;
    const t0 = ts[0], t1 = ts[last];
    const { lo, hi, ticks } = o.scale(series.flatMap(s => s.values));
    const x = t => L + (t - t0) / (t1 - t0) * (W - L - R);
    const y = v => H - B - (v - lo) / (hi - lo) * (H - T - B);
    const xs = ts.map(x);
    const gap = !!o.gap && last >= 2;
    const first = gap ? 1 : 0;
    const gapShare = gap ? 0.16 : 0;
    const fmtDate = i => new Date(ts[i]).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
    const fmtMonth = i => new Date(ts[i]).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
    const pct = (v, dp = 2) => (v >= 0 ? '+' : '') + v.toFixed(dp) + '%';
    const valueEls = o.valueEls || [];
    valueEls.forEach((b, j) => { b.classList.add('hfx-val'); b.style.color = series[j].color; });

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.ariaLabel ||
      `${o.title} through ${fmtDate(last)}: ` + series.map(s => `${s.name} ${pct(s.values[last])}`).join(', ') });
    el('title', {}, svg).textContent = o.title || '';
    const defs = el('defs', {}, svg);
    const uid = 'bpc' + Math.random().toString(36).slice(2, 8);
    const clipRect = el('rect', { x: 0, y: -20, width: L, height: H + 40 }, el('clipPath', { id: uid + '-clip' }, defs));
    series.forEach((s, j) => {
      const g = el('linearGradient', { id: `${uid}-fill${j}`, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
      el('stop', { offset: '0%', 'stop-color': s.color, 'stop-opacity': s.fill ?? 0.12 }, g);
      el('stop', { offset: '100%', 'stop-color': s.color, 'stop-opacity': 0 }, g);
    });

    const grid = el('g', { class: 'hfx-grid' }, svg);
    for (const v of ticks) {
      el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? (o.zeroColor || '#cfcabb') : (o.gridColor || '#e4e0d4') }, grid);
      el('text', { x: L - (o.labelDx ?? 10), y: y(v) + 4, 'text-anchor': 'end' }, grid).textContent = v.toFixed(0) + '%';
    }
    for (const tk of o.xTicks(ts, x)) {
      el('text', { x: x(tk.t), y: o.xLabelY ?? (H - 8), 'text-anchor': tk.anchor || 'middle' }, grid).textContent = tk.label;
    }

    const plot = el('g', { 'clip-path': `url(#${uid}-clip)` }, svg);
    const path = vals => vals.map((v, i) => (i ? 'L' : 'M') + xs[i + first].toFixed(2) + ',' + y(v).toFixed(2)).join(' ');
    const base = y(lo);
    series.forEach((s, j) => {
      el('path', { d: `${path(s.values.slice(first))} L${xs[last].toFixed(2)},${base} L${xs[first].toFixed(2)},${base} Z`,
                   fill: `url(#${uid}-fill${j})`, stroke: 'none' }, plot);
    });
    series.forEach(s => {
      if (gap) el('path', { d: `M${xs[0]},${y(s.values[0])} L${xs[1]},${y(s.values[1])}`, stroke: s.color,
                            'stroke-dasharray': '4 5', fill: 'none', opacity: 0.7 }, plot);
      el('path', { d: path(s.values.slice(first)), fill: 'none', stroke: s.color, 'stroke-width': o.strokeWidth || 2,
                   'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, plot);
    });

    const cursor = el('line', { class: 'hfx-cursor', y1: T, y2: H - B, stroke: '#8a8676', 'stroke-dasharray': '2 4', opacity: 0 }, svg);
    const tips = series.map(s => {
      const g = el('g', { class: 'hfx-tip' }, svg);
      el('circle', { r: 9, fill: s.color, opacity: 0.16 }, g);
      el('circle', { class: 'hfx-pulse', r: 4, fill: 'none', stroke: s.color, 'stroke-width': 1.2 }, g);
      el('circle', { r: 3.6, fill: s.color, stroke: '#f7f4e9', 'stroke-width': 1.5 }, g);
      return g;
    });
    root.replaceChildren(svg);

    // value of each series at an arbitrary x (linear between observations)
    function at(px) {
      let a = 0, b = last;
      while (a < b) { const m = (a + b) >> 1; if (xs[m] < px) a = m + 1; else b = m; }
      const i = Math.max(1, a), f = xs[i] === xs[i - 1] ? 1 : Math.min(1, Math.max(0, (px - xs[i - 1]) / (xs[i] - xs[i - 1])));
      return { index: f < 0.5 ? i - 1 : i, values: series.map(s => s.values[i - 1] + (s.values[i] - s.values[i - 1]) * f) };
    }
    function moveTips(px, vals) {
      tips.forEach((g, j) => g.setAttribute('transform', `translate(${px.toFixed(2)},${y(vals[j]).toFixed(2)})`));
    }
    function setText(node, text, soft) {
      if (!node || node.textContent === text) return;
      node.textContent = text;
      if (!soft) return;
      node.classList.remove('hfx-tick'); void node.offsetWidth; node.classList.add('hfx-tick');
    }
    const fmtMonthT = t => new Date(t).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
    function setNumbers(vals, index, { soft = false, rounded = false, month = false, t = null } = {}) {
      valueEls.forEach((b, j) => setText(b, pct(vals[j], rounded ? 0 : 2), soft));
      const label = month ? (t === null ? fmtMonth(index) : fmtMonthT(t)) : (index === last ? 'As of ' + fmtDate(last) : fmtDate(index));
      setText(read, label, soft);
    }
    function place(px, vals, index) {   // immediate (hover, keyboard, final state)
      moveTips(px, vals);
      setNumbers(vals, index);
    }

    // ---- draw-on animation
    let done = false, raf = 0;
    const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // easeInOutCubic
    const xAt = u => u < gapShare ? xs[0] + (xs[1] - xs[0]) * (u / gapShare)
                                  : xs[first] + (xs[last] - xs[first]) * ((u - gapShare) / (1 - gapShare));
    const finalVals = series.map(s => s.values[last]);
    function finish() {
      cancelAnimationFrame(raf);
      done = true;
      clipRect.setAttribute('width', W);
      moveTips(xs[last], finalVals);
      setNumbers(finalVals, last, { soft: true });
      wrap.classList.add('hfx-done');
      read && read.setAttribute('aria-live', 'polite');
    }
    function play() {
      wrap.classList.add('hfx-ready');
      if (reduceMotion) return finish();
      read && read.setAttribute('aria-live', 'off');
      let start = 0, lastTick = -Infinity;
      const frame = now => {
        if (!start) start = now + 450;                 // let the grid settle in first
        const u = Math.min(1, Math.max(0, (now - start) / DURATION));
        const px = xAt(ease(u));
        clipRect.setAttribute('width', px + 1);
        const p = at(px);
        moveTips(px, p.values);                        // the pen moves every frame…
        if (now - lastTick >= NUMBER_STEP_MS && u < 1) {   // …the numbers only step occasionally
          lastTick = now;
          const t = t0 + (px - L) / (W - L - R) * (t1 - t0);   // the pen's date, also inside the inception gap
          setNumbers(p.values, p.index, { soft: true, rounded: true, month: true, t });
        }
        if (u < 1) raf = requestAnimationFrame(frame); else finish();
      };
      raf = requestAnimationFrame(frame);
    }
    moveTips(xs[0], series.map(s => s.values[0]));
    setNumbers(series.map(s => s.values[0]), 0, { rounded: true, month: true });
    if ('IntersectionObserver' in window && !reduceMotion) {
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); play(); } }, { threshold: 0.12 });
      io.observe(root);
    } else play();

    // ---- exploration (touching the chart before the draw ends completes it)
    let index = last;
    function show(i) {
      index = Math.max(0, Math.min(last, i));
      cursor.setAttribute('x1', xs[index]); cursor.setAttribute('x2', xs[index]);
      cursor.setAttribute('opacity', 1);
      wrap.classList.add('hfx-exploring');
      place(xs[index], series.map(s => s.values[index]), index);
    }
    function rest() {
      cursor.setAttribute('opacity', 0);
      wrap.classList.remove('hfx-exploring');
      index = last;
      place(xs[last], finalVals, last);
    }
    function nearest(clientX) {
      const box = root.getBoundingClientRect();
      return at((clientX - box.left) / box.width * W).index;
    }
    const interact = e => { if (!done) finish(); show(nearest(e.clientX)); };
    root.addEventListener('pointermove', interact);
    root.addEventListener('pointerdown', interact);
    root.addEventListener('pointerleave', () => done && rest());
    root.addEventListener('blur', () => done && rest());
    root.addEventListener('keydown', e => {
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
      if (step === undefined) return;
      e.preventDefault();
      if (!done) finish();
      show(Number.isFinite(step) ? index + step : (step < 0 ? 0 : last));
    });
  }

  return { draw };
})();
