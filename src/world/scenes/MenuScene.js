import * as THREE from 'three';
import { RainField } from '../Rain.js';
import { PuddleRipples } from '../PuddleRipples.js';
import { FACE_TONES, HAIR_COLORS, CLOTH_COLORS } from '../../data/worldData.js';
import { mergeStaticMeshes } from '../mergeStatic.js';

const rand = (a, b) => a + Math.random() * (b - a);

export class MenuScene {
  constructor(world) {
    this.world = world;
    this.audioScene = 'menu';
    this.usesPlayer = false;
    this.fov = 46;
    this.threeScene = null;
    this.people = [];
    this.rain = null;
    this.flash = null;
    this.nextLightning = rand(7, 15);
    this.warning = null;
    this.lamp = null;
    this.alertLevel = 2;
  }

  onActivate(camera) {
    camera.fov = 46;
    camera.updateProjectionMatrix();
  }

  build() {
    const scene = new THREE.Scene();
    this.threeScene = scene;
    const mats = this.world.materials;
    scene.background = new THREE.Color(0x04070b);
    scene.fog = new THREE.FogExp2(0x05090d, 0.033);
    scene.environment = this.world.environment;
    scene.environmentIntensity = 0.25;

    scene.add(new THREE.HemisphereLight(0x8ea6c4, 0x1a1710, 0.55));
    scene.add(new THREE.AmbientLight(0x2a3340, 0.55));

    // Road and verge
    const road = new THREE.Mesh(new THREE.PlaneGeometry(18, 60), mats.asphalt());
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.02, 2);
    road.receiveShadow = true;
    scene.add(road);
    const verge = new THREE.Mesh(new THREE.PlaneGeometry(70, 80), new THREE.MeshStandardMaterial({ color: 0x12160f, roughness: 1 }));
    verge.rotation.x = -Math.PI / 2;
    verge.position.set(0, -0.05, 0);
    scene.add(verge);

    // Wet puddles catch the floodlight.
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b242a,
      roughness: 0.15,
      metalness: 0.35,
      transparent: true,
      opacity: 0.75,
      envMapIntensity: 1.2
    });
    for (let i = 0; i < 9; i++) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(rand(0.5, 2.4), 24), puddleMat);
      p.rotation.x = -Math.PI / 2;
      p.position.set(rand(-5, 5), 0.005, rand(-3, 12));
      p.scale.y = rand(0.3, 0.8);
      scene.add(p);
    }
    this.ripples = new PuddleRipples({ count: 8, x: 5, zMin: -3, zMax: 11 });
    scene.add(this.ripples.group);

    // Booth silhouette
    const booth = new THREE.Group();
    booth.position.set(-0.6, 0, -6.2);
    scene.add(booth);
    const wall = new THREE.MeshStandardMaterial({ color: 0x394137, roughness: 0.92 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.7, metalness: 0.2 });
    const addBox = (w, h, d, x, y, z, m, parent = booth) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.castShadow = b.receiveShadow = true;
      parent.add(b);
      return b;
    };
    addBox(3.6, 0.2, 3.0, 0, 0.1, 0, dark);
    addBox(3.5, 2.7, 2.8, 0, 1.45, 0, wall);
    addBox(3.9, 0.22, 3.15, 0, 2.9, 0, dark);
    addBox(3.6, 0.12, 0.5, 0, 2.77, 1.45, dark);
    // warm window
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xffd89a,
      emissive: 0xffb85c,
      emissiveIntensity: 1.1,
      roughness: 0.3
    });
    const win = addBox(2.15, 1.0, 0.04, 0, 1.6, 1.42, windowMat);
    win.castShadow = false;
    addBox(2.45, 0.12, 0.16, 0, 1.08, 1.47, dark);
    addBox(2.45, 0.12, 0.16, 0, 2.12, 1.47, dark);
    addBox(0.12, 1.1, 0.16, -1.16, 1.6, 1.47, dark);
    addBox(0.12, 1.1, 0.16, 1.16, 1.6, 1.47, dark);
    // door
    addBox(0.82, 2.05, 0.08, 1.1, 1.03, 1.46, new THREE.MeshStandardMaterial({ color: 0x3e2a17, roughness: 0.8 }));
    // roof sign
    const signTex = mats.label('PUESTO 01', {
      w: 1024,
      h: 200,
      bg: '#0a0d08',
      fg: '#e6b94a',
      font: 'bold 86px "Bebas Neue", sans-serif',
      sub: 'CONTROL SANITARIO · RUTA 2',
      border: true
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.64), new THREE.MeshBasicMaterial({ map: signTex }));
    sign.position.set(-0.6, 3.32, -4.75);
    scene.add(sign);

    // Warm spill from inside
    const boothLight = new THREE.PointLight(0xffc27a, 12, 10, 1.9);
    boothLight.position.set(-0.6, 1.9, -4.7);
    scene.add(boothLight);
    const windowGlow = new THREE.RectAreaLight(0xffc27a, 3.5, 2.1, 1.0);
    windowGlow.position.set(-0.6, 1.6, -4.72);
    windowGlow.lookAt(-0.6, 1.6, 3);
    scene.add(windowGlow);

    // Fence
    const metal = mats.metal(true);
    for (let z = -14; z < 14; z += 2.6) {
      for (const x of [-7.4, 7.4]) {
        addBox(0.08, 2.0, 0.08, x, 1, z, metal, scene);
        addBox(0.04, 0.04, 2.6, x, 1.75, z + 1.3, metal, scene);
        addBox(0.04, 0.04, 2.6, x, 0.6, z + 1.3, metal, scene);
      }
    }

    // Barrier arm
    addBox(0.18, 1.6, 0.18, 5.4, 0.8, -2.8, metal, scene);
    const arm = addBox(5.6, 0.13, 0.13, 2.7, 1.55, -2.8, new THREE.MeshStandardMaterial({ color: 0xc9c5b2, roughness: 0.55 }), scene);
    arm.rotation.z = -0.055;
    for (let i = 0; i < 7; i++) {
      addBox(0.42, 0.14, 0.145, 0.4 + i * 0.78, 1.56 - i * 0.043, -2.8, new THREE.MeshStandardMaterial({ color: 0xa51f20, roughness: 0.55 }), scene);
    }

    // Floodlight tower
    const towerMat = mats.metal(true);
    addBox(0.18, 7, 0.18, 5.1, 3.5, -8.5, towerMat, scene);
    addBox(1.2, 0.15, 0.6, 4.8, 7.1, -8.5, towerMat, scene);
    const flood = new THREE.SpotLight(0xcfe0ff, 85, 38, 0.7, 0.55, 1.25);
    flood.position.set(4.8, 7, -8.3);
    flood.target.position.set(-0.6, 0, -5);
    flood.castShadow = true;
    flood.shadow.mapSize.set(1024, 1024);
    flood.shadow.camera.near = 1;
    flood.shadow.camera.far = 40;
    flood.shadow.bias = -0.0005;
    scene.add(flood, flood.target);
    this.flood = flood;
    const lampHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.18, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0xcfe0ff, emissiveIntensity: 4 })
    );
    lampHead.position.set(4.8, 7, -8.2);
    lampHead.rotation.x = 0.35;
    scene.add(lampHead);

    // Red warning beacon
    const red = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 10),
      new THREE.MeshBasicMaterial({ color: 0xff2b22 })
    );
    red.position.set(-0.6, 3.13, -4.72);
    scene.add(red);
    this.warning = new THREE.PointLight(0xff2b22, 4, 7, 2);
    this.warning.position.set(-0.6, 3.0, -4.4);
    scene.add(this.warning);
    this.redMesh = red;

    // Trees on the verge
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x1c1a14, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x121b12, roughness: 1 });
    for (let i = 0; i < 14; i++) {
      const x = (i % 2 ? 1 : -1) * rand(9, 22);
      const z = rand(-25, 15);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, rand(2, 4), 7), trunkMat);
      trunk.position.set(x, 1.5, z);
      scene.add(trunk);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(rand(1.2, 2.8), 10, 8), leafMat);
      crown.position.set(x, rand(3.5, 5.8), z);
      crown.scale.y = 1.6;
      scene.add(crown);
    }

    // Distant city lights
    const cityGeo = new THREE.BufferGeometry();
    const city = new Float32Array(140 * 3);
    for (let i = 0; i < 140; i++) {
      city[i * 3] = rand(-70, 70);
      city[i * 3 + 1] = rand(0.5, 8);
      city[i * 3 + 2] = rand(-95, -55);
    }
    cityGeo.setAttribute('position', new THREE.BufferAttribute(city, 3));
    scene.add(new THREE.Points(cityGeo, new THREE.PointsMaterial({ color: 0xffc47a, size: 0.24, transparent: true, opacity: 0.7 })));

    // Moon and stars
    const moon = new THREE.Mesh(new THREE.SphereGeometry(2.0, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdde7ff, fog: false }));
    moon.position.set(-28, 26, -50);
    scene.add(moon);
    const starsGeo = new THREE.BufferGeometry();
    const stars = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = 0.1 + Math.random() * 1.25;
      stars[i * 3] = Math.cos(a) * 90 * Math.cos(e);
      stars[i * 3 + 1] = 80 * Math.sin(e) + 4;
      stars[i * 3 + 2] = Math.sin(a) * 90 * Math.cos(e) - 30;
    }
    starsGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    scene.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: 0xd6e0ff, size: 0.26, fog: false, transparent: true, opacity: 0.8 })));

    // Rain
    this.rain = new RainField({ count: 850, width: 30, depth: 38, height: 12, x: 0, z: -3, speed: 16, opacity: 0.32 });
    scene.add(this.rain.mesh);

    // A few travellers in silhouette, using the real rig.
    const factory = this.world.characterFactory;
    if (factory?.gltf) {
      for (let i = 0; i < 4; i++) {
        const face = FACE_TONES[Math.floor(Math.random() * FACE_TONES.length)];
        const traveler = {
          appearance: {
            face,
            hair: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
            cloth: ['#2a302a', '#332b2a', '#28313a', '#3a3328'][i % 4],
            mask: Math.random() < 0.4,
            glasses: false,
            hat: i % 2 === 0,
            hairStyle: i % 4,
            height: 0.95 + Math.random() * 0.1
          },
          age: 30
        };
        const person = factory.createTraveler(traveler, {
          bag: i % 2 === 0,
          umbrella: i === 0 || i === 3,
          umbrellaColor: i === 0 ? '#232a30' : '#2b2523'
        });
        const rotY = Math.PI + rand(-0.2, 0.2);
        person.root.position.set(-2.5 + i * 0.75, 0, -4.1 + i * 1.15);
        person.root.rotation.y = rotY;
        person.home = { rotY };
        person.play('idle', 0);
        person.mixer.update(Math.random() * 2);
        this.people.push(person);
        scene.add(person.root);
      }
    }

    // Lightning flash source
    this.flash = new THREE.DirectionalLight(0xcfe0ff, 0);
    this.flash.position.set(-10, 20, 10);
    scene.add(this.flash);

    this.mergeReport = mergeStaticMeshes(scene, this);

    return this;
  }

  update(dt, t) {
    this.rain?.update(dt);
    this.ripples?.update(dt);
    for (const p of this.people) {
      p.update(dt, this.world.camera);
      if (p.home) {
        const phase = p.phase ?? 0;
        p.root.rotation.y = p.home.rotY + Math.sin(t * 0.26 + phase) * 0.04;
        p.root.position.y = Math.sin(t * 0.95 + phase) * 0.004;
      }
    }
    const flicker = 0.86 + Math.sin(t * 17) * 0.02 + (Math.random() < 0.015 ? -0.2 : 0);
    if (this.flood) this.flood.intensity = 85 * flicker;
    if (this.warning) this.warning.intensity = 2.5 + Math.sin(t * 3.1) * 2.2;
    if (this.redMesh) this.redMesh.material.color.setScalar(0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 3.1)));
    this.nextLightning -= dt;
    if (this.nextLightning <= 0) {
      this.nextLightning = rand(9, 22);
      this.world.flashLightning?.();
      this.flash.intensity = 5;
      setTimeout(() => {
        this.flash.intensity = 0;
        setTimeout(() => {
          this.flash.intensity = 2;
          setTimeout(() => { this.flash.intensity = 0; }, 90);
        }, 70);
      }, 0);
    }
  }

  updateCamera(camera, t) {
    const angle = t * 0.035;
    camera.position.set(4.4 + Math.sin(angle) * 0.6, 2.35 + Math.sin(t * 0.09) * 0.12, 8.4 + Math.cos(angle) * 0.35);
    camera.lookAt(-0.5 + Math.sin(t * 0.05) * 0.3, 1.55, -5.6);
  }
}
