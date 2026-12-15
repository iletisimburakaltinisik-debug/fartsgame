// RTS camera: perspective, ~55 degrees down, pan / zoom clamped to the map.
import * as THREE from 'three';

export class RTSCamera {
  constructor(aspect, W, H) {
    this.cam = new THREE.PerspectiveCamera(42, aspect, 1, 400);
    this.tx = W / 2; this.tz = H / 2; this.dist = 34; this.W = W; this.H = H;
    this.pitch = (55 * Math.PI) / 180;
    this.keys = new Set(); this.mouse = { x: 0, y: 0, inside: false }; this.edgePan = true;
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.apply();
  }
  jump(x, z) { this.tx = x; this.tz = z + 4; this.clamp(); this.apply(); }
  clamp() { this.tx = Math.min(this.W - 6, Math.max(6, this.tx)); this.tz = Math.min(this.H + 2, Math.max(6, this.tz)); }
  zoom(dir) { this.dist = Math.min(62, Math.max(14, this.dist * (dir > 0 ? 1.1 : 1 / 1.1))); }
  update(dt, panWASD) {
    let dx = 0, dz = 0;
    const k = this.keys;
    if (k.has('ArrowLeft') || (panWASD('A') && k.has('a'))) dx -= 1;
    if (k.has('ArrowRight') || (panWASD('D') && k.has('d'))) dx += 1;
    if (k.has('ArrowUp') || (panWASD('W') && k.has('w'))) dz -= 1;
    if (k.has('ArrowDown') || (panWASD('S') && k.has('s'))) dz += 1;
    const m = this.mouse;
    if (this.edgePan && m.inside) {
      const e = 6;
      if (m.x < e) dx -= 1; if (m.x > innerWidth - e) dx += 1; if (m.y < e) dz -= 1; if (m.y > innerHeight - e && m.y < innerHeight) dz += 1;
    }
    if (dx || dz) {
      const l = Math.hypot(dx, dz), sp = this.dist * 0.95;
      this.tx += (dx / l) * sp * dt; this.tz += (dz / l) * sp * dt; this.clamp();
    }
    this.apply();
  }
  apply() {
    const c = this.cam;
    c.position.set(this.tx, Math.sin(this.pitch) * this.dist, this.tz + Math.cos(this.pitch) * this.dist);
    c.lookAt(this.tx, 0, this.tz);
    c.updateMatrixWorld(true);
  }
  setRay(ndcX, ndcY) { this.ray.setFromCamera({ x: ndcX, y: ndcY }, this.cam); return this.ray.ray; }
  ground(ndcX, ndcY, out = new THREE.Vector3()) { const r = this.setRay(ndcX, ndcY); return r.intersectPlane(this.plane, out); }
}
