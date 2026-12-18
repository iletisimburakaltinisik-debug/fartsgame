// RTS camera: perspective, ~55 degrees down, pan / zoom clamped to the map.
import * as THREE from 'three';

export class RTSCamera {
  constructor(aspect, W, H) {
    this.cam = new THREE.PerspectiveCamera(42, aspect, 1, 800);
    this.tx = W / 2; this.tz = H / 2; this.ty = 0; this.heightAt = () => 0; this.dist = 34; this.distT = 34; this.W = W; this.H = H;
    this.pitch = (55 * Math.PI) / 180;
    this.keys = new Set(); this.mouse = { x: 0, y: 0, inside: false }; this.edgePan = true; this.edgeSpeed = 1; this.panSpeed = 1;
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.apply();
  }
  jump(x, z) { this.tx = x; this.tz = z + 4; this.clamp(); this.apply(); }
  clamp() { this.tx = Math.min(this.W - 6, Math.max(6, this.tx)); this.tz = Math.min(this.H + 2, Math.max(6, this.tz)); }
  // smooth but fast zoom: the wheel moves the target distance, update() eases toward it (~0.1 s)
  zoom(dir) { this.distT = Math.min(62, Math.max(14, this.distT * (dir > 0 ? 1.14 : 1 / 1.14))); }
  panBy(dx, dz) { this.tx += dx; this.tz += dz; this.clamp(); }
  update(dt, panWASD) {
    let dx = 0, dz = 0, mul = this.panSpeed;
    const k = this.keys;
    if (k.has('ArrowLeft') || (panWASD('A') && k.has('a'))) dx -= 1;
    if (k.has('ArrowRight') || (panWASD('D') && k.has('d'))) dx += 1;
    if (k.has('ArrowUp') || (panWASD('W') && k.has('w'))) dz -= 1;
    if (k.has('ArrowDown') || (panWASD('S') && k.has('s'))) dz += 1;
    const m = this.mouse;
    if (!dx && !dz && this.edgePan && m.inside) {   // edge scrolling has its own speed multiplier (Settings > Gameplay)
      const e = 8;
      if (m.x < e) dx -= 1; if (m.x > innerWidth - e) dx += 1; if (m.y < e) dz -= 1; if (m.y > innerHeight - e && m.y < innerHeight) dz += 1;
      mul *= this.edgeSpeed;
    }
    if (dx || dz) {
      const l = Math.hypot(dx, dz), sp = this.dist * 0.95 * 1.6 * mul;   // feel pass: 1.6x pan speed
      this.tx += (dx / l) * sp * dt; this.tz += (dz / l) * sp * dt; this.clamp();
    }
    if (Math.abs(this.distT - this.dist) > 0.01) this.dist += (this.distT - this.dist) * Math.min(1, dt * 16); else this.dist = this.distT;
    this.apply(false, dt);
  }
  apply(snap = true, dt = 0) {
    const c = this.cam;
    // the camera target follows the terrain height (smoothed so ramps do not jerk the view)
    const hh = this.heightAt(this.tx, this.tz);
    this.ty = snap ? hh : this.ty + (hh - this.ty) * Math.min(1, dt * 6);
    c.position.set(this.tx, this.ty + Math.sin(this.pitch) * this.dist, this.tz + Math.cos(this.pitch) * this.dist);
    c.lookAt(this.tx, this.ty, this.tz);
    c.updateMatrixWorld(true);
  }
  setRay(ndcX, ndcY) { this.ray.setFromCamera({ x: ndcX, y: ndcY }, this.cam); return this.ray.ray; }
  // ray / terrain intersection: march along the ray, then bisect
  ground(ndcX, ndcY, out = new THREE.Vector3()) {
    const r = this.setRay(ndcX, ndcY), o = r.origin, d = r.direction;
    if (d.y >= -1e-3) return null;
    const f = (t) => o.y + d.y * t - this.heightAt(o.x + d.x * t, o.z + d.z * t);
    const tMax = (o.y + 1) / -d.y + 20;
    let t0 = 0, t1 = -1;
    for (let t = 1; t < tMax; t += 0.6) { if (f(t) <= 0) { t1 = t; break; } t0 = t; }
    if (t1 < 0) return r.intersectPlane(this.plane, out);
    for (let k = 0; k < 14; k++) { const m = (t0 + t1) / 2; if (f(m) > 0) t0 = m; else t1 = m; }
    return out.copy(d).multiplyScalar((t0 + t1) / 2).add(o);
  }
}
