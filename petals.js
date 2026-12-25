/* Falling petals that settle on ledges, can be brushed, rolled into a flower ball,
   grabbed and thrown. Tune the numbers in CFG. */
const Petals = (() => {
  const CFG = {
    air: innerWidth < 600 ? 18 : 40,  // petals falling at once
    pile: 22,        // tallest pile on a card, px
    floorPile: 30,   // tallest pile at the bottom of the screen
    maxSettled: 420,
    brush: 28,       // finger reach on petals that are lying down, px
    breeze: 110,     // how far around the finger the air moves, px
    gust: 70,        // fastest a push can drift a flying petal, px per second
    maxBall: 32,     // ball radius before it bursts
  };
  const canvas = document.getElementById('petals'), ctx = canvas.getContext('2d');
  const toggle = document.getElementById('petalToggle');
  const COL = 9, rand = (a, b) => a + Math.random() * (b - a);
  let W, H, air = [], settled = [], balls = [], ledges = [], held = null, last = 0, raf = 0;
  const ptr = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };

  /* ---- sprites: marigold, rose, mogra ---- */
  function sprite(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w * 3; c.height = h * 3;
    const g = c.getContext('2d'); g.scale(3, 3); draw(g, w, h); return { img: c, w, h };
  }
  const petal = (c1, c2, ruffle) => sprite(16, 19, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, w, h); f.addColorStop(0, c1); f.addColorStop(1, c2);
    g.fillStyle = f; g.beginPath(); g.moveTo(w / 2, h);
    g.bezierCurveTo(-3, h * .65, 0, 0, w * .3, 1);
    if (ruffle) { g.quadraticCurveTo(w * .4, 4, w * .5, 1); g.quadraticCurveTo(w * .6, 4, w * .7, 1); }
    else g.quadraticCurveTo(w * .5, 5, w * .7, 1);
    g.bezierCurveTo(w, 0, w + 3, h * .65, w / 2, h); g.fill();
  });
  const sprites = [petal('#ffd34d', '#ee7b0c', true), petal('#ffb21f', '#e25f05', true),
    petal('#ff6b7d', '#b80f35'), petal('#ffc2c9', '#e05a78'), petal('#fffdf4', '#eadfbd')];
  const bud = new Image();
  bud.onload = () => sprites.push({ img: bud, w: 21, h: 21 * bud.height / bud.width });
  bud.src = 'assets/art/bud.webp';

  function make(x, y, vx = 0, vy = 0) {
    return { s: sprites[Math.random() * sprites.length | 0], x, y, vx, vy,
      a: rand(0, 6.3), spin: rand(-1.6, 1.6), size: rand(.7, 1.1),
      fall: rand(32, 60), phase: rand(0, 6.3), noLand: 0 };
  }
  function resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  }

  /* ---- ledges are the top edges of [data-ledge] elements plus the screen bottom ---- */
  function measure() {
    ledges = [{ el: null, left: 0, width: W, top: H, max: CFG.floorPile }];
    for (const el of document.querySelectorAll('[data-ledge]')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.top > 30 && r.top < H - 20) ledges.push({ el, left: r.left, width: r.width, top: r.top, max: el.matches('.btn') ? 6 : CFG.pile });
    }
    for (const L of ledges) L.h = new Array(Math.ceil(L.width / COL) + 1).fill(0);
    settled = settled.filter(p => {
      if (!p.el || p.el.hasAttribute('data-ledge')) return true;
      p.vx = rand(-30, 30); p.vy = rand(0, 20); p.wx = p.wy = 0; p.noLand = 9; p.life = .6; air.push(p); return false;
    });
    for (const p of settled) {
      const L = ledges.find(l => l.el === p.el);
      p.shown = !!L && p.dx <= L.width;
      if (!p.shown) continue;
      p.x = L.left + p.dx; p.y = L.top - p.up;
      const i = p.dx / COL | 0;
      L.h[i] = Math.max(L.h[i], p.up + 3);
    }
  }

  function settle(p, L) {
    const dx = p.x - L.left;
    let i = dx / COL | 0;
    // slide to a lower neighbour so piles form soft mounds, not towers
    for (const n of [i - 1, i + 1]) if (n >= 0 && n < L.h.length && L.h[n] + 4 < L.h[i]) i = n;
    if (L.h[i] >= L.max) return false;
    p.el = L.el; p.dx = Math.min(L.width, Math.max(0, i * COL + rand(0, COL)));
    p.up = L.h[i] + 1; p.shown = true; L.h[i] += 3.4;
    p.x = L.left + p.dx; p.y = L.top - p.up;
    settled.push(p);
    if (settled.length > CFG.maxSettled) settled.shift();
    return true;
  }

  // a light starting layer, so there is something to play with straight away
  function seed() {
    measure();
    for (const L of ledges) for (let i = L.width / 7; i > 0; i--) settle(make(L.left + rand(0, L.width), 0), L);
  }

  const clamp = (v, max) => Math.max(-max, Math.min(max, v));
  function loosen(p, vx, vy) {
    p.vx = clamp(vx, 90) + rand(-18, 18); p.vy = clamp(vy, 60) - rand(20, 55);
    p.wx = p.wy = 0; p.spin = rand(-2, 2); p.noLand = .5; air.push(p);
  }

  // the finger never touches a flying petal: it only stirs the air around it
  function breeze(x, y, vx, vy) {
    for (const p of air) {
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
      if (d > CFG.breeze) continue;
      const k = (1 - d / CFG.breeze) ** 2;
      p.wx = clamp((p.wx || 0) + (clamp(vx, 500) * .05 + dx / d * 16) * k, CFG.gust);
      p.wy = clamp((p.wy || 0) + (clamp(vy, 500) * .04 + dy / d * 12) * k, CFG.gust * .7);
    }
  }

  function crumble(b) {
    for (const p of b.petals) {
      p.x = b.x + rand(-b.r, b.r) * .6; p.y = b.y + rand(-b.r, b.r) * .6;
      loosen(p, b.vx * .2 + rand(-50, 50), rand(-30, 20));
    }
    b.dead = true; if (held === b) held = null;
  }

  function newBall(x, y) {
    const b = { x, y, vx: 0, vy: 0, r: 9, a: 0, petals: [] };
    balls.push(b); return b;
  }
  function feed(b, p) {
    p.ox = rand(-1, 1); p.oy = rand(-1, 1); b.petals.push(p);
    b.r = Math.min(CFG.maxBall, 9 + Math.sqrt(b.petals.length) * 3.4);
  }

  /* ---- interaction ---- */
  const ballAt = (x, y) => balls.find(b => Math.hypot(b.x - x, b.y - y) < b.r + 14);

  function move(x, y) {
    const now = performance.now(), dt = Math.max(8, now - ptr.t) / 1000;
    const fresh = now - ptr.t < 120;
    ptr.vx = fresh ? (x - ptr.x) / dt : 0; ptr.vy = fresh ? (y - ptr.y) / dt : 0;
    ptr.x = x; ptr.y = y; ptr.t = now;
    const speed = Math.hypot(ptr.vx, ptr.vy);
    if (held) { held.x = x; held.y = y; held.vx = clamp(ptr.vx, 450); held.vy = clamp(ptr.vy, 450); held.a += ptr.vx * dt / held.r; return; }

    // a gentle sideways sweep gathers petals into a ball; a quick flick scatters them
    const rolling = speed > 40 && speed < 900 && Math.abs(ptr.vx) > Math.abs(ptr.vy) * 1.6;
    let ball = ballAt(x, y);
    const near = settled.filter(p => p.shown && Math.hypot(p.x - x, p.y - y) < CFG.brush);
    if (near.length) {
      settled = settled.filter(p => !near.includes(p));
      if (rolling) { ball = ball || newBall(x, y - 6); near.forEach(p => feed(ball, p)); }
      else near.forEach(p => loosen(p, ptr.vx * .15, ptr.vy * .1));
    }
    if (ball && rolling) { ball.x += (x - ball.x) * .5; ball.vx = clamp(ptr.vx * .7, 260); }
    breeze(x, y, ptr.vx, ptr.vy);
  }
  function down(x, y) {
    ptr.x = x; ptr.y = y; ptr.t = performance.now(); ptr.vx = ptr.vy = 0;
    held = ballAt(x, y) || null;
    if (!held) breeze(x, y, 0, 0);
  }
  function up() {
    if (held) { if (performance.now() - ptr.t > 100) held.vx = held.vy = 0; held = null; }
    ptr.x = ptr.y = -999;
  }
  const interactive = t => t.closest && t.closest('a,button,dialog,[role=button]');
  const onPile = (x, y) => settled.some(p => p.shown && Math.hypot(p.x - x, p.y - y) < 26);

  addEventListener('mousemove', e => raf && move(e.clientX, e.clientY));
  addEventListener('mousedown', e => {
    if (!raf || (interactive(e.target) && !ballAt(e.clientX, e.clientY))) return;
    down(e.clientX, e.clientY); if (held) e.preventDefault();
  });
  addEventListener('mouseup', up);
  // Touch: the page scrolls as normal unless the finger starts on a pile or a ball.
  let grabbing = false;
  addEventListener('touchstart', e => {
    if (!raf) return;
    const { clientX: x, clientY: y } = e.touches[0];
    grabbing = !e.target.closest('dialog') && (!!ballAt(x, y) || onPile(x, y));
    if (!interactive(e.target) || grabbing) down(x, y);
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!raf) return;
    if (grabbing && e.cancelable) e.preventDefault();
    move(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });
  addEventListener('touchend', () => { grabbing = false; up(); });
  addEventListener('touchcancel', () => { grabbing = false; up(); });

  /* ---- simulation ---- */
  function frame(t) {
    const dt = Math.min(.034, (t - last) / 1000 || .016); last = t;
    measure();
    let falling = 0;
    for (const p of air) if (!p.noLand) falling++;
    if (falling < CFG.air && Math.random() < .35) air.push(make(rand(0, W), -20));

    air = air.filter(p => {
      const py = p.y;
      if (p.life !== undefined && (p.life -= dt) <= 0) return false;   // fading out
      p.phase += dt * 2;
      p.vx += (Math.sin(p.phase) * 26 - p.vx) * Math.min(1, dt * 1.8);
      p.vy += (p.fall - p.vy) * Math.min(1, dt * 2.2);
      const fade = Math.exp(-dt * 1.3);                     // the breeze dies down slowly
      p.wx = (p.wx || 0) * fade; p.wy = (p.wy || 0) * fade;
      p.x += (p.vx + p.wx) * dt; p.y += (p.vy + p.wy) * dt; p.a += p.spin * dt;
      p.noLand = Math.max(0, p.noLand - dt);
      if (p.vy + p.wy > 0 && !p.noLand) for (const L of ledges) {
        const i = (p.x - L.left) / COL | 0;
        if (p.x < L.left || p.x > L.left + L.width) continue;
        const surface = L.top - L.h[i];
        if (py <= surface && p.y >= surface && settle(p, L)) return false;
      }
      return p.y < H + 30 && p.x > -40 && p.x < W + 40;
    });

    for (const b of balls) {
      if (b !== held) {
        const py = b.y;
        b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.vx * dt / b.r;
        if (b.x < b.r || b.x > W - b.r) { b.x = Math.max(b.r, Math.min(W - b.r, b.x)); b.vx *= -.55; }
        for (const L of ledges) {
          if (b.x < L.left || b.x > L.left + L.width) continue;
          if (b.vy > 0 && py + b.r <= L.top + 8 && b.y + b.r >= L.top) {
            if (b.vy > 1000) crumble(b);
            b.y = L.top - b.r; b.vy = b.vy > 160 ? -b.vy * .3 : 0; b.vx *= Math.pow(.25, dt);
          }
        }
        if (b.y > H + 80) b.dead = true;
      }
      // rolling picks up whatever it touches
      if (Math.abs(b.vx) > 25) settled = settled.filter(p => {
        if (!p.shown || Math.hypot(p.x - b.x, p.y - b.y) > b.r + 4) return true;
        feed(b, p); return false;
      });
      if (b.r >= CFG.maxBall && !b.dead) crumble(b);
    }
    balls = balls.filter(b => !b.dead);
    draw();
    raf = requestAnimationFrame(frame);
  }

  function stamp(p, x, y, angle, flutter) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(p.size * flutter, p.size);
    ctx.drawImage(p.s.img, -p.s.w / 2, -p.s.h / 2, p.s.w, p.s.h); ctx.restore();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const p of settled) if (p.shown) stamp(p, p.x, p.y, p.a, .9);
    for (const p of air) {
      ctx.globalAlpha = p.life === undefined ? 1 : Math.max(0, p.life / .6);
      stamp(p, p.x, p.y, p.a, .45 + .55 * Math.abs(Math.cos(p.phase * 1.3)));
    }
    ctx.globalAlpha = 1;
    for (const b of balls) {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
      for (const p of b.petals) stamp(p, p.ox * b.r * .65, p.oy * b.r * .65, p.a, 1);
      ctx.restore();
    }
  }

  function setOn(on, remember) {
    cancelAnimationFrame(raf); raf = 0;
    if (on) raf = requestAnimationFrame(frame); else { reset(); ctx.clearRect(0, 0, W, H); }
    toggle.setAttribute('aria-pressed', on);
    if (remember) try { localStorage.setItem('petals', on ? '1' : '0'); } catch {}
  }
  function reset() { air = []; settled = []; balls = []; held = null; }

  let saved = null; try { saved = localStorage.getItem('petals'); } catch {}
  addEventListener('resize', resize); resize();
  toggle.addEventListener('click', () => setOn(!raf, true));
  addEventListener('load', () => { if (raf) seed(); });
  setOn(saved ? saved === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches);

  return {
    reset,
    seed() { if (raf) seed(); },
    shower(n) { if (raf) for (let i = 0; i < n; i++) air.push(make(rand(0, W), rand(-H * .5, 0))); },
    stats: () => ({ air: air.length, settled: settled.length, balls: balls.length }),
  };
})();
