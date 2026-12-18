import * as THREE from "three";
import { instantiateAsset, type LoadedAssetLibrary } from "../assets/manifest";
import { canPlayerMoveTo, canRotatePrism, posKey } from "../game/engine";
import type { Dir, GameState, GridPos } from "../game/types";

const TILE_SIZE = 1.6;

function dirToYaw(dir: Dir): number {
  // Three.js default front is +Z (South = 2)
  switch (dir) {
    case 0: return Math.PI; // North (-Z)
    case 1: return Math.PI / 2; // East (+X)
    case 2: return 0; // South (+Z)
    case 3: return -Math.PI / 2; // West (-X)
  }
}

function prismDirToYaw(dir: Dir): number {
  // dir % 2 === 0 -> '/' mirror (+45 deg in XZ)
  // dir % 2 === 1 -> '\' mirror (-45 deg in XZ)
  return dir % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;
}

export interface SceneCallbacks {
  onTileClick: (x: number, y: number) => void;
  onPrismClick: (prismId: string) => void;
}

export class GameScene {
  private container: HTMLElement;
  private lib: LoadedAssetLibrary;
  private callbacks: SceneCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private boardGroup = new THREE.Group();
  private beamGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private bloomGroup = new THREE.Group();
  private particles: THREE.Points;

  private tileMeshes = new Map<string, THREE.Mesh>();
  private entityMeshes = new Map<string, THREE.Group>();
  private playerMesh: THREE.Group | null = null;
  private sentinelMesh: THREE.Group | null = null;
  private gateMesh: THREE.Group | null = null;
  private hoverRing: THREE.Mesh;
  private lyraBeacon: THREE.Mesh;
  private decoyWave: THREE.Mesh;
  private decoyWaveTimer = 0;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private interactiveObjects: THREE.Object3D[] = [];

  // Camera orbit state
  private orbitAzimuth = Math.PI / 4;
  private targetAzimuth = Math.PI / 4;
  private orbitDistance = 13.5;
  private targetDistance = 13.5;
  private orbitPitch = 0.86;
  private isDragging = false;
  private lastPointerX = 0;
  private boardCenter = new THREE.Vector3();

  // Interpolation targets
  private playerVisualPos = new THREE.Vector3();
  private sentinelVisualPos = new THREE.Vector3();
  private currentState: GameState | null = null;
  private clock = new THREE.Clock();
  private rafId = 0;

  constructor(container: HTMLElement, lib: LoadedAssetLibrary, callbacks: SceneCallbacks) {
    this.container = container;
    this.lib = lib;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x101827);
    this.scene.fog = new THREE.FogExp2(0x101827, 0.028);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Atmospheric Lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x3b2f2f, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe4b5, 2.1);
    sun.position.set(12, 20, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 55;
    const d = 14;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rim.position.set(-10, 8, -12);
    this.scene.add(rim);

    this.scene.add(this.boardGroup);
    this.scene.add(this.beamGroup);
    this.scene.add(this.overlayGroup);
    this.scene.add(this.bloomGroup);

    // Hover ring
    this.hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 28),
      new THREE.MeshBasicMaterial({
        color: 0x3bf0d8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    // LYRA-AI Tactical Beacon
    this.lyraBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 1.8, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.3
      })
    );
    this.lyraBeacon.visible = false;
    this.scene.add(this.lyraBeacon);

    // Acoustic Decoy Wave
    this.decoyWave = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.55, 36),
      new THREE.MeshBasicMaterial({
        color: 0x3bf0d8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );
    this.decoyWave.rotation.x = -Math.PI / 2;
    this.decoyWave.visible = false;
    this.scene.add(this.decoyWave);

    // Floating pollen / dust motes
    this.particles = this.createParticles();
    this.scene.add(this.particles);

    this.bindEvents();
    this.animate();
  }

  private createParticles(): THREE.Points {
    const count = 180;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = Math.random() * 10 - 1;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffdf91,
      size: 0.08,
      transparent: true,
      opacity: 0.65
    });
    return new THREE.Points(geo, mat);
  }

  private gridToWorld(x: number, y: number, chamberWidth: number, chamberHeight: number): THREE.Vector3 {
    const wx = (x - (chamberWidth - 1) / 2) * TILE_SIZE;
    const wz = (y - (chamberHeight - 1) / 2) * TILE_SIZE;
    return new THREE.Vector3(wx, 0, wz);
  }

  public rotateCamera(deltaRadians: number): void {
    this.targetAzimuth += deltaRadians;
  }

  public triggerDecoyEffect(pos: GridPos): void {
    if (!this.currentState) return;
    const w = this.gridToWorld(pos.x, pos.y, this.currentState.chamber.width, this.currentState.chamber.height);
    this.decoyWave.position.set(w.x, 0.14, w.z);
    this.decoyWave.scale.setScalar(0.5);
    this.decoyWave.visible = true;
    this.decoyWaveTimer = 1.0;
  }

  public buildChamber(state: GameState): void {
    this.currentState = state;
    this.clearGroup(this.boardGroup);
    this.clearGroup(this.beamGroup);
    this.clearGroup(this.overlayGroup);
    this.clearGroup(this.bloomGroup);
    this.tileMeshes.clear();
    this.entityMeshes.clear();
    this.interactiveObjects = [];
    this.playerMesh = null;
    this.sentinelMesh = null;
    this.gateMesh = null;

    const { chamber } = state;
    this.boardCenter.set(0, 0.3, 0);
    this.targetDistance = Math.max(chamber.width, chamber.height) * 1.85 + 2.2;

    // Floating island pedestal base
    const baseW = chamber.width * TILE_SIZE + 0.8;
    const baseH = chamber.height * TILE_SIZE + 0.8;
    const island = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, 0.8, baseH),
      new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.92, metalness: 0.08 })
    );
    island.position.y = -0.52;
    island.receiveShadow = true;
    this.boardGroup.add(island);

    // Subtle glowing under-rim
    const underRim = new THREE.Mesh(
      new THREE.BoxGeometry(baseW + 0.16, 0.08, baseH + 0.16),
      new THREE.MeshStandardMaterial({
        color: 0x8e6b43,
        emissive: 0x3b2d1f,
        roughness: 0.5,
        metalness: 0.5
      })
    );
    underRim.position.y = -0.14;
    this.boardGroup.add(underRim);

    const tileGeo = new THREE.BoxGeometry(TILE_SIZE - 0.1, 0.22, TILE_SIZE - 0.1);

    for (let y = 0; y < chamber.height; y++) {
      for (let x = 0; x < chamber.width; x++) {
        const kind = chamber.tiles[y][x];
        if (kind === "void") continue;

        const world = this.gridToWorld(x, y, chamber.width, chamber.height);
        const checker = (x + y) % 2 === 0;
        const color =
          kind === "gate"
            ? 0x2f4858
            : checker
              ? 0x5c534a
              : 0x514941;

        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.82,
          metalness: 0.08
        });
        const tile = new THREE.Mesh(tileGeo, mat);
        tile.position.set(world.x, -0.11, world.z);
        tile.receiveShadow = true;
        tile.userData = { type: "tile", x, y };
        this.boardGroup.add(tile);
        this.tileMeshes.set(posKey(x, y), tile);
        this.interactiveObjects.push(tile);

        if (kind === "pillar") {
          const pillar = instantiateAsset(this.lib, "ruin_pillar");
          pillar.position.copy(world);
          this.boardGroup.add(pillar);
        } else if (kind === "gate") {
          const gate = instantiateAsset(this.lib, "archive_gate");
          gate.position.copy(world);
          this.boardGroup.add(gate);
          this.gateMesh = gate;
        }
      }
    }

    // Board entities
    for (const ent of state.entities) {
      const world = this.gridToWorld(ent.x, ent.y, chamber.width, chamber.height);
      const assetId =
        ent.kind === "emitter"
          ? "solar_emitter"
          : ent.kind === "prism"
            ? "prism_mirror"
            : ent.kind === "splitter"
              ? "beam_splitter"
              : "seed_monolith";

      const mesh = instantiateAsset(this.lib, assetId);
      mesh.position.copy(world);
      if (ent.kind === "emitter") {
        mesh.rotation.y = dirToYaw(ent.dir);
      } else if (ent.kind === "prism") {
        const pivot = mesh.getObjectByName("mirror_pivot");
        if (pivot) {
          pivot.rotation.y = prismDirToYaw(ent.dir);
        } else {
          mesh.rotation.y = prismDirToYaw(ent.dir);
        }
        // Invisible click hitbox for crisp prism clicking
        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 1.35, 1.1),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = 0.7;
        hit.userData = { type: "prism", prismId: ent.id, x: ent.x, y: ent.y };
        mesh.add(hit);
        this.interactiveObjects.push(hit);
      }

      this.boardGroup.add(mesh);
      this.entityMeshes.set(ent.id, mesh);
    }

    // Player Drone
    const pWorld = this.gridToWorld(state.player.x, state.player.y, chamber.width, chamber.height);
    this.playerVisualPos.copy(pWorld);
    this.playerMesh = instantiateAsset(this.lib, "aura_drone");
    this.playerMesh.position.copy(pWorld);
    this.playerMesh.rotation.y = dirToYaw(state.playerDir);
    this.boardGroup.add(this.playerMesh);

    // Sentinel
    if (state.sentinel) {
      const sWorld = this.gridToWorld(state.sentinel.x, state.sentinel.y, chamber.width, chamber.height);
      this.sentinelVisualPos.copy(sWorld);
      this.sentinelMesh = instantiateAsset(this.lib, "sentinel_archivist");
      this.sentinelMesh.position.copy(sWorld);
      this.sentinelMesh.rotation.y = dirToYaw(state.sentinel.dir);
      this.boardGroup.add(this.sentinelMesh);
    }

    this.syncState(state);
  }

  public syncState(state: GameState): void {
    this.currentState = state;
    const { chamber } = state;

    // 1. Update Monolith glow & Bloomed tiles
    const bloomSet = new Set(state.bloomedTiles);
    this.clearGroup(this.bloomGroup);

    for (const [k, tile] of this.tileMeshes.entries()) {
      const mat = tile.material as THREE.MeshStandardMaterial;
      const { x, y } = tile.userData as { x: number; y: number };
      const kind = chamber.tiles[y][x];
      if (bloomSet.has(k) && kind === "floor") {
        mat.color.setHex(0x3a6b54);
        mat.emissive.setHex(0x0f3d2e);
        mat.emissiveIntensity = 0.35;

        // Spawn tiny stylized bloom sapling on select bloomed perimeter tiles without entities/player
        const occupied =
          state.entities.some((e) => e.x === x && e.y === y) ||
          (state.player.x === x && state.player.y === y) ||
          (state.sentinel && state.sentinel.x === x && state.sentinel.y === y);
        if (!occupied && (x + y) % 2 === 1) {
          const tree = instantiateAsset(this.lib, "bloom_tree");
          const w = this.gridToWorld(x, y, chamber.width, chamber.height);
          tree.position.set(w.x + 0.42, 0, w.z - 0.38);
          tree.scale.setScalar(0.55);
          this.bloomGroup.add(tree);
        }
      } else if (kind === "floor") {
        mat.color.setHex((x + y) % 2 === 0 ? 0x5c534a : 0x514941);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }

    for (const ent of state.entities) {
      if (ent.kind === "monolith") {
        const mesh = this.entityMeshes.get(ent.id);
        const core = mesh?.getObjectByName("monolith_core") as THREE.Mesh | undefined;
        if (core) {
          const mat = core.material as THREE.MeshStandardMaterial;
          mat.color.setHex(ent.powered ? 0x5eead4 : 0x5c6b73);
          mat.emissive.setHex(ent.powered ? 0x10b981 : 0x2dd4bf);
          mat.emissiveIntensity = ent.powered ? 2.1 : 0.15;
        }
      }
    }

    // 2. Gate portal glow
    if (this.gateMesh) {
      const portal = this.gateMesh.getObjectByName("gate_portal") as THREE.Mesh | undefined;
      if (portal) {
        const mat = portal.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = state.gateOpen ? 2.2 : 0.15;
        mat.opacity = state.gateOpen ? 0.78 : 0.14;
      }
    }

    // 3. Rebuild solar beams
    this.clearGroup(this.beamGroup);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.42
    });

    for (const seg of state.beams) {
      const p1 = this.gridToWorld(seg.fromX, seg.fromY, chamber.width, chamber.height);
      const p2 = this.gridToWorld(seg.toX, seg.toY, chamber.width, chamber.height);
      p1.y = 0.92;
      p2.y = 0.92;
      const dist = p1.distanceTo(p2);
      if (dist < 0.05) continue;

      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, dist, 10), coreMat);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, dist, 12), glowMat);

      const dirVec = new THREE.Vector3().subVectors(p2, p1).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirVec);

      core.position.copy(mid);
      core.quaternion.copy(quat);
      glow.position.copy(mid);
      glow.quaternion.copy(quat);

      this.beamGroup.add(core);
      this.beamGroup.add(glow);
    }

    // 4. Rebuild diegetic overlays (Sentinel vision, predicted next, reachable tiles, adjacent prisms)
    this.clearGroup(this.overlayGroup);

    if (state.sentinel) {
      const alertMode = state.sentinel.belief.mode !== "patrol";
      const visionMat = new THREE.MeshBasicMaterial({
        color: alertMode ? 0xff4d6d : 0xf59e0b,
        transparent: true,
        opacity: alertMode ? 0.36 : 0.24,
        side: THREE.DoubleSide
      });
      const visionGeo = new THREE.PlaneGeometry(TILE_SIZE - 0.18, TILE_SIZE - 0.18);

      for (const v of state.sentinel.visionTiles) {
        const w = this.gridToWorld(v.x, v.y, chamber.width, chamber.height);
        const plate = new THREE.Mesh(visionGeo, visionMat);
        plate.rotation.x = -Math.PI / 2;
        plate.position.set(w.x, 0.03, w.z);
        this.overlayGroup.add(plate);
      }

      // Predicted next sentinel tile marker
      const predW = this.gridToWorld(
        state.sentinel.predictedNext.x,
        state.sentinel.predictedNext.y,
        chamber.width,
        chamber.height
      );
      const predRing = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.38, 20),
        new THREE.MeshBasicMaterial({
          color: 0xff6b6b,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide
        })
      );
      predRing.rotation.x = -Math.PI / 2;
      predRing.position.set(predW.x, 0.05, predW.z);
      this.overlayGroup.add(predRing);
    }

    // Reachable player move tiles
    if (state.status === "playing") {
      const dirs = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0]
      ];
      const moveMat = new THREE.MeshBasicMaterial({
        color: 0x3bf0d8,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide
      });
      for (const [dx, dy] of dirs) {
        const nx = state.player.x + dx;
        const ny = state.player.y + dy;
        if (canPlayerMoveTo(state, nx, ny)) {
          const w = this.gridToWorld(nx, ny, chamber.width, chamber.height);
          const dot = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 18), moveMat);
          dot.rotation.x = -Math.PI / 2;
          dot.position.set(w.x, 0.04, w.z);
          this.overlayGroup.add(dot);
        }
      }

      // Highlight adjacent rotatable prisms
      for (const ent of state.entities) {
        if (ent.kind === "prism" && canRotatePrism(state, ent.id)) {
          const w = this.gridToWorld(ent.x, ent.y, chamber.width, chamber.height);
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.56, 0.68, 28),
            new THREE.MeshBasicMaterial({
              color: 0xffc857,
              transparent: true,
              opacity: 0.85,
              side: THREE.DoubleSide
            })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(w.x, 0.06, w.z);
          this.overlayGroup.add(ring);
        }
      }
    }

    // 5. LYRA Hint Beacon
    if (state.lyra.highlightPos) {
      const hw = this.gridToWorld(
        state.lyra.highlightPos.x,
        state.lyra.highlightPos.y,
        chamber.width,
        chamber.height
      );
      this.lyraBeacon.position.set(hw.x, 0.9, hw.z);
      this.lyraBeacon.visible = true;
    } else {
      this.lyraBeacon.visible = false;
    }
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener("contextmenu", (e) => e.preventDefault());

    dom.addEventListener("pointerdown", (e) => {
      if (e.button === 2 || e.shiftKey) {
        this.isDragging = true;
        this.lastPointerX = e.clientX;
      } else if (e.button === 0) {
        this.handleClick(e);
      }
    });

    window.addEventListener("pointermove", (e) => {
      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        this.lastPointerX = e.clientX;
        this.targetAzimuth -= dx * 0.008;
      } else {
        this.handleHover(e);
      }
    });

    window.addEventListener("pointerup", () => {
      this.isDragging = false;
    });

    dom.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.targetDistance = Math.min(22, Math.max(8, this.targetDistance + e.deltaY * 0.008));
      },
      { passive: false }
    );

    window.addEventListener("resize", () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handleHover(e: PointerEvent): void {
    if (!this.currentState) return;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveObjects, false);
    if (hits.length > 0) {
      const data = hits[0].object.userData as { type: string; x: number; y: number; prismId?: string };
      const w = this.gridToWorld(
        data.x,
        data.y,
        this.currentState.chamber.width,
        this.currentState.chamber.height
      );
      this.hoverRing.position.set(w.x, 0.08, w.z);
      this.hoverRing.visible = true;
      const mat = this.hoverRing.material as THREE.MeshBasicMaterial;
      if (data.type === "prism" && data.prismId && canRotatePrism(this.currentState, data.prismId)) {
        mat.color.setHex(0xffc857);
      } else if (data.type === "tile" && canPlayerMoveTo(this.currentState, data.x, data.y)) {
        mat.color.setHex(0x3bf0d8);
      } else {
        mat.color.setHex(0x94a3b8);
      }
    } else {
      this.hoverRing.visible = false;
    }
  }

  private handleClick(e: PointerEvent): void {
    if (!this.currentState) return;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveObjects, false);
    if (hits.length === 0) return;

    const data = hits[0].object.userData as { type: string; x: number; y: number; prismId?: string };
    if (data.type === "prism" && data.prismId) {
      this.callbacks.onPrismClick(data.prismId);
    } else if (data.type === "tile") {
      // If clicking the tile under a prism, treat it as prism click too!
      const ent = this.currentState.entities.find(
        (en) => en.kind === "prism" && en.x === data.x && en.y === data.y
      );
      if (ent) {
        this.callbacks.onPrismClick(ent.id);
      } else {
        this.callbacks.onTileClick(data.x, data.y);
      }
    }
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Smooth camera orbit
    this.orbitAzimuth += (this.targetAzimuth - this.orbitAzimuth) * Math.min(1, dt * 8);
    this.orbitDistance += (this.targetDistance - this.orbitDistance) * Math.min(1, dt * 8);

    const cx = Math.sin(this.orbitAzimuth) * Math.cos(this.orbitPitch) * this.orbitDistance;
    const cy = Math.sin(this.orbitPitch) * this.orbitDistance + 0.5;
    const cz = Math.cos(this.orbitAzimuth) * Math.cos(this.orbitPitch) * this.orbitDistance;
    this.camera.position.set(this.boardCenter.x + cx, this.boardCenter.y + cy, this.boardCenter.z + cz);
    this.camera.lookAt(this.boardCenter);

    if (this.currentState) {
      const { chamber } = this.currentState;

      // Smooth player hover & movement
      if (this.playerMesh) {
        const targetP = this.gridToWorld(
          this.currentState.player.x,
          this.currentState.player.y,
          chamber.width,
          chamber.height
        );
        this.playerVisualPos.lerp(targetP, Math.min(1, dt * 12));
        this.playerMesh.position.set(
          this.playerVisualPos.x,
          Math.sin(t * 3.2) * 0.07,
          this.playerVisualPos.z
        );
        const targetYaw = dirToYaw(this.currentState.playerDir);
        this.playerMesh.rotation.y += (targetYaw - this.playerMesh.rotation.y) * Math.min(1, dt * 10);
      }

      // Smooth sentinel movement & hover
      if (this.sentinelMesh && this.currentState.sentinel) {
        const targetS = this.gridToWorld(
          this.currentState.sentinel.x,
          this.currentState.sentinel.y,
          chamber.width,
          chamber.height
        );
        this.sentinelVisualPos.lerp(targetS, Math.min(1, dt * 9));
        this.sentinelMesh.position.set(
          this.sentinelVisualPos.x,
          Math.sin(t * 2.4 + 1.2) * 0.09,
          this.sentinelVisualPos.z
        );
        const targetYaw = dirToYaw(this.currentState.sentinel.dir);
        this.sentinelMesh.rotation.y += (targetYaw - this.sentinelMesh.rotation.y) * Math.min(1, dt * 9);
      }

      // Smooth prism mirror rotations + crystal idle spin
      for (const ent of this.currentState.entities) {
        const mesh = this.entityMeshes.get(ent.id);
        if (!mesh) continue;
        if (ent.kind === "prism") {
          const pivot = mesh.getObjectByName("mirror_pivot") ?? mesh;
          const targetYaw = prismDirToYaw(ent.dir);
          pivot.rotation.y += (targetYaw - pivot.rotation.y) * Math.min(1, dt * 14);
        } else if (ent.kind === "splitter") {
          const crystal = mesh.getObjectByName("splitter_crystal");
          if (crystal) crystal.rotation.y = t * 0.8;
        } else if (ent.kind === "emitter") {
          const orb = mesh.getObjectByName("sun_orb");
          if (orb) orb.rotation.y = t * 1.1;
        } else if (ent.kind === "monolith") {
          const core = mesh.getObjectByName("monolith_core");
          if (core) {
            core.rotation.y = t * (ent.powered ? 2.2 : 0.4);
            core.position.y = 1.68 + Math.sin(t * 2.5) * (ent.powered ? 0.08 : 0.02);
          }
        }
      }
    }

    // Pulse LYRA beacon
    if (this.lyraBeacon.visible) {
      const s = 1 + Math.sin(t * 5) * 0.08;
      this.lyraBeacon.scale.set(s, 1, s);
    }

    // Animate acoustic decoy expanding ring
    if (this.decoyWaveTimer > 0) {
      this.decoyWaveTimer = Math.max(0, this.decoyWaveTimer - dt * 1.4);
      const progress = 1 - this.decoyWaveTimer;
      this.decoyWave.scale.setScalar(0.6 + progress * 4.5);
      (this.decoyWave.material as THREE.MeshBasicMaterial).opacity = this.decoyWaveTimer * 0.85;
      if (this.decoyWaveTimer <= 0) {
        this.decoyWave.visible = false;
      }
    }

    // Subtle floating dust drift
    this.particles.rotation.y = t * 0.025;

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
