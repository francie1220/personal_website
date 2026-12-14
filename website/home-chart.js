// Home-page FX chart: draws itself from inception to today, with the returns counting up
// alongside the pen. Reads the same data file as the Performance page.
(function () {
  const root = document.getElementById('home-fx-chart');
  if (!root) return;
  const wrap = root.closest('.home-fx');
  const read = document.getElementById('home-fx-readout');
  const NS = 'http://www.w3.org/2000/svg';
  const STYLE = [
    { label: 'Before fees', color: '#99815c' },
    { label: 'After fees', color: '#292d28' },
  ];
  const W = 820, H = 250, L = 55, R = 25, T = 15, B = 35;
  const DURATION = 3400;          // full draw, ms
  const GAP_SHARE = 0.16;         // share of the draw spent on the inception→first-observation gap
  const NUMBER_STEP_MS = 450;     // legend numbers update at most this often while drawing
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  fetch(root.dataset.src || 'performance-data.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw Error('Data unavailable'); return r.json(); })
    .then(data => draw(data.fx))
    .catch(() => { read.textContent = 'Chart data could not load. Please refresh the page.'; });

  function el(name, attrs, parent) {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function draw(o) {
    const dates = o.dates, last = dates.length - 1;
    const ts = dates.map(d => Date.parse(d + 'T00:00:00Z'));
    const series = o.series.slice(0, 2).map((s, j) => ({ ...STYLE[j], values: s.values.map(v => v - 100) }));
    const t0 = ts[0], t1 = ts[last];
    const all = series.flatMap(s => s.values);
    const lo = Math.min(0, Math.floor(Math.min(...all) / 100) * 100);
    const hi = Math.ceil(Math.max(...all) / 100) * 100;
    const x = t => L + (t - t0) / (t1 - t0) * (W - L - R);
    const y = v => H - B - (v - lo) / (hi - lo) * (H - T - B);
    const xs = ts.map(x);
    const fmtDate = i => new Date(ts[i]).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
    const pct = (v, dp = 2) => (v >= 0 ? '+' : '') + v.toFixed(dp) + '%';
    const fmtMonth = i => new Date(ts[i]).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

    // Legend values: during the draw they step calmly (whole %, ~2 updates/s), then settle on exact values.
    const valueEls = [...wrap.querySelectorAll('.home-fx-legend span')].map((span, j) => {
      let b = span.querySelector('.hfx-val');
      if (!b) { b = document.createElement('b'); b.className = 'hfx-val'; span.appendChild(b); }
      b.textContent = pct(0); b.style.color = STYLE[j] ? STYLE[j].color : "";
      return b;
    });

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img',
      'aria-label': `FX cumulative returns before and after fees through ${fmtDate(last)}: before fees ${pct(series[0].values[last])}, after fees ${pct(series[1].values[last])}` });
    el('title', {}, svg).textContent = 'FX cumulative returns before and after fees';
    const defs = el('defs', {}, svg);
    const uid = 'hfx' + Math.random().toString(36).slice(2, 7);
    const clipRect = el('rect', { x: 0, y: -20, width: L, height: H + 40 }, el('clipPath', { id: uid + '-clip' }, defs));
    series.forEach((s, j) => {
      const g = el('linearGradient', { id: `${uid}-fill${j}`, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
      el('stop', { offset: '0%', 'stop-color': s.color, 'stop-opacity': j ? 0.10 : 0.20 }, g);
      el('stop', { offset: '100%', 'stop-color': s.color, 'stop-opacity': 0 }, g);
    });

    const grid = el('g', { class: 'hfx-grid' }, svg);
    for (let v = Math.ceil(lo / 200) * 200; v <= hi; v += 200) {
      el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? '#cfcabb' : '#e4e0d4' }, grid);
      el('text', { x: L - 10, y: y(v) + 4, 'text-anchor': 'end' }, grid).textContent = v + '%';
    }
    el('text', { x: L, y: H - 8, 'text-anchor': 'start' }, grid).textContent = dates[0];
    el('text', { x: W - R, y: H - 8, 'text-anchor': 'end' }, grid).textContent = dates[last];

    const plot = el('g', { 'clip-path': `url(#${uid}-clip)` }, svg);
    const path = vals => vals.map((v, i) => (i ? 'L' : 'M') + xs[i + 1].toFixed(2) + ',' + y(v).toFixed(2)).join(' ');
    // Soft area washes first (behind), then the lines.
    series.forEach((s, j) => {
      const solid = s.values.slice(1);
      el('path', { d: `${path(solid)} L${xs[last].toFixed(2)},${y(lo)} L${xs[1].toFixed(2)},${y(lo)} Z`,
                   fill: `url(#${uid}-fill${j})`, stroke: 'none' }, plot);
    });
    series.forEach(s => {
      el('path', { d: `M${xs[0]},${y(s.values[0])} L${xs[1]},${y(s.values[1])}`, stroke: s.color,
                   'stroke-dasharray': '4 5', fill: 'none', opacity: 0.7 }, plot);
      el('path', { d: path(s.values.slice(1)), fill: 'none', stroke: s.color, 'stroke-width': 2,
                   'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, plot);
    });

    const cursor = el('line', { class: 'hfx-cursor', y1: T, y2: H - B, stroke: '#8a8676', 'stroke-dasharray': '2 4', opacity: 0 }, svg);
    const tips = series.map(s => {
      const g = el('g', { class: 'hfx-tip' }, svg);
      const halo = el('circle', { r: 9, fill: s.color, opacity: 0.16 }, g);
      const pulse = el('circle', { class: 'hfx-pulse', r: 4, fill: 'none', stroke: s.color, 'stroke-width': 1.2 }, g);
      el('circle', { r: 3.6, fill: s.color, stroke: '#f7f4e9', 'stroke-width': 1.5 }, g);
      return { g, halo, pulse };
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
      tips.forEach((t, j) => t.g.setAttribute('transform', `translate(${px.toFixed(2)},${y(vals[j]).toFixed(2)})`));
    }
    function setText(node, text, soft) {
      if (node.textContent === text) return;
      node.textContent = text;
      if (!soft) return;
      node.classList.remove('hfx-tick'); void node.offsetWidth; node.classList.add('hfx-tick');
    }
    function setNumbers(vals, index, { soft = false, rounded = false, month = false } = {}) {
      valueEls.forEach((b, j) => setText(b, pct(vals[j], rounded ? 0 : 2), soft));
      setText(read, index === last && !month ? 'As of ' + fmtDate(last) : (month ? fmtMonth(index) : fmtDate(index)), soft);
    }
    function place(px, vals, index) {   // immediate (hover, keyboard, final state)
      moveTips(px, vals);
      setNumbers(vals, index);
    }

    // ---- draw-on animation
    let done = false, raf = 0;
    const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // easeInOutCubic
    const xAt = u => u < GAP_SHARE ? xs[0] + (xs[1] - xs[0]) * (u / GAP_SHARE)
                                   : xs[1] + (xs[last] - xs[1]) * ((u - GAP_SHARE) / (1 - GAP_SHARE));
    function finish() {
      cancelAnimationFrame(raf);
      done = true;
      clipRect.setAttribute('width', W);
      moveTips(xs[last], series.map(s => s.values[last]));
      setNumbers(series.map(s => s.values[last]), last, { soft: true });
      wrap.classList.add('hfx-done');
      read.setAttribute('aria-live', 'polite');
    }
    function play() {
      wrap.classList.add('hfx-ready');
      if (reduceMotion) return finish();
      read.setAttribute('aria-live', 'off');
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
          setNumbers(p.values, p.index, { soft: true, rounded: true, month: true });
        }
        if (u < 1) raf = requestAnimationFrame(frame); else finish();
      };
      raf = requestAnimationFrame(frame);
    }
    moveTips(xs[0], series.map(s => s.values[0]));
    setNumbers(series.map(s => s.values[0]), 0, { rounded: true, month: true });
    if ('IntersectionObserver' in window && !reduceMotion) {
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); play(); } }, { threshold: 0.35 });
      io.observe(root);
    } else play();

    // ---- exploration (after the draw; touching the chart early completes it)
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
      place(xs[last], series.map(s => s.values[last]), last);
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
})();
