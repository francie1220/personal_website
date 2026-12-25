const PERF_DATA='performance-data-2026-10-30.json',PERF_BASE=document.currentScript.src;
// Performance page charts (drawing engine: bp-chart.js). PERF_DATA is updated by the tracker's Website page.
(function () {
  const COLORS = ['#292d28', '#99815c'];
  const FILLS = [0.08, 0.18];
  fetch(new URL(PERF_DATA, PERF_BASE), { cache: 'no-store' })
    .then(r => { if (!r.ok) throw Error('Data unavailable'); return r.json(); })
    .then(data => {
      for (const [key, o] of Object.entries(data)) {
        const root = document.getElementById(key);
        if (!root || !window.BPChart) continue;
        const legend = document.getElementById('legend-' + key);
        const valueEls = o.series.map((s, j) => {
          const item = document.createElement('span'); item.className = 'bp-item';
          const name = document.createElement('span'); name.className = 'bp-name';
          const sw = document.createElement('i'); sw.className = 'swatch'; sw.style.background = COLORS[j];
          name.append(sw, s.name);
          const val = document.createElement('b');
          item.append(name, val); legend.appendChild(item);
          return val;
        });
        BPChart.draw({
          root, wrap: root.closest('.perf-section'), readout: document.getElementById('readout-' + key), valueEls,
          dates: o.dates,
          series: o.series.map((s, j) => ({ name: s.name, color: COLORS[j], fill: FILLS[j], values: s.values.map(v => v - 100) })),
          geom: { W: 1000, H: 410, L: 55, R: 25, T: 25, B: 45 },
          scale: all => {
            const lo = key === 'equity' ? -5 : Math.floor(Math.min(...all) / 50) * 50;
            const hi = Math.ceil(Math.max(...all) / 50) * 50;
            return { lo, hi, ticks: [0, 1, 2, 3, 4, 5].map(i => lo + (hi - lo) * i / 5) };
          },
          xTicks: ts => [0, 1, 2, 3, 4].map(i => {
            const t = ts[0] + (ts[ts.length - 1] - ts[0]) * i / 4;
            return { t, label: new Date(t).toISOString().slice(0, 7) };
          }),
          xLabelY: 410 - 12, labelDx: 9, gridColor: '#d9d5c8', zeroColor: '#c9c4b4', strokeWidth: 2.3,
          gap: key === 'fx',
          title: 'Cumulative portfolio return (%)',
          ariaLabel: `${key === 'fx' ? 'FX' : 'Equity'} cumulative return percentage, starting at 0%`,
        });
      }
    })
    .catch(() => { document.querySelectorAll('.readout').forEach(e => e.textContent = 'Chart data could not load. Please refresh the page.'); });
})();
