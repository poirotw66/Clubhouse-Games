import * as THREE from 'three';
import {
  BIOME_CONFIGS,
  ENTRANCES,
  EXIT,
  GRID_H,
  GRID_W,
  INITIAL_ROCKS,
} from '../game/constants.ts';
import type { BiomeId, Cell, GameState } from '../game/types.ts';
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
import {
  BloomExtractShader,
  CompositeShader,
  DepthSSAOShader,
  RiverShader,
  TiltShiftShader,
} from './shaders.ts';

export class DioramaRenderer {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;

  // Post-processing & SSAO
  private renderTargetScene: THREE.WebGLRenderTarget | null = null;
  private renderTargetBloom: THREE.WebGLRenderTarget | null = null;
  private renderTargetSSAO: THREE.WebGLRenderTarget | null = null;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private ssaoScene: THREE.Scene;
  private ssaoCamera: THREE.OrthographicCamera;
  private ssaoMesh: THREE.Mesh;
  private tiltShiftMesh: THREE.Mesh;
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
  private debrisGroup: THREE.Group;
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
  private isDragging = false;
  private previousMousePosition = { x: 0, y: 0 };
  private panOffset = new THREE.Vector3(0, 0, 0);

  // Mobile gesture tracking
  private initialPinchDist: number = 0;
  private initialPinchZoom: number = 1.0;
  private lastTapTime: number = 0;

  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  private animFrameId: number | null = null;

  constructor(container: HTMLElement) {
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
    const frustumSize = 16;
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
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 3. Post-Processing Setup with Depth SSAO & Composite
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.ssaoScene = new THREE.Scene();
    this.ssaoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const quadGeom = new THREE.PlaneGeometry(2, 2);
    const tiltShiftMat = new THREE.ShaderMaterial(TiltShiftShader);
    this.tiltShiftMesh = new THREE.Mesh(quadGeom, tiltShiftMat);

    const ssaoMat = new THREE.ShaderMaterial(DepthSSAOShader);
    this.ssaoMesh = new THREE.Mesh(quadGeom, ssaoMat);
    this.ssaoScene.add(this.ssaoMesh);

    const compositeMat = new THREE.ShaderMaterial(CompositeShader);
    this.compositeMesh = new THREE.Mesh(quadGeom, compositeMat);
    this.postScene.add(this.compositeMesh);

    this.initRenderTargets(width, height);

    // 4. Lights
    this.ambientLight = new THREE.AmbientLight(BIOME_CONFIGS.ashen_pass.ambientColor, 2.2);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(BIOME_CONFIGS.ashen_pass.sunColor, 3.2);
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
    this.debrisGroup = new THREE.Group();
    this.scorchGroup = new THREE.Group();

    this.scene.add(this.tileBaseGroup);
    this.scene.add(this.towerGroup);
    this.scene.add(this.footmanGroup);
    this.scene.add(this.enemyGroup);
    this.scene.add(this.projectileGroup);
    this.scene.add(this.torqueGroup);
    this.scene.add(this.debrisGroup);
    this.scene.add(this.scorchGroup);

    // Hover Mesh for placement preview
    const hoverGeom = new THREE.BoxGeometry(0.96, 0.96, 0.4);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      wireframe: true,
      transparent: true,
      opacity: 0.8,
    });
    this.hoverMesh = new THREE.Mesh(hoverGeom, hoverMat);
    this.hoverMesh.visible = false;
    this.scene.add(this.hoverMesh);

    // 6. Init Grid Tiles, Edge River, and Static Monuments
    this.initGridTiles();
    this.initStaticStructures();

    // Edge procedural river ribbon
    this.riverMesh = createRiverRibbonMesh(GRID_W, GRID_H);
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
    this.bindEvents();
  }

  private initRenderTargets(width: number, height: number): void {
    if (this.renderTargetScene) this.renderTargetScene.dispose();
    if (this.renderTargetBloom) this.renderTargetBloom.dispose();
    if (this.renderTargetSSAO) this.renderTargetSSAO.dispose();

    const dpr = Math.min(window.devicePixelRatio, 2);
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
    this.renderTargetSSAO = new THREE.WebGLRenderTarget(fullW / 2, fullH / 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    // Bloom Target
    this.renderTargetBloom = new THREE.WebGLRenderTarget(fullW / 2, fullH / 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
    });

    DepthSSAOShader.uniforms.tDepth.value = this.renderTargetScene.depthTexture;
    DepthSSAOShader.uniforms.resolution.value.set(fullW, fullH);

    CompositeShader.uniforms.tScene.value = this.renderTargetScene.texture;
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

    // Elevated Keep base platform
    const keepBaseGeom = new THREE.BoxGeometry(GRID_W + 0.6, GRID_H + 0.6, 1.2);
    const keepBaseMat = new THREE.MeshStandardMaterial({
      color: 0x1f191a,
      roughness: 0.95,
      metalness: 0.1,
    });
    const keepBase = new THREE.Mesh(keepBaseGeom, keepBaseMat);
    keepBase.position.set(GRID_W / 2 - 0.5, GRID_H / 2 - 0.5, -0.7);
    keepBase.receiveShadow = true;
    this.tileBaseGroup.add(keepBase);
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
    this.camera.updateProjectionMatrix();
  }

  public resetCamera(): void {
    this.panOffset.set(0, 0, 0);
    this.cameraZoom = 1.0;
    this.camera.zoom = this.cameraZoom;
    this.updateCameraPosition();
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;

    // Mouse Drag Panning
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0 || e.button === 1 || e.button === 2) {
        this.isDragging = true;
        this.previousMousePosition = { x: e.clientX, y: e.clientY };
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isDragging) {
        const deltaX = e.clientX - this.previousMousePosition.x;
        const deltaY = e.clientY - this.previousMousePosition.y;

        const panFactor = 0.025 / this.camera.zoom;
        this.panOffset.x -= deltaX * panFactor;
        this.panOffset.y += deltaY * panFactor;

        this.previousMousePosition = { x: e.clientX, y: e.clientY };
        this.updateCameraPosition();
      }
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    // Double-Click Zoom on Terrain
    el.addEventListener('dblclick', (e) => {
      const cell = this.getCellUnderPointer(e.clientX, e.clientY);
      if (cell) {
        if (this.cameraZoom > 1.2) {
          this.cameraZoom = 1.0;
          this.panOffset.set(0, 0, 0);
        } else {
          this.cameraZoom = 1.65;
          this.panOffset.set(cell.x - (GRID_W / 2 - 0.5), cell.y - (GRID_H / 2 - 0.5), 0);
        }
        this.camera.zoom = this.cameraZoom;
        this.updateCameraPosition();
      }
    });

    // Mouse Wheel Zoom
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
        this.cameraZoom = THREE.MathUtils.clamp(this.cameraZoom * zoomFactor, 0.65, 2.4);
        this.camera.zoom = this.cameraZoom;
        this.camera.updateProjectionMatrix();
      },
      { passive: false },
    );

    // Touch & Mobile Pinch-to-Zoom + Double-Tap
    el.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) {
          const now = Date.now();
          if (now - this.lastTapTime < 300) {
            // Double-tap zoom toggle
            const t = e.touches[0];
            const cell = this.getCellUnderPointer(t.clientX, t.clientY);
            if (cell) {
              this.cameraZoom = this.cameraZoom > 1.2 ? 1.0 : 1.6;
              if (this.cameraZoom === 1.0) {
                this.panOffset.set(0, 0, 0);
              } else {
                this.panOffset.set(cell.x - (GRID_W / 2 - 0.5), cell.y - (GRID_H / 2 - 0.5), 0);
              }
              this.camera.zoom = this.cameraZoom;
              this.updateCameraPosition();
            }
          }
          this.lastTapTime = now;
          this.previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        } else if (e.touches.length === 2) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          this.initialPinchDist = Math.hypot(dx, dy);
          this.initialPinchZoom = this.cameraZoom;
        }
      },
      { passive: true },
    );

    el.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 1) {
          const deltaX = e.touches[0].clientX - this.previousMousePosition.x;
          const deltaY = e.touches[0].clientY - this.previousMousePosition.y;

          const panFactor = 0.025 / this.camera.zoom;
          this.panOffset.x -= deltaX * panFactor;
          this.panOffset.y += deltaY * panFactor;

          this.previousMousePosition = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          this.updateCameraPosition();
        } else if (e.touches.length === 2 && this.initialPinchDist > 0) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const currentDist = Math.hypot(dx, dy);
          const ratio = currentDist / Math.max(10, this.initialPinchDist);

          this.cameraZoom = THREE.MathUtils.clamp(this.initialPinchZoom * ratio, 0.65, 2.4);
          this.camera.zoom = this.cameraZoom;
          this.camera.updateProjectionMatrix();
        }
      },
      { passive: true },
    );

    el.addEventListener('touchend', () => {
      this.initialPinchDist = 0;
    });

    window.addEventListener('resize', () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const aspect = w / h;
      const frustumSize = 16;

      this.camera.left = (-frustumSize * aspect) / 2;
      this.camera.right = (frustumSize * aspect) / 2;
      this.camera.top = frustumSize / 2;
      this.camera.bottom = -frustumSize / 2;
      this.camera.updateProjectionMatrix();

      this.renderer.setSize(w, h);
      this.initRenderTargets(w, h);
    });

    // Keyboard shortcut [F] to reset camera
    window.addEventListener('keydown', (e) => {
      if (e.key === 'f' || e.key === 'F') {
        this.resetCamera();
      }
    });
  }

  /**
   * Raycasts mouse coordinates to find grid cell on keep surface.
   */
  public getCellUnderPointer(clientX: number, clientY: number): Cell | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const target = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.plane, target);

    if (hit) {
      const gx = Math.round(target.x);
      const gy = Math.round(target.y);
      if (gx >= 0 && gx < GRID_W && gy >= 0 && gy < GRID_H) {
        return { x: gx, y: gy };
      }
    }
    return null;
  }

  public setHoverCell(cell: Cell | null, isValid: boolean = true): void {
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

    // 1. Biome Atmosphere & Lighting Sync
    this.scene.background = new THREE.Color(biomeConfig.skyColor);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color = new THREE.Color(biomeConfig.fogColor);
      this.scene.fog.near = biomeConfig.fogNear;
      this.scene.fog.far = biomeConfig.fogFar;
    }
    this.ambientLight.color = new THREE.Color(biomeConfig.ambientColor);
    this.dirLight.color = new THREE.Color(biomeConfig.sunColor);
    this.beaconLight.color = new THREE.Color(biomeConfig.beaconColor);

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
      RiverShader.uniforms.baseColor.value.set(biomeConfig.waterColor);
    }

    // 3. Animated Slab Transition (Crumble & Rise)
    const transitionPhase = state.biome.transitionPhase;
    const transitionProgress = state.biome.transitionProgress;

    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const tile = this.tileMeshes[y][x];
        const stagger = (x + y) * 0.04;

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
          (tile.material as THREE.MeshStandardMaterial).map = getStoneTexture(isFrost);
          (tile.material as THREE.MeshStandardMaterial).color.setHex(
            biomeConfig.slabTopColor,
          );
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

      if (!mesh) {
        mesh = createTowerMesh(t.type, t.level);
        mesh.position.set(t.x, t.y, 0.18);
        this.towerGroup.add(mesh);
        this.towerMeshMap.set(t.id, mesh);
      }

      const head = mesh.getObjectByName('turretHead');
      if (head) {
        head.rotation.z = t.rotation;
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

      mesh.position.set(enemy.x, enemy.y, enemy.z + 0.18);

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
        this.enemyMeshMap.delete(id);
      }
    }

    // 10. Sync Projectiles (Bolts, Parabolic Mortar Shells, Chain Lightning)
    while (this.projectileGroup.children.length > 0) {
      this.projectileGroup.remove(this.projectileGroup.children[0]);
    }

    for (const p of state.projectiles) {
      if (p.type === 'bolt') {
        const geom = new THREE.CylinderGeometry(0.04, 0.04, 0.45);
        const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        const boltMesh = new THREE.Mesh(geom, mat);
        boltMesh.position.set(p.currentX, p.currentY, p.currentZ);

        const dx = p.targetX - p.sourceX;
        const dy = p.targetY - p.sourceY;
        boltMesh.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
        this.projectileGroup.add(boltMesh);
      } else if (p.type === 'mortar_shell') {
        const geom = new THREE.SphereGeometry(0.18, 8, 8);
        const mat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
        const shellMesh = new THREE.Mesh(geom, mat);
        shellMesh.position.set(p.currentX, p.currentY, p.currentZ);
        this.projectileGroup.add(shellMesh);

        const shadowGeom = new THREE.CircleGeometry(0.25 * (1 - p.currentZ / 4), 12);
        const shadowMat = new THREE.MeshBasicMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.5,
        });
        const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat);
        shadowMesh.position.set(p.currentX, p.currentY, 0.2);
        this.projectileGroup.add(shadowMesh);
      } else if (p.type === 'chain_lightning' && p.branches) {
        for (const branch of p.branches) {
          const points = [];
          const segs = 6;
          for (let s = 0; s <= segs; s++) {
            const frac = s / segs;
            const px = branch.fromX + (branch.toX - branch.fromX) * frac;
            const py = branch.fromY + (branch.toY - branch.fromY) * frac;
            const pz = branch.fromZ + (branch.toZ - branch.fromZ) * frac;

            const jitter = s > 0 && s < segs ? (Math.random() - 0.5) * 0.25 : 0;
            points.push(new THREE.Vector3(px + jitter, py + jitter, pz + jitter));
          }

          const lineGeom = new THREE.BufferGeometry().setFromPoints(points);
          const lineMat = new THREE.LineBasicMaterial({
            color: 0x38bdf8,
            linewidth: 2,
          });
          const line = new THREE.Line(lineGeom, lineMat);
          this.projectileGroup.add(line);
        }
      }
    }

    // 11. Sync Multi-piece Flying Shatter Debris Bursts
    while (this.debrisGroup.children.length > 0) {
      this.debrisGroup.remove(this.debrisGroup.children[0]);
    }

    const cubeGeom = new THREE.BoxGeometry(1, 1, 1);
    for (const d of state.shatterDebris) {
      const mat = new THREE.MeshBasicMaterial({
        color: d.color,
        transparent: true,
        opacity: 1.0 - d.age / d.maxAge,
      });
      const debrisMesh = new THREE.Mesh(cubeGeom, mat);
      debrisMesh.scale.set(d.size, d.size * 1.3, d.size * 0.7);
      debrisMesh.position.set(d.x, d.y, d.z + 0.18);
      debrisMesh.rotation.set(d.age * 6, d.age * 4, d.age * 5);
      this.debrisGroup.add(debrisMesh);
    }

    // 12. Sync Scorch Decals
    while (this.scorchGroup.children.length > 0) {
      this.scorchGroup.remove(this.scorchGroup.children[0]);
    }

    for (const s of state.scorchDecals) {
      const scorchGeom = new THREE.PlaneGeometry(s.size, s.size);
      const scorchMat = new THREE.MeshBasicMaterial({
        map: getScorchTexture(),
        transparent: true,
        opacity: (1.0 - s.age / s.maxAge) * 0.75,
        depthWrite: false,
      });
      const scorchMesh = new THREE.Mesh(scorchGeom, scorchMat);
      scorchMesh.position.set(s.x, s.y, 0.2);
      this.scorchGroup.add(scorchMesh);
    }

    // Fade dynamic flash light
    if (this.dynamicFlashLight.intensity > 0) {
      this.dynamicFlashLight.intensity = Math.max(0, this.dynamicFlashLight.intensity - dt * 15);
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
      this.renderTargetBloom
    ) {
      // Pass 1: Render full scene to offscreen target with depth buffer
      this.renderer.setRenderTarget(this.renderTargetScene);
      this.renderer.render(this.scene, this.camera);

      // Pass 2: Extract SSAO occlusion crevices from depth texture
      this.renderer.setRenderTarget(this.renderTargetSSAO);
      this.renderer.render(this.ssaoScene, this.ssaoCamera);

      // Pass 3: Extract bloom highlights
      this.renderer.setRenderTarget(this.renderTargetBloom);
      this.renderer.render(this.scene, this.camera);

      // Pass 4: Composite scene + SSAO + Bloom + Tone mapping to screen
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.postCamera);
    } else {
      // Direct rendering fallback
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
    }
    if (this.renderTargetScene) this.renderTargetScene.dispose();
    if (this.renderTargetSSAO) this.renderTargetSSAO.dispose();
    if (this.renderTargetBloom) this.renderTargetBloom.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement && this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
