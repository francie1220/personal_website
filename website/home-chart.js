// Home-page FX chart (drawing engine: bp-chart.js). Reads the same data file as the Performance page.
(function () {
  const root = document.getElementById('home-fx-chart');
  if (!root || !window.BPChart) return;
  const wrap = root.closest('.home-fx');
  const read = document.getElementById('home-fx-readout');
  const STYLE = [
    { name: 'Before fees', color: '#99815c', fill: 0.20 },
    { name: 'After fees', color: '#292d28', fill: 0.10 },
  ];
  const valueEls = [...wrap.querySelectorAll('.home-fx-legend span')].map(span =>
    span.querySelector('.hfx-val') || span.appendChild(document.createElement('b')));

  fetch(root.dataset.src || 'performance-data.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw Error('Data unavailable'); return r.json(); })
    .then(data => {
      const fx = data.fx;
      BPChart.draw({
        root, wrap, readout: read, valueEls,
        dates: fx.dates,
        series: fx.series.slice(0, 2).map((s, j) => ({ ...STYLE[j], values: s.values.map(v => v - 100) })),
        geom: { W: 820, H: 250, L: 55, R: 25, T: 15, B: 35 },
        scale: all => {
          const lo = Math.min(0, Math.floor(Math.min(...all) / 100) * 100);
          const hi = Math.ceil(Math.max(...all) / 100) * 100;
          const ticks = [];
          for (let v = Math.ceil(lo / 200) * 200; v <= hi; v += 200) ticks.push(v);
          return { lo, hi, ticks };
        },
        xTicks: ts => [{ t: ts[0], label: fx.dates[0], anchor: 'start' },
                       { t: ts[ts.length - 1], label: fx.dates[fx.dates.length - 1], anchor: 'end' }],
        gap: true,
        title: 'FX cumulative returns before and after fees',
        ariaLabel: undefined,
      });
    })
    .catch(() => { read.textContent = 'Chart data could not load. Please refresh the page.'; });
})();
