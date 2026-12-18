import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type AssetId =
  | "aura_drone"
  | "sentinel_archivist"
  | "solar_emitter"
  | "prism_mirror"
  | "beam_splitter"
  | "seed_monolith"
  | "archive_gate"
  | "ruin_pillar"
  | "bloom_tree";

export interface AssetSpec {
  id: AssetId;
  file: string;
  targetHeight: number;
  yOffset?: number;
  label: string;
}

/**
 * Hero 3D Asset Manifest for Tripothon S1.5 (Tripo Studio GLB Pipeline).
 * Any .glb placed in public/models/ and registered in public/models/manifest.json
 * is automatically loaded, normalized to targetHeight, grounded on y=0, and shadow-enabled.
 * Otherwise, stylized procedural Three.js meshes render seamlessly with zero 404s.
 */
export const ASSET_MANIFEST: Record<AssetId, AssetSpec> = {
  aura_drone: {
    id: "aura_drone",
    file: "./models/aura_drone.glb",
    targetHeight: 1.05,
    yOffset: 0.25,
    label: "AURA-0 Restoration Drone"
  },
  sentinel_archivist: {
    id: "sentinel_archivist",
    file: "./models/sentinel_archivist.glb",
    targetHeight: 1.35,
    yOffset: 0.2,
    label: "Archivist Sentinel Automaton"
  },
  solar_emitter: {
    id: "solar_emitter",
    file: "./models/solar_emitter.glb",
    targetHeight: 1.25,
    yOffset: 0,
    label: "Helios Solar Emitter"
  },
  prism_mirror: {
    id: "prism_mirror",
    file: "./models/prism_mirror.glb",
    targetHeight: 1.15,
    yOffset: 0,
    label: "Bronze & Quartz Prism Mirror"
  },
  beam_splitter: {
    id: "beam_splitter",
    file: "./models/beam_splitter.glb",
    targetHeight: 1.25,
    yOffset: 0,
    label: "Twin-Faceted Quartz Splitter"
  },
  seed_monolith: {
    id: "seed_monolith",
    file: "./models/seed_monolith.glb",
    targetHeight: 1.65,
    yOffset: 0,
    label: "Dormant Seed Monolith"
  },
  archive_gate: {
    id: "archive_gate",
    file: "./models/archive_gate.glb",
    targetHeight: 1.9,
    yOffset: 0,
    label: "Solstice Archive Portal"
  },
  ruin_pillar: {
    id: "ruin_pillar",
    file: "./models/ruin_pillar.glb",
    targetHeight: 1.75,
    yOffset: 0,
    label: "Weathered Ruin Column"
  },
  bloom_tree: {
    id: "bloom_tree",
    file: "./models/bloom_tree.glb",
    targetHeight: 1.3,
    yOffset: 0,
    label: "Luminous Archive Sapling"
  }
};

export interface LoadedAssetLibrary {
  templates: Partial<Record<AssetId, THREE.Group>>;
  loadedTripoIds: AssetId[];
}

function normalizeModel(root: THREE.Object3D, spec: AssetSpec): THREE.Group {
  const wrapper = new THREE.Group();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.y, 0.001);
  const scale = spec.targetHeight / maxDim;
  root.scale.setScalar(scale);
  root.position.set(
    -center.x * scale,
    -box.min.y * scale + (spec.yOffset ?? 0),
    -center.z * scale
  );
  wrapper.add(root);
  return wrapper;
}

export async function loadAssetLibrary(): Promise<LoadedAssetLibrary> {
  const templates: Partial<Record<AssetId, THREE.Group>> = {};
  const loadedTripoIds: AssetId[] = [];

  let availableIds: string[] = [];
  try {
    const res = await fetch("./models/manifest.json", { cache: "no-cache" });
    if (res.ok) {
      const data = (await res.json()) as { available?: string[] };
      if (Array.isArray(data.available)) {
        availableIds = data.available;
      }
    }
  } catch {
    // Fallback cleanly to procedural meshes
  }

  if (availableIds.length > 0) {
    const loader = new GLTFLoader();
    await Promise.all(
      availableIds.map(async (rawId) => {
        const id = rawId as AssetId;
        const spec = ASSET_MANIFEST[id];
        if (!spec) return;
        try {
          const gltf = await loader.loadAsync(spec.file);
          templates[id] = normalizeModel(gltf.scene, spec);
          loadedTripoIds.push(id);
        } catch {
          // Silently fall back to procedural mesh for this asset
        }
      })
    );
  }

  return { templates, loadedTripoIds };
}

export function instantiateAsset(
  lib: LoadedAssetLibrary,
  id: AssetId
): THREE.Group {
  const tpl = lib.templates[id];
  if (tpl) {
    return tpl.clone(true);
  }
  return createProceduralMesh(id);
}

/**
 * Stylized art-directed procedural fallback meshes so the game looks crisp
 * before Tripo Studio GLBs are dropped in.
 */
export function createProceduralMesh(id: AssetId): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6f655c,
    roughness: 0.85,
    metalness: 0.08
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x8e6b43,
    roughness: 0.35,
    metalness: 0.75
  });
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xe8dfd0,
    roughness: 0.28,
    metalness: 0.12
  });
  const tealGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3bf0d8,
    emissive: 0x1acbb8,
    emissiveIntensity: 1.5,
    roughness: 0.2
  });
  const amberGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffc857,
    emissive: 0xff9f1c,
    emissiveIntensity: 1.6,
    roughness: 0.15
  });
  const crimsonGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff5a5f,
    emissive: 0xe63946,
    emissiveIntensity: 1.7,
    roughness: 0.2
  });

  switch (id) {
    case "aura_drone": {
      const hull = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), ceramicMat);
      hull.position.y = 0.65;
      hull.scale.set(1.05, 0.82, 1.05);
      hull.castShadow = true;
      group.add(hull);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 28), darkBronzeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.58;
      ring.castShadow = true;
      group.add(ring);

      const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), tealGlowMat);
      core.position.set(0, 0.66, 0.22);
      core.name = "eye";
      group.add(core);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.31, 24),
        new THREE.MeshBasicMaterial({
          color: 0x3bf0d8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.65
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.08;
      group.add(halo);
      break;
    }

    case "sentinel_archivist": {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x262936,
        roughness: 0.35,
        metalness: 0.72
      });
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.05, 6), bodyMat);
      spire.rotation.x = Math.PI;
      spire.position.y = 0.85;
      spire.castShadow = true;
      group.add(spire);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.22, 6), darkBronzeMat);
      crown.position.y = 1.28;
      crown.castShadow = true;
      group.add(crown);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 16), crimsonGlowMat);
      eye.position.set(0, 0.96, 0.32);
      eye.name = "sentinel_eye";
      group.add(eye);

      const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 8, 24), darkBronzeMat);
      orbitRing.rotation.x = Math.PI / 2.3;
      orbitRing.position.y = 0.95;
      group.add(orbitRing);
      break;
    }

    case "solar_emitter": {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.54, 0.34, 8), stoneMat);
      base.position.y = 0.17;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.42, 8), darkBronzeMat);
      cradle.position.y = 0.52;
      cradle.castShadow = true;
      group.add(cradle);

      const sun = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), amberGlowMat);
      sun.position.y = 0.95;
      sun.name = "sun_orb";
      group.add(sun);

      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.3, 8), darkBronzeMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0.95, 0.3);
      group.add(nozzle);
      break;
    }

    case "prism_mirror": {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.3, 8), stoneMat);
      plinth.position.y = 0.15;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.36, 8), darkBronzeMat);
      mount.position.y = 0.46;
      mount.castShadow = true;
      group.add(mount);

      // Double-sided reflective crystal mirror plate aligned at 45 deg inside a rotatable pivot
      const pivot = new THREE.Group();
      pivot.name = "mirror_pivot";
      pivot.position.y = 0.88;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.08), darkBronzeMat);
      frame.castShadow = true;
      pivot.add(frame);

      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xa8f9ff,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.75,
        roughness: 0.06,
        metalness: 0.92
      });
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.46, 0.1), glassMat);
      pivot.add(glass);

      group.add(pivot);
      break;
    }

    case "beam_splitter": {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.32, 6), stoneMat);
      plinth.position.y = 0.16;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xd8b4fe,
        emissive: 0xa855f7,
        emissiveIntensity: 0.95,
        roughness: 0.1,
        metalness: 0.35
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crystalMat);
      crystal.scale.set(1, 1.45, 1);
      crystal.position.y = 0.88;
      crystal.castShadow = true;
      crystal.name = "splitter_crystal";
      group.add(crystal);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 8, 24), darkBronzeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.88;
      group.add(ring);
      break;
    }

    case "seed_monolith": {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.32, 6), stoneMat);
      base.position.y = 0.16;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.25, 6), stoneMat);
      obelisk.position.y = 0.92;
      obelisk.castShadow = true;
      obelisk.receiveShadow = true;
      group.add(obelisk);

      const runeMat = new THREE.MeshStandardMaterial({
        color: 0x5c6b73,
        emissive: 0x2dd4bf,
        emissiveIntensity: 0.15,
        roughness: 0.3
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), runeMat);
      core.position.y = 1.68;
      core.name = "monolith_core";
      group.add(core);
      break;
    }

    case "archive_gate": {
      const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.65, 0.32), stoneMat);
      leftPillar.position.set(-0.46, 0.82, 0);
      leftPillar.castShadow = true;
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.65, 0.32), stoneMat);
      rightPillar.position.set(0.46, 0.82, 0);
      rightPillar.castShadow = true;
      group.add(rightPillar);

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.28, 0.4), darkBronzeMat);
      lintel.position.set(0, 1.72, 0);
      lintel.castShadow = true;
      group.add(lintel);

      const portalMat = new THREE.MeshStandardMaterial({
        color: 0x3bf0d8,
        emissive: 0x10b981,
        emissiveIntensity: 0.2,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide
      });
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.48), portalMat);
      portal.position.set(0, 0.82, 0);
      portal.name = "gate_portal";
      group.add(portal);
      break;
    }

    case "ruin_pillar": {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.92), stoneMat);
      plinth.position.y = 0.12;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 1.38, 8), stoneMat);
      shaft.position.y = 0.92;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);

      const mossCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.36, 0.14, 8),
        new THREE.MeshStandardMaterial({ color: 0x4b7f52, roughness: 0.9 })
      );
      mossCap.position.y = 1.62;
      mossCap.castShadow = true;
      group.add(mossCap);
      break;
    }

    case "bloom_tree": {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.11, 0.65, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.9 })
      );
      trunk.position.y = 0.32;
      trunk.castShadow = true;
      group.add(trunk);

      const canopyMat = new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: 0x10b981,
        emissiveIntensity: 0.6,
        roughness: 0.5
      });
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), canopyMat);
      canopy.position.y = 0.78;
      canopy.castShadow = true;
      group.add(canopy);
      break;
    }
  }

  return group;
}
