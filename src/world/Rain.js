import * as THREE from 'three';

export class RainField {
  constructor({ count = 900, width = 22, depth = 30, height = 11, x = 0, z = -10, speed = 15, opacity = 0.4 }) {
    this.count = count;
    this.width = width;
    this.depth = depth;
    this.height = height;
    this.x = x;
    this.z = z;
    this.speed = speed;
    const positions = new Float32Array(count * 6);
    const drops = [];
    for (let i = 0; i < count; i++) {
      const px = x + (Math.random() - 0.5) * width;
      const py = Math.random() * height;
      const pz = z + (Math.random() - 0.5) * depth;
      drops.push({ x: px, y: py, z: pz, len: 0.2 + Math.random() * 0.45, v: 0.75 + Math.random() * 0.6 });
      positions.set([px, py, pz, px, py + 0.35, pz], i * 6);
    }
    this.drops = drops;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.material = new THREE.LineBasicMaterial({
      color: 0xa8bcd8,
      transparent: true,
      opacity,
      depthWrite: false
    });
    this.mesh = new THREE.LineSegments(geo, this.material);
    this.mesh.frustumCulled = false;
  }

  update(dt) {
    const attr = this.mesh.geometry.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < this.count; i++) {
      const d = this.drops[i];
      d.y -= this.speed * d.v * dt;
      if (d.y < 0) {
        d.y = this.height;
        d.x = this.x + (Math.random() - 0.5) * this.width;
        d.z = this.z + (Math.random() - 0.5) * this.depth;
      }
      const idx = i * 6;
      arr[idx] = d.x;
      arr[idx + 1] = d.y;
      arr[idx + 2] = d.z;
      arr[idx + 3] = d.x + 0.01;
      arr[idx + 4] = d.y + d.len;
      arr[idx + 5] = d.z;
    }
    attr.needsUpdate = true;
  }
}
