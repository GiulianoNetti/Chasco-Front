import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Collects every Object3D owned directly by a scene instance (fields, arrays,
 * maps). Those objects and their subtrees are driven at runtime, so the static
 * merge must leave them untouched.
 */
function dynamicRoots(sceneInstance, scene) {
  const roots = new Set();
  if (!sceneInstance) return roots;
  const add = (value) => {
    if (!value?.isObject3D) return;
    // The scene itself is the merge target, not a dynamic subtree.
    if (value === scene) return;
    roots.add(value);
  };
  for (const value of Object.values(sceneInstance)) {
    if (value === scene) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        add(item);
        add(item?.root);
      }
    } else if (value instanceof Map || value instanceof Set) {
      for (const item of value.values()) add(item);
    } else {
      add(value);
      add(value?.root);
    }
  }
  return roots;
}

function hasBlockedAncestor(object, blocked) {
  let node = object;
  while (node) {
    if (blocked.has(node)) return true;
    if (node.userData?.interact) return true;
    node = node.parent;
  }
  return false;
}

function textureId(texture) {
  return texture && texture.isTexture ? texture.uuid : '';
}

function round(value) {
  return typeof value === 'number' ? Math.round(value * 10000) / 10000 : value;
}

/**
 * Draw-call batching only needs materials that *look* the same, not the same
 * instance. Scenes create many one-off MeshStandardMaterial objects with equal
 * properties; this signature lets them share a single merged draw.
 * Materials with custom compile hooks or user data keep their unique key.
 */
function materialSignature(material) {
  if (!material) return 'none';
  if (material.onBeforeCompile || (material.userData && Object.keys(material.userData).length)) {
    return `unique:${material.uuid}`;
  }
  return [
    material.type,
    material.color?.getHex?.() ?? '',
    round(material.roughness),
    round(material.metalness),
    material.emissive?.getHex?.() ?? '',
    round(material.emissiveIntensity),
    material.side,
    material.shadowSide,
    material.transparent ? 1 : 0,
    round(material.opacity),
    round(material.alphaTest),
    material.alphaHash ? 1 : 0,
    material.blending,
    material.depthWrite ? 1 : 0,
    material.depthTest ? 1 : 0,
    material.toneMapped ? 1 : 0,
    material.vertexColors ? 1 : 0,
    material.flatShading ? 1 : 0,
    material.wireframe ? 1 : 0,
    round(material.envMapIntensity),
    textureId(material.map),
    textureId(material.normalMap),
    textureId(material.roughnessMap),
    textureId(material.metalnessMap),
    textureId(material.aoMap),
    textureId(material.emissiveMap),
    textureId(material.alphaMap),
    textureId(material.bumpMap),
    textureId(material.displacementMap),
    textureId(material.lightMap),
    textureId(material.envMap),
    material.defines ? JSON.stringify(material.defines) : ''
  ].join('|');
}

/**
 * Merges static, opaque meshes by material to cut draw calls.
 *
 * It deliberately skips skinned meshes, instanced meshes, transparent
 * materials, points/lines and anything referenced by the scene instance or by
 * an interactable. Geometry matrices are baked in world space.
 *
 * Returns a small report so the change can be measured instead of assumed.
 */
export function mergeStaticMeshes(scene, sceneInstance, { minGroup = 2 } = {}) {
  if (!scene) return { merged: 0, removed: 0, groups: 0, skipped: 0 };
  const blocked = dynamicRoots(sceneInstance, scene);
  const candidates = [];

  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!object.isMesh) return;
    if (object.isSkinnedMesh || object.isInstancedMesh) return;
    if (!object.geometry || !object.material) return;
    if (Array.isArray(object.material)) return;
    if (object.material.transparent || object.material.opacity < 1) return;
    if (object.userData?.noMerge) return;
    if (hasBlockedAncestor(object, blocked)) return;
    const geometry = object.geometry;
    if (!geometry.attributes?.position) return;
    if (geometry.morphAttributes && Object.keys(geometry.morphAttributes).length) return;
    candidates.push(object);
  });

  const groups = new Map();
  for (const mesh of candidates) {
    const geometry = mesh.geometry;
    const indexed = Boolean(geometry.index);
    const attributes = Object.keys(geometry.attributes)
      .sort()
      .map((name) => {
        const attribute = geometry.attributes[name];
        return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}`;
      })
      .join(',');
    // mergeGeometries() only combines geometries with an identical attribute
    // layout. Grouping on that signature avoids its console errors entirely.
    const signature = materialSignature(mesh.material);
    const key = `${signature}|${indexed ? 1 : 0}|${attributes}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  }

  let merged = 0;
  let removed = 0;
  let mergedGroups = 0;
  let skipped = 0;

  for (const group of groups.values()) {
    if (group.length < minGroup) continue;
    let combined = null;
    try {
      const geometries = group.map((mesh) => {
        const geometry = mesh.geometry.clone();
        geometry.applyMatrix4(mesh.matrixWorld);
        return geometry;
      });
      combined = mergeGeometries(geometries, false);
      for (const geometry of geometries) geometry.dispose();
    } catch (error) {
      combined = null;
      skipped += 1;
    }
    if (!combined) continue;

    const material = group[0].material;
    const mergedMesh = new THREE.Mesh(combined, material);
    mergedMesh.name = `merged:${material.name || material.uuid.slice(0, 8)}`;
    mergedMesh.castShadow = group.some((mesh) => mesh.castShadow);
    mergedMesh.receiveShadow = group.some((mesh) => mesh.receiveShadow);
    mergedMesh.matrixAutoUpdate = false;
    mergedMesh.updateMatrix();
    scene.add(mergedMesh);

    for (const mesh of group) {
      mesh.parent?.remove(mesh);
      removed += 1;
    }
    merged += 1;
    mergedGroups += 1;
  }

  // Remove groups/containers that lost all their children, but never remove
  // objects that are still referenced by the scene instance or interactables.
  const emptyGroups = [];
  scene.traverse((object) => {
    if (object === scene) return;
    if (!object.isGroup || object.children.length) return;
    if (blocked.has(object)) return;
    if (object.userData?.interact) return;
    emptyGroups.push(object);
  });
  for (const group of emptyGroups) group.parent?.remove(group);

  return { merged, removed, groups: mergedGroups, skipped, candidates: candidates.length };
}
