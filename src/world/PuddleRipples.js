import * as THREE from 'three';

function rand(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * A tiny pool of expanding rings that reads as rain hitting standing water.
 * Rings are transparent so the static-geometry merge leaves them alone, and
 * they reuse one shared RingGeometry to keep the memory cost flat.
 */
export class PuddleRipples {
  constructor({ count = 9, x = 5, zMin = -12, zMax = -2.6, color = 0xaac4d6 } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'puddleRipples';
    this.geometry = new THREE.RingGeometry(0.12, 0.17, 18);
    this.area = { x, zMin, zMax };
    this.items = [];
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, 0.012, 0);
      mesh.visible = false;
      mesh.name = `puddleRipple:${i}`;
      this.group.add(mesh);
      this.items.push({ mesh, material, life: 0, duration: 1, delay: i * 0.31 });
    }
  }

  _spawn(item) {
    const { x, zMin, zMax } = this.area;
    item.duration = 0.75 + Math.random() * 0.75;
    item.life = item.duration;
    item.mesh.position.set(rand(-x, x), 0.012 + Math.random() * 0.004, rand(zMin, zMax));
    item.mesh.scale.setScalar(0.4);
    item.mesh.visible = true;
  }

  update(dt) {
    for (const item of this.items) {
      if (item.life <= 0) {
        item.delay -= dt;
        if (item.delay <= 0) this._spawn(item);
        continue;
      }
      item.life -= dt;
      if (item.life <= 0) {
        item.mesh.visible = false;
        item.material.opacity = 0;
        item.delay = Math.random() * 0.9 + 0.12;
        continue;
      }
      const progress = 1 - item.life / item.duration;
      item.mesh.scale.setScalar(0.4 + progress * 3.4);
      item.material.opacity = (1 - progress) * 0.34;
    }
  }

  dispose() {
    this.geometry.dispose();
    for (const item of this.items) item.material.dispose();
    this.items.length = 0;
  }
}
