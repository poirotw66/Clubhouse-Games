import * as THREE from 'three';
import {
  BIOME_CONFIGS,
  ENTRANCES,
  EXIT,
  GRID_H,
  GRID_W,
  INITIAL_ROCKS,
} from '../game/constants.ts';
import type { BiomeId, Cell, FlowField, GameState, SoundEvent } from '../game/types.ts';
import {
  createBeaconSpire,
  createEnemyMesh,
  createEntranceArch,
  createFootmanMesh,
  createRiverRibbonMesh,
  createRockMesh,
  createTileMesh,
  createTorqueLinkMesh,
  createTowerMesh,
} from './meshFactory.ts';
import { getParticleDotTexture, getScorchTexture, getStoneTexture } from './proceduralTextures.ts';
import { BattlefieldScenery } from './battlefield.ts';
import { BattlefieldTactics } from './battlefieldTactics.ts';
import {
  BloomBlurShader,
  BloomExtractShader,
  CompositeShader,
  DepthSSAOShader,
  RiverShader,
} from './shaders.ts';

export class DioramaRenderer {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;

  // Post-processing & SSAO
  private renderTargetScene: THREE.WebGLRenderTarget | null = null;
  private renderTargetBloom: THREE.WebGLRenderTarget | null = null;
  private renderTargetBloomTemp: THREE.WebGLRenderTarget | null = null;
  private renderTargetSSAO: THREE.WebGLRenderTarget | null = null;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private ssaoScene: THREE.Scene;
  private ssaoCamera: THREE.OrthographicCamera;
  private ssaoMesh: THREE.Mesh;
  private bloomScene = new THREE.Scene();
  private bloomMaterial = new THREE.ShaderMaterial(BloomExtractShader);
  private blurScene = new THREE.Scene();
  private blurMaterial = new THREE.ShaderMaterial(BloomBlurShader);
  private scenery = new BattlefieldScenery();
  private tactics = new BattlefieldTactics();
  private biome: BiomeId | null = null;
  private elapsed = 0;
  private compositeMesh: THREE.Mesh;
  private usePostProcessing: boolean = true;

  // Lighting
  private dirLight: THREE.DirectionalLight;
  private ambientLight: THREE.AmbientLight;
  private beaconLight: THREE.PointLight;
  private dynamicFlashLight: THREE.PointLight;

  // Meshes & Groups
  private tileMeshes: THREE.Mesh[][] = [];
  private tileBaseGroup: THREE.Group;
  private towerGroup: THREE.Group;
  private footmanGroup: THREE.Group;
  private enemyGroup: THREE.Group;
  private projectileGroup: THREE.Group;
  private torqueGroup: THREE.Group;
  private debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 384);
  private readonly debrisPose = new THREE.Object3D();
  private readonly debrisColor = new THREE.Color();
  private readonly boltGeometry = new THREE.CylinderGeometry(0.022, 0.032, 0.51, 6);
  private readonly boltMaterial = new THREE.MeshBasicMaterial({ color: 0xffd493 });
  private readonly shellGeometry = new THREE.SphereGeometry(0.14, 8, 6);
  private readonly shellMaterial = new THREE.MeshBasicMaterial({ color: 0xffa455 });
  private readonly streakMaterial = new THREE.MeshBasicMaterial({ color: 0xaf503b, transparent: true, opacity: 0.33, depthWrite: false });
  private readonly decalGeometry = new THREE.PlaneGeometry(1, 1);
  private readonly projectileMeshes = new Map<string, THREE.Object3D>();
  private readonly scorchMeshes = new Map<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>();
  private scorchGroup: THREE.Group;
  private riverMesh: THREE.Mesh | null = null;
  private hoverMesh: THREE.Mesh;

  private towerMeshMap = new Map<string, THREE.Group>();
  private footmanMeshMap = new Map<string, THREE.Group>();
  private enemyMeshMap = new Map<string, THREE.Group>();
  private torqueLinkMap = new Map<string, THREE.Group>();

  // Particle System
  private weatherParticles: THREE.Points;
  private weatherPositions: Float32Array;
  private weatherVelocities: Float32Array;

  // Camera & Touch Controls
  private cameraTarget = new THREE.Vector3(GRID_W / 2 - 0.5, GRID_H / 2 - 0.5, 0);
  private cameraZoom = 1.0;
  private panOffset = new THREE.Vector3();
  private readonly events = new AbortController();
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private dragDistance = 0;

  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  constructor(
    container: HTMLElement,
    pointerAction: (cell: Cell | null) => void,
    hoverAction: (cell: Cell | null) => void,
  ) {
    this.container = container;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;

    // 1. Scene & Camera Setup
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BIOME_CONFIGS.ashen_pass.skyColor);
    this.scene.fog = new THREE.Fog(
      BIOME_CONFIGS.ashen_pass.fogColor,
      BIOME_CONFIGS.ashen_pass.fogNear,
      BIOME_CONFIGS.ashen_pass.fogFar,
    );

    // Isometric Orthographic Camera
    const frustumSize = this.fitHeight(aspect);
    this.camera = new THREE.OrthographicCamera(
      (-frustumSize * aspect) / 2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      -frustumSize / 2,
      0.1,
      150,
    );
    this.camera.up.set(0, 0, 1);
    this.camera.zoom = this.cameraZoom;
    this.updateCameraPosition();

    // 2. WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = "none";
    this.container.appendChild(this.renderer.domElement);

    // 3. Post-Processing Setup with Depth SSAO & Composite
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.ssaoScene = new THREE.Scene();
    this.ssaoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const quadGeom = new THREE.PlaneGeometry(2, 2);
    this.bloomScene.add(new THREE.Mesh(quadGeom, this.bloomMaterial));
    this.blurScene.add(new THREE.Mesh(quadGeom, this.blurMaterial));

    const ssaoMat = new THREE.ShaderMaterial(DepthSSAOShader);
    this.ssaoMesh = new THREE.Mesh(quadGeom, ssaoMat);
    this.ssaoScene.add(this.ssaoMesh);

    const compositeMat = new THREE.ShaderMaterial(CompositeShader);
    this.compositeMesh = new THREE.Mesh(quadGeom, compositeMat);
    this.postScene.add(this.compositeMesh);

    this.initRenderTargets(width, height);

    // 4. Lights
    this.ambientLight = new THREE.AmbientLight(BIOME_CONFIGS.ashen_pass.ambientColor, 1.45);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(BIOME_CONFIGS.ashen_pass.sunColor, 2.6);
    this.dirLight.position.set(-10, -12, 18);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 2048;
    this.dirLight.shadow.mapSize.height = 2048;
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 45;
    this.dirLight.shadow.camera.left = -12;
    this.dirLight.shadow.camera.right = 12;
    this.dirLight.shadow.camera.top = 10;
    this.dirLight.shadow.camera.bottom = -10;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);
    const rimLight = new THREE.DirectionalLight(0x7598e0, 1.25);
    rimLight.position.set(18, 9, 3);
    this.scene.add(rimLight);
    const overhead = new THREE.HemisphereLight(0xb1c1e5, 0x6e3947, 0.9);
    overhead.position.set(0, 0, 1);
    this.scene.add(overhead);

    this.beaconLight = new THREE.PointLight(BIOME_CONFIGS.ashen_pass.beaconColor, 5.0, 14);
    this.beaconLight.position.set(EXIT.x, EXIT.y, 1.2);
    this.scene.add(this.beaconLight);

    this.dynamicFlashLight = new THREE.PointLight(0xffaa44, 0, 10);
    this.dynamicFlashLight.position.set(0, 0, 2);
    this.scene.add(this.dynamicFlashLight);

    // 5. Build Groups
    this.tileBaseGroup = new THREE.Group();
    this.towerGroup = new THREE.Group();
    this.footmanGroup = new THREE.Group();
    this.enemyGroup = new THREE.Group();
    this.projectileGroup = new THREE.Group();
    this.torqueGroup = new THREE.Group();
    this.debris.count = 0;
    this.debris.frustumCulled = false;
    this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scorchGroup = new THREE.Group();

    this.scene.add(this.scenery, this.tactics, this.tileBaseGroup);
    this.scene.add(this.towerGroup);
    this.scene.add(this.footmanGroup);
    this.scene.add(this.enemyGroup);
    this.scene.add(this.projectileGroup);
    this.scene.add(this.torqueGroup);
    this.scene.add(this.debris);
    this.scene.add(this.scorchGroup);

    // Hover Mesh for placement preview
    const hoverGeom = new THREE.PlaneGeometry(0.9, 0.9);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.hoverMesh = new THREE.Mesh(hoverGeom, hoverMat);
    this.hoverMesh.visible = false;
    this.scene.add(this.hoverMesh);

    // 6. Init Grid Tiles, Edge River, and Static Monuments
    this.initGridTiles();
    this.initStaticStructures();

    // Edge procedural river ribbon
    this.riverMesh = createRiverRibbonMesh(GRID_W);
    this.scene.add(this.riverMesh);

    // 7. Weather Particle Field
    const particleCount = 350;
    const particleGeom = new THREE.BufferGeometry();
    this.weatherPositions = new Float32Array(particleCount * 3);
    this.weatherVelocities = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 26 + GRID_W / 2;
      this.weatherPositions[i * 3 + 1] = (Math.random() - 0.5) * 22 + GRID_H / 2;
      this.weatherPositions[i * 3 + 2] = Math.random() * 12;

      this.weatherVelocities[i * 3] = (Math.random() - 0.5) * 0.4;
      this.weatherVelocities[i * 3 + 1] = (Math.random() - 0.5) * 0.4;
      this.weatherVelocities[i * 3 + 2] = -(0.8 + Math.random() * 1.5);
    }

    particleGeom.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: BIOME_CONFIGS.ashen_pass.weatherParticleColor,
      size: 0.16,
      map: getParticleDotTexture(),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.weatherParticles = new THREE.Points(particleGeom, particleMat);
    this.scene.add(this.weatherParticles);

    // 8. Event Listeners (Mouse, Wheel, Touch, Double-Click/Tap)
    this.bindEvents(pointerAction, hoverAction);
  }

  private initRenderTargets(width: number, height: number): void {
    if (this.renderTargetScene) this.renderTargetScene.dispose();
    if (this.renderTargetBloom) this.renderTargetBloom.dispose();
    if (this.renderTargetBloomTemp) this.renderTargetBloomTemp.dispose();
    if (this.renderTargetSSAO) this.renderTargetSSAO.dispose();

    const dpr = Math.min(window.devicePixelRatio, 1.6) * 0.75;
    const fullW = Math.max(1, Math.floor(width * dpr));
    const fullH = Math.max(1, Math.floor(height * dpr));

    // Scene Render Target with attached DepthTexture for SSAO
    this.renderTargetScene = new THREE.WebGLRenderTarget(fullW, fullH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
    });
    this.renderTargetScene.depthTexture = new THREE.DepthTexture(fullW, fullH);
    this.renderTargetScene.depthTexture.type = THREE.UnsignedShortType;

    // SSAO Occlusion Target
    this.renderTargetSSAO = new THREE.WebGLRenderTarget(Math.max(1, fullW >> 1), Math.max(1, fullH >> 1), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    // Bloom Target
    this.renderTargetBloom = new THREE.WebGLRenderTarget(Math.max(1, fullW >> 1), Math.max(1, fullH >> 1), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    this.renderTargetBloomTemp = this.renderTargetBloom.clone();

    DepthSSAOShader.uniforms.tDepth.value = this.renderTargetScene.depthTexture;
    DepthSSAOShader.uniforms.resolution.value.set(fullW, fullH);

    this.bloomMaterial.uniforms.tDiffuse.value = this.renderTargetScene.texture;
    CompositeShader.uniforms.tScene.value = this.renderTargetScene.texture;
    CompositeShader.uniforms.tDepth.value = this.renderTargetScene.depthTexture;
    CompositeShader.uniforms.resolution.value.set(fullW, fullH);
    CompositeShader.uniforms.tBloom.value = this.renderTargetBloom.texture;
    CompositeShader.uniforms.tSSAO.value = this.renderTargetSSAO.texture;
  }

  private initGridTiles(): void {
    for (let y = 0; y < GRID_H; y++) {
      this.tileMeshes[y] = [];
      for (let x = 0; x < GRID_W; x++) {
        const tile = createTileMesh(false);
        tile.position.set(x, y, 0);
        this.tileBaseGroup.add(tile);
        this.tileMeshes[y][x] = tile;
      }
    }

  }

  private initStaticStructures(): void {
    // Entrances
    for (const ent of ENTRANCES) {
      const arch = createEntranceArch(false);
      arch.position.set(ent.x - 0.4, ent.y, 0.15);
      this.tileBaseGroup.add(arch);
    }

    // Exit Beacon Spire
    const beacon = createBeaconSpire(false);
    beacon.position.set(EXIT.x, EXIT.y, 0.15);
    this.tileBaseGroup.add(beacon);

    // Initial Rocks
    for (const rock of INITIAL_ROCKS) {
      const rockMesh = createRockMesh(false);
      rockMesh.position.set(rock.x, rock.y, 0.15);
      this.tileBaseGroup.add(rockMesh);
    }
  }

  private updateCameraPosition(): void {
    const target = this.cameraTarget.clone().add(this.panOffset);
    // Isometric diagonal angle
    this.camera.position.set(target.x - 14, target.y - 18, 18);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    CompositeShader.uniforms.focusDepth.value = (this.camera.position.distanceTo(target) - this.camera.near) / (this.camera.far - this.camera.near);
  }

  public resetCamera(): void {
    this.panOffset.set(0, 0, 0);
    this.cameraZoom = 1.0;
    this.camera.zoom = this.cameraZoom;
    this.updateCameraPosition();
  }

  private fitHeight(aspect: number): number {
    return Math.max(12.35, 16.1 / aspect);
  }

  public zoomBy(factor: number, clientX?: number, clientY?: number): void {
    const before = clientX === undefined || clientY === undefined ? null : this.groundPoint(clientX, clientY);
    this.cameraZoom = THREE.MathUtils.clamp(this.cameraZoom * factor, 0.72, 2.8);
    this.camera.zoom = this.cameraZoom;
    this.updateCameraPosition();
    if (before && clientX !== undefined && clientY !== undefined) {
      const after = this.groundPoint(clientX, clientY);
      if (after) {
        this.panOffset.add(before.sub(after));
        this.clampPan();
        this.updateCameraPosition();
      }
    }
  }

  public panBy(dx: number, dy: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const before = this.groundPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const after = this.groundPoint(rect.left + rect.width / 2 + dx, rect.top + rect.height / 2 + dy);
    if (!before || !after) return;
    this.panOffset.add(before.sub(after));
    this.clampPan();
    this.updateCameraPosition();
  }

  private clampPan(): void {
    this.panOffset.x = THREE.MathUtils.clamp(this.panOffset.x, -8, 8);
    this.panOffset.y = THREE.MathUtils.clamp(this.panOffset.y, -7, 7);
  }

  private bindEvents(
    pointerAction: (cell: Cell | null) => void,
    hoverAction: (cell: Cell | null) => void,
  ): void {
    const el = this.renderer.domElement;
    const { signal } = this.events;
    const move = (event: PointerEvent) => {
      const previous = this.pointers.get(event.pointerId);
      if (!previous) {
        hoverAction(this.getCellUnderPointer(event.clientX, event.clientY));
        return;
      }
      const current = { x: event.clientX, y: event.clientY };
      const dx = current.x - previous.x;
      const dy = current.y - previous.y;
      this.dragDistance += Math.hypot(dx, dy);
      this.pointers.set(event.pointerId, current);
      const other = Array.from(this.pointers.entries()).find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const before = Math.hypot(previous.x - other.x, previous.y - other.y);
        const after = Math.hypot(current.x - other.x, current.y - other.y);
        if (before > 10 && after > 10) {
          this.zoomBy(after / before, (current.x + other.x) / 2, (current.y + other.y) / 2);
          this.panBy(dx * 0.5, dy * 0.5);
        }
      } else if (this.dragDistance > 7) {
        this.panBy(dx, dy);
      }
      if (this.dragDistance > 7) hoverAction(null);
    };

    el.addEventListener('pointerdown', (event) => {
      if (!this.pointers.size) this.dragDistance = 0;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size > 1) this.dragDistance = 8;
      el.setPointerCapture(event.pointerId);
    }, { signal });
    el.addEventListener('pointermove', move, { signal });
    el.addEventListener('pointerup', (event) => {
      if (this.pointers.size === 1 && this.dragDistance <= 7 && event.button === 0) {
        pointerAction(this.getCellUnderPointer(event.clientX, event.clientY, true));
      }
      this.pointers.delete(event.pointerId);
    }, { signal });
    el.addEventListener('pointercancel', (event) => this.pointers.delete(event.pointerId), { signal });
    el.addEventListener('pointerleave', () => hoverAction(null), { signal });
    el.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    el.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.zoomBy(Math.exp(-THREE.MathUtils.clamp(event.deltaY, -120, 120) * 0.0025), event.clientX, event.clientY);
      hoverAction(this.getCellUnderPointer(event.clientX, event.clientY));
    }, { signal, passive: false });
    el.addEventListener('dblclick', (event) => {
      if (this.getCellUnderPointer(event.clientX, event.clientY)) return;
      if (this.cameraZoom > 1.2) this.resetCamera();
      else this.zoomBy(1.48, event.clientX, event.clientY);
    }, { signal });

    window.addEventListener('resize', () => {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      const aspect = width / height;
      const frustum = this.fitHeight(aspect);
      this.camera.left = -frustum * aspect / 2;
      this.camera.right = frustum * aspect / 2;
      this.camera.top = frustum / 2;
      this.camera.bottom = -frustum / 2;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
      this.initRenderTargets(width, height);
    }, { signal });
  }

  private groundPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);
    return this.raycaster.ray.intersectPlane(this.plane, new THREE.Vector3());
  }

  /**
   * Raycasts mouse coordinates to find grid cell on keep surface.
   */
  private getCellUnderPointer(clientX: number, clientY: number, pickTower = false): Cell | null {
    const target = this.groundPoint(clientX, clientY);
    if (pickTower) {
      const hit = this.raycaster.intersectObjects(this.towerGroup.children, true)[0];
      for (let object: THREE.Object3D | null = hit?.object ?? null; object; object = object.parent) {
        if (object.parent === this.towerGroup) return { x: Math.round(object.position.x), y: Math.round(object.position.y) };
      }
    }

    if (target) {
      const gx = Math.round(target.x);
      const gy = Math.round(target.y);
      if (gx >= 0 && gx < GRID_W && gy >= 0 && gy < GRID_H) {
        return { x: gx, y: gy };
      }
    }
    return null;
  }

  public setPlacement(cell: Cell | null, flow?: FlowField, range?: number, links: Cell[] = []): void {
    this.tactics.setPlacement(cell, flow, range, links);
    this.setHoverCell(cell, Boolean(flow));
  }

  public playEffects(events: SoundEvent[]): void {
    this.tactics.playEffects(events);
  }

  private setHoverCell(cell: Cell | null, isValid = true): void {
    if (!cell) {
      this.hoverMesh.visible = false;
      return;
    }
    this.hoverMesh.visible = true;
    this.hoverMesh.position.set(cell.x, cell.y, 0.2);
    (this.hoverMesh.material as THREE.MeshBasicMaterial).color.setHex(
      isValid ? 0x22c55e : 0xef4444,
    );
  }

  /**
   * Syncs the 3D scene with active GameState every frame.
   */
  public sync(state: GameState, dt: number): void {
    const biomeConfig = BIOME_CONFIGS[state.biome.id] ?? BIOME_CONFIGS.ashen_pass;
    const isFrost = state.biome.id === 'frostfall';
    this.elapsed += state.isPaused ? 0 : dt;
    this.scenery.animate(this.elapsed);
    this.tactics.sync(state, this.camera.quaternion, state.isPaused ? 0 : dt);
    this.scenery.position.z = state.biome.transitionPhase === 'crumble' ? -state.biome.transitionProgress * 1.7
      : state.biome.transitionPhase === 'rise' ? -(1 - state.biome.transitionProgress) * 1.7 : 0;
    const biomeChanged = this.biome !== state.biome.id;
    if (biomeChanged) {
      this.biome = state.biome.id;
      this.scenery.setBiome(state.biome.id);
      CompositeShader.uniforms.atmosphere.value.set(biomeConfig.fogColor).multiplyScalar(1.7);
    }

    // 1. Biome Atmosphere & Lighting Sync
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(biomeConfig.skyColor).multiplyScalar(0.23);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color = new THREE.Color(biomeConfig.fogColor);
      this.scene.fog.near = biomeConfig.fogNear;
      this.scene.fog.far = biomeConfig.fogFar;
    }
    this.ambientLight.color = new THREE.Color(biomeConfig.ambientColor);
    this.dirLight.color = new THREE.Color(biomeConfig.sunColor);
    this.beaconLight.color.setHex(biomeConfig.beaconColor);
    this.beaconLight.intensity = 9.0 + Math.sin(this.elapsed * 7) * 1.1 + Math.sin(this.elapsed * 11.9) * 0.8;

    // Weather particle color
    (this.weatherParticles.material as THREE.PointsMaterial).color = new THREE.Color(
      biomeConfig.weatherParticleColor,
    );

    // 2. Animated River Ribbon along Edge
    if (this.riverMesh) {
      RiverShader.uniforms.time.value += dt;
      const biomeIndices: Record<BiomeId, number> = {
        ashen_pass: 0,
        frostfall: 1,
        mirefen: 2,
        emberscar: 3,
        duskmesa: 4,
      };
      RiverShader.uniforms.biomeType.value = biomeIndices[state.biome.id] ?? 0;
      RiverShader.uniforms.baseColor.value.set(biomeConfig.waterColor).multiplyScalar(0.65);
      RiverShader.uniforms.glowColor.value.set(biomeConfig.beaconColor).multiplyScalar(2.3);
      this.riverMesh.position.z = -0.65 + this.scenery.position.z;
    }

    // 3. Animated Slab Transition (Crumble & Rise)
    const transitionPhase = state.biome.transitionPhase;
    const transitionProgress = state.biome.transitionProgress;

    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const tile = this.tileMeshes[y][x];
        const stagger = (x + y) * 0.024;
        if (biomeChanged && tile.material instanceof THREE.MeshStandardMaterial) {
          const value = 0.81 + ((x * 17 + y * 31) % 19) / 65;
          tile.material.map = getStoneTexture(isFrost);
          tile.material.color.setHex(biomeConfig.slabTopColor).multiplyScalar(value);
        }

        if (transitionPhase === 'crumble') {
          const p = Math.max(0, Math.min(1, (transitionProgress - stagger) * 2));
          const shake = (Math.random() - 0.5) * 0.08 * (1 - p);
          tile.position.z = -p * 2.5;
          tile.position.x = x + shake;
          tile.position.y = y + shake;
        } else if (transitionPhase === 'rise') {
          const p = Math.max(0, Math.min(1, (transitionProgress - stagger) * 2));
          tile.position.z = -2.5 * (1 - p);
          tile.position.x = x;
          tile.position.y = y;
        } else {
          tile.position.set(x, y, 0);
        }
      }
    }

    // 4. Update Weather Particles (Embers, Snow, Fireflies, Cinders, Dust)
    const posAttr = this.weatherParticles.geometry.attributes.position as THREE.BufferAttribute;
    const positions = posAttr.array as Float32Array;
    const bId = state.biome.id;

    for (let i = 0; i < positions.length / 3; i++) {
      let vx = this.weatherVelocities[i * 3];
      let vy = this.weatherVelocities[i * 3 + 1];
      let vz = this.weatherVelocities[i * 3 + 2];

      if (bId === 'ashen_pass') {
        // Ash embers float upwards gently
        vz = Math.abs(vz) * 0.6 + 0.3;
        vx += (Math.random() - 0.5) * 0.05;
      } else if (bId === 'frostfall') {
        // Snow falls smoothly
        vz = -Math.abs(vz);
        vx = Math.sin(Date.now() * 0.002 + i) * 0.4;
      } else if (bId === 'mirefen') {
        // Fireflies hover in sine wave
        vz = Math.sin(Date.now() * 0.003 + i) * 0.35;
        vx = Math.cos(Date.now() * 0.002 + i) * 0.35;
        vy = Math.sin(Date.now() * 0.0025 + i) * 0.35;
      } else if (bId === 'emberscar') {
        // Fast falling sparks & cinders
        vz = -(Math.abs(vz) * 1.5 + 0.5);
        vx = 0.6;
      } else if (bId === 'duskmesa') {
        // Sand storm blowing diagonally
        vx = 1.8;
        vy = -0.7;
        vz = -0.4;
      }

      positions[i * 3] += vx * dt;
      positions[i * 3 + 1] += vy * dt;
      positions[i * 3 + 2] += vz * dt;

      if (positions[i * 3 + 2] < 0 || positions[i * 3 + 2] > 14 || positions[i * 3] > GRID_W + 8) {
        positions[i * 3] = (Math.random() - 0.5) * 26 + GRID_W / 2;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 22 + GRID_H / 2;
        positions[i * 3 + 2] = bId === 'ashen_pass' ? 0.2 : 12;
      }
    }
    posAttr.needsUpdate = true;

    // 5. Update Beacon Idle Animation
    const beaconRing1 = this.tileBaseGroup.getObjectByName('beaconRing1');
    const beaconRing2 = this.tileBaseGroup.getObjectByName('beaconRing2');
    const beaconCrystal = this.tileBaseGroup.getObjectByName('beaconCrystal');

    if (beaconRing1) beaconRing1.rotation.z += dt * 0.8;
    if (beaconRing2) beaconRing2.rotation.z -= dt * 1.1;
    if (beaconCrystal) {
      beaconCrystal.rotation.y += dt * 1.5;
      beaconCrystal.position.z = 0.85 + Math.sin(Date.now() * 0.003) * 0.08;
    }

    // 6. Sync Towers & Brazier / Gear Animations
    const activeTowerIds = new Set<string>();
    for (const t of state.towers) {
      activeTowerIds.add(t.id);
      let mesh = this.towerMeshMap.get(t.id);

      if (mesh && mesh.userData.level !== t.level) {
        this.towerGroup.remove(mesh);
        this.releaseMeshes(mesh);
        mesh = undefined;
      }
      if (!mesh) {
        mesh = createTowerMesh(t.type, t.level);
        mesh.userData.level = t.level;
        mesh.userData.age = 0;
        mesh.position.set(t.x, t.y, 0.18);
        this.towerGroup.add(mesh);
        this.towerMeshMap.set(t.id, mesh);
      }

      mesh.userData.age += dt;
      const reveal = Math.min(1, mesh.userData.age * 2.8);
      mesh.scale.z = 0.18 + 0.82 * Math.sin(reveal * Math.PI * 0.5);
      const phase = transitionPhase === 'idle' ? 0 : this.scenery.position.z;
      mesh.position.z = 0.18 + phase;
      const head = mesh.getObjectByName('turretHead');
      if (head) {
        const turning = Math.atan2(Math.sin(t.rotation - head.rotation.z), Math.cos(t.rotation - head.rotation.z));
        head.rotation.z += turning * Math.min(1, dt * 14);
      }

      // Tower specific animations
      const crossbowGear = mesh.getObjectByName('crossbowGear');
      if (crossbowGear) {
        crossbowGear.rotation.z += dt * 2.5;
      }

      const brazierFlame = mesh.getObjectByName('brazierFlame');
      if (brazierFlame) {
        brazierFlame.scale.z = 0.28 + Math.sin(Date.now() * 0.01 + t.x) * 0.06;
      }

      // Muzzle flash dynamic light
      if (t.muzzleFlashTime > 0) {
        this.dynamicFlashLight.position.set(t.x, t.y, 0.8);
        this.dynamicFlashLight.intensity = 4.5;
      }
    }

    for (const [id, mesh] of this.towerMeshMap.entries()) {
      if (!activeTowerIds.has(id)) {
        this.towerGroup.remove(mesh);
        this.releaseMeshes(mesh);
        this.towerMeshMap.delete(id);
      }
    }

    // 7. Sync Footmen
    const activeFootmanIds = new Set<string>();
    for (const f of state.footmen) {
      activeFootmanIds.add(f.id);
      let mesh = this.footmanMeshMap.get(f.id);

      if (!mesh) {
        const parentTower = state.towers.find((t) => t.id === f.towerId);
        mesh = createFootmanMesh(parentTower?.level ?? 1);
        this.footmanGroup.add(mesh);
        this.footmanMeshMap.set(f.id, mesh);
      }

      if (!f.isAlive) {
        mesh.visible = false;
        continue;
      }

      mesh.visible = true;
      mesh.position.set(f.x, f.y, 0.22);

      // Key animation
      const key = mesh.getObjectByName('windupKey');
      if (key) {
        key.rotation.x += dt * 4;
      }

      // If engaging enemy, aim and swing blade
      if (f.engagedEnemyId) {
        const targetEnemy = state.enemies.find((e) => e.id === f.engagedEnemyId);
        if (targetEnemy) {
          mesh.rotation.z = Math.atan2(targetEnemy.y - f.y, targetEnemy.x - f.x);
        }
        const swordArm = mesh.getObjectByName('footmanSwordArm');
        if (swordArm) {
          swordArm.rotation.x = Math.sin(Date.now() * 0.015) * 0.55;
        }
      } else {
        // Walking leg swing
        const legL = mesh.getObjectByName('footmanLegL');
        const legR = mesh.getObjectByName('footmanLegR');
        const legSwing = Math.sin(Date.now() * 0.008) * 0.25;
        if (legL) legL.rotation.x = legSwing;
        if (legR) legR.rotation.x = -legSwing;

        const swordArm = mesh.getObjectByName('footmanSwordArm');
        if (swordArm) swordArm.rotation.x = 0;
      }
    }

    for (const [id, mesh] of this.footmanMeshMap.entries()) {
      if (!activeFootmanIds.has(id)) {
        this.footmanGroup.remove(mesh);
        this.releaseMeshes(mesh);
        this.footmanMeshMap.delete(id);
      }
    }

    // 8. Sync Torque Links
    const activeLinkIds = new Set<string>();
    for (const link of state.torqueNetwork.links) {
      activeLinkIds.add(link.id);
      let linkMesh = this.torqueLinkMap.get(link.id);

      if (!linkMesh) {
        linkMesh = createTorqueLinkMesh(link.fromX, link.fromY, link.toX, link.toY);
        this.torqueGroup.add(linkMesh);
        this.torqueLinkMap.set(link.id, linkMesh);
      }

      const pulse = linkMesh.getObjectByName('energyPulse');
      if (pulse) {
        const t = (Math.sin(Date.now() * 0.006) + 1) / 2;
        pulse.position.x = link.fromX + (link.toX - link.fromX) * t;
        pulse.position.y = link.fromY + (link.toY - link.fromY) * t;
      }
    }

    for (const [id, mesh] of this.torqueLinkMap.entries()) {
      if (!activeLinkIds.has(id)) {
        this.torqueGroup.remove(mesh);
        this.releaseMeshes(mesh);
        this.torqueLinkMap.delete(id);
      }
    }

    // 9. Sync Enemies
    const activeEnemyIds = new Set<string>();
    for (const enemy of state.enemies) {
      activeEnemyIds.add(enemy.id);
      let mesh = this.enemyMeshMap.get(enemy.id);

      if (!mesh) {
        mesh = createEnemyMesh(enemy.type, enemy.isBoss, enemy.bossId);
        this.enemyGroup.add(mesh);
        this.enemyMeshMap.set(enemy.id, mesh);
      }

      const stride = enemy.progress * (enemy.isBoss ? 8 : 15);
      const bob = enemy.isAir ? Math.sin(this.elapsed * 5 + enemy.x) * 0.085 : Math.abs(Math.sin(stride)) * 0.075;
      mesh.position.set(enemy.x, enemy.y, enemy.z + 0.18 + bob);
      mesh.rotation.x = Math.sin(stride) * 0.08;
      for (const part of mesh.children) {
        if (part.name.startsWith('stride')) part.rotation.y = Math.sin(stride + (part.name.endsWith('L') ? 0 : Math.PI)) * 0.48;
      }

      // Facing orientation
      if (enemy.path && enemy.path[enemy.pathIndex]) {
        const target = enemy.path[enemy.pathIndex];
        const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
        mesh.rotation.z = angle;
      }

      // Flapping wings for gargoyle
      if (enemy.type === 'gargoyle') {
        const wingL = mesh.getObjectByName('wingL');
        const wingR = mesh.getObjectByName('wingR');
        const flap = Math.sin(Date.now() * 0.015) * 0.5;
        if (wingL) wingL.rotation.x = flap;
        if (wingR) wingR.rotation.x = -flap;
      }

      // Hit flash visual
      if (enemy.hitFlashTime > 0) {
        mesh.scale.set(1.15, 1.15, 1.15);
      } else {
        mesh.scale.set(1.0, 1.0, 1.0);
      }
    }

    for (const [id, mesh] of this.enemyMeshMap.entries()) {
      if (!activeEnemyIds.has(id)) {
        this.enemyGroup.remove(mesh);
        this.releaseMeshes(mesh);
        this.enemyMeshMap.delete(id);
      }
    }

    this.syncCombatEffects(state);

    // Fade dynamic flash light
    if (this.dynamicFlashLight.intensity > 0) {
      this.dynamicFlashLight.intensity = Math.max(0, this.dynamicFlashLight.intensity - dt * 15);
    }
  }

  private syncCombatEffects(state: GameState): void {
    const activeProjectiles = new Set<string>();
    for (const projectile of state.projectiles) {
      activeProjectiles.add(projectile.id);
      let actor = this.projectileMeshes.get(projectile.id);
      if (!actor) {
        if (projectile.type === 'chain_lightning') {
          actor = new THREE.Group();
          const material = new THREE.LineBasicMaterial({ color: 0x9beaff, transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false });
          for (const branch of projectile.branches ?? []) {
            const points = [];
            for (let step = 0; step <= 8; step++) {
              const t = step / 8;
              const jitter = (Math.random() - 0.5) * 0.33 * Math.sin(t * Math.PI);
              points.push(new THREE.Vector3(
                THREE.MathUtils.lerp(branch.fromX, branch.toX, t) + jitter * 0.25,
                THREE.MathUtils.lerp(branch.fromY, branch.toY, t) + jitter,
                THREE.MathUtils.lerp(branch.fromZ, branch.toZ, t) + jitter * 1.6,
              ));
            }
            actor.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
          }
        } else if (projectile.type === 'mortar_shell') {
          actor = new THREE.Mesh(this.shellGeometry, this.shellMaterial);
          for (let step = 1; step <= 4; step++) {
            const puff = new THREE.Mesh(this.shellGeometry, this.streakMaterial);
            puff.scale.setScalar(0.85 - step * 0.14);
            actor.add(puff);
          }
        } else {
          actor = new THREE.Mesh(this.boltGeometry, this.boltMaterial);
          actor.rotation.z = Math.atan2(projectile.targetY - projectile.sourceY, projectile.targetX - projectile.sourceX) - Math.PI / 2;
        }
        this.projectileGroup.add(actor);
        this.projectileMeshes.set(projectile.id, actor);
      }
      if (projectile.type === 'chain_lightning') {
        for (const segment of actor.children) {
          if (segment instanceof THREE.Line && segment.material instanceof THREE.LineBasicMaterial) {
            segment.material.opacity = Math.min(1, (projectile.lifetime ?? 0) * 12);
          }
        }
      } else {
        actor.position.set(projectile.currentX, projectile.currentY, projectile.currentZ);
        if (projectile.type === 'mortar_shell') {
          for (const [index, puff] of actor.children.entries()) {
            const progress = Math.max(0, projectile.progress - 0.062 * (index + 1));
            puff.position.set(
              THREE.MathUtils.lerp(projectile.sourceX, projectile.targetX, progress) - projectile.currentX,
              THREE.MathUtils.lerp(projectile.sourceY, projectile.targetY, progress) - projectile.currentY,
              projectile.sourceZ + 4 * projectile.arcHeight * progress * (1 - progress) - projectile.currentZ,
            );
          }
        }
      }
    }
    for (const [id, actor] of this.projectileMeshes) {
      if (activeProjectiles.has(id)) continue;
      if (actor instanceof THREE.Group) this.releaseMeshes(actor, true);
      this.projectileGroup.remove(actor);
      this.projectileMeshes.delete(id);
    }

    this.debris.count = Math.min(384, state.shatterDebris.length);
    for (let index = 0; index < this.debris.count; index++) {
      const fragment = state.shatterDebris[state.shatterDebris.length - 1 - index];
      const size = fragment.size * Math.sqrt(1 - fragment.age / fragment.maxAge);
      this.debrisPose.scale.set(size, size * 1.3, size * 0.7);
      this.debrisPose.position.set(fragment.x, fragment.y, fragment.z + 0.18);
      this.debrisPose.rotation.set(fragment.age * 6, fragment.age * 4, fragment.age * 5);
      this.debrisPose.updateMatrix();
      this.debris.setMatrixAt(index, this.debrisPose.matrix);
      this.debris.setColorAt(index, this.debrisColor.set(fragment.color));
    }
    this.debris.instanceMatrix.needsUpdate = true;
    if (this.debris.instanceColor) this.debris.instanceColor.needsUpdate = true;

    const activeDecals = new Set<string>();
    for (const decal of state.scorchDecals) {
      activeDecals.add(decal.id);
      let mesh = this.scorchMeshes.get(decal.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.decalGeometry, new THREE.MeshBasicMaterial({
          map: getScorchTexture(), transparent: true, depthWrite: false,
        }));
        mesh.scale.setScalar(decal.size);
        mesh.position.set(decal.x, decal.y, 0.18);
        this.scorchGroup.add(mesh);
        this.scorchMeshes.set(decal.id, mesh);
      }
      mesh.material.opacity = (1 - decal.age / decal.maxAge) * 0.75;
    }
    for (const [id, mesh] of this.scorchMeshes) {
      if (activeDecals.has(id)) continue;
      mesh.material.dispose();
      this.scorchGroup.remove(mesh);
      this.scorchMeshes.delete(id);
    }
  }

  /**
   * Main render call: renders scene with SSAO pass and bloom composite.
   */
  public render(): void {
    if (
      this.usePostProcessing &&
      this.renderTargetScene &&
      this.renderTargetSSAO &&
      this.renderTargetBloom &&
      this.renderTargetBloomTemp
    ) {
      // Pass 1: Render full scene to offscreen target with depth buffer
      this.renderer.setRenderTarget(this.renderTargetScene);
      this.renderer.render(this.scene, this.camera);

      // Pass 2: Extract SSAO occlusion crevices from depth texture
      this.renderer.setRenderTarget(this.renderTargetSSAO);
      this.renderer.render(this.ssaoScene, this.ssaoCamera);

      // Pass 3: Extract bloom highlights
      this.renderer.setRenderTarget(this.renderTargetBloom);
      this.renderer.render(this.bloomScene, this.postCamera);
      this.blurMaterial.uniforms.tDiffuse.value = this.renderTargetBloom.texture;
      this.blurMaterial.uniforms.stride.value.set(1 / this.renderTargetBloom.width, 0);
      this.renderer.setRenderTarget(this.renderTargetBloomTemp);
      this.renderer.render(this.blurScene, this.postCamera);
      this.blurMaterial.uniforms.tDiffuse.value = this.renderTargetBloomTemp.texture;
      this.blurMaterial.uniforms.stride.value.set(0, 1 / this.renderTargetBloom.height);
      this.renderer.setRenderTarget(this.renderTargetBloom);
      this.renderer.render(this.blurScene, this.postCamera);

      // Pass 4: Composite scene + SSAO + Bloom + Tone mapping to screen
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.postCamera);
    } else {
      // Direct rendering fallback
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }

  private releaseMeshes(root: THREE.Object3D, disposeGeometry = false): void {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points)) return;
      if (disposeGeometry) object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.dispose();
    });
  }

  public dispose(): void {
    this.events.abort();
    this.scenery.dispose();
    this.tactics.dispose();
    this.scene.remove(this.scenery, this.tactics);
    this.releaseMeshes(this.scene);
    this.releaseMeshes(this.postScene, true);
    this.releaseMeshes(this.ssaoScene);
    this.releaseMeshes(this.bloomScene);
    this.releaseMeshes(this.blurScene);
    this.debris.geometry.dispose();
    this.debris.dispose();
    this.boltGeometry.dispose();
    this.boltMaterial.dispose();
    this.shellGeometry.dispose();
    this.shellMaterial.dispose();
    this.streakMaterial.dispose();
    this.decalGeometry.dispose();
    for (const projectile of this.projectileMeshes.values()) {
      if (projectile instanceof THREE.Group) this.releaseMeshes(projectile, true);
    }
    if (this.renderTargetScene) this.renderTargetScene.dispose();
    if (this.renderTargetSSAO) this.renderTargetSSAO.dispose();
    if (this.renderTargetBloom) this.renderTargetBloom.dispose();
    if (this.renderTargetBloomTemp) this.renderTargetBloomTemp.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement && this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
