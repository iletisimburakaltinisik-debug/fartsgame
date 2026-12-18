// Mouse / keyboard handling: selection, orders, placement ghost, targeting modes.
import * as THREE from 'three';
import { BUILDINGS, SPELLS } from './data.js';
import { makeBuildingVisual } from './assets.js';
import { nearestCorpse, nearestEnemyUnit } from './spells.js';

const box = new THREE.Box3(), hitV = new THREE.Vector3(), tmp3 = new THREE.Vector3();

export class Input {
  constructor(game) {
    this.g = game; this.canvas = game.canvas;
    this.mode = null; // {type:'move'|'attackmove'|'build'|'spell'|'rally', ...}
    this.drag = null; this.lastClick = { t: 0, type: null };
    this.ghost = null;
    this.selbox = document.getElementById('selbox');
    const c = this.canvas;
    c.addEventListener('mousedown', (e) => this.onDown(e));
    window.addEventListener('mouseup', (e) => this.onUp(e));
    window.addEventListener('mousemove', (e) => this.onMove(e));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
    c.addEventListener('wheel', (e) => { e.preventDefault(); game.cam.zoom(e.deltaY); }, { passive: false });
    document.addEventListener('mouseleave', () => { game.cam.mouse.inside = false; });
    document.addEventListener('mouseenter', () => { game.cam.mouse.inside = true; });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
  }

  ndc(e) { const r = this.canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1]; }

  // Picks the nearest entity under the cursor (units, buildings, mines, trees).
  pick(nx, ny) {
    const g = this.g, w = g.world;
    const ray = g.cam.setRay(nx, ny);
    let best = null, bd = Infinity;
    const test = (e, x0, y0, z0, x1, y1, z1) => {
      box.min.set(x0, y0, z0); box.max.set(x1, y1, z1);
      if (ray.intersectBox(box, hitV)) { const d = hitV.distanceTo(ray.origin); if (d < bd) { bd = d; best = e; } }
    };
    const fg = g.fog;
    for (const u of w.units) { if (u.dead || (fg && !fg.unitVisible(u))) continue; const r = Math.max(u.selRadius, 0.5, u.selRZ ? Math.min(u.selRZ, 2.2) : 0); test(u, u.x - r, u.gy, u.z - r, u.x + r, u.gy + u.height + 0.2, u.z + r); }
    for (const it of w.items) if (!fg || fg.vis(it.x, it.z)) test(it, it.x - 0.6, it.gy, it.z - 0.6, it.x + 0.6, it.gy + 1.3, it.z + 0.6);
    for (const b of w.buildings) if (!b.dead && (!fg || fg.buildingKnown(b))) test(b, b.gx, b.gy, b.gz, b.gx + b.w, b.gy + Math.max(2, b.height), b.gz + b.d);
    for (const m of w.mines) if (!m.dead) test(m, m.gx, m.gy, m.gz, m.gx + 3, m.gy + 3, m.gz + 3);
    const gp = g.cam.ground(nx, ny, tmp3);
    if (gp) {
      const ci = Math.floor(gp.x), cj = Math.floor(gp.z);
      for (let j = cj - 3; j <= cj + 3; j++) for (let i = ci - 3; i <= ci + 3; i++) {
        if (i < 0 || j < 0 || i >= w.W || j >= w.H) continue;
        const t = w.treeGrid[j * w.W + i];
        if (t) { const ty = w.heightAt(i + 0.5, j + 0.5); test(t, i + 0.15, ty, j + 0.15, i + 0.85, ty + 2.6, j + 0.85); }
      }
    }
    return best;
  }

  // units the player commands: the selection (RTS) or the one hero (arena)
  ownUnits() {
    const g = this.g;
    if (g.arena) { const u = g.arena.playerUnit(); return u && !u.dead ? [u] : []; }
    return g.sel.filter((s) => s.kind === 'unit' && s.owner === g.me);
  }

  groundPoint(nx, ny) { const p = this.g.cam.ground(nx, ny, new THREE.Vector3()); return p || new THREE.Vector3(this.g.cam.tx, 0, this.g.cam.tz); }

  setMode(m) {
    this.mode = m; this.g.hud?.refreshCard(true);
    if (this.ghost && (!m || m.type !== 'build')) { this.g.scene.remove(this.ghost.group); this.ghost = null; }
    if (m?.type === 'build') this.makeGhost(m.buildType);
    this.canvas.style.cursor = !m ? '' : m.type === 'build' ? 'cell' : 'crosshair';
  }

  makeGhost(type) {
    const g = this.g, def = BUILDINGS[type], [w, d] = def.footprint;
    const group = new THREE.Group();
    const mesh = makeBuildingVisual(type, g.world.players[g.me].teamColor);
    mesh.traverse((o) => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; const cl = ms.map((m) => { const c = m.clone(); c.transparent = true; c.opacity = 0.55; c.depthWrite = false; return c; }); o.material = Array.isArray(o.material) ? cl : cl[0]; o.castShadow = false; } });
    group.add(mesh);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x40ff60, transparent: true, opacity: 0.4, depthWrite: false }));
    plane.position.y = 0.06; group.add(plane);
    group.visible = false; g.scene.add(group);
    this.ghost = { group, plane, w, d, type, gx: 0, gz: 0, ok: false };
  }
  updateGhost(e) {
    if (!this.ghost) return;
    const [nx, ny] = this.ndc(e), p = this.groundPoint(nx, ny), gh = this.ghost;
    gh.gx = Math.round(p.x - gh.w / 2); gh.gz = Math.round(p.z - gh.d / 2);
    gh.ok = this.g.world.canPlace(gh.type, gh.gx, gh.gz);
    gh.group.position.set(gh.gx + gh.w / 2, this.g.world.heightAt(gh.gx + gh.w / 2, gh.gz + gh.d / 2), gh.gz + gh.d / 2); gh.group.visible = true;
    gh.plane.material.color.setHex(gh.ok ? 0x40ff60 : 0xff4040);
  }

  overHud(e) { return e.target !== this.canvas; }

  onMove(e) {
    const cam = this.g.cam;
    cam.mouse.x = e.clientX; cam.mouse.y = e.clientY; cam.mouse.inside = true;
    if (this.mode?.type === 'build') this.updateGhost(e);
    if (this.midDrag) {   // middle-button drag pans the camera (ground follows the cursor)
      const m = this.midDrag, k = cam.dist * 0.0012;
      cam.panBy(-(e.clientX - m.x) * k, -(e.clientY - m.y) * k * 1.6); m.x = e.clientX; m.y = e.clientY;
    }
    if (this.drag) {
      const d = this.drag; d.x1 = e.clientX; d.y1 = e.clientY;
      const x0 = Math.min(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
      if (w > 5 || h > 5) { d.moved = true; Object.assign(this.selbox.style, { display: 'block', left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: h + 'px' }); }
    }
  }

  onDown(e) {
    const g = this.g;
    if (g.paused || g.world.over && false) return;
    g.sfx.ensure();
    const [nx, ny] = this.ndc(e);
    if (e.button === 2) {
      if (this.mode) { this.setMode(null); return; }
      this.rightClick(nx, ny, e);
      return;
    }
    if (e.button === 1) { e.preventDefault(); this.midDrag = { x: e.clientX, y: e.clientY }; return; }
    if (e.button !== 0) return;
    if (this.mode) { this.modeClick(nx, ny, e); return; }
    this.drag = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, moved: false, shift: e.shiftKey };
  }

  onUp(e) {
    const g = this.g;
    if (e.button === 1) { this.midDrag = null; return; }
    if (e.button !== 0 || !this.drag) return;
    const d = this.drag; this.drag = null; this.selbox.style.display = 'none';
    if (g.paused) return;
    if (d.moved) { this.boxSelect(d, e.shiftKey); return; }
    const [nx, ny] = this.ndc(e);
    const ent = this.pick(nx, ny);
    const now = performance.now();
    if (!ent) { if (!e.shiftKey) g.setSel([]); return; }
    if (ent.kind === 'unit' && ent.owner === g.me) {
      if (now - this.lastClick.t < 450 && this.lastClick.type === ent.type) { g.setSel(g.onScreenUnits(g.me).filter((u) => u.type === ent.type)); }
      else if (e.shiftKey) g.toggleSel(ent);
      else g.setSel([ent]);
      this.lastClick = { t: now, type: ent.type };
      g.sfx.play('select');
    } else { g.setSel([ent]); this.lastClick = { t: 0 }; g.sfx.play('select'); }
  }

  boxSelect(d, additive) {
    const g = this.g, x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
    const out = [];
    const v = new THREE.Vector3();
    for (const u of g.world.units) {
      if (u.dead || u.owner !== g.me) continue;
      v.set(u.x, u.gy + u.height * 0.5, u.z).project(g.cam.cam);
      const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
      if (v.z < 1 && sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) out.push(u);
    }
    if (out.length) { g.setSel(additive ? [...g.sel.filter((s) => s.kind === 'unit' && s.owner === g.me), ...out.filter((u) => !u.selected)] : out); g.sfx.play('select'); }
    else if (!additive) g.setSel([]);
  }

  modeClick(nx, ny, e) {
    const g = this.g, m = this.mode, w = g.world;
    const p = this.groundPoint(nx, ny);
    const own = this.ownUnits();
    if (m.type === 'move') { this.issue(own, e.shiftKey, (us) => w.orderMove(us, p.x, p.z)); this.mark(p, 0x40ff60); g.sfx.play('order'); }
    else if (m.type === 'attackmove') {
      const ent = this.pick(nx, ny);
      if (ent && (ent.kind === 'unit' || ent.kind === 'building') && ent.owner !== g.me) this.issue(own, e.shiftKey, (us) => w.orderAttack(us, ent)); else this.issue(own, e.shiftKey, (us) => w.orderAttackMove(us, p.x, p.z));
      this.mark(p, 0xff4040); g.sfx.play('order');
    } else if (m.type === 'build') {
      const gh = this.ghost; if (!gh) return;
      const workers = g.sel.filter((s) => s.kind === 'unit' && s.owner === g.me && s.def.worker);
      const r = w.orderPlace(g.me, workers, m.buildType, gh.gx, gh.gz);
      if (!r.ok) { g.msg(r.msg); g.sfx.play('error'); return; }
      if (!e.shiftKey) this.setMode(null); else this.updateGhost(e);
      g.hud?.refreshCard(true);
    } else if (m.type === 'spell') {
      this.castAt(m.spell, nx, ny, p);
    } else if (m.type === 'abil') {
      g.hud.castAt(m.key, p, this.pick(nx, ny)); this.setMode(null);
    }
    if (m.type !== 'build' && m.type !== 'spell' && !(e.shiftKey && (m.type === 'move' || m.type === 'attackmove'))) this.setMode(null);
  }

  castAt(spellId, nx, ny, p) {
    const g = this.g, w = g.world, s = SPELLS[spellId];
    const casters = g.sel.filter((u) => u.kind === 'unit' && u.owner === g.me && u.def.id && SPELLS[spellId].caster === u.type);
    let target = null;
    if (s.target === 'unit') {
      const ent = this.pick(nx, ny);
      target = ent && ent.kind === 'unit' && ent.owner !== g.me ? ent : nearestEnemyUnit(w, g.me, p.x, p.z, 3);
      if (!target) { g.msg('Target an enemy unit'); g.sfx.play('error'); return; }
    } else if (s.target === 'corpse') {
      const c = nearestCorpse(w, p.x, p.z, 4);
      if (!c) { g.msg('No corpse there'); g.sfx.play('error'); return; }
      p = new THREE.Vector3(c.x, 0, c.z);
    }
    const ready = casters.filter((u) => u.mana >= s.cost && u.spellCd <= 0);
    if (!ready.length) { g.msg(casters.some((u) => u.mana < s.cost) ? 'Not enough mana' : 'Spell is not ready'); g.sfx.play('error'); this.setMode(null); return; }
    // one caster per cast: the nearest ready one (others keep their mana)
    ready.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    w.orderCast([ready[0]], spellId, p.x, p.z, target);
    this.mark(p, s.id === 'raise_bones' ? 0x66ffaa : 0xff8030);
    g.sfx.play('order');
    this.setMode(null);
  }

  /** run an order for `units`: Shift appends to each unit's queue, otherwise the queue is cleared and the order starts this frame */
  issue(units, shift, fn) {
    const w = this.g.world;
    if (shift) w.queueFor(units, (u) => fn([u]));
    else { w.clearQueue(units); fn(units); }
  }

  mark(p, color) { this.g.visuals.marker(p.x, p.z, color); }

  rightClick(nx, ny, e) {
    const g = this.g, w = g.world;
    const p = this.groundPoint(nx, ny);
    const ent = this.pick(nx, ny);
    const units = this.ownUnits();
    if (units.length) {
      let kind;
      if (e.shiftKey) { kind = 'move'; w.queueFor(units, (u) => w.smartOrder([u], p.x, p.z, ent)); if (ent && ent.owner !== g.me && (ent.kind === 'unit' || ent.kind === 'building')) kind = 'attack'; else if (ent && (ent.kind === 'mine' || ent.kind === 'tree')) kind = 'gather'; }
      else { w.clearQueue(units); kind = w.smartOrder(units, p.x, p.z, ent); }
      this.mark(p, kind === 'attack' ? 0xff4040 : kind === 'gather' ? 0xffd040 : 0x40ff60);
      g.sfx.play('order');
      return;
    }
    const blds = g.sel.filter((s) => s.kind === 'building' && s.owner === g.me && s.def.trains.length);
    if (blds.length) {
      const res = ent && (ent.kind === 'mine' || ent.kind === 'tree') ? ent : null;
      w.setRally(blds, p.x, p.z, res);
      this.mark(p, 0xffd040); g.sfx.play('order');
    }
  }

  arenaKey(e, k) {
    const g = this.g;
    if (k === 'Tab') { e.preventDefault(); g.hud.setScore(true); return true; }
    if (k === 'F1') { e.preventDefault(); g.selectHero(true); return true; }
    if ((k === 'y' || k === 'Y') && !e.ctrlKey && !e.metaKey) { g.toggleCamLock(); return true; }
    if ((e.ctrlKey || e.metaKey) && /^[qwerQWER]$/.test(k)) { e.preventDefault(); g.hud.learn(k.toUpperCase()); return true; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[1-6]$/.test(k)) { g.hud.useSlot(+k - 1); return true; }
    return false;
  }

  onKey(e, down) {
    const g = this.g;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const k = e.key;
    const cam = g.cam;
    if (!down && k === 'Tab' && g.arena) { g.hud.setScore(false); return; }
    if (!down) { cam.keys.delete(k.length === 1 ? k.toLowerCase() : k); return; }
    if (g.menuOpen) return;
    if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
    if (g.arena && this.arenaKey(e, k)) return;
    if (k === 'Escape') { if (this.mode) this.setMode(null); else if (g.hud?.menu) g.hud.setMenu(null); else g.togglePause(); return; }
    if (k === ' ') { g.jumpToAlert(); return; }
    if (k === 'Home') { g.jumpToBase(); return; }
    if (k === '.' && !g.arena) { g.selectIdleWorker(); return; }
    if ((k === 'h' || k === 'H') && !e.ctrlKey && !e.metaKey && !g.arena && g.hud?.menu !== 'build') { const us = this.ownUnits(); if (us.length) { g.world.orderHold(us); g.sfx.play('order'); g.msg('Hold position'); return; } }
    if ((k === 's' || k === 'S') && !e.ctrlKey && !e.metaKey && !g.arena) { const us = this.ownUnits(); if (us.length && g.sel[0]?.kind === 'unit') { g.world.orderStop(us); g.sfx.play('order'); return; } }
    if (e.altKey && /^Digit[1-6]$/.test(e.code)) {
      const h = g.sel[0];
      if (h?.isHero && h.owner === g.me) { e.preventDefault(); g.hud.slotAction(h, +e.code.slice(5) - 1, false); }
      return;
    }
    if (/^[1-9]$/.test(k)) {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); g.groups[k] = g.sel.filter((s) => s.kind === 'unit' && s.owner === g.me); g.msg(`Group ${k} set`); }
      else if (g.groups[k]) {
        const l = g.groups[k].filter((u) => !u.dead);
        if (l.length) { if (g.lastGroup === k && performance.now() - g.lastGroupT < 400) g.cam.jump(l[0].x, l[0].z); g.setSel(l); g.lastGroup = k; g.lastGroupT = performance.now(); }
      }
      return;
    }
    const up = k.length === 1 ? k.toUpperCase() : k;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && g.hud?.hotkey(up)) { e.preventDefault(); return; }
    cam.keys.add(k.length === 1 ? k.toLowerCase() : k);
  }
}
