// Canvas mini-games. runGame(name, {color, onEnd(score)}) shows a fullscreen overlay.

const haptic = (t = 'light') => { try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t); } catch {} };
const hapticN = (t) => { try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(t); } catch {} };

export function runGame(name, opts) {
  const overlay = document.createElement('div');
  overlay.className = 'game-overlay';
  overlay.innerHTML = `<canvas></canvas><div class="game-hud"><span class="hud-l"></span><span class="hud-r"></span></div>
    <button class="game-close" aria-label="Выйти">✕</button><div class="game-center"></div>`;
  document.body.appendChild(overlay);
  const canvas = overlay.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const hudL = overlay.querySelector('.hud-l');
  const hudR = overlay.querySelector('.hud-r');
  const center = overlay.querySelector('.game-center');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W, H;
  const resize = () => {
    W = overlay.clientWidth; H = overlay.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  let stopped = false;
  const cleanup = () => { stopped = true; window.removeEventListener('resize', resize); overlay.remove(); };
  overlay.querySelector('.game-close').onclick = () => { cleanup(); opts.onEnd?.(null); };

  const finish = (score) => {
    if (stopped) return;
    stopped = true;
    hapticN('success');
    center.innerHTML = `<div class="game-over">Готово!<b>${score}</b></div>`;
    setTimeout(() => { cleanup(); opts.onEnd?.(score); }, 1100);
  };

  // countdown then start
  let n = 3;
  center.innerHTML = `<div class="countdown">${n}</div>`;
  const draw0 = name === 'catch' ? catchGame : powerGame;
  const game = draw0({ ctx, get W() { return W; }, get H() { return H; }, color: opts.color, hudL, hudR, finish, isStopped: () => stopped, canvas });
  game.preview();
  const iv = setInterval(() => {
    n--;
    if (stopped) return clearInterval(iv);
    if (n > 0) { center.innerHTML = `<div class="countdown">${n}</div>`; haptic(); }
    else { clearInterval(iv); center.innerHTML = ''; game.start(); haptic('medium'); }
  }, 700);
}

function catEars(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(x + s * r * 0.95, y - r * 0.15); ctx.lineTo(x + s * r * 0.8, y - r * 1.35); ctx.lineTo(x + s * r * 0.15, y - r * 0.85); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffb3c6'; ctx.beginPath(); ctx.moveTo(x + s * r * 0.75, y - r * 0.4); ctx.lineTo(x + s * r * 0.72, y - r * 1.05); ctx.lineTo(x + s * r * 0.35, y - r * 0.75); ctx.closePath(); ctx.fill();
    ctx.fillStyle = color;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- «Рыбный дождь»
function catchGame(g) {
  const FOODS = ['🐟', '🐠', '🦐', '🍗', '🧀', '🥛', '🐡'];
  const DURATION = 30;
  let items = [], score = 0, combo = 0, px = g.W / 2, targetX = px, t0 = 0, last = 0, spawnAcc = 0, shake = 0, floaters = [];
  const R = 30;

  const move = (e) => { const r = g.canvas.getBoundingClientRect(); targetX = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; };
  g.canvas.addEventListener('pointermove', move);
  g.canvas.addEventListener('pointerdown', move);
  g.canvas.addEventListener('touchmove', (e) => { move(e); e.preventDefault(); }, { passive: false });

  function drawPlayer() {
    const { ctx, H } = g;
    const y = H - 90;
    ctx.save();
    catEars(ctx, px, y, R, g.color);
    ctx.fillStyle = g.color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const dx of [-10, 10]) { ctx.beginPath(); ctx.arc(px + dx, y - 6, 7, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#2b2d42';
    for (const dx of [-10, 10]) { ctx.beginPath(); ctx.arc(px + dx + 1, y - 5, 3.5, 0, 7); ctx.fill(); }
    ctx.beginPath(); ctx.arc(px, y + 8, 9, 0, Math.PI); ctx.fillStyle = '#7a2335'; ctx.fill();
    ctx.restore();
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const { ctx, W, H } = g;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const el = (ts - t0) / 1000;
    const left = Math.max(0, DURATION - el);
    px += (targetX - px) * Math.min(1, dt * 14);
    px = Math.max(R, Math.min(W - R, px));

    const rate = 1.3 + el * 0.07; // items per second
    spawnAcc += dt * rate;
    while (spawnAcc > 1) {
      spawnAcc--;
      const r = Math.random();
      const type = r < 0.07 ? 'star' : r < 0.07 + Math.min(0.3, 0.12 + el * 0.006) ? 'bomb' : 'food';
      items.push({ x: 24 + Math.random() * (W - 48), y: -30, v: 170 + el * 9 + Math.random() * 80, type, e: type === 'star' ? '⭐' : type === 'bomb' ? '🥒' : FOODS[Math.floor(Math.random() * FOODS.length)], rot: Math.random() * 6 });
    }

    const py = H - 90;
    for (const it of items) {
      it.y += it.v * dt; it.rot += dt * 2;
      if (!it.hit && Math.abs(it.x - px) < R + 14 && Math.abs(it.y - py) < R + 10) {
        it.hit = true;
        if (it.type === 'bomb') { score = Math.max(0, score - 20); combo = 0; shake = 0.35; haptic('heavy'); floaters.push({ x: it.x, y: it.y, t: '-20', c: '#e63946', a: 1 }); }
        else {
          combo++;
          const pts = (it.type === 'star' ? 25 : 10) * (combo >= 20 ? 3 : combo >= 10 ? 2 : 1);
          score += pts; haptic();
          floaters.push({ x: it.x, y: it.y, t: `+${pts}`, c: it.type === 'star' ? '#ffb703' : '#2a9d8f', a: 1 });
        }
      } else if (!it.hit && it.y > H + 30 && it.type !== 'bomb') combo = 0;
    }
    items = items.filter((it) => !it.hit && it.y < H + 40);

    ctx.save();
    if (shake > 0) { shake -= dt; ctx.translate((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14); }
    ctx.clearRect(-20, -20, W + 40, H + 40);
    ctx.font = '34px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const it of items) { ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(Math.sin(it.rot) * 0.3); ctx.fillText(it.e, 0, 0); ctx.restore(); }
    drawPlayer();
    ctx.font = 'bold 22px system-ui, sans-serif';
    for (const f of floaters) { f.y -= 50 * dt; f.a -= dt * 1.4; ctx.globalAlpha = Math.max(0, f.a); ctx.fillStyle = f.c; ctx.fillText(f.t, f.x, f.y); }
    ctx.globalAlpha = 1;
    floaters = floaters.filter((f) => f.a > 0);
    ctx.restore();

    g.hudL.textContent = `⭐ ${score}${combo >= 10 ? `  ×${combo >= 20 ? 3 : 2}` : ''}`;
    g.hudR.textContent = `⏱ ${Math.ceil(left)}`;
    if (left <= 0) return g.finish(score);
    requestAnimationFrame(frame);
  }

  return {
    preview() { g.hudL.textContent = 'Води пальцем'; g.hudR.textContent = `⏱ ${DURATION}`; drawPlayer(); },
    start() { t0 = performance.now(); last = t0; requestAnimationFrame(frame); },
  };
}

// ---------------------------------------------------------------- «Прыжок на шкаф»
function powerGame(g) {
  let score = 0, lives = 3, combo = 0, pos = 0, dir = 1, speed = 0.55, zoneW = 0.26, zoneX = 0.5, last = 0, running = false, flash = 0, flashC = '', bounce = 0, floaters = [];

  const newZone = () => { zoneX = zoneW / 2 + 0.05 + Math.random() * (1 - zoneW - 0.1); };
  newZone();

  const tap = (e) => {
    e.preventDefault();
    if (!running || g.isStopped()) return;
    const d = Math.abs(pos - zoneX);
    if (d <= zoneW / 2) {
      const perfect = d <= zoneW / 6;
      combo++;
      const pts = (perfect ? 25 : 10) + Math.min(20, combo * 2);
      score += pts;
      floaters.push({ t: perfect ? `ИДЕАЛЬНО +${pts}` : `+${pts}`, a: 1, y: 0, c: perfect ? '#ffb703' : '#2a9d8f' });
      flash = 0.25; flashC = perfect ? 'rgba(255,183,3,.25)' : 'rgba(42,157,143,.2)';
      bounce = 1;
      haptic(perfect ? 'heavy' : 'medium');
      speed = Math.min(2.6, speed * 1.07);
      zoneW = Math.max(0.07, zoneW * 0.94);
      newZone();
    } else {
      lives--; combo = 0;
      flash = 0.35; flashC = 'rgba(230,57,70,.3)';
      hapticN('error');
      floaters.push({ t: 'Мимо!', a: 1, y: 0, c: '#e63946' });
      if (lives <= 0) { running = false; setTimeout(() => g.finish(score), 300); }
    }
  };
  g.canvas.addEventListener('pointerdown', tap);

  function draw(dt) {
    const { ctx, W, H } = g;
    ctx.clearRect(0, 0, W, H);
    if (flash > 0) { flash -= dt; ctx.fillStyle = flashC; ctx.fillRect(0, 0, W, H); }
    // the cat jumps onto the wardrobe
    const cx = W / 2, cy = H * 0.42 - Math.sin(Math.min(1, bounce) * Math.PI) * 70;
    bounce = Math.max(0, bounce - dt * 3);
    ctx.fillStyle = '#b07d4f'; ctx.fillRect(W / 2 - 110, H * 0.12, 220, 26);
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(W / 2 - 100, H * 0.12 + 26, 200, 12);
    catEars(ctx, cx, cy, 52, g.color);
    ctx.fillStyle = g.color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 52, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2b2d42';
    for (const dx of [-16, 16]) { ctx.beginPath(); ctx.arc(cx + dx, cy - 8, 6, 0, 7); ctx.fill(); }
    ctx.beginPath(); ctx.arc(cx, cy + 16, 10, 0, Math.PI, combo === 0); ctx.strokeStyle = '#2b2d42'; ctx.lineWidth = 4; ctx.stroke();

    // the meter
    const bx = 24, bw = W - 48, by = H * 0.66, bh = 46;
    ctx.fillStyle = '#e9ecef'; roundRect(ctx, bx, by, bw, bh, 23); ctx.fill();
    ctx.fillStyle = '#80ed99'; roundRect(ctx, bx + (zoneX - zoneW / 2) * bw, by, zoneW * bw, bh, 12); ctx.fill();
    ctx.fillStyle = '#38b000'; roundRect(ctx, bx + (zoneX - zoneW / 6) * bw, by, (zoneW / 3) * bw, bh, 8); ctx.fill();
    const mx = bx + pos * bw;
    ctx.fillStyle = '#2b2d42'; roundRect(ctx, mx - 4, by - 14, 8, bh + 28, 4); ctx.fill();

    ctx.textAlign = 'center'; ctx.font = 'bold 26px system-ui, sans-serif';
    for (const f of floaters) { f.y += dt * 40; f.a -= dt * 1.3; ctx.globalAlpha = Math.max(0, f.a); ctx.fillStyle = f.c; ctx.fillText(f.t, W / 2, by - 40 - f.y); }
    ctx.globalAlpha = 1;
    floaters = floaters.filter((f) => f.a > 0);
    ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#6c757d';
    ctx.fillText('Жми, когда стрелка в зелёной зоне', W / 2, by + bh + 40);
    g.hudL.textContent = `💪 ${score}${combo > 2 ? `  🔥${combo}` : ''}`;
    g.hudR.textContent = '❤️'.repeat(lives) + '🤍'.repeat(3 - lives);
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (running) {
      pos += dir * speed * dt;
      if (pos > 1) { pos = 1; dir = -1; }
      if (pos < 0) { pos = 0; dir = 1; }
    }
    draw(dt);
    if (running || floaters.length) requestAnimationFrame(frame);
  }

  return {
    preview() { draw(0); },
    start() { running = true; last = performance.now(); requestAnimationFrame(frame); },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
