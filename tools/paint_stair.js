// Paints the Long Stair backdrop plate, then triggers a PNG download.
// Source texture: the painted hall plate, recoloured to cold moonlight, then
// repainted with monumental arches, the World Tree's roots and open sky.
window.__paintStair = async function paintStair() {
  const W = 1392, H = 752;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const rgba = (r, g, b, a) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
  const base = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = '/assets/bg/hall.png'; });

  x.fillStyle = '#0a0e26'; x.fillRect(0, 0, W, H);

  if (base) {
    const s = Math.max(W / base.width, H / base.height) * 1.05;
    const dw = base.width * s, dh = base.height * s;
    const dx = (W - dw) / 2, dy = (H - dh) / 2 - 20;
    x.save();
    x.filter = 'hue-rotate(196deg) saturate(0.26) brightness(0.62) contrast(1.05)';
    x.drawImage(base, dx, dy, dw, dh);
    x.globalAlpha = 0.4;
    x.globalCompositeOperation = 'soft-light';
    x.drawImage(base, dx, dy, dw, dh);
    x.restore();
  }

  x.save();
  x.globalCompositeOperation = 'multiply';
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#7f88c0'); bg.addColorStop(0.5, '#8a8cc2'); bg.addColorStop(1, '#4a5390');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.restore();
  x.save();
  const lift = x.createLinearGradient(0, 0, 0, H);
  lift.addColorStop(0, 'rgba(74,100,180,0.55)');
  lift.addColorStop(0.55, 'rgba(40,52,112,0.1)');
  lift.addColorStop(1, 'rgba(10,14,34,0.5)');
  x.fillStyle = lift; x.fillRect(0, 0, W, H);
  x.restore();

  const soft = (cx, cy, rx, ry, colour, a) => {
    const r = Math.max(rx, ry);
    const g = x.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0, `rgba(${colour},${a})`);
    g.addColorStop(0.55, `rgba(${colour},${a * 0.4})`);
    g.addColorStop(1, `rgba(${colour},0)`);
    x.save(); x.translate(cx, cy); x.scale(1, ry / r);
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill(); x.restore();
  };

  for (let i = 0; i < 360; i++) {
    const sx = hash(i * 3.17) * W;
    const sy = hash(i * 7.31) * H * 0.62;
    const a = (0.1 + hash(i * 5.7) * 0.65) * (1 - sy / (H * 0.8));
    x.fillStyle = rgba(228, 238, 255, a);
    x.fillRect(sx, sy, 1.5, 1.5);
    if (hash(i * 2.2) > 0.975) { x.fillRect(sx - 3, sy, 7, 1); x.fillRect(sx, sy - 3, 1, 7); }
  }

  const mx = W * 0.18, my = H * 0.15;
  soft(mx, my, 240, 240, '190,212,255', 0.26);
  x.beginPath(); x.arc(mx, my, 31, 0, Math.PI * 2);
  const mg = x.createRadialGradient(mx - 9, my - 9, 2, mx, my, 33);
  mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.66, '#e6edff'); mg.addColorStop(1, '#b2bfe2');
  x.fillStyle = mg; x.fill();
  x.fillStyle = 'rgba(148,164,208,0.34)';
  x.beginPath(); x.arc(mx - 9, my - 3, 6.5, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(mx + 7, my + 10, 4.6, 0, Math.PI * 2); x.fill();

  for (let i = 0; i < 12; i++) {
    soft(hash(i * 4.1) * W, 150 + hash(i * 9.2) * 320, 200 + hash(i) * 240, 36 + hash(i * 3) * 26, '186,200,246', 0.09 + hash(i * 5) * 0.07);
  }

  for (let layer = 0; layer < 3; layer++) {
    const alpha = 0.5 - layer * 0.12;
    const yBase = H * (0.72 + layer * 0.05);
    for (let i = 0; i < 4; i++) {
      const ax = 80 + i * 360 + layer * 90;
      const w = 220 + layer * 70;
      const h = 330 + layer * 80;
      x.strokeStyle = `rgba(16,20,48,${alpha})`;
      x.lineWidth = 78 - layer * 24;
      x.beginPath();
      x.moveTo(ax, yBase);
      x.lineTo(ax, yBase - h * 0.55);
      x.quadraticCurveTo(ax + w / 2, yBase - h * 0.62, ax + w, yBase - h * 0.55);
      x.lineTo(ax + w, yBase);
      x.stroke();
      x.strokeStyle = `rgba(150,180,250,${0.05 + layer * 0.01})`;
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(ax - 8, yBase);
      x.lineTo(ax - 8, yBase - h * 0.55);
      x.quadraticCurveTo(ax + w / 2, yBase - h * 0.62, ax + w + 8, yBase - h * 0.55);
      x.lineTo(ax + w + 8, yBase);
      x.stroke();
    }
  }

  const root = (x0, y0, ang, len, wid, depth, seed) => {
    if (depth <= 0 || len < 12) return;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 - Math.sin(ang) * len;
    x.strokeStyle = 'rgba(16,14,40,0.85)';
    x.lineCap = 'round';
    x.lineWidth = wid;
    x.beginPath();
    x.moveTo(x0, y0);
    x.quadraticCurveTo(x0 + Math.cos(ang + 0.3) * len * 0.5, y0 - Math.sin(ang + 0.3) * len * 0.5, x1, y1);
    x.stroke();
    x.strokeStyle = 'rgba(140,175,245,0.09)';
    x.lineWidth = Math.max(1, wid * 0.22);
    x.stroke();
    root(x1, y1, ang + 0.36 + hash(seed) * 0.2, len * 0.62, wid * 0.6, depth - 1, seed * 1.7 + 2.3);
    root(x1, y1, ang - 0.34 + hash(seed + 5) * 0.2, len * 0.66, wid * 0.58, depth - 1, seed * 2.1 + 6.1);
  };
  for (let i = 0; i < 4; i++) {
    root(140 + i * 340, -30, -Math.PI / 2 + (hash(i) - 0.5) * 0.7, 150 + hash(i * 3) * 90, 52 + hash(i * 7) * 30, 4, i + 1.3);
  }

  for (let i = 0; i < 2; i++) {
    const ix = 320 + i * 780, iy = 190 + i * 90, s = 0.4 + hash(i * 2.2) * 0.2;
    x.save(); x.translate(ix, iy); x.scale(s, s); x.globalAlpha = 0.5;
    x.beginPath();
    x.moveTo(-80, -6); x.lineTo(-54, -34); x.lineTo(-12, -44); x.lineTo(28, -38);
    x.lineTo(62, -18); x.lineTo(78, 0); x.lineTo(44, 16); x.lineTo(14, 30);
    x.lineTo(-12, 18); x.lineTo(-42, 26); x.lineTo(-64, 8); x.closePath();
    const ig = x.createLinearGradient(0, -44, 0, 30);
    ig.addColorStop(0, 'rgba(92,102,158,0.7)'); ig.addColorStop(1, 'rgba(14,16,36,0.08)');
    x.fillStyle = ig; x.fill();
    x.restore();
  }

  for (let i = 0; i < 3; i++) {
    x.beginPath();
    const y0 = 40 + i * 40;
    x.moveTo(-40, y0 + 70);
    x.bezierCurveTo(W * 0.3, y0 - 20, W * 0.62, y0 + 64, W + 40, y0 - 4);
    x.strokeStyle = `rgba(126,208,255,${0.04 + i * 0.014})`;
    x.lineWidth = 14 - i * 4; x.stroke();
  }

  const fog = x.createLinearGradient(0, H - 190, 0, H);
  fog.addColorStop(0, 'rgba(120,138,200,0)');
  fog.addColorStop(1, 'rgba(120,138,200,0.16)');
  x.fillStyle = fog; x.fillRect(0, H - 190, W, 190);
  const vig = x.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H / 2, H * 1.04);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(4,6,18,0.34)');
  x.fillStyle = vig; x.fillRect(0, 0, W, H);

  for (let i = 0; i < 9000; i++) {
    x.fillStyle = rgba(255, 255, 255, hash(i * 3.13) * 0.03);
    x.fillRect(hash(i * 1.31) * W, hash(i * 2.77) * H, 1 + hash(i) * 2, 1);
  }
  for (let i = 0; i < 240; i++) {
    const bx = hash(i * 5.1) * W, by = 160 + hash(i * 8.3) * (H - 160);
    x.strokeStyle = rgba(190, 210, 255, 0.01 + hash(i * 2) * 0.016);
    x.lineWidth = 4 + hash(i * 3) * 10;
    x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + 60 + hash(i * 7) * 120, by + (hash(i * 9) - 0.5) * 12); x.stroke();
  }

  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'stair_v5.png';
  document.body.appendChild(a); a.click(); a.remove();
  return { size: blob.size, w: W, h: H };
};
return 'ready';
