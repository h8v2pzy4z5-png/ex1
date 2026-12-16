'use strict';
(() => {
  const canvas = document.getElementById('court');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const title = document.getElementById('overlayTitle');
  const message = document.getElementById('overlayText');
  const startButton = document.getElementById('startButton');
  const pauseButton = document.getElementById('pauseButton');
  const restartButton = document.getElementById('restartButton');
  const muteButton = document.getElementById('muteButton');
  const statusEl = document.getElementById('matchStatus');
  const playerScoreEl = document.getElementById('playerScore');
  const cpuScoreEl = document.getElementById('cpuScore');
  const W = canvas.width, H = canvas.height;
  const PW = 14, PH = 96, MARGIN = 28, R = 9;
  const START_SPEED = 360, MAX_SPEED = 650, CPU_SPEED = 310;
  const player = { x: MARGIN, y: (H - PH) / 2, score: 0, flash: 0 };
  const cpu = { x: W - MARGIN - PW, y: (H - PH) / 2, score: 0, flash: 0 };
  const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
  const keys = { up: false, down: false };
  const particles = [];
  let state = 'ready', lastTime = 0, serveTimer = 0, serveDirection = 1, rallyHits = 0;
  let muted = false, audioContext = null;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function unlockAudio() {
    if (muted) return;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioContext) audioContext = new AudioCtor();
      if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    } catch (_) { /* Sound is optional when the browser blocks audio. */ }
  }
  function sound(type) {
    if (muted || !audioContext || audioContext.state !== 'running') return;
    try {
      const now = audioContext.currentTime;
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = type === 'score' ? 'triangle' : 'sine';
      const freq = type === 'score' ? 260 : type === 'paddle' ? 510 : 360;
      const duration = type === 'score' ? 0.24 : 0.075;
      osc.frequency.setValueAtTime(freq, now);
      if (type === 'score') osc.frequency.exponentialRampToValueAtTime(130, now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain); gain.connect(audioContext.destination);
      osc.start(now); osc.stop(now + duration + 0.01);
    } catch (_) { /* Gameplay continues without sound. */ }
  }
  function burst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const speed = 70 + Math.random() * 110;
      particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0.3, color });
    }
  }
  function updateScores() {
    playerScoreEl.textContent = player.score;
    cpuScoreEl.textContent = cpu.score;
  }
  function setStatus(text) { statusEl.textContent = text; }
  function resetPositions() {
    player.y = cpu.y = (H - PH) / 2;
    ball.x = W / 2; ball.y = H / 2; ball.vx = ball.vy = 0;
    player.flash = cpu.flash = 0;
    rallyHits = 0; particles.length = 0;
  }
  function prepareServe(direction, delay = 0.8) {
    ball.x = W / 2; ball.y = H / 2; ball.vx = ball.vy = 0;
    serveDirection = direction; serveTimer = delay; rallyHits = 0;
    setStatus('SERVING');
  }
  function serve() {
    const angle = (Math.random() * 0.8 - 0.4);
    ball.vx = serveDirection * START_SPEED * Math.cos(angle);
    ball.vy = START_SPEED * Math.sin(angle);
    setStatus('PLAYING');
  }
  function showOverlay(heading, text, buttonText) {
    title.textContent = heading; message.textContent = text;
    startButton.textContent = buttonText;
    overlay.classList.remove('hidden');
  }
  function start() {
    unlockAudio();
    player.score = cpu.score = 0;
    updateScores(); resetPositions();
    state = 'playing'; pauseButton.disabled = false;
    pauseButton.textContent = 'Ⅱ Pause';
    overlay.classList.add('hidden');
    prepareServe(1, 0.7);
  }
  function togglePause() {
    if (state === 'playing') {
      state = 'paused'; setStatus('PAUSED');
      pauseButton.textContent = '▶ Resume';
      showOverlay('PAUSED', 'The match is on hold.', 'RESUME GAME');
    } else if (state === 'paused') {
      unlockAudio(); state = 'playing';
      setStatus(serveTimer > 0 ? 'SERVING' : 'PLAYING');
      pauseButton.textContent = 'Ⅱ Pause';
      overlay.classList.add('hidden');
    }
  }
  function finish(winner) {
    state = 'over'; ball.vx = ball.vy = 0; serveTimer = 0;
    pauseButton.disabled = true;
    setStatus(winner === 'player' ? 'YOU WIN' : 'COMPUTER WINS');
    showOverlay(winner === 'player' ? 'YOU WIN!' : 'COMPUTER WINS',
      `Final score: You ${player.score} – ${cpu.score} Computer`, 'PLAY AGAIN');
  }
  function point(winner) {
    if (winner === 'player') player.score++; else cpu.score++;
    updateScores(); sound('score');
    burst(ball.x < W / 2 ? 15 : W - 15, ball.y, '#ffcf85', 22);
    if (player.score >= 7 || cpu.score >= 7) { finish(winner); return; }
    // Keep paddles in place; reset only the ball and rally speed after each point.
    prepareServe(winner === 'player' ? -1 : 1, 1.0);
  }
  function bounce(paddle, direction) {
    const offset = clamp((ball.y - (paddle.y + PH / 2)) / (PH / 2), -1, 1);
    rallyHits++;
    const speed = Math.min(MAX_SPEED, START_SPEED * Math.pow(1.045, rallyHits));
    const angle = offset * 0.98;
    ball.vx = direction * speed * Math.cos(angle);
    ball.vy = speed * Math.sin(angle);
    ball.x = direction > 0 ? paddle.x + PW + R : paddle.x - R;
    paddle.flash = 0.16;
    burst(ball.x, ball.y, direction > 0 ? '#5ee1ca' : '#ff9d8d');
    sound('paddle');
  }
  function update(dt) {
    player.y = clamp(player.y + (Number(keys.down) - Number(keys.up)) * 520 * dt, 0, H - PH);
    const target = ball.vx > 0 ? ball.y : H / 2;
    const delta = target - (cpu.y + PH / 2);
    cpu.y = clamp(cpu.y + clamp(delta, -CPU_SPEED * dt, CPU_SPEED * dt), 0, H - PH);
    player.flash = Math.max(0, player.flash - dt);
    cpu.flash = Math.max(0, cpu.flash - dt);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    if (serveTimer > 0) {
      serveTimer -= dt;
      if (serveTimer <= 0) { serveTimer = 0; serve(); }
      return;
    }
    // Continuous crossing checks prevent fast balls tunneling through paddles.
    const oldX = ball.x, oldY = ball.y;
    let newX = oldX + ball.vx * dt, newY = oldY + ball.vy * dt;
    if (newY - R < 0) { newY = R + (R - newY); ball.vy = Math.abs(ball.vy); sound('wall'); burst(newX, R, '#8cb7d5', 5); }
    if (newY + R > H) { newY = H - R - (newY + R - H); ball.vy = -Math.abs(ball.vy); sound('wall'); burst(newX, H - R, '#8cb7d5', 5); }
    const paddle = ball.vx < 0 ? player : cpu;
    const plane = ball.vx < 0 ? paddle.x + PW + R : paddle.x - R;
    const crossed = ball.vx < 0 ? oldX >= plane && newX <= plane : oldX <= plane && newX >= plane;
    if (crossed) {
      const fraction = (plane - oldX) / (newX - oldX);
      const contactY = oldY + (newY - oldY) * fraction;
      if (contactY + R >= paddle.y && contactY - R <= paddle.y + PH) {
        ball.x = plane; ball.y = clamp(contactY, R, H - R);
        bounce(paddle, ball.vx < 0 ? 1 : -1);
        return;
      }
    }
    ball.x = newX; ball.y = newY;
    if (ball.x + R < 0) point('cpu');
    else if (ball.x - R > W) point('player');
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0d1b2b'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#25445a'; ctx.lineWidth = 4;
    ctx.setLineDash([12, 16]); ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 70, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = player.flash ? '#e8fff9' : '#5ee1ca'; ctx.fillRect(player.x, player.y, PW, PH);
    ctx.fillStyle = cpu.flash ? '#fff1ec' : '#ff9d8d'; ctx.fillRect(cpu.x, cpu.y, PW, PH);
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / 0.3, 0, 1);
      ctx.fillStyle = p.color; ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f8fbff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, R, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
  function frame(time) {
    const dt = Math.min((time - (lastTime || time)) / 1000, 0.033);
    lastTime = time;
    if (state === 'playing') update(dt);
    draw(); requestAnimationFrame(frame);
  }
  canvas.addEventListener('pointermove', event => {
    if (state !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    player.y = clamp((event.clientY - rect.top) * H / rect.height - PH / 2, 0, H - PH);
  });
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    if (event.code === 'ArrowUp') keys.up = true;
    if (event.code === 'ArrowDown') keys.down = true;
    if (event.repeat) return;
    if (event.code === 'Space') {
      if (state === 'ready' || state === 'over') start(); else togglePause();
    }
    if (event.code === 'KeyP') togglePause();
    if (event.code === 'KeyR') start();
  });
  window.addEventListener('keyup', event => {
    if (event.code === 'ArrowUp') keys.up = false;
    if (event.code === 'ArrowDown') keys.down = false;
  });
  window.addEventListener('blur', () => {
    keys.up = keys.down = false;
    if (state === 'playing') togglePause();
  });
  startButton.addEventListener('click', () => state === 'paused' ? togglePause() : start());
  pauseButton.addEventListener('click', togglePause);
  restartButton.addEventListener('click', start);
  muteButton.addEventListener('click', () => {
    muted = !muted;
    muteButton.textContent = muted ? '♪ Sound Off' : '♪ Sound On';
    muteButton.setAttribute('aria-pressed', String(muted));
    if (!muted) unlockAudio();
  });
  resetPositions(); updateScores(); requestAnimationFrame(frame);
})();
