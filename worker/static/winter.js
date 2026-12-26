// Winter: engraved snowflakes and soft snow falling behind the text, and the New Year countdown.
// No snow under reduced motion, while the tab is hidden, or when the reader switched it off.
{
  const canvas = document.querySelector('.ambient canvas'), button = document.querySelector('.snowtoggle');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let off = false;
  try { off = localStorage.getItem('snow') === 'off'; } catch (e) {}
  const ctx = canvas && canvas.getContext('2d');
  if (ctx) {
    let w = 0, h = 0, flakes = [], raf = 0, last = 0;
    // Six kinds of flake, drawn once each and stamped from then on.
    const kinds = [0, 1, 2, 3, 4, 5].map(k => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'); g.translate(32, 32); g.lineCap = 'round';
      if (k > 3) {
        const s = g.createRadialGradient(0, 0, 2, 0, 0, 26);
        s.addColorStop(0, '#fff'); s.addColorStop(.6, 'rgba(255,255,255,.95)'); s.addColorStop(.8, 'rgba(140,172,190,.5)'); s.addColorStop(1, 'rgba(140,172,190,0)');
        g.fillStyle = s; g.beginPath(); g.arc(0, 0, 27, 0, 7); g.fill(); return c;
      }
      g.strokeStyle = '#6f97ab'; g.lineWidth = 3;
      for (let a = 0; a < 6; a++) {
        g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -27);
        for (const [y, l] of [[[-17, 8]], [[-12, 7], [-20, 6]], [[-9, 9], [-21, 5]], [[-23, 6], [-15, 9]]][k]) { g.moveTo(-l, y - l * .7); g.lineTo(0, y); g.lineTo(l, y - l * .7); }
        g.stroke();
      }
      return c;
    });
    const make = top => {
      const near = Math.random();
      return { x: Math.random() * w, y: top ? -20 : Math.random() * h, r: 3 + near * 8, v: 16 + near * 34, k: Math.random() * 6 | 0, a: Math.random() * 6, spin: (Math.random() - .5) * .8, s: Math.random() * 6, o: .28 + near * .4 };
    };
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight;
      canvas.width = w * d; canvas.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      const want = Math.round(Math.min(110, w * h / 11000));
      while (flakes.length < want) flakes.push(make());
      flakes.length = want;
    };
    const draw = t => {
      const dt = Math.min(.05, last ? (t - last) / 1000 : .016); last = t;
      ctx.clearRect(0, 0, w, h);
      flakes.forEach((f, i) => {
        f.s += dt * .7; f.a += f.spin * dt; f.y += f.v * dt; f.x += Math.sin(f.s) * 14 * dt;
        if (f.y > h + 20) { flakes[i] = make(true); return; }
        ctx.save(); ctx.globalAlpha = f.o; ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.drawImage(kinds[f.k], -f.r, -f.r, f.r * 2, f.r * 2); ctx.restore();
      });
      raf = requestAnimationFrame(draw);
    };
    const update = () => {
      cancelAnimationFrame(raf); raf = 0; last = 0;
      if (off || still.matches) ctx.clearRect(0, 0, w, h); else if (!document.hidden) raf = requestAnimationFrame(draw);
      if (button) button.textContent = off ? 'Let it snow' : 'Stop the snow';
    };
    size(); update();
    addEventListener('resize', size); document.addEventListener('visibilitychange', update); still.addEventListener('change', update);
    if (button) { button.hidden = false; button.onclick = () => { off = !off; try { localStorage.setItem('snow', off ? 'off' : 'on'); } catch (e) {} update(); }; }
  }
  // Counts down to midnight on 1 January where the reader is.
  const box = document.querySelector('.greeting');
  if (box) {
    const year = +box.dataset.year, head = box.querySelector('b'), line = box.querySelector('span');
    const n = (x, u) => `${x} ${u}${x === 1 ? '' : 's'}`;
    const tick = () => {
      const m = Math.ceil((new Date(year, 0, 1) - Date.now()) / 60000);
      if (m <= 0) { head.textContent = `Happy New Year ${year}!`; line.textContent = 'May your loot be epic and your repair kits plentiful. Love, The Rune Herald'; return; }
      const d = Math.floor(m / 1440), hr = Math.floor(m % 1440 / 60);
      line.textContent = `${year} arrives in ${d ? `${n(d, 'day')} and ${n(hr, 'hour')}` : `${n(hr, 'hour')} and ${n(m % 60, 'minute')}`}.`;
      setTimeout(tick, 20000);
    };
    tick();
  }
}
