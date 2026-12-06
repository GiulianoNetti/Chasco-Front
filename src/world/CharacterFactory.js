import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

const JOINTS = new Set(['mixamorigHips', 'mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2']);

function addMesh(parent, geometry, material, position = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  // Tiny procedural details (facial features, badges, umbrellas) do not need
  // to enter the shadow pass. Only the skinned body meshes cast shadows,
  // which keeps runtime-added travellers inside the shadow budget.
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Bakes direct child meshes that share a material into one draw call. Used for
 * the static parts of a face and for umbrella ribs. Animated nodes (eyes,
 * eyelids, irises) are nested groups and are never touched.
 */
function mergeChildMeshesByMaterial(group) {
  const byMaterial = new Map();
  for (const child of [...group.children]) {
    if (!child.isMesh || child.isSkinnedMesh) continue;
    if (child.userData?.keepDetail) continue;
    if (!child.geometry?.attributes?.position || !child.material) continue;
    const key = child.material.uuid;
    if (!byMaterial.has(key)) byMaterial.set(key, []);
    byMaterial.get(key).push(child);
  }
  for (const meshes of byMaterial.values()) {
    if (meshes.length < 2) continue;
    const material = meshes[0].material;
    let combined = null;
    const baked = [];
    try {
      for (const mesh of meshes) {
        mesh.updateMatrix();
        const geometry = mesh.geometry.clone();
        geometry.applyMatrix4(mesh.matrix);
        baked.push(geometry);
      }
      combined = mergeGeometries(baked, false);
    } catch {
      combined = null;
    }
    for (const geometry of baked) geometry.dispose();
    if (!combined) continue;
    for (const mesh of meshes) {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
    }
    const merged = new THREE.Mesh(combined, material);
    merged.castShadow = false;
    merged.receiveShadow = true;
    group.add(merged);
  }
}

function mat(color, roughness = 0.72, metalness = 0, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export class CharacterFactory {
  constructor() {
    this.gltf = null;
    this.loading = null;
  }

  async load(onProgress) {
    if (this.gltf) return this.gltf;
    if (this.loading) return this.loading;
    this.loading = new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      const base = import.meta.env.BASE_URL || '/';
      loader.load(
        `${base}models/Xbot.glb`,
        (gltf) => {
          this.gltf = gltf;
          resolve(gltf);
        },
        (event) => {
          if (event.total && onProgress) onProgress(event.loaded / event.total);
        },
        reject
      );
    });
    return this.loading;
  }

  _head(group, appearance, opts = {}) {
    const skin = mat(appearance.face, 0.68);
    const hair = mat(appearance.hair, 0.92);
    const eye = mat('#141414', 0.35);
    const white = mat('#e8e2d4', 0.5);
    const lip = mat('#7a3a35', 0.6);
    const cloth = mat(opts.child ? '#3e6790' : '#2d3a44', 0.9);
    const maskMat = mat('#c9d9dd', 0.72);

    const face = addMesh(group, new THREE.SphereGeometry(0.105, 28, 22), skin, [0, 0.095, 0.012], [0.93, 1.07, 1]);
    face.castShadow = true;
    // jaw
    addMesh(group, new THREE.SphereGeometry(0.07, 20, 14), skin, [0, 0.035, 0.035], [1.1, 0.85, 0.9]);
    // ears
    addMesh(group, new THREE.SphereGeometry(0.024, 10, 8), skin, [-0.101, 0.1, 0.005], [0.7, 1.1, 0.6]);
    addMesh(group, new THREE.SphereGeometry(0.024, 10, 8), skin, [0.101, 0.1, 0.005], [0.7, 1.1, 0.6]);
    // neck
    addMesh(group, new THREE.CylinderGeometry(0.038, 0.045, 0.09, 10), skin, [0, -0.015, 0.005]);

    // eye whites, irises and procedural eyelids
    const eyes = [];
    for (const x of [-0.038, 0.038]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(x, 0.112, 0.097);
      group.add(eyeGroup);
      addMesh(eyeGroup, new THREE.SphereGeometry(0.018, 12, 10), white, [0, 0, 0], [1.1, 0.8, 0.45]);
      const iris = addMesh(eyeGroup, new THREE.SphereGeometry(0.0085, 10, 8), eye, [0, 0, 0.012]);
      addMesh(eyeGroup, new THREE.SphereGeometry(0.0028, 8, 6), mat('#ffffff', 0.2), [0.0025, 0.003, 0.019]);
      const lid = addMesh(
        eyeGroup,
        new THREE.BoxGeometry(0.044, 0.032, 0.012),
        skin,
        [0, 0.03, 0.016],
        [1, 0.02, 1]
      );
      eyes.push({ group: eyeGroup, iris, lid });
      // brows
      const brow = addMesh(group, new THREE.BoxGeometry(0.038, 0.0065, 0.008), hair, [x, 0.135, 0.101]);
      brow.rotation.z = x < 0 ? -0.08 : 0.08;
    }
    // nose
    addMesh(group, new THREE.ConeGeometry(0.014, 0.032, 8), skin, [0, 0.09, 0.112]);
    // mouth
    const mouth = addMesh(group, new THREE.BoxGeometry(0.045, 0.006, 0.008), lip, [0, 0.058, 0.099]);
    mouth.rotation.x = 0.1;

    // hair cap
    const hairStyle = appearance.hairStyle ?? 0;
    const cap = addMesh(
      group,
      new THREE.SphereGeometry(0.113, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hair,
      [0, 0.105, -0.008],
      [0.97, 1.03, 1.02]
    );
    cap.rotation.x = -0.05;
    if (hairStyle === 1) {
      addMesh(group, new THREE.BoxGeometry(0.19, 0.035, 0.05), hair, [0, 0.095, 0.06]);
    } else if (hairStyle === 2) {
      addMesh(group, new THREE.CylinderGeometry(0.055, 0.075, 0.16, 12), hair, [0, 0.015, -0.09], [1, 1, 0.7]);
    } else if (hairStyle === 3) {
      addMesh(group, new THREE.SphereGeometry(0.08, 16, 12), hair, [0.08, 0.05, -0.02], [0.8, 1.2, 0.8]);
    }

    if (appearance.glasses) {
      const frame = mat('#121212', 0.32, 0.3);
      for (const x of [-0.039, 0.039]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0038, 6, 18), frame);
        ring.position.set(x, 0.112, 0.113);
        group.add(ring);
      }
      addMesh(group, new THREE.BoxGeometry(0.024, 0.0035, 0.004), frame, [0, 0.112, 0.114]);
    }

    if (appearance.mask) {
      const mask = addMesh(group, new THREE.SphereGeometry(0.095, 22, 14, 0, Math.PI * 2, Math.PI * 0.38, Math.PI * 0.42), maskMat, [0, 0.075, 0.038], [1, 1.03, 0.83]);
      mask.rotation.x = 0.05;
      addMesh(group, new THREE.TorusGeometry(0.055, 0.0025, 5, 20), mat('#9eb6bb', 0.7), [0, 0.072, 0.115]);
      addMesh(group, new THREE.BoxGeometry(0.0025, 0.09, 0.0025), mat('#9eb6bb', 0.7), [-0.084, 0.1, 0.04]);
      addMesh(group, new THREE.BoxGeometry(0.0025, 0.09, 0.0025), mat('#9eb6bb', 0.7), [0.084, 0.1, 0.04]);
    }

    if (appearance.hat) {
      const hatMat = mat(opts.child ? '#284b70' : '#1c1c21', 0.85);
      addMesh(group, new THREE.CylinderGeometry(0.112, 0.118, 0.055, 20), hatMat, [0, 0.19, 0]);
      addMesh(group, new THREE.BoxGeometry(0.13, 0.008, 0.09), hatMat, [0, 0.17, 0.105]);
    }

    if (opts.child) {
      // a small plaster on the cheek and a softer face
      const plaster = addMesh(group, new THREE.BoxGeometry(0.038, 0.014, 0.004), mat('#d9c6a0', 0.8), [0.065, 0.07, 0.105]);
      plaster.rotation.z = 0.2;
    }

    if (opts.stubble) {
      const stubble = addMesh(group, new THREE.SphereGeometry(0.073, 18, 12), mat('#2b241e', 0.98), [0, 0.045, 0.035], [1.1, 0.72, 0.9]);
      stubble.material.transparent = true;
      stubble.material.opacity = 0.32;
    }
    // Collapse the static face/hair/clothing details into one mesh per
    // material. Eye groups stay nested because irises move and lids blink.
    mergeChildMeshesByMaterial(group);
    return { face, hair: cap, mouth, eyes };
  }

  createTraveler(traveler, options = {}) {
    if (!this.gltf) throw new Error('CharacterFactory not loaded');
    const ownedGeometries = new Set();
    const ownedMaterials = new Set();
    const collect = (group) => {
      group?.traverse?.((object) => {
        if (!object.isMesh && !object.isSkinnedMesh) return;
        if (object.geometry) ownedGeometries.add(object.geometry);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) if (material) ownedMaterials.add(material);
      });
    };
    const root = cloneSkeleton(this.gltf.scene);
    root.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        // Skinned bounds are computed from the bind pose and can be slightly
        // too tight once a clip swings the limbs. Pad the shared geometry
        // bounds once instead of disabling culling forever, which would keep
        // every traveller drawing even when behind the camera.
        const geometry = m.geometry;
        if (geometry && !geometry.userData.cfPadded) {
          if (!geometry.boundingSphere) geometry.computeBoundingSphere();
          if (geometry.boundingSphere) {
            geometry.boundingSphere.radius = Math.max(
              geometry.boundingSphere.radius * 1.5,
              geometry.boundingSphere.radius + 1.1
            );
          }
          geometry.userData.cfPadded = true;
        }
        m.frustumCulled = true;
        m.material = m.material.clone();
        ownedMaterials.add(m.material);
        const isSkin = /joint/i.test(m.material.name);
        m.material.color.set(isSkin ? traveler.appearance.face : traveler.appearance.cloth);
        m.material.roughness = isSkin ? 0.68 : 0.86;
        m.material.metalness = 0;
        m.material.envMapIntensity = 0.65;
      }
    });

    const height = options.child ? 0.63 : traveler.appearance.height ?? 0.98;
    root.scale.setScalar(height);
    root.updateMatrixWorld(true);

    const headBone = root.getObjectByName('mixamorigHead');
    let headGroup = null;
    let headData = null;
    if (headBone) {
      headGroup = new THREE.Group();
      headBone.add(headGroup);
      const worldScale = new THREE.Vector3();
      headBone.getWorldScale(worldScale);
      headGroup.scale.setScalar(1 / Math.max(0.0001, worldScale.x));
      headData = this._head(headGroup, traveler.appearance, {
        child: Boolean(options.child),
        stubble: !options.child && traveler.age > 25 && Math.random() < 0.25
      });
      collect(headGroup);
    }

    // Lanyard / badge, attached to the chest bone so it moves with the rig.
    const spine = root.getObjectByName('mixamorigSpine2');
    if (spine && !options.child) {
      const badgeGroup = new THREE.Group();
      spine.add(badgeGroup);
      const ws = new THREE.Vector3();
      spine.getWorldScale(ws);
      badgeGroup.scale.setScalar(1 / Math.max(0.0001, ws.x));
      const lanyard = addMesh(badgeGroup, new THREE.BoxGeometry(0.015, 0.35, 0.008), mat('#8d1f1f', 0.8), [0, -0.05, 0.12]);
      lanyard.rotation.z = 0.08;
      addMesh(badgeGroup, new THREE.BoxGeometry(0.09, 0.13, 0.008), mat('#d9d5c2', 0.78), [0, -0.22, 0.125]);
      addMesh(badgeGroup, new THREE.BoxGeometry(0.06, 0.045, 0.004), mat('#3a5f7a', 0.8), [0, -0.21, 0.131]);
      collect(badgeGroup);
    }

    // A small bag for some travellers.
    if (!options.child && options.bag) {
      const hand = root.getObjectByName('mixamorigRightHand');
      if (hand) {
        const bag = new THREE.Group();
        hand.add(bag);
        const ws = new THREE.Vector3();
        hand.getWorldScale(ws);
        bag.scale.setScalar(1 / Math.max(0.0001, ws.x));
        addMesh(bag, new THREE.BoxGeometry(0.27, 0.32, 0.11), mat('#2b2824', 0.9), [0.03, -0.2, 0.03]);
        addMesh(bag, new THREE.TorusGeometry(0.07, 0.008, 6, 20, Math.PI), mat('#1a1815', 0.8), [0.03, -0.02, 0.03]);
        collect(bag);
      }
    }

    // Rain umbrella. It lives under the character root (not the hand bone) so
    // it stays upright while the idle clip breathes, and so the merged static
    // geometry pass cannot detach it from the animated character.
    let umbrella = null;
    if (!options.child && options.umbrella) {
      umbrella = new THREE.Group();
      umbrella.position.set(0.27, 1.92, 0.04);
      umbrella.rotation.z = -0.14;
      umbrella.rotation.x = 0.06;
      root.add(umbrella);
      const shaftMat = mat('#211f1b', 0.55, 0.3);
      const canopyMat = mat(options.umbrellaColor || '#232a30', 0.68, 0.06, { side: THREE.DoubleSide });
      addMesh(umbrella, new THREE.CylinderGeometry(0.006, 0.008, 1.04, 6), shaftMat, [0, -0.3, 0]);
      const canopy = addMesh(
        umbrella,
        new THREE.SphereGeometry(0.46, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
        canopyMat,
        [0, 0.16, 0]
      );
      canopy.scale.y = 0.54;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rib = addMesh(umbrella, new THREE.BoxGeometry(0.005, 0.005, 0.44), shaftMat, [
          Math.sin(a) * 0.19,
          0.045,
          Math.cos(a) * 0.19
        ]);
        rib.rotation.y = a;
        rib.rotation.x = 0.52;
      }
      addMesh(umbrella, new THREE.TorusGeometry(0.05, 0.007, 5, 12, Math.PI), shaftMat, [0.05, -0.82, 0]);
      mergeChildMeshesByMaterial(umbrella);
      collect(umbrella);
    }

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of this.gltf.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    if (actions.agree) actions.agree.setLoop(THREE.LoopOnce, 1);
    if (actions.headShake) actions.headShake.setLoop(THREE.LoopOnce, 1);
    if (actions.sad_pose) actions.sad_pose.setLoop(THREE.LoopOnce, 1);
    for (const name of ['agree', 'headShake', 'sad_pose']) {
      if (actions[name]) actions[name].clampWhenFinished = true;
    }
    let current = null;
    const play = (name, fade = 0.28) => {
      const action = actions[name] || actions.idle;
      if (!action || current === action) return;
      if (current) current.fadeOut(fade);
      action.reset().fadeIn(fade).play();
      current = action;
    };
    // Short reactions should settle back into the idle loop instead of
    // freezing on their final frame. `sad_pose` is intentionally held: it is
    // Timmy's persistent mood.
    mixer.addEventListener('finished', (event) => {
      if (event.action !== current) return;
      const clip = event.action.getClip?.();
      if (clip && (clip.name === 'agree' || clip.name === 'headShake')) {
        play('idle', 0.45);
      }
    });

    const eyes = headData?.eyes || [];
    const blink = {
      timer: 1.5 + Math.random() * 4.5,
      left: 0,
      duration: 0.16
    };
    let eyeClock = Math.random() * 20;
    const headTarget = new THREE.Vector3();
    const headWorldPos = new THREE.Vector3();
    const headWorldQuat = new THREE.Quaternion();

    const animateFace = (dt, camera) => {
      eyeClock += dt;
      blink.timer -= dt;
      if (blink.timer <= 0) {
        blink.timer = 2.2 + Math.random() * 4.8;
        blink.left = blink.duration;
      }
      let closure = 0;
      if (blink.left > 0) {
        blink.left = Math.max(0, blink.left - dt);
        const progress = 1 - blink.left / blink.duration;
        closure = Math.min(1, Math.sin(progress * Math.PI) * 1.35);
      }
      const gazeX = Math.sin(eyeClock * 0.55) * 0.0016 + Math.sin(eyeClock * 1.7) * 0.0005;
      const gazeY = Math.sin(eyeClock * 0.31) * 0.0008;
      for (const eye of eyes) {
        if (eye.iris) {
          eye.iris.position.x = gazeX;
          eye.iris.position.y = gazeY;
        }
        if (eye.lid) {
          const s = 0.02 + closure * 0.98;
          eye.lid.scale.y = s;
          eye.lid.position.y = 0.03 - 0.016 * s;
        }
      }

      // Head life: a slow idle glance, blended toward the player when the
      // scene supplies a camera and the character is close enough to notice.
      if (headGroup) {
        let yaw = Math.sin(eyeClock * 0.37) * 0.07 + Math.sin(eyeClock * 0.13) * 0.045;
        let pitch = Math.sin(eyeClock * 0.29) * 0.035;
        if (camera && headBone) {
          headBone.updateWorldMatrix(true, false);
          headWorldPos.setFromMatrixPosition(headBone.matrixWorld);
          const distance = headWorldPos.distanceTo(camera.position);
          const attention = Math.min(1, Math.max(0, (7 - distance) / 3));
          if (attention > 0) {
            headBone.getWorldQuaternion(headWorldQuat).invert();
            headTarget.copy(camera.position).sub(headWorldPos).normalize().applyQuaternion(headWorldQuat);
            const planar = Math.hypot(headTarget.x, headTarget.z);
            if (planar > 0.001) {
              const targetYaw = Math.min(0.6, Math.max(-0.6, Math.atan2(headTarget.x, headTarget.z)));
              const targetPitch = Math.min(0.3, Math.max(-0.3, -Math.atan2(headTarget.y, planar)));
              yaw = yaw * (1 - attention) + targetYaw * attention;
              pitch = pitch * (1 - attention) + targetPitch * attention;
            }
          }
        }
        const ease = Math.min(1, dt * 3.5);
        headGroup.rotation.y += (yaw - headGroup.rotation.y) * ease;
        headGroup.rotation.x += (pitch - headGroup.rotation.x) * ease;
      }

      if (umbrella) {
        umbrella.rotation.z = -0.14 + Math.sin(eyeClock * 0.8) * 0.018;
        umbrella.rotation.x = 0.06 + Math.sin(eyeClock * 0.55 + 1.2) * 0.012;
      }
    };

    const obj = {
      root,
      mixer,
      actions,
      head: headGroup,
      eyes,
      umbrella,
      phase: Math.random() * 10,
      get current() {
        return current;
      },
      play,
      update(dt, camera) {
        animateFace(dt, camera);
        mixer.update(dt);
      },
      dispose() {
        mixer.stopAllAction();
        mixer.uncacheRoot?.(root);
        for (const material of ownedMaterials) material.dispose?.();
        for (const geometry of ownedGeometries) geometry.dispose?.();
        ownedMaterials.clear();
        ownedGeometries.clear();
        root.removeFromParent();
      }
    };
    play('idle', 0);
    return obj;
  }

  createTimmy(appearance) {
    const timmy = this.createTraveler(
      {
        appearance: {
          ...appearance,
          cloth: '#3f6791',
          mask: false,
          glasses: false,
          hat: false,
          hairStyle: 1
        },
        age: 9
      },
      { child: true }
    );
    return timmy;
  }
}
