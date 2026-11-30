/* ED Sim Monitor — measuring ruler for images (X-ray, CT, ECG).
   Lines are kept in the image's own pixel coordinates, so they stay in place when zooming or panning.
   Calibrate once per image by drawing over a known length; on an ECG, one big square = 5 mm = 200 ms. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const css = document.createElement('style');
  css.textContent = '.rsvg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;overflow:visible}' +
    '.rsvg text{font:600 15px system-ui,sans-serif;fill:#ffe14a;paint-order:stroke;stroke:#000;stroke-width:4px}' +
    '.ruling,.ruling img{cursor:crosshair!important}' +
    '.rcal{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:6;background:rgba(14,22,32,.96);border:1px solid #ffe14a;border-radius:10px;padding:10px 12px;color:#fff;font:15px system-ui,sans-serif;display:flex;gap:8px;align-items:center;flex-wrap:wrap;max-width:calc(100% - 20px)}' +
    '.rcal input{width:80px;min-height:36px;border-radius:6px;border:1px solid #555;background:#000;color:#fff;padding:2px 8px;font-size:16px}' +
    '.rcal button{min-height:36px;border-radius:6px;border:1px solid #ffe14a;background:#2a2a10;color:#fff;padding:2px 12px;cursor:pointer}' +
    '.rhint{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:5;background:rgba(0,0,0,.75);color:#ffe14a;border-radius:8px;padding:5px 12px;font:14px system-ui,sans-serif;pointer-events:none;white-space:nowrap}';
  document.head.append(css);

  window.Ruler = function (box, img, opt) {
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'rsvg'); box.append(svg);
    const hint = document.createElement('div'); hint.className = 'rhint'; hint.hidden = true; box.append(hint);
    let on = false, calMode = false, cur = null, start = null, form = null;
    const lines = {}, mmpp = {};
    const id = () => opt.id() || '';
    const kind = () => (opt.kind() || '').toUpperCase();
    function geo() {
      const nw = img.naturalWidth, nh = img.naturalHeight; if (!nw || img.hidden) return null;
      const r = img.getBoundingClientRect(), b = box.getBoundingClientRect();
      const k = Math.min(r.width / nw, r.height / nh);
      return { k, ox: r.left - b.left + (r.width - nw * k) / 2, oy: r.top - b.top + (r.height - nh * k) / 2, bl: b.left, bt: b.top };
    }
    const toN = (e, G) => ({ x: (e.clientX - G.bl - G.ox) / G.k, y: (e.clientY - G.bt - G.oy) / G.k });
    function text(L) {
      const dx = L.x2 - L.x1, dy = L.y2 - L.y1, d = Math.hypot(dx, dy), m = mmpp[id()];
      if (!m) return Math.round(d) + ' px · calibrate for mm';
      const mm = d * m;
      if (kind() === 'ECG') return Math.abs(dy) > Math.abs(dx) ? mm.toFixed(1) + ' mm · ' + (Math.abs(dy) * m / 10).toFixed(2) + ' mV' : mm.toFixed(1) + ' mm · ' + Math.round(Math.abs(dx) * m * 40) + ' ms';
      return mm.toFixed(1) + ' mm';
    }
    function el(n, a) { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; }
    function draw() {
      svg.textContent = '';
      const G = geo(); if (!G) return;
      const arr = (lines[id()] || []).concat(cur ? [cur] : []);
      for (const L of arr) {
        const x1 = G.ox + L.x1 * G.k, y1 = G.oy + L.y1 * G.k, x2 = G.ox + L.x2 * G.k, y2 = G.oy + L.y2 * G.k;
        svg.append(el('line', { x1, y1, x2, y2, stroke: '#000', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: .5 }));
        svg.append(el('line', { x1, y1, x2, y2, stroke: '#ffe14a', 'stroke-width': 2, 'stroke-linecap': 'round' }));
        for (const [x, y] of [[x1, y1], [x2, y2]]) svg.append(el('circle', { cx: x, cy: y, r: 4, fill: '#ffe14a', stroke: '#000', 'stroke-width': 1.5 }));
        const t = el('text', { x: (x1 + x2) / 2 + 8, y: (y1 + y2) / 2 - 8 }); t.textContent = L === cur && calMode ? 'calibration line' : text(L); svg.append(t);
      }
    }
    function setHint() {
      hint.hidden = !on || !!form;
      hint.textContent = calMode ? (kind() === 'ECG' ? 'Calibrate: draw across ONE big square (5 mm)' : 'Calibrate: draw over a known length') : 'Ruler: drag to measure' + (mmpp[id()] ? '' : ' (px until calibrated)');
    }
    function askMm(L) {
      form = document.createElement('div'); form.className = 'rcal';
      const def = kind() === 'ECG' ? 5 : 10;
      form.innerHTML = '<span>This line is</span><input type="number" min="0.1" step="0.1" value="' + def + '"><span>mm</span><button type="button" data-ok>Set</button><button type="button" data-x>Cancel</button>';
      box.append(form); setHint();
      const inp = form.querySelector('input'); inp.focus(); inp.select();
      const done = ok => {
        const v = parseFloat(inp.value);
        if (ok && v > 0) { const d = Math.hypot(L.x2 - L.x1, L.y2 - L.y1); if (d > 2) mmpp[id()] = v / d; }
        form.remove(); form = null; calMode = false; cur = null; setHint(); draw(); opt.onChange && opt.onChange();
      };
      form.querySelector('[data-ok]').onclick = e => { e.stopPropagation(); done(true); };
      form.querySelector('[data-x]').onclick = e => { e.stopPropagation(); done(false); };
      inp.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
      form.addEventListener('pointerdown', e => e.stopPropagation(), true);
    }
    box.addEventListener('pointerdown', e => {
      if (!on || form || e.target.closest('button,input,select,label,.vtools,.rcal')) return;
      const G = geo(); if (!G) return;
      e.stopPropagation(); e.preventDefault();
      const p = toN(e, G); start = p; cur = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      try { box.setPointerCapture(e.pointerId); } catch (err) {}
      draw();
    }, true);
    box.addEventListener('pointermove', e => {
      if (!on || !cur || !start) return; e.stopPropagation();
      const G = geo(); if (!G) return; const p = toN(e, G); cur.x2 = p.x; cur.y2 = p.y; draw();
    }, true);
    box.addEventListener('pointerup', e => {
      if (!on || !cur || !start) return; e.stopPropagation();
      const L = cur; start = null;
      const G = geo(); if (!G || Math.hypot(L.x2 - L.x1, L.y2 - L.y1) * G.k < 6) { cur = null; draw(); return; }
      if (calMode) { askMm(L); draw(); return; }
      (lines[id()] = lines[id()] || []).push(L); cur = null; draw();
    }, true);
    box.addEventListener('click', e => { if (on && !e.target.closest('button,input,select,label,.vtools,.rcal')) { e.stopPropagation(); } }, true);
    new ResizeObserver(draw).observe(box);
    img.addEventListener('load', draw);
    return {
      set(v) { on = !!v; calMode = false; box.classList.toggle('ruling', on); if (!on && form) { form.remove(); form = null; } setHint(); draw(); },
      isOn: () => on,
      calibrate() { on = true; calMode = true; box.classList.add('ruling'); setHint(); },
      clear() { lines[id()] = []; cur = null; draw(); },
      draw
    };
  };
})();
