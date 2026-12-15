// Syncs the simulation to the scene: model transforms, animations, selection
// rings, construction/collapse visuals and the 2D health-bar overlay.
import * as THREE from 'three';

const ringGeo = new THREE.RingGeometry(0.88, 1, 36).rotateX(-Math.PI / 2);
const sackGeo = new THREE.BoxGeometry(0.28, 0.28, 0.2), logGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6).rotateZ(Math.PI / 2);
const sackMat = new THREE.MeshStandardMaterial({ color: 0xe8c030, roughness: 0.5, emissive: 0x443300 }), logMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });

const teamRingMats = new Map();
const teamRingMat = (c) => { if (!teamRingMats.has(c)) teamRingMats.set(c, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthWrite: false })); return teamRingMats.get(c); };
const goldRing = new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.95, depthWrite: false });

export class Visuals {
  constructor(game) {
    this.g = game; this.scene = game.scene;
    this.rings = []; this.ringUsed = 0;
    this.mats = {
      own: new THREE.MeshBasicMaterial({ color: 0x35ff5a, transparent: true, opacity: 0.9, depthWrite: false }),
      enemy: new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.9, depthWrite: false }),
      neutral: new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.9, depthWrite: false }),
    };
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere();
    this.v = new THREE.Vector3();
    this.rallyMarks = [];
    this.t = 0;
  }

  ring(x, z, r, mat) {
    const gy = this.g.world.heightAt(x, z);
    let m = this.rings[this.ringUsed];
    if (!m) { m = new THREE.Mesh(ringGeo, mat); m.renderOrder = 5; this.scene.add(m); this.rings.push(m); }
    m.material = mat; m.visible = true; m.position.set(x, gy + 0.07, z); m.scale.set(r, 1, r);
    this.ringUsed++;
  }

  setAnim(u, name, opts) {
    const a = u.animator;
    if (!a) return;
    if (u.anim !== name) { u.anim = name; u.animSpeed = opts?.speed ?? 1; try { a.play(name, opts); } catch { /* ignore */ } }
    else if (name === 'walk' && Math.abs((opts?.speed ?? 1) - u.animSpeed) > 0.08) { u.animSpeed = opts.speed; try { a.play('walk', opts); } catch { /* ignore */ } }
  }

  update(dt) {
    const g = this.g, w = g.world, cam = g.cam.cam;
    this.t += dt;
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    for (const u of w.units) this.syncUnit(u, dt);
    for (const b of w.buildings) this.syncBuilding(b, dt);
    for (const it of w.items) this.syncItem(it, dt);
    const fg = w.fog;
    if (fg?.enabled) for (const p of w.projectiles) p.mesh.visible = p.owner === fg.owner || fg.vis(p.pos.x, p.pos.z);
    this.syncRings();
    w.fx.update(dt);
  }

  syncUnit(u, dt) {
    const root = u.model.root, a = u.animator;
    this.sph.center.set(u.x, u.gy + 1, u.z); this.sph.radius = 2.5;
    const vis = this.frustum.intersectsSphere(this.sph);
    let y = 0, sink = 0;
    if (u.dead && u.ragdoll) {          // physics drives the bones; it also handles sinking and the fog
      if (!u.ragdoll.owned) root.visible = !this.g.fog || this.g.fog.unitVisible(u);
      return;
    }
    if (u.dead) {
      if (u.anim !== 'die') { u.anim = 'die'; if (a) { try { a.play('die', { fade: 0.1 }); } catch { /* ignore */ } } }
      if (!a) { root.rotation.z = Math.min(Math.PI / 2, u.dieT * 5); y = 0.2; }
      if (u.dieT > 2.8) sink = (u.dieT - 2.8) * 0.9;
      y -= sink;
    } else {
      let want = 'idle';
      if (u.levelupT > 0 && a?.clips?.levelup) {
        if (u.lvSerial !== u.levelupSerial) { u.lvSerial = u.levelupSerial; u.anim = 'levelup'; try { a.play('levelup', { fade: 0.1 }); } catch { /* ignore */ } }
      } else if (u.anim === 'levelup' && a) { u.anim = ''; try { a.play('idle', { fade: 0.2 }); } catch { /* ignore */ } }
      if (u.anim === 'levelup' && u.levelupT > 0) want = 'levelup';
      else if (u.atk) want = 'attack'; else if (u.moving) want = 'walk'; else if (u.working) want = 'work';
      if (want === 'levelup') { /* one-shot clip is playing */ }
      else if (want === 'attack') {
        if (u.animSerial !== u.atkSerial) { u.animSerial = u.atkSerial; u.anim = 'attack'; if (a) { try { a.play('attack', { fade: 0.08, duration: u.atk.dur }); } catch { /* ignore */ } } }
      } else if (want === 'walk') this.setAnim(u, 'walk', { speed: Math.min(1.5, Math.max(0.5, (u.speedCap ? Math.min(u.speedCap, u.def.speed) : u.def.speed) / (u.model.strideSpeed || u.animator?.strideSpeed || 1.7))) });
      else this.setAnim(u, want, { fade: 0.2 });
      if (u.anim === 'attack' && want !== 'attack') { u.anim = ''; }
      if (!a) { // placeholder motion
        if (u.moving) y = Math.abs(Math.sin((this.t + u.bob) * 10)) * 0.1;
        else if (u.working) y = Math.abs(Math.sin((this.t + u.bob) * 6)) * 0.12;
        root.rotation.x = u.atk ? Math.sin((u.atk.t / u.atk.dur) * Math.PI) * 0.4 : 0;
      }
      // carried goods
      const want2 = u.carry ? u.carry.type : null;
      if (u.carryType !== want2) {
        if (u.carryMesh) { root.remove(u.carryMesh); u.carryMesh = null; }
        if (want2) {
          const m = new THREE.Mesh(want2 === 'gold' ? sackGeo : logGeo, want2 === 'gold' ? sackMat : logMat);
          m.position.set(0, u.height * 0.58, -0.28); m.castShadow = true; root.add(m); u.carryMesh = m;
        }
        u.carryType = want2;
      }
    }
    if (u.isHero) { const au = root.getObjectByName('aura') || root.children.find((c) => c.name?.toLowerCase().includes('aura')); if (au) { const k = 1 + Math.sin(this.t * 2 + u.id) * 0.06; au.scale.set(k, 1, k); } }
    root.position.set(u.x, u.gy + y, u.z);
    root.rotation.y = u.facing;
    const seen = !this.g.fog || this.g.fog.unitVisible(u);
    root.visible = seen && (vis || u.selected);
    if (a && seen && (vis || u.selected)) a.update(dt);
  }

  syncItem(it, dt) {
    if (!it.phys) {
      it.mesh.position.y = it.gy + 0.15 + (Math.sin(it.t * 2.4) * 0.5 + 0.5) * 0.18;
      it.model.rotation.y += dt * 1.3;
    }
    it.mesh.visible = Math.hypot(it.x - this.g.cam.tx, it.z - this.g.cam.tz) < 80 && (!this.g.fog || this.g.fog.vis(it.x, it.z));
  }

  syncBuilding(b, dt) {
    const m = b.mesh;
    if (b.dead) {
      m.position.y = b.gy - b.dieT * 1.1; m.rotation.z = Math.sin(b.id) * Math.min(0.15, b.dieT * 0.08);
      if (b.dieT < 3 && Math.random() < 0.3) this.g.world.fx.dust(b.x + (Math.random() - 0.5) * b.w, b.z + (Math.random() - 0.5) * b.d, 1, 2);
      return;
    }
    if (b.visProgress !== b.progress) {
      b.visProgress = b.progress;
      const p = b.built ? 1 : b.progress;
      if (m.userData?.setProgress) m.userData.setProgress(p);
      else { m.scale.y = Math.max(0.05, p); }
    }
  }

  syncRings() {
    this.ringUsed = 0;
    const g = this.g;
    for (const e of g.sel) {
      if (e.dead) continue;
      const mat = e.kind === 'tree' || e.kind === 'mine' || e.kind === 'item' ? this.mats.neutral : e.owner === g.me ? this.mats.own : this.mats.enemy;
      if (e.kind === 'unit') {
        const r = e.selRadius * 1.15 + 0.1;
        this.ring(e.x, e.z, r, mat);
        const tc = g.world.players[e.owner]?.teamColor;
        if (tc !== null && tc !== undefined) this.ring(e.x, e.z, r * 1.22, teamRingMat(tc));
        if (e.isHero) this.ring(e.x, e.z, r * 1.45, goldRing);
      }
      else if (e.kind === 'item') this.ring(e.x, e.z, 0.7, this.mats.neutral);
      else if (e.kind === 'building') { this.ring(e.x, e.z, Math.max(e.w, e.d) * 0.62 + 0.4, mat); const tc = g.world.players[e.owner]?.teamColor; if (tc != null) this.ring(e.x, e.z, Math.max(e.w, e.d) * 0.62 + 0.75, teamRingMat(tc)); }
      else if (e.kind === 'mine') this.ring(e.x, e.z, 2.4, mat);
      else if (e.kind === 'tree') this.ring(e.x, e.z, 0.7, mat);
    }
    for (let i = this.ringUsed; i < this.rings.length; i++) this.rings[i].visible = false;
    // rally markers
    let n = 0;
    for (const e of g.sel) {
      if (e.kind !== 'building' || e.owner !== g.me || !e.rally || e.dead) continue;
      const rx = e.rally.res ? e.rally.res.x : e.rally.x, rz = e.rally.res ? e.rally.res.z : e.rally.z;
      let mk = this.rallyMarks[n];
      if (!mk) {
        mk = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 5), new THREE.MeshBasicMaterial({ color: 0xdddddd }));
        pole.position.y = 0.8; const flag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.03), new THREE.MeshBasicMaterial({ color: 0xffd040 }));
        flag.position.set(0.3, 1.4, 0); mk.add(pole, flag); this.scene.add(mk); this.rallyMarks.push(mk);
      }
      mk.visible = true; mk.position.set(rx, this.g.world.heightAt(rx, rz), rz); n++;
    }
    for (let i = n; i < this.rallyMarks.length; i++) this.rallyMarks[i].visible = false;
  }

  // 2D overlay: health / mana / progress bars
  drawBars(ctx, w, h) {
    const g = this.g, cam = g.cam.cam, world = g.world, v = this.v;
    ctx.clearRect(0, 0, w, h);
    const bar = (e, wd, hy) => {
      v.set(e.x, hy, e.z).project(cam);
      if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) return;
      const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      const f = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = '#000000cc'; ctx.fillRect(sx - wd / 2 - 1, sy - 1, wd + 2, 7);
      ctx.fillStyle = f > 0.6 ? '#3fd04a' : f > 0.3 ? '#e0c030' : '#d83a2a';
      ctx.fillRect(sx - wd / 2, sy, wd * f, 5);
      if (e.isHero) { ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(`Lv ${e.level}`, sx, sy - 4); ctx.fillText(`Lv ${e.level}`, sx, sy - 4); }
      let yy = sy + 6;
      if (e.maxMana && e.owner === g.me) { ctx.fillStyle = '#000000cc'; ctx.fillRect(sx - wd / 2 - 1, yy, wd + 2, 5); ctx.fillStyle = '#3a7bff'; ctx.fillRect(sx - wd / 2, yy + 1, wd * (e.mana / e.maxMana), 3); yy += 5; }
      if (e.kind === 'building' && !e.built) { ctx.fillStyle = '#000000cc'; ctx.fillRect(sx - wd / 2 - 1, yy, wd + 2, 5); ctx.fillStyle = '#e8d070'; ctx.fillRect(sx - wd / 2, yy + 1, wd * e.progress, 3); }
    };
    ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
    for (const f of world.floaters) {
      if (g.fog && !g.fog.vis(f.x, f.z)) continue;
      v.set(f.x, f.y + f.t * 1.2, f.z).project(cam);
      if (v.z > 1) continue;
      ctx.globalAlpha = Math.max(0, 1 - f.t); ctx.fillStyle = '#000'; ctx.fillText(f.text, (v.x * 0.5 + 0.5) * w + 1, (-v.y * 0.5 + 0.5) * h + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, (v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h); ctx.globalAlpha = 1;
    }
    const fg = g.fog;
    for (const u of world.units) if (!u.dead && (!fg || fg.unitVisible(u)) && (u.selected || u.hp < u.maxHp || u.isHero)) bar(u, u.isHero ? 44 : 34, u.gy + u.height + 0.35);
    for (const b of world.buildings) if (!b.dead && (!fg || b.owner === fg.owner || b.fogVis || !fg.enabled) && (b.selected || b.hp < b.maxHp || !b.built)) bar(b, Math.max(50, b.w * 16), b.gy + b.height + 0.4);
    for (const e of g.sel) if (e.kind === 'mine' || e.kind === 'tree') {
      v.set(e.x, world.heightAt(e.x, e.z) + (e.kind === 'mine' ? 3.4 : 3), e.z).project(cam);
      ctx.fillStyle = '#ffe9a0'; ctx.font = '12px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText(`${e.amount}`, (v.x * 0.5 + 0.5) * w, (-v.y * 0.5 + 0.5) * h);
    }
  }
}
