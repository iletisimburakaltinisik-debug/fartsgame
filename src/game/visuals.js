// Syncs the simulation to the scene: model transforms, animations, selection
// rings, construction/collapse visuals and the 2D health-bar overlay.
import * as THREE from 'three';
import { UNIT_VISUALS } from '../contracts.js';
import { spawnBeam } from './heroes.js';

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
    this.groundAt = (x, z) => game.world.heightAt(x, z);
    this.hitDir = new THREE.Vector3();
  }

  /** order click marker: a ring that contracts and fades (pooled, no VFX module needed) */
  marker(x, z, color) {
    const pool = this.markers || (this.markers = []);
    let m = pool.find((q) => !q.mesh.visible);
    if (!m) {
      if (pool.length >= 10) m = pool[0];
      else { const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, depthTest: false }); const mesh = new THREE.Mesh(ringGeo, mat); mesh.renderOrder = 9; this.scene.add(mesh); m = { mesh, t: 0 }; pool.push(m); }
    }
    m.t = 0; m.x = x; m.z = z; m.mesh.material.color.setHex(color); m.mesh.visible = true;
  }
  updateMarkers(dt) {
    for (const m of this.markers || []) {
      if (!m.mesh.visible) continue;
      m.t += dt; const k = m.t / 0.55;
      if (k >= 1) { m.mesh.visible = false; continue; }
      const r = 1.35 - 0.85 * k;
      m.mesh.position.set(m.x, this.g.world.heightAt(m.x, m.z) + 0.12, m.z); m.mesh.scale.set(r, 1, r); m.mesh.material.opacity = 1 - k * k;
    }
  }

  ring(x, z, r, mat, rz, rot, off) {
    if (rz) { const c = Math.cos(rot), sn = Math.sin(rot); x += sn * off; z += c * off; }
    const gy = this.g.world.heightAt(x, z);
    let m = this.rings[this.ringUsed];
    if (!m) { m = new THREE.Mesh(ringGeo, mat); m.renderOrder = 5; this.scene.add(m); this.rings.push(m); }
    m.material = mat; m.visible = true; m.position.set(x, gy + 0.07, z); m.scale.set(r, 1, rz || r); m.rotation.y = rz ? rot : 0;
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
    if (fg?.enabled) for (const p of w.projectiles) {
      p.mesh.visible = p.owner === fg.owner || fg.vis(p.pos.x, p.pos.z);
      if (p.trail && !fg.vis(p.pos.x, p.pos.z)) { w.fx.vfx?.stop(p.trail); p.trail = null; }   // no trails in the dark
    }
    this.syncRings(); this.updateMarkers(dt);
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
        if (u.animSerial !== u.atkSerial) { u.animSerial = u.atkSerial; u.anim = 'attack'; if (a) { try { a.play('attack', { fade: 0.08, duration: u.atk.animDur || u.atk.dur }); } catch { /* ignore */ } } }
      } else if (want === 'walk') {
        if (a?.setMoveSpeed) { if (u.anim !== 'walk') u.anim = 'walk'; /* speed blended below via setMoveSpeed */ }
        else this.setAnim(u, 'walk', { speed: Math.max(0.5, (u.speedCap ? Math.min(u.speedCap, u.def.speed) : u.def.speed) / (u.model.strideSpeed || u.animator?.strideSpeed || 1.7)) });
      }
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
    if (u.model.setLOD && root.visible) {   // far LOD beyond ~35 m from the camera, hysteresis 32/35
      const cp = this.g.cam.cam.position, d = Math.hypot(cp.x - u.x, cp.y - u.gy, cp.z - u.z), far = u.model.lodLevel === 'far';
      if (!far && d > 35) u.model.setLOD('far'); else if (far && d < 32) u.model.setLOD('near');
    }
    // measured velocity / turn rate (smoothed) for the animator and footsteps
    let ctx = null;
    if (dt > 0) {
      const mv = u.mv || (u.mv = { v: new THREE.Vector3(), px: u.x, pz: u.z, pf: u.facing, tr: 0, step: 0, aura: Math.random() * 3, hit: 0, hs: 0 });
      const k = 1 - Math.exp(-14 * dt), sp = 1 / (dt * Math.max(1, this.g.speed || 1));
      let df = u.facing - mv.pf; while (df > Math.PI) df -= Math.PI * 2; while (df < -Math.PI) df += Math.PI * 2;
      const ddx = u.x - mv.px, ddz = u.z - mv.pz;
      if (ddx * ddx + ddz * ddz < 16) { mv.v.x += (ddx * sp - mv.v.x) * k; mv.v.z += (ddz * sp - mv.v.z) * k; }
      else { mv.v.set(0, 0, 0); }
      mv.tr += (df * sp - mv.tr) * k;
      mv.px = u.x; mv.pz = u.z; mv.pf = u.facing;
      const speed = Math.hypot(mv.v.x, mv.v.z);
      if (a && seen && (vis || u.selected)) {
        if (a.setMoveSpeed && !u.dead && u.anim === 'walk') a.setMoveSpeed(speed);
        if (a.hit && u.hitSerial !== mv.hs) {
          mv.hs = u.hitSerial;
          if (!u.dead && u.hitFrom && this.t - mv.hit > 0.3) { mv.hit = this.t; this.hitDir.set(u.x - u.hitFrom.x, 0, u.z - u.hitFrom.z).normalize(); try { a.hit(this.hitDir, 1); } catch { /* ignore */ } }
        }
        ctx = { groundAt: this.groundAt, velocity: mv.v, turnRate: mv.tr };
        const tg = u.atk?.target;
        if (tg && !tg.dead) ctx.lookAt = (mv.look || (mv.look = new THREE.Vector3())).set(tg.x, (tg.gy || 0) + (tg.height || 1) * 0.8, tg.z);
      }
      const fx = this.g.world.fx;
      if (!u.dead && fx.on && root.visible) {
        // footstep dust for heavy units (bulky orcs, mounted riders)
        if (speed > 1.2 && this.isHeavy(u)) { mv.step += speed * dt * (this.g.speed || 1); if (mv.step > 2.2) { mv.step = 0; fx.at('footstep_dust', u.x, u.z, { scale: 0.9 }); } }
        // hero aura pulse
        if (u.isHero && (mv.aura -= dt) <= 0) { mv.aura = 3.2; fx.at('aura_pulse', u.x, u.z, { radius: 8, color: u.def.faction === 'human' ? 0xfff0b0 : u.def.faction === 'orc' ? 0xff9a50 : 0x9dffd0 }); }
      }
    }
    if (a && seen && (vis || u.selected)) a.update(dt, ctx || undefined);
  }
  isHeavy(u) {
    if (u.heavy === undefined) { const v = UNIT_VISUALS[u.def?.id]; u.heavy = !!v && (v.build === 'bulky' || v.rig === 'mounted' || !!v.hero) && !u.def.worker; }
    return u.heavy;
  }

  syncItem(it, dt) {
    const w = this.g.world;
    if (!it.phys) {
      it.mesh.position.y = it.gy + 0.15 + (Math.sin(it.t * 2.4) * 0.5 + 0.5) * 0.18;
      it.model.rotation.y += dt * 1.3;
    }
    const vis = Math.hypot(it.x - this.g.cam.tx, it.z - this.g.cam.tz) < 80 && (!this.g.fog || this.g.fog.vis(it.x, it.z));
    it.mesh.visible = vis;
    const fx = this.g.world.fx;
    if (fx.vfx) {
      if (!vis && it.glint) { fx.vfx.stop(it.glint); it.glint = null; }
      else if (vis && !it.glint && fx.on) it.glint = fx.sp('item_glint', { position: { x: it.x, y: it.gy + 0.4, z: it.z }, follow: it.mesh, groundY: it.gy });
      if (!vis && it.beam) { fx.vfx.stop(it.beam); it.beam = null; }
      else if (vis && !it.beam && fx.on) spawnBeam(w, it);
    }
  }

  syncBuilding(b, dt) {
    const m = b.mesh;
    if (b.dead) {
      m.position.y = b.gy - b.dieT * 1.1; m.rotation.z = Math.sin(b.id) * Math.min(0.15, b.dieT * 0.08);
      if (b.dieT < 3 && !this.g.world.fx.vfx && Math.random() < 0.3) this.g.world.fx.dust(b.x + (Math.random() - 0.5) * b.w, b.z + (Math.random() - 0.5) * b.d, 1, 2);
      return;
    }
    const fx = this.g.world.fx;
    if (fx.vfx) {
      const fg = this.g.fog, shown = !fg || !fg.enabled || b.owner === fg.owner || b.fogVis;
      if (b.built && b.hp < b.maxHp * 0.5 && shown) {
        const inten = Math.min(1.5, 0.35 + (1 - (b.hp / b.maxHp) / 0.5) * 1.15);
        if (!b.fire && fx.on) b.fire = fx.sp('building_fire', { position: { x: b.x, y: b.gy, z: b.z }, radius: Math.max(b.w, b.d) * 0.5, height: b.height * 0.8, groundY: b.gy });
        if (b.fire) b.fire.intensity = inten;
      } else if (b.fire) { fx.vfx.stop(b.fire); b.fire = null; }
      if (!b.built && b.progress > 0 && shown && b.workedThisStep !== undefined) {
        b.dustT = (b.dustT || 0) - dt;
        if (b.dustT <= 0 && b.progress !== b.visProgress) { b.dustT = 0.7; fx.at('construction_dust', b.x, b.z, { radius: Math.max(b.w, b.d) * 0.5 }); }
      }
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
        if (e.selRZ) {   // long mount / worm: ellipse sized to the visual
          const rx = e.selRX * 1.15 + 0.1, rz = e.selRZ * 1.1 + 0.15;
          this.ring(e.x, e.z, rx, mat, rz, e.facing, e.selOZ);
          const tc = g.world.players[e.owner]?.teamColor;
          if (tc !== null && tc !== undefined) this.ring(e.x, e.z, rx * 1.12, teamRingMat(tc), rz * 1.08, e.facing, e.selOZ);
        } else {
        this.ring(e.x, e.z, r, mat);
        const tc = g.world.players[e.owner]?.teamColor;
        if (tc !== null && tc !== undefined) this.ring(e.x, e.z, r * 1.22, teamRingMat(tc));
        }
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
      if (!(f > 0)) return;   // never draw the dark backing alone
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
    // ground items: rarity-coloured name labels
    ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000000d0'; ctx.lineJoin = 'round';
    for (const it of world.items) {
      if (it.dead || !it.mesh.visible) continue;
      const dd = Math.hypot(it.x - g.cam.tx, it.z - g.cam.tz); if (dd > 60) continue;
      v.set(it.x, it.gy + 1.25, it.z).project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      ctx.globalAlpha = Math.min(1, (62 - dd) / 20); ctx.fillStyle = '#' + it.color.toString(16).padStart(6, '0');
      ctx.strokeText(it.def.name, sx, sy); ctx.fillText(it.def.name, sx, sy); ctx.globalAlpha = 1;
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
