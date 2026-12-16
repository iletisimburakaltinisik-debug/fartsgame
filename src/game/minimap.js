// Minimap: static terrain layer + dynamic units/buildings/camera box.
import * as THREE from 'three';

const SIZE = 176;
export class Minimap {
  constructor(game) {
    this.g = game; this.canvas = document.getElementById('minimap'); this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d'); this.t = 0; this.pings = []; this.mapVer = -1;
    const w = game.world, map = w.map;
    const tc = document.createElement('canvas'); tc.width = w.W; tc.height = w.H;
    const tx = tc.getContext('2d'), img = tx.createImageData(w.W, w.H);
    for (let i = 0; i < w.W * w.H; i++) { img.data[i * 4] = map.cellColor[i * 3]; img.data[i * 4 + 1] = map.cellColor[i * 3 + 1]; img.data[i * 4 + 2] = map.cellColor[i * 3 + 2]; img.data[i * 4 + 3] = 255; }
    tx.putImageData(img, 0, 0);
    this.terrain = tc;
    this.layer = document.createElement('canvas'); this.layer.width = this.layer.height = SIZE;
    this.dragging = false;
    this.fogC = document.createElement('canvas'); this.fogC.width = w.W; this.fogC.height = w.H;
    this.fogImg = this.fogC.getContext('2d').createImageData(w.W, w.H); this.fogVer = -1;
    const c = this.canvas;
    c.addEventListener('mousedown', (e) => { e.preventDefault(); if (e.button === 0) { this.dragging = true; this.click(e, false); } else if (e.button === 2) this.click(e, true); });
    window.addEventListener('mousemove', (e) => { if (this.dragging) this.click(e, false); });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  toWorld(e) { const r = this.canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * this.g.world.W, ((e.clientY - r.top) / r.height) * this.g.world.H]; }
  click(e, order) {
    const g = this.g, [x, z] = this.toWorld(e);
    if (!order) { g.cam.tx = x; g.cam.tz = z; g.cam.clamp(); g.cam.apply(); return; }
    const units = g.input.ownUnits();
    if (units.length) { g.world.smartOrder(units, x, z, null); g.sfx.play('order'); }
  }
  ping(x, z) { this.pings.push({ x, z, t: 3 }); }
  update(dt) {
    this.t += dt;
    for (const p of this.pings) p.t -= dt;
    this.pings = this.pings.filter((p) => p.t > 0);
    if (this.t < 0.1) return;
    this.t = 0;
    const g = this.g, w = g.world, ctx = this.ctx, s = SIZE / w.W;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.terrain, 0, 0, SIZE, SIZE);
    // trees
    if (this.mapVer !== (w.mapVersion || 0)) {
      this.mapVer = w.mapVersion || 0;
      const lx = this.layer.getContext('2d'); lx.clearRect(0, 0, SIZE, SIZE); lx.fillStyle = 'rgba(42,133,50,0.9)';
      for (const t of w.treeGrid) if (t) lx.fillRect(t.i * s, t.j * s, Math.max(1.5, s), Math.max(1.5, s));
    }
    ctx.drawImage(this.layer, 0, 0);
    if (w.arena) {   // lane roads
      ctx.save(); ctx.strokeStyle = 'rgba(255,226,150,0.5)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      for (const poly of Object.values(w.map.arenaInfo.lanes)) { ctx.beginPath(); poly.forEach(([x, z], i) => (i ? ctx.lineTo(x * s, z * s) : ctx.moveTo(x * s, z * s))); ctx.stroke(); }
      ctx.restore();
    }
    const fg = g.fog, fogOn = fg?.enabled;
    ctx.fillStyle = '#ffd24a';
    for (const m of w.mines) if (!m.dead && (!fogOn || fg.explored(m.x, m.z))) ctx.fillRect(m.gx * s, m.gz * s, 3 * s, 3 * s);
    for (const b of w.buildings) { const show = !fogOn || b.owner === g.me ? !b.dead : fg.ghosts.has(b.id) || (b.fogVis && !b.dead); if (!show) continue; ctx.fillStyle = b.owner === g.me ? '#3a8cff' : '#ff3a3a'; ctx.fillRect(b.gx * s, b.gz * s, Math.max(3, b.w * s), Math.max(3, b.d * s)); }
    if (fogOn) {
      if (this.fogVer !== fg.ver) {
        this.fogVer = fg.ver; const d = this.fogImg.data, st = fg.state;
        for (let i = 0; i < st.length; i++) { d[i * 4 + 3] = st[i] === 2 ? 0 : st[i] === 1 ? 110 : 255; }
        this.fogC.getContext('2d').putImageData(this.fogImg, 0, 0);
      }
      ctx.imageSmoothingEnabled = true; ctx.drawImage(this.fogC, 0, 0, SIZE, SIZE); ctx.imageSmoothingEnabled = false;
    }
    ctx.fillStyle = '#ffe070'; for (const it of w.items) if (!fogOn || fg.vis(it.x, it.z)) ctx.fillRect(it.x * s - 1.5, it.z * s - 1.5, 3, 3);
    for (const u of w.units) { if (u.dead || (fogOn && !fg.unitVisible(u))) continue; ctx.fillStyle = u.owner === g.me ? (u.isHero ? '#a0f0ff' : '#7ad0ff') : u.owner === 2 ? '#ff9a20' : '#ff8a6a'; if (u.isHero) { ctx.fillRect(u.x * s - 2, u.z * s - 2, 4.5, 4.5); continue; } ctx.fillRect(u.x * s - 1, u.z * s - 1, 2.5, 2.5); }
    // camera quad
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([nx, ny]) => { const p = g.cam.ground(nx, ny, new THREE.Vector3()); return p ? [Math.max(0, Math.min(w.W, p.x)) * s, Math.max(0, Math.min(w.H, p.z)) * s] : null; });
    if (pts.every(Boolean)) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.stroke(); }
    for (const p of this.pings) { ctx.strokeStyle = '#ff4040'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x * s, p.z * s, 4 + (3 - p.t) * 5, 0, 7); ctx.stroke(); }
  }
}
