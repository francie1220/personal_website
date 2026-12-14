// Interactive home-page FX chart. Reads the same data file as the Performance page,
// so updating the data updates both pages. Layout matches the original static SVG.
(function () {
  const root = document.getElementById('home-fx-chart');
  if (!root) return;
  const read = document.getElementById('home-fx-readout');
  const src = root.dataset.src || 'performance-data.json';
  const NS = 'http://www.w3.org/2000/svg';
  // Before fees = gross "Portfolio Return"; After fees = "Return net of fees".
  const STYLE = [
    { label: 'Before fees', color: '#99815c' },
    { label: 'After fees', color: '#292d28' },
  ];
  const W = 820, H = 250, L = 55, R = 25, T = 15, B = 35;

  fetch(src, { cache: 'no-store' })
    .then(r => { if (!r.ok) throw Error('Data unavailable'); return r.json(); })
    .then(data => draw(data.fx))
    .catch(() => { read.textContent = 'Chart data could not load. Please refresh the page.'; });

  function draw(o) {
    const dates = o.dates;
    const ts = dates.map(d => Date.parse(d + 'T00:00:00Z'));
    const series = o.series.slice(0, 2).map((s, j) => ({ ...STYLE[j], values: s.values.map(v => v - 100) }));
    const t0 = ts[0], t1 = ts[ts.length - 1];
    const all = series.flatMap(s => s.values);
    const lo = Math.min(0, Math.floor(Math.min(...all) / 100) * 100);
    const hi = Math.ceil(Math.max(...all) / 100) * 100;
    const x = t => L + (t - t0) / (t1 - t0) * (W - L - R);
    const y = v => H - B - (v - lo) / (hi - lo) * (H - T - B);
    const last = dates.length - 1;
    const asOf = new Date(t1).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="FX cumulative returns before and after fees through ${asOf}"><title>FX cumulative returns before and after fees</title>`;
    for (let v = Math.ceil(lo / 200) * 200; v <= hi; v += 200) {
      svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#dedacd"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
    }
    series.forEach(s => {
      // First observation (inception) to the start of daily data is drawn dashed, as before.
      svg += `<path d="M${x(ts[0]).toFixed(2)},${y(s.values[0]).toFixed(2)} L${x(ts[1]).toFixed(2)},${y(s.values[1]).toFixed(2)}" stroke="${s.color}" stroke-dasharray="4 5" fill="none"/>`;
      svg += `<path d="${s.values.slice(1).map((v, i) => (i ? 'L' : 'M') + x(ts[i + 1]).toFixed(2) + ',' + y(v).toFixed(2)).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`;
      svg += `<circle class="marker" r="3.5" fill="${s.color}" stroke="#f7f4e9" stroke-width="1.5"/>`;
    });
    svg += `<line class="cursor" y1="${T}" y2="${H - B}" stroke="#777568" stroke-dasharray="3 4" visibility="hidden"/>`;
    svg += `<text x="${L}" y="${H - 8}" text-anchor="start">${dates[0]}</text><text x="${W - R}" y="${H - 8}" text-anchor="end">${dates[last]}</text></svg>`;
    root.innerHTML = svg;

    const cursor = root.querySelector('.cursor');
    const markers = [...root.querySelectorAll('.marker')];
    let index = last;
    function show(i, active) {
      index = Math.max(0, Math.min(last, i));
      const cx = x(ts[index]);
      cursor.setAttribute('x1', cx); cursor.setAttribute('x2', cx);
      cursor.setAttribute('visibility', active ? 'visible' : 'hidden');
      markers.forEach((m, j) => { m.setAttribute('cx', cx); m.setAttribute('cy', y(series[j].values[index])); });
      read.textContent = dates[index] + ' · ' + series.map(s => s.label + ': ' + s.values[index].toFixed(2) + '%').join(' · ');
    }
    function nearest(clientX) {
      const box = root.getBoundingClientRect();
      const t = t0 + ((clientX - box.left) / box.width * W - L) / (W - L - R) * (t1 - t0);
      let a = 0, b = last;
      while (a < b) { const m = (a + b) >> 1; if (ts[m] < t) a = m + 1; else b = m; }
      if (a > 0 && Math.abs(ts[a - 1] - t) < Math.abs(ts[a] - t)) a--;
      return a;
    }
    root.addEventListener('pointermove', e => show(nearest(e.clientX), true));
    root.addEventListener('pointerdown', e => show(nearest(e.clientX), true));
    root.addEventListener('pointerleave', () => show(last, false));
    root.addEventListener('keydown', e => {
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key];
      if (step === undefined) return;
      e.preventDefault();
      show(Number.isFinite(step) ? index + step : (step < 0 ? 0 : last), true);
    });
    root.addEventListener('blur', () => show(last, false));
    show(last, false);
  }
})();
