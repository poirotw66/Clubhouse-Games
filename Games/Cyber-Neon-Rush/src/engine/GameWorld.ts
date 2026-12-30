import {
  startPursuit,
  pursuitHud,
  advancePursuit,
  pursuitStars,
  pursuitContractRecord,
  applyPursuitEmp,
  tickPursuitAirstrike,
  type PursuitContractId,
} from './pursuit.ts';
import { officeBlock, skyRail } from './nightCity.ts';
import { createSkyBackdrop } from './skyBackdrop.ts';
import * as THREE from 'three';
import { RenderBudget, pixelRatio } from '@clubhouse/shared/renderBudget';
import { haptic } from '@clubhouse/shared/juice';
import {
  BASE_SPEED,
  BOOST_DURATION,
  BOOST_SPEED,
  CAMERA_BACK,
  CAMERA_FOLLOW,
  CAMERA_HEIGHT,
  CAMERA_LOOK_AHEAD,
  CAMERA_LOOK_Y,
  CAMERA_ROLL_GAIN,
  CAMERA_SWAY_GAIN,
  CHARGE_STRIP_PER_SEC,
  DASH_DURATION,
  DASH_IFRAME,
  DASH_SPEED_BONUS,
  EARLY_SAFE_Z,
  EMP_COST,
  EMP_RANGE_Z,
  FIRST_OBSTACLE_Z,
  HITSTOP_DURATION,
  INPUT_BUFFER_DURATION,
  JUMP_DURATION,
  JUMP_HEIGHT,
  MAX_SPEED,
  MULTIPLIER_POWER,
  NEAR_MISS_CHARGE,
  NEAR_MISS_SPEED_BONUS,
  NEAR_MISS_SPEED_DECAY,
  NEAR_MISS_WINDOW,
  OBSTACLE_DESPAWN_BEHIND,
  OBSTACLE_MAX_GAP,
  OBSTACLE_MIN_GAP,
  OBSTACLE_SPAWN_AHEAD,
  OVERCLOCK_MAX,
  OVERDRIVE_COST,
  OVERDRIVE_DURATION,
  OVERDRIVE_MAX_EXTEND,
  OVERDRIVE_SMASH_EXTEND,
  OVERDRIVE_SPEED_BONUS,
  PERFECT_MISS_CHARGE,
  PERFECT_MISS_WINDOW,
  POWERUP_DURATION_BASE,
  RAMP_JUMP_DURATION,
  RAMP_JUMP_HEIGHT,
  RUSH_TUNING,
  SHIELD_FLASH_SEC,
  SLAM_SHATTER_CHARGE,
  SLIPSTREAM_CHARGE_PER_SEC,
  SLIPSTREAM_SPEED_BONUS,
  SLOWMO_SCALE,
  SPEED_RAMP_PER_METER,
  TRACK_AHEAD,
  TRACK_BEHIND,
  TRACK_SEGMENT_LENGTH,
  TRAFFIC_SPEED_RATIO,
  clampLane,
  laneToX,
  type RushDifficulty,
} from './constants.ts';
import { createLaneBody, laneBodyRoll, stepLaneBody, type LaneBody } from './lanePhysics.ts';
import {
  createAfterimageRibbon,
  createAirstrikeReticle,
  createBoostRing,
  createCarMesh,
  createChargeStrip,
  createCityBlocks,
  createDebrisShard,
  createEmpRing,
  createHoloRamp,
  createObstacleMesh,
  createPowerupMesh,
  createRoadChunk,
  createTrailSpark,
  createZonePortal,
  type ObstacleKind,
  type PowerupKind,
} from './meshes.ts';
import {
  collisionProfile,
  dashCanBypassObstacle,
  hitsObstacle as engineHitsObstacle,
  isSmashableBySlam,
  pickObstacleKind,
} from './obstacleProfile.ts';
import {
  creditsFromRun,
  dashCooldownSec,
  getChassisStats,
  magnetRange,
  powerDurationMul,
  type CosmeticId,
  type UpgradeLevels,
} from './progress.ts';
import {
  addDistanceScore,
  breakCombo,
  createScoreState,
  finalizeRun,
  isFever,
  registerAirstrikeDodge,
  registerBoostPickup,
  registerDash,
  registerEmp,
  registerNearMiss,
  registerOverdrive,
  registerPowerupPickup,
  registerRamp,
  registerSlipstreamToast,
  registerSmash,
  registerZoneShift,
  tickScoreTimers,
  toHud,
  type HudSnapshot,
  type RunResult,
} from './scoreSystem.ts';
import { ZONE_LENGTH, getZoneAt } from './zones.ts';
import { trackCurvature, trackHeading, trackOffset, trackSlope } from './trackPath.ts';
import {
  createEngineAudio,
  playAirstrikeBoom,
  playAirstrikeWarn,
  playSlam,
  playSmash,
} from './engineAudio.ts';

export type GamePhase = 'running' | 'paused' | 'over';

export interface RunConfig {
  pursuit?: boolean;
  contractId?: PursuitContractId;
  difficulty: RushDifficulty;
  upgrades: UpgradeLevels;
  cosmeticId: CosmeticId;
}

interface Obstacle {
  mesh: THREE.Group;
  z: number;
  lane: number;
  kind: ObstacleKind;
  scored: boolean;
  alive: boolean;
  startLane?: number;
  targetLane?: number;
  sweepX?: number;
  speedZ?: number;
  slipstreamed?: boolean;
}

type PickupKind = 'boost' | PowerupKind;

interface Pickup {
  mesh: THREE.Group;
  z: number;
  lane: number;
  kind: PickupKind;
  alive: boolean;
}

type FeatureKind = 'chargeStrip' | 'holoRamp';

interface TrackFeature {
  mesh: THREE.Group;
  z: number;
  lane: number;
  kind: FeatureKind;
  length: number;
  triggered: boolean;
  alive: boolean;
}

interface ZonePortalRef {
  mesh: THREE.Group;
  z: number;
}

interface TrailBit {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface EmpRingFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface DebrisShardFx {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

export interface GameWorld {
  mount(el: HTMLElement): void;
  unmount(): void;
  start(): void;
  setPaused(paused: boolean): void;
  nudgeLane(dir: -1 | 1): void;
  jump(): void;
  dash(): void;
  triggerOverclock(): boolean;
  getHud(): HudSnapshot;
  getPhase(): GamePhase;
  getResult(): RunResult | null;
  onHud(cb: (hud: HudSnapshot) => void): void;
  onGameOver(cb: (result: RunResult) => void): void;
  step(dt: number): void;
}

export function createGameWorld(config: RunConfig): GameWorld {
  const { difficulty, upgrades, cosmeticId } = config;
  const contractId: PursuitContractId = config.contractId ?? 'sunset';
  const chassis = getChassisStats(cosmeticId);
  const tuning = RUSH_TUNING[difficulty];
  const baseSpeed = BASE_SPEED * tuning.speedMul;
  const maxSpeed = MAX_SPEED * tuning.maxSpeedMul * chassis.maxSpeedMul;
  const minGap = OBSTACLE_MIN_GAP * tuning.gapMul;
  const maxGap = OBSTACLE_MAX_GAP * tuning.gapMul;
  const powerDur = POWERUP_DURATION_BASE * powerDurationMul(upgrades.powerDuration);
  const dashCdMax = dashCooldownSec(upgrades.dashCooldown) * chassis.dashCooldownMul;
  const nearMissWin = NEAR_MISS_WINDOW + chassis.nearMissWindowBonus;
  const perfectMissWin = PERFECT_MISS_WINDOW + chassis.nearMissWindowBonus * 0.5;

  const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
  const compact = hasDom && window.matchMedia?.('(pointer: coarse) and (max-width: 900px)').matches;
  const budget = new RenderBudget(compact ? 1 : 0);
  const renderer = hasDom
    ? new THREE.WebGLRenderer({
        antialias: !compact || window.devicePixelRatio < 1.5,
        powerPreference: 'high-performance',
      })
    : ({
        setPixelRatio() {},
        setClearColor() {},
        setSize() {},
        render() {},
        dispose() {},
        domElement: { style: {} },
      } as unknown as THREE.WebGLRenderer);

  if (hasDom) {
    renderer.setPixelRatio(pixelRatio(budget.level, compact));
    renderer.setClearColor(0x050816, 1);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  let currentZoneInfo = getZoneAt(0);
  let currentZone = currentZoneInfo.zone;
  let currentZoneNumber = 0;
  let nextPortalZ = ZONE_LENGTH;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  const clock = new THREE.Clock();
  let pursuit = config.pursuit ? startPursuit(contractId) : null;
  scene.fog = new THREE.FogExp2(currentZone.fogColor, pursuit ? 0.0082 : 0.0064);
  const skyline = pursuit ? skyRail(scene, pursuit.finish) : null;
  const skyBackdrop = !pursuit ? createSkyBackdrop(scene) : null;
  if (!pursuit) {
    scene.background = new THREE.Color(currentZone.skyColor);
  }

  scene.add(new THREE.HemisphereLight(0x67e8f9, 0x1e1b4b, 0.95));
  const key = new THREE.DirectionalLight(0xf0abfc, 1.45);
  key.position.set(8, 18, 4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x22d3ee, 0.55);
  fill.position.set(-10, 8, -6);
  scene.add(fill);
  const rim = new THREE.PointLight(0x22d3ee, 2.2, 56);
  scene.add(rim);
  const accent = new THREE.PointLight(0xf472b6, 1.35, 42);
  scene.add(accent);

  const car = createCarMesh(cosmeticId);
  scene.add(car);
  const shieldMesh = car.userData.shieldMesh as THREE.Mesh;
  const trailColor = (car.userData.trailColor as number) ?? 0x22d3ee;
  const thrusterMeshes = (car.userData.thrusterMeshes as THREE.Mesh[] | undefined) ?? [];
  const overdriveAuraMesh = car.userData.overdriveAuraMesh as THREE.Mesh | undefined;

  const airstrikeReticle = createAirstrikeReticle();
  airstrikeReticle.visible = false;
  scene.add(airstrikeReticle);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(400, 48),
    new THREE.MeshStandardMaterial({
      color: 0x020617,
      metalness: 0.1,
      roughness: 0.95,
      emissive: 0x01030a,
      emissiveIntensity: 0.4,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  scene.add(ground);

  const roadGroup = new THREE.Group();
  scene.add(roadGroup);
  const cityGroup = new THREE.Group();
  scene.add(cityGroup);

  const obstacles: Obstacle[] = [];
  const pickups: Pickup[] = [];
  const features: TrackFeature[] = [];
  const portals: ZonePortalRef[] = [];
  const trails: TrailBit[] = [];
  const empRings: EmpRingFx[] = [];
  const debrisShards: DebrisShardFx[] = [];

  const engineAudio = createEngineAudio();

  let laneBody: LaneBody = createLaneBody(1);
  let z = 0;
  let speed = baseSpeed;
  let boostT = 0;
  let jumpT = 0;
  let superJump = false;
  let dashT = 0;
  let dashCd = 0;
  let dashIframeT = 0;
  let shieldIframeT = 0;
  let hitstopT = 0;
  let jumpBufferT = 0;
  let dashBufferT = 0;
  let nearMissSpeed = 0;
  let shieldCharges =
    !pursuit && upgrades.startShield > 0 && !chassis.disableStartShield ? 1 : 0;
  let magnetT = 0;
  let multiplierT = 0;
  let slowmoT = 0;
  let shieldFlashT = 0;
  let overclock = 0;
  let overdriveT = 0;
  let overdriveExtendUsed = 0;
  let overdriveSmashes = 0;
  let slipstreaming = false;
  let slipstreamTimer = 0;
  let slipstreamSpeed = 0;
  let onChargeStrip = false;
  let phase: GamePhase = 'paused';
  let score = createScoreState(difficulty, upgrades, chassis);
  let result: RunResult | null = null;
  let nextObstacleZ = 40;
  let patternStep = 0;
  let roadCursor = -TRACK_BEHIND;
  let cityCursor = -TRACK_BEHIND;
  let camX = 0;
  let camRoll = 0;
  let camBackOffset = 0;
  let camDip = 0;
  let camDipVel = 0;
  let empKickT = 0;
  let shake = 0;
  let trailAcc = 0;
  let raf = 0;
  let mountedEl: HTMLElement | null = null;
  let hudCb: ((hud: HudSnapshot) => void) | null = null;
  let overCb: ((result: RunResult) => void) | null = null;
  let lastHudEmit = 0;
  let tickErrorLogged = false;
  let needsDraw = true;

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => resize())
      : { observe() {}, disconnect() {} };

  function resize(): void {
    if (!mountedEl) return;
    const w = Math.max(1, mountedEl.clientWidth || 800);
    const h = Math.max(1, mountedEl.clientHeight || 600);
    renderer.setSize(w, h, false);
    needsDraw = true;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function disposeObject(obj: THREE.Object3D): void {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry?.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }

  function cullGroup(group: THREE.Group, cullZ: number): void {
    for (let i = group.children.length - 1; i >= 0; i--) {
      const child = group.children[i];
      const maxZ = Number(child.userData.maxZ ?? -Infinity);
      if (maxZ < cullZ) {
        group.remove(child);
        disposeObject(child);
      }
    }
  }

  function rebuildRoad(): void {
    while (roadCursor < z + TRACK_AHEAD) {
      const from = roadCursor;
      const to = roadCursor + TRACK_SEGMENT_LENGTH;
      if (pursuit) {
        roadGroup.add(createRoadChunk(from, to));
      } else {
        const zDef = getZoneAt(Math.max(0, from)).zone;
        roadGroup.add(
          createRoadChunk(from, to, {
            leftRail: zDef.railLeft,
            rightRail: zDef.railRight,
          }),
        );
      }
      roadCursor = to;
    }
    cullGroup(roadGroup, z - TRACK_BEHIND - 16);
  }

  function rebuildCity(): void {
    while (cityCursor < z + TRACK_AHEAD) {
      if (pursuit) {
        cityGroup.add(officeBlock(cityCursor, pursuit.finish));
      } else {
        const zDef = getZoneAt(Math.max(0, cityCursor)).zone;
        cityGroup.add(
          createCityBlocks(cityCursor, {
            primary: zDef.cityPrimary,
            secondary: zDef.citySecondary,
          }),
        );
      }
      cityCursor += 80;
    }
    cullGroup(cityGroup, z - TRACK_BEHIND - 40);
  }

  function rebuildPortals(): void {
    if (pursuit) return;
    while (nextPortalZ < z + TRACK_AHEAD) {
      const nextZone = getZoneAt(nextPortalZ).zone;
      const portal = createZonePortal(nextZone.rimColor, nextZone.accentColor);
      const ox = trackOffset(nextPortalZ);
      const heading = trackHeading(nextPortalZ);
      portal.position.set(ox, 0, nextPortalZ);
      portal.rotation.y = heading;
      scene.add(portal);
      portals.push({ mesh: portal, z: nextPortalZ });
      nextPortalZ += ZONE_LENGTH;
    }
    for (let i = portals.length - 1; i >= 0; i--) {
      if (portals[i].z < z - TRACK_BEHIND - 16) {
        scene.remove(portals[i].mesh);
        disposeObject(portals[i].mesh);
        portals.splice(i, 1);
      }
    }
  }

  function obstacleLateralX(obs: Obstacle): number {
    return obs.sweepX !== undefined ? obs.sweepX : laneToX(obs.lane);
  }

  function addObstacle(atZ: number, lane: number, kind: ObstacleKind): void {
    const mesh = createObstacleMesh(kind);
    scene.add(mesh);
    const obs: Obstacle = { mesh, z: atZ, lane, kind, scored: false, alive: true };
    if (kind === 'sweepDrone') {
      const targetLane = lane === 0 ? 1 : lane === 2 ? 1 : Math.random() < 0.5 ? 0 : 2;
      obs.startLane = lane;
      obs.targetLane = targetLane;
      obs.sweepX = laneToX(lane);
    } else if (kind === 'traffic') {
      obs.speedZ = baseSpeed * TRAFFIC_SPEED_RATIO;
      obs.slipstreamed = false;
    }
    placeObstacle(obs);
    obstacles.push(obs);
  }

  function addPickup(atZ: number, lane: number, kind: PickupKind): void {
    const mesh = kind === 'boost' ? createBoostRing() : createPowerupMesh(kind);
    scene.add(mesh);
    const p: Pickup = { mesh, z: atZ, lane, kind, alive: true };
    placePickup(p);
    pickups.push(p);
  }

  function placePickup(p: Pickup): void {
    const ox = trackOffset(p.z);
    const heading = trackHeading(p.z);
    const lx = Math.cos(heading);
    const lateral = laneToX(p.lane);
    p.mesh.position.set(ox + lx * lateral, 0, p.z);
    p.mesh.rotation.y = heading;
  }

  function placeFeature(f: TrackFeature): void {
    const ox = trackOffset(f.z);
    const heading = trackHeading(f.z);
    const lx = Math.cos(heading);
    const lateral = laneToX(f.lane);
    f.mesh.position.set(ox + lx * lateral, 0, f.z);
    f.mesh.rotation.y = heading;
  }

  function addFeature(atZ: number, lane: number, kind: FeatureKind, length = 14): void {
    const mesh = kind === 'chargeStrip' ? createChargeStrip(length) : createHoloRamp();
    scene.add(mesh);
    const f: TrackFeature = {
      mesh,
      z: atZ,
      lane,
      kind,
      length: kind === 'chargeStrip' ? length : 4.5,
      triggered: false,
      alive: true,
    };
    placeFeature(f);
    features.push(f);
  }

  function randomPowerup(): PowerupKind {
    const roll = Math.random();
    if (roll < 0.28) return 'shield';
    if (roll < 0.52) return 'magnet';
    if (roll < 0.78) return 'multiplier';
    return 'slowmo';
  }

  function maybeSpawnPickup(atZ: number, lane: number, chance: number): void {
    if (Math.random() > chance) return;
    // Mix nitro rings with run power-ups.
    if (Math.random() < 0.42) addPickup(atZ, lane, randomPowerup());
    else addPickup(atZ, lane, 'boost');
  }

  /** Wave patterns that force reading ahead: gate / zigzag / profile mix / bait / dynamic hazards. */
  function spawnObstacles(): void {
    if (pursuit) {
      while (
        patternStep < pursuit.marks.length &&
        pursuit.marks[patternStep].z < z + OBSTACLE_SPAWN_AHEAD
      ) {
        const mark = pursuit.marks[patternStep++];
        for (let lane = 0; lane < 3; lane++) {
          if (lane === mark.lane) continue;
          addObstacle(
            mark.z,
            lane,
            mark.action === 'jump'
              ? 'lowBarrier'
              : mark.action === 'dash'
                ? 'slideBar'
                : 'barrier',
          );
        }
      }
      return;
    }
    while (nextObstacleZ < z + OBSTACLE_SPAWN_AHEAD) {
      const progress = Math.min(1, nextObstacleZ / 700);
      const kind = pickObstacleKind(Math.random, progress);
      const wave = patternStep % 6;
      patternStep += 1;

      if (nextObstacleZ < EARLY_SAFE_Z) {
        // Opening stretch: strictly single-lane static obstacles with deterministic RNG order.
        addObstacle(nextObstacleZ, Math.random() < 0.5 ? 0 : 2, kind === 'slideBar' ? 'cone' : kind);
      } else {
        const spawnZone = getZoneAt(nextObstacleZ).zone;

        if (wave === 0) {
          // Gate: two lanes blocked, open lane holds either a charge strip or pickup.
          const open = Math.floor(Math.random() * 3);
          for (let L = 0; L < 3; L++) {
            if (L !== open) {
              const k = pickObstacleKind(Math.random, progress);
              addObstacle(nextObstacleZ, L, k);
            }
          }
          if (Math.random() < 0.32) {
            addFeature(nextObstacleZ + 6, open, 'chargeStrip', 14);
          } else {
            maybeSpawnPickup(nextObstacleZ + 6, open, 0.6 + progress * 0.2);
          }
        } else if (wave === 1) {
          if (Math.random() < spawnZone.trafficChance) {
            // Moving traffic convoy with slipstream opportunity + passing lane.
            const trafficLane = Math.floor(Math.random() * 3);
            const otherLane = (trafficLane + 1) % 3;
            const freeLane = (trafficLane + 2) % 3;
            addObstacle(nextObstacleZ, trafficLane, 'traffic');
            addObstacle(nextObstacleZ + 14, otherLane, pickObstacleKind(Math.random, progress));
            maybeSpawnPickup(nextObstacleZ + 18, freeLane, 0.55);
            nextObstacleZ += 30;
            continue;
          }
          // Zigzag singles — forces early lane commits.
          const start = Math.floor(Math.random() * 3);
          addObstacle(nextObstacleZ, start, pickObstacleKind(Math.random, progress));
          addObstacle(nextObstacleZ + 9, (start + 1) % 3, pickObstacleKind(Math.random, progress));
          addObstacle(nextObstacleZ + 18, (start + 2) % 3, pickObstacleKind(Math.random, progress));
          nextObstacleZ += 28;
          continue;
        } else if (wave === 2) {
          if (Math.random() < 0.36) {
            // Holo-ramp launch right over a dual-barrier wall (one exit lane stays open).
            const rampLane = Math.floor(Math.random() * 3);
            const wallLane = (rampLane + 1) % 3;
            addFeature(nextObstacleZ, rampLane, 'holoRamp');
            addObstacle(nextObstacleZ + 12, rampLane, 'highGate');
            addObstacle(nextObstacleZ + 12, wallLane, 'barrier');
            maybeSpawnPickup(nextObstacleZ + 19, rampLane, 0.7);
            nextObstacleZ += 26;
            continue;
          }
          // Profile read: jumpable in one lane, slideable in another, solid elsewhere.
          const jumpLane = Math.floor(Math.random() * 3);
          const slideLane = (jumpLane + 1) % 3;
          const solidLane = (jumpLane + 2) % 3;
          addObstacle(nextObstacleZ, jumpLane, Math.random() < 0.5 ? 'lowBarrier' : 'cone');
          addObstacle(nextObstacleZ + 5, slideLane, 'slideBar');
          addObstacle(nextObstacleZ + 11, solidLane, Math.random() < 0.5 ? 'highGate' : 'barrier');
          maybeSpawnPickup(nextObstacleZ + 16, jumpLane, 0.45);
          nextObstacleZ += 22;
          continue;
        } else if (wave === 3) {
          if (Math.random() < spawnZone.sweepChance) {
            // Lateral sweep-drone telegraph wave with open charge lane.
            const sweepLane = Math.floor(Math.random() * 3);
            addObstacle(nextObstacleZ, sweepLane, 'sweepDrone');
            const sideLane = sweepLane === 0 ? 2 : 0;
            if (Math.random() < 0.45) {
              addFeature(nextObstacleZ + 6, sideLane, 'chargeStrip', 14);
            } else {
              maybeSpawnPickup(nextObstacleZ + 8, sideLane, 0.6);
            }
          } else {
            // Twin stagger + open side bait.
            const a = Math.random() < 0.5 ? 0 : 2;
            addObstacle(nextObstacleZ, a, kind);
            addObstacle(nextObstacleZ, 1, kind === 'drone' ? 'cone' : kind);
            maybeSpawnPickup(nextObstacleZ + 8, a === 0 ? 2 : 0, 0.5);
          }
        } else if (wave === 4) {
          // Triple-lane pressure with staggered Z — must weave.
          const order = [0, 1, 2].sort(() => Math.random() - 0.5);
          addObstacle(
            nextObstacleZ,
            order[0],
            Math.random() < spawnZone.sweepChance * 0.5 ? 'sweepDrone' : 'barrier',
          );
          addObstacle(nextObstacleZ + 7, order[1], 'lowBarrier');
          addObstacle(nextObstacleZ + 14, order[2], 'slideBar');
          maybeSpawnPickup(nextObstacleZ + 20, order[0], 0.4);
          nextObstacleZ += 26;
          continue;
        } else {
          const blocked = Math.floor(Math.random() * 3);
          const laneKind: ObstacleKind =
            Math.random() < spawnZone.trafficChance
              ? 'traffic'
              : Math.random() < spawnZone.sweepChance * 0.6
                ? 'sweepDrone'
                : kind;
          addObstacle(nextObstacleZ, blocked, laneKind);
          const bait = (blocked + 1 + Math.floor(Math.random() * 2)) % 3;
          if (laneKind !== 'traffic' && Math.random() < 0.35) {
            addFeature(nextObstacleZ + 5, bait, 'chargeStrip', 14);
          } else {
            maybeSpawnPickup(nextObstacleZ + 4, bait, 0.85);
          }
          if (laneKind === 'traffic') {
            nextObstacleZ += 26;
            continue;
          }
        }
      }

      const earlyBonus = nextObstacleZ < EARLY_SAFE_Z + 80 ? 6 : 0;
      const gap = minGap + Math.random() * (maxGap - minGap) - progress * 9 + earlyBonus;
      nextObstacleZ += Math.max(9, gap);
    }
  }

  function placeObstacle(obs: Obstacle): void {
    const ox = trackOffset(obs.z);
    const heading = trackHeading(obs.z);
    const lx = Math.cos(heading);
    const lateral = obstacleLateralX(obs);
    obs.mesh.position.set(ox + lx * lateral, obs.mesh.position.y, obs.z);
    obs.mesh.rotation.y = heading;
    obs.mesh.visible = true;
  }

  function clearGroup(group: THREE.Group): void {
    while (group.children.length) {
      const c = group.children[0];
      group.remove(c);
      disposeObject(c);
    }
  }

  function clearTrails(): void {
    for (const t of trails) {
      scene.remove(t.mesh);
      disposeObject(t.mesh);
    }
    trails.length = 0;
  }

  function clearFeatures(): void {
    for (const f of features) {
      scene.remove(f.mesh);
      disposeObject(f.mesh);
    }
    features.length = 0;
  }

  function clearPortals(): void {
    for (const p of portals) {
      scene.remove(p.mesh);
      disposeObject(p.mesh);
    }
    portals.length = 0;
  }

  function clearVfx(): void {
    for (const r of empRings) {
      scene.remove(r.mesh);
      disposeObject(r.mesh);
    }
    empRings.length = 0;
    for (const s of debrisShards) {
      scene.remove(s.mesh);
      disposeObject(s.mesh);
    }
    debrisShards.length = 0;
  }

  function addOverclock(amount: number): void {
    if (overdriveT > 0 || amount <= 0) return;
    const zoneMul = pursuit ? 1 : currentZone.overclockMul;
    overclock = Math.min(OVERCLOCK_MAX, overclock + amount * chassis.overclockGainMul * zoneMul);
  }

  function spawnEmpRing(color: number, maxLife = 0.48): void {
    const ring = createEmpRing(color);
    const ox = trackOffset(z);
    const heading = trackHeading(z);
    const lx = Math.cos(heading);
    ring.position.set(ox + lx * laneBody.x, 0.35 + jumpHeight() * 0.45, z);
    ring.scale.setScalar(0.5);
    scene.add(ring);
    empRings.push({ mesh: ring, life: maxLife, maxLife });
  }

  function shatterColor(kind: ObstacleKind, inOverdrive: boolean, isSlam: boolean): number {
    if (inOverdrive) return 0xfacc15;
    if (isSlam) return 0xa3e635;
    const profile = collisionProfile(kind);
    if (profile === 'jumpable') return 0xfbbf24;
    if (profile === 'slideable') return 0x22d3ee;
    return kind === 'sweepDrone' ? 0xa855f7 : 0xf43f5e;
  }

  function spawnShatterDebris(origin: THREE.Vector3, color: number, count = 10): void {
    for (let i = 0; i < count; i++) {
      const shard = createDebrisShard(color);
      const side = i % 2 === 0 ? 1 : -1;
      shard.position.set(
        origin.x + (Math.random() - 0.5) * 0.85,
        Math.max(0.35, origin.y + 0.55 + Math.random() * 0.55),
        origin.z + (Math.random() - 0.5) * 0.65,
      );
      scene.add(shard);
      debrisShards.push({
        mesh: shard,
        vx: side * (5.5 + Math.random() * 7.5),
        vy: 4.4 + Math.random() * 4.8,
        vz: (Math.random() - 0.3) * 6.0,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        life: 0.65,
        maxLife: 0.65,
      });
    }
  }

  function shatterObstacle(
    obs: Obstacle,
    inOverdrive: boolean,
    isSlam = false,
    silentSound = false,
  ): void {
    obs.alive = false;
    obs.scored = true;
    obs.mesh.visible = false;
    const shardCol = shatterColor(obs.kind, inOverdrive, isSlam);
    spawnShatterDebris(obs.mesh.position, shardCol, inOverdrive ? 12 : 9);
    registerSmash(score, inOverdrive, isSlam);
    if (!silentSound) playSmash(score.combo);
    if (inOverdrive) {
      overdriveSmashes += 1;
      const ext = Math.min(OVERDRIVE_SMASH_EXTEND, OVERDRIVE_MAX_EXTEND - overdriveExtendUsed);
      if (ext > 0) {
        overdriveT += ext;
        overdriveExtendUsed += ext;
      }
      shake = Math.max(shake, 0.22);
      haptic('impact', 0.65);
    } else if (isSlam) {
      addOverclock(SLAM_SHATTER_CHARGE);
    }
  }

  function triggerOverclock(): boolean {
    if (phase !== 'running' || overdriveT > 0 || overclock < EMP_COST) return false;
    if (!pursuit && overclock >= OVERDRIVE_COST) {
      overclock = 0;
      overdriveT = OVERDRIVE_DURATION;
      overdriveExtendUsed = 0;
      registerOverdrive(score);
      spawnEmpRing(0xfacc15, 0.52);
      shake = Math.max(shake, 0.35);
      haptic('success', 0.9);
      emitHud(true);
      return true;
    }
    overclock = Math.max(0, overclock - EMP_COST);
    registerEmp(score);
    spawnEmpRing(0x22d3ee, 0.48);
    let shattered = 0;
    for (const obs of obstacles) {
      if (!obs.alive) continue;
      const dz = obs.z - z;
      if (dz >= -1.5 && dz <= EMP_RANGE_Z) {
        shatterObstacle(obs, false, false, shattered >= 2);
        shattered += 1;
      }
    }
    if (chassis.empSlowmoSec > 0) {
      slowmoT = Math.max(slowmoT, chassis.empSlowmoSec);
    }
    if (pursuit) {
      applyPursuitEmp(pursuit, z, speed);
    }
    empKickT = 0.3;
    shake = Math.max(shake, 0.32);
    haptic('impact', 0.85);
    emitHud(true);
    return true;
  }

  function resetRun(): void {
    if (config.pursuit) pursuit = startPursuit(contractId);
    currentZoneInfo = getZoneAt(0);
    currentZone = currentZoneInfo.zone;
    currentZoneNumber = 0;
    nextPortalZ = ZONE_LENGTH;
    if (!pursuit) {
      if (scene.background instanceof THREE.Color) {
        scene.background.setHex(currentZone.skyColor);
      } else {
        scene.background = new THREE.Color(currentZone.skyColor);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(currentZone.fogColor);
      }
    }

    z = 0;
    speed = baseSpeed;
    boostT = 0;
    jumpT = 0;
    superJump = false;
    dashT = 0;
    dashCd = 0;
    dashIframeT = 0;
    shieldIframeT = 0;
    hitstopT = 0;
    jumpBufferT = 0;
    dashBufferT = 0;
    nearMissSpeed = 0;
    shieldCharges =
      !pursuit && upgrades.startShield > 0 && !chassis.disableStartShield ? 1 : 0;
    magnetT = 0;
    multiplierT = 0;
    slowmoT = 0;
    shieldFlashT = 0;
    overclock = 0;
    overdriveT = 0;
    overdriveExtendUsed = 0;
    overdriveSmashes = 0;
    slipstreaming = false;
    slipstreamTimer = 0;
    slipstreamSpeed = 0;
    onChargeStrip = false;
    laneBody = createLaneBody(1);
    score = createScoreState(difficulty, upgrades, chassis);
    score.scorePowerMul = 1;
    result = null;
    phase = 'running';
    needsDraw = true;
    nextObstacleZ = FIRST_OBSTACLE_Z;
    patternStep = 0;
    roadCursor = -TRACK_BEHIND;
    cityCursor = -TRACK_BEHIND;
    shake = 0;
    trailAcc = 0;
    camX = trackOffset(0);
    camRoll = 0;
    camBackOffset = 0;
    camDip = 0;
    camDipVel = 0;
    empKickT = 0;
    camera.fov = 62;
    camera.updateProjectionMatrix();
    tickErrorLogged = false;
    shieldMesh.visible = shieldCharges > 0;
    if (overdriveAuraMesh) overdriveAuraMesh.visible = false;
    airstrikeReticle.visible = false;

    for (const obs of obstacles) {
      scene.remove(obs.mesh);
      disposeObject(obs.mesh);
    }
    obstacles.length = 0;
    for (const p of pickups) {
      scene.remove(p.mesh);
      disposeObject(p.mesh);
    }
    pickups.length = 0;
    clearFeatures();
    clearPortals();
    clearTrails();
    clearVfx();
    clearGroup(roadGroup);
    clearGroup(cityGroup);
    rebuildRoad();
    rebuildCity();
    rebuildPortals();
    spawnObstacles();
    updateSkyBackdrop(0);
    engineAudio.start();
    clock.start();
    emitHud(true);
  }

  const _camUp = new THREE.Vector3();
  const _tmpColor = new THREE.Color();

  function jumpHeight(): number {
    if (jumpT <= 0) return 0;
    const dur = superJump ? RAMP_JUMP_DURATION : JUMP_DURATION;
    const height = (superJump ? RAMP_JUMP_HEIGHT : JUMP_HEIGHT) * chassis.jumpHeightMul;
    const t = 1 - jumpT / dur;
    return Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * height;
  }

  function updateSkyBackdrop(dt: number): void {
    skyBackdrop?.update({
      z,
      dt,
      speed,
      maxSpeed,
      overdrive: overdriveT > 0,
      dashing: dashT > 0,
      boosting: boostT > 0,
      skyColor: currentZone.skyColor,
      rimColor: currentZone.rimColor,
      accentColor: currentZone.accentColor,
      zoneIndex: currentZoneInfo.index,
    });
  }

  function updateCamera(dt: number): void {
    const ox = trackOffset(z);
    const slope = trackSlope(z);
    const curv = trackCurvature(z);

    if (!pursuit) {
      const lerpAlpha = Math.min(1, dt * 2.4);
      if (scene.fog instanceof THREE.FogExp2) {
        _tmpColor.setHex(currentZone.fogColor);
        scene.fog.color.lerp(_tmpColor, lerpAlpha);
      }
      if (scene.background instanceof THREE.Color) {
        _tmpColor.setHex(currentZone.skyColor);
        scene.background.lerp(_tmpColor, lerpAlpha);
      }
    }

    if (empKickT > 0 && dt > 0) {
      empKickT = Math.max(0, empKickT - dt);
    }

    // Critically-damped vertical suspension spring for jump landing & air-slam dip
    if (dt > 0 && (camDip !== 0 || camDipVel !== 0)) {
      const stepDt = Math.min(dt, 0.05);
      const acc = -120 * camDip - 20 * camDipVel;
      camDipVel += acc * stepDt;
      camDip = THREE.MathUtils.clamp(camDip + camDipVel * stepDt, -0.55, 0.25);
      if (Math.abs(camDip) < 0.001 && Math.abs(camDipVel) < 0.001) {
        camDip = 0;
        camDipVel = 0;
      }
    }

    const speedFrac = THREE.MathUtils.clamp(
      (speed - baseSpeed) / Math.max(1, maxSpeed - baseSpeed),
      0,
      1,
    );
    const empPunch = empKickT > 0 ? Math.min(1, empKickT / 0.3) : 0;
    const kickForward = Math.max(score.nearMissFlash, empPunch) * 0.55;
    const surgeBack =
      overdriveT > 0
        ? 1.2
        : Math.min(
            1.2,
            speedFrac * 0.3 +
              (boostT > 0 ? 0.65 : 0) +
              (dashT > 0 ? 0.85 : 0) +
              (slipstreaming ? 0.25 : 0),
          );
    const targetBackOffset = surgeBack - kickForward;
    camBackOffset += (targetBackOffset - camBackOffset) * Math.min(1, 9 * dt);

    const curvScale = pursuit ? 1 : currentZone.curvatureMul;
    const targetCamX = ox + laneBody.x * 0.35 - slope * 4 * CAMERA_SWAY_GAIN;
    camX += (targetCamX - camX) * Math.min(1, CAMERA_FOLLOW * dt);
    const targetRoll = THREE.MathUtils.clamp(
      -curv * 18 * CAMERA_ROLL_GAIN * curvScale - laneBody.vx * 0.015,
      -0.24,
      0.24,
    );
    camRoll += (targetRoll - camRoll) * Math.min(1, 8 * dt);

    const camZ = z - (CAMERA_BACK + camBackOffset);
    const camY = CAMERA_HEIGHT + Math.abs(laneBody.vx) * 0.02 + jumpHeight() * 0.35 + camDip;
    const shakeX = (Math.random() - 0.5) * shake;
    const shakeY = (Math.random() - 0.5) * shake * 0.5;

    camera.position.set(camX + shakeX, camY + shakeY, camZ);
    camera.up.set(0, 1, 0);
    const lookX = trackOffset(z + CAMERA_LOOK_AHEAD) + laneBody.x * 0.2;
    camera.lookAt(
      lookX,
      CAMERA_LOOK_Y + jumpHeight() * 0.2 + camDip * 0.45,
      z + CAMERA_LOOK_AHEAD,
    );
    _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    if (_camUp.y < 0) {
      camera.rotateZ(Math.PI);
    }
    camera.rotateZ(camRoll);

    // Dynamic camera FOV warp interpolation scaling smoothly with speed, actions, and near-miss punch
    const sustainedFov = Math.min(
      78.5,
      62 +
        speedFrac * 6.5 +
        (overdriveT > 0 ? 9.5 : 0) +
        (boostT > 0 ? 4.5 : 0) +
        (dashT > 0 ? 5.5 : 0) +
        (slipstreaming ? 2 : 0) +
        (isFever(score.combo) ? 2 : 0),
    );
    const targetFov = Math.min(81, sustainedFov + score.nearMissFlash * 2.5);
    if (Math.abs(camera.fov - targetFov) > 0.04) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, 10 * dt);
      camera.updateProjectionMatrix();
    }

    rim.position.set(ox + laneBody.x, 2.5 + jumpHeight(), z + 2);
    accent.position.set(ox - laneBody.x * 0.4, 3.2 + jumpHeight() * 0.5, z - 3);
    const flashBoost = score.nearMissFlash * 2.8;
    if (overdriveT > 0) {
      rim.color.setHex(0xfacc15);
      accent.color.setHex(0xf472b6);
      rim.intensity = 3.6 + flashBoost;
      accent.intensity = 2.6 + flashBoost * 0.6;
    } else if (isFever(score.combo)) {
      rim.color.setHex(0xf472b6);
      accent.color.setHex(pursuit ? 0xf472b6 : currentZone.accentColor);
      rim.intensity = 3.2 + flashBoost;
      accent.intensity = 2.4 + flashBoost * 0.6;
    } else if (multiplierT > 0) {
      rim.color.setHex(0xf0abfc);
      rim.intensity = 2.6 + flashBoost;
      accent.intensity = 1.8;
    } else if (slowmoT > 0) {
      rim.color.setHex(0xa3e635);
      rim.intensity = 2.4 + flashBoost;
      accent.intensity = 1.4;
    } else if (dashT > 0 || boostT > 0) {
      rim.color.setHex(0x67e8f9);
      rim.intensity = 2.8 + flashBoost;
      accent.intensity = 1.9;
    } else {
      rim.color.setHex(pursuit ? 0x22d3ee : currentZone.rimColor);
      accent.color.setHex(pursuit ? 0xf472b6 : currentZone.accentColor);
      rim.intensity = 2.1 + flashBoost;
      accent.intensity = 1.25 + flashBoost * 0.35;
    }
    ground.position.set(ox, -0.05, z);
  }

  function spawnTrail(dt: number): void {
    trailAcc += dt;
    const hot = dashT > 0 || boostT > 0 || overdriveT > 0 || isFever(score.combo);
    const rate = hot ? 0.016 : 0.04;
    if (trailAcc < rate) return;
    trailAcc = 0;
    const burst = hot ? 2 : 1;
    const ox = trackOffset(z);
    const heading = trackHeading(z);
    const lx = Math.cos(heading);
    const fxColor = overdriveT > 0 ? 0xfacc15 : trailColor;
    for (let i = 0; i < burst; i++) {
      const spark = createTrailSpark(fxColor);
      spark.position.set(
        ox + lx * laneBody.x + (Math.random() - 0.5) * (hot ? 0.55 : 0.35),
        0.35 + jumpHeight() * 0.4 + Math.random() * 0.15,
        z - 1.15 - Math.random() * 0.55,
      );
      spark.rotation.y = heading;
      spark.scale.setScalar(hot ? 1.15 + Math.random() * 0.35 : 1);
      scene.add(spark);
      const life = dashT > 0 || overdriveT > 0 ? 0.55 : hot ? 0.42 : 0.32;
      trails.push({ mesh: spark, life, maxLife: life });
    }
    if (dashT > 0 || boostT > 0 || overdriveT > 0) {
      const ribbon = createAfterimageRibbon(fxColor);
      const flank = (Math.random() < 0.5 ? -1 : 1) * 0.52;
      ribbon.position.set(
        ox + lx * (laneBody.x + flank),
        0.36 + jumpHeight() * 0.5,
        z - 1.75,
      );
      ribbon.rotation.y = heading;
      scene.add(ribbon);
      const life = overdriveT > 0 ? 0.34 : 0.26;
      trails.push({ mesh: ribbon, life, maxLife: life });
    }
  }

  function updateTrails(dt: number): void {
    for (let i = trails.length - 1; i >= 0; i--) {
      const t = trails[i];
      t.life -= dt;
      const mat = t.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.max(0, (t.life / t.maxLife) * 0.9);
      t.mesh.scale.z = 1 + (t.maxLife - t.life) * 1.4;
      if (t.life <= 0) {
        scene.remove(t.mesh);
        disposeObject(t.mesh);
        trails.splice(i, 1);
      }
    }
  }

  function updateVfx(dt: number): void {
    for (let i = empRings.length - 1; i >= 0; i--) {
      const r = empRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        scene.remove(r.mesh);
        disposeObject(r.mesh);
        empRings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const scale = 0.5 + progress * 13.5;
      r.mesh.scale.setScalar(scale);
      const mat = r.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.max(0, 0.92 * (1 - progress));
    }
    for (let i = debrisShards.length - 1; i >= 0; i--) {
      const s = debrisShards[i];
      s.life -= dt;
      if (s.life <= 0) {
        scene.remove(s.mesh);
        disposeObject(s.mesh);
        debrisShards.splice(i, 1);
        continue;
      }
      s.vy -= 18 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.08, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.y += s.ry * dt;
      const mat = s.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.max(0, 0.95 * (s.life / s.maxLife));
    }
  }

  function updateAirstrikeReticle(dt: number): void {
    if (pursuit && pursuit.airstrikeLane !== null && phase === 'running') {
      const retZ = z + 5.5;
      const ox = trackOffset(retZ);
      const heading = trackHeading(retZ);
      const lx = Math.cos(heading);
      const lateral = laneToX(pursuit.airstrikeLane);
      airstrikeReticle.visible = true;
      airstrikeReticle.position.set(ox + lx * lateral, 0, retZ);
      airstrikeReticle.rotation.y = heading;
      const spin = airstrikeReticle.userData.spin as THREE.Object3D | undefined;
      if (spin) spin.rotation.y += dt * 4.5;
      const progress =
        pursuit.airstrikeWarnSec > 0
          ? Math.max(0, Math.min(1, 1 - pursuit.airstrikeTimer / pursuit.airstrikeWarnSec))
          : 0;
      const pulse = 0.85 + Math.sin(performance.now() * 0.025) * 0.12 + progress * 0.28;
      airstrikeReticle.scale.set(pulse, 1, pulse);
    } else {
      airstrikeReticle.visible = false;
    }
  }

  function updateCar(dt: number): void {
    stepLaneBody(laneBody, dt, chassis.laneDampingBonus);
    const ox = trackOffset(z);
    const heading = trackHeading(z);
    const lx = Math.cos(heading);
    const crouch = dashT > 0 ? -0.35 : 0;
    const nowMs = performance.now();
    const y = 0.02 + jumpHeight() + crouch + Math.sin(nowMs * 0.01) * 0.03;
    car.position.set(ox + lx * laneBody.x, y, z);
    car.rotation.set(dashT > 0 ? 0.18 : 0, heading, laneBodyRoll(laneBody));
    const scaleBoost = boostT > 0 || dashT > 0 || overdriveT > 0 ? 1.06 : 1;
    car.scale.setScalar(scaleBoost);

    // Animate plasma thruster flames based on speed & active boost/dash/overdrive.
    const speedRatio = Math.max(0, Math.min(1.4, speed / Math.max(1, maxSpeed)));
    const flameBase =
      0.65 +
      speedRatio * 0.55 +
      (boostT > 0 ? 0.65 : 0) +
      (dashT > 0 ? 0.85 : 0) +
      (overdriveT > 0 ? 0.95 : 0);
    for (let i = 0; i < thrusterMeshes.length; i++) {
      const flame = thrusterMeshes[i];
      const flicker = 1 + Math.sin(nowMs * 0.045 + i * 1.7) * 0.16;
      flame.scale.set(
        overdriveT > 0 ? 1.25 : 1,
        overdriveT > 0 ? 1.25 : 1,
        flameBase * flicker,
      );
    }

    if (overdriveAuraMesh) {
      overdriveAuraMesh.visible = overdriveT > 0;
      if (overdriveT > 0) {
        overdriveAuraMesh.rotation.y += dt * 3.8;
        overdriveAuraMesh.rotation.x += dt * 1.9;
        const pulse = 1 + Math.sin(nowMs * 0.018) * 0.08;
        overdriveAuraMesh.scale.setScalar(pulse);
      }
    }

    shieldMesh.visible = shieldCharges > 0 || shieldFlashT > 0;
    if (shieldFlashT > 0) {
      const mat = shieldMesh.material as THREE.MeshStandardMaterial;
      mat.opacity = 0.15 + 0.35 * (shieldFlashT / SHIELD_FLASH_SEC);
    } else if (shieldCharges > 0) {
      const mat = shieldMesh.material as THREE.MeshStandardMaterial;
      mat.opacity = 0.18 + Math.sin(nowMs * 0.006) * 0.06;
    }
    spawnTrail(dt);
  }

  function updateFeatures(dt: number): void {
    let ridingStrip = false;
    for (const f of features) {
      if (!f.alive) continue;
      const dz = Math.abs(f.z - z);
      const lateral = Math.abs(laneBody.x - laneToX(f.lane));
      if (f.kind === 'chargeStrip') {
        if (dz < f.length * 0.5 && lateral < 1.15 && jumpT <= 0) {
          ridingStrip = true;
          addOverclock(CHARGE_STRIP_PER_SEC * dt);
        }
      } else if (f.kind === 'holoRamp') {
        if (!f.triggered && dz < 2.2 && lateral < 1.15 && jumpT <= 0) {
          f.triggered = true;
          jumpT = RAMP_JUMP_DURATION;
          superJump = true;
          registerRamp(score);
          shake = Math.max(shake, 0.18);
          haptic('tap', 0.6);
        }
      }
    }
    onChargeStrip = ridingStrip;
    for (let i = features.length - 1; i >= 0; i--) {
      if (!features[i].alive || features[i].z + features[i].length * 0.5 < z - OBSTACLE_DESPAWN_BEHIND) {
        scene.remove(features[i].mesh);
        disposeObject(features[i].mesh);
        features.splice(i, 1);
      }
    }
  }

  function absorbsHit(kind: ObstacleKind): boolean {
    if (shieldIframeT > 0) return true;
    if (dashCanBypassObstacle(kind) && dashIframeT > 0) {
      return true;
    }
    if (shieldCharges > 0) {
      shieldCharges -= 1;
      shieldFlashT = SHIELD_FLASH_SEC;
      shake = Math.max(shake, 0.35);
      shieldIframeT = 0.45;
      hitstopT = HITSTOP_DURATION;
      haptic('impact', 0.8);
      return true;
    }
    return false;
  }

  function hitsObstacle(obs: Obstacle): boolean {
    if (superJump && jumpHeight() > 1.35) return false;
    return engineHitsObstacle(obs.kind, {
      jumping: jumpT > 0.08,
      dashing: dashT > 0.05,
    });
  }

  const obstacleRear = -1.05;
  function updateObstacles(dt: number): void {
    let frameSlipstream = false;
    for (const obs of obstacles) {
      if (!obs.alive) continue;
      if (obs.kind === 'traffic') {
        obs.z += (obs.speedZ ?? baseSpeed * TRAFFIC_SPEED_RATIO) * dt;
        placeObstacle(obs);
      }
      if ((obs.kind === 'drone' || obs.kind === 'sweepDrone') && obs.mesh.userData.spin) {
        (obs.mesh.userData.spin as THREE.Object3D).rotation.z += dt * 6;
        obs.mesh.position.y = 0.15 + Math.sin(performance.now() * 0.004 + obs.z) * 0.12;
      }

      const dz = obs.z - z;

      if (obs.kind === 'sweepDrone' && obs.startLane !== undefined && obs.targetLane !== undefined) {
        const arrow = obs.mesh.userData.arrowMesh as THREE.Object3D | undefined;
        if (dz < 58 && dz > 16) {
          if (arrow) {
            arrow.visible = true;
            // Lane 0 is +X, lane 2 is -X; arrowMesh points along +X by default.
            arrow.scale.x = obs.targetLane < obs.startLane ? 1 : -1;
          }
          if (dz <= 36) {
            const rawT = (36 - dz) / 20;
            const t = Math.max(0, Math.min(1, rawT));
            const smooth = t * t * (3 - 2 * t);
            const fromX = laneToX(obs.startLane);
            const toX = laneToX(obs.targetLane);
            obs.sweepX = fromX + (toX - fromX) * smooth;
            placeObstacle(obs);
          }
        } else if (dz <= 16) {
          if (arrow) arrow.visible = false;
          obs.lane = obs.targetLane;
          obs.sweepX = laneToX(obs.targetLane);
          placeObstacle(obs);
        } else if (arrow) {
          arrow.visible = false;
        }
      }

      // Slipstream draft behind moving traffic
      if (
        obs.kind === 'traffic' &&
        dz > 2.2 &&
        dz < 22 &&
        Math.abs(laneBody.x - obstacleLateralX(obs)) < 1.15
      ) {
        frameSlipstream = true;
        slipstreamTimer += dt;
        addOverclock(SLIPSTREAM_CHARGE_PER_SEC * dt);
        if (slipstreamTimer >= 0.45 && !obs.slipstreamed) {
          obs.slipstreamed = true;
          registerSlipstreamToast(score);
        }
      }

      const frontHit = obs.kind === 'traffic' ? 1.85 : 1.25;
      const rearHit = obs.kind === 'traffic' ? -1.65 : obstacleRear;

      if (dz < frontHit && dz > rearHit) {
        const carX = trackOffset(z) + laneBody.x;
        const obsX = trackOffset(obs.z) + obstacleLateralX(obs);
        if (Math.abs(carX - obsX) < 1.15 && hitsObstacle(obs)) {
          if (overdriveT > 0) {
            shatterObstacle(obs, true, false);
            continue;
          }
          if (pursuit && !(dashCanBypassObstacle(obs.kind) && dashIframeT > 0)) {
            if (!pursuit.contact) {
              pursuit.contact = true;
              breakCombo(score);
              shake = 0.35;
              haptic('impact', 0.7);
            }
          } else if (!absorbsHit(obs.kind)) {
            triggerCrash();
            return;
          }
          obs.alive = false;
          obs.mesh.visible = false;
          obs.scored = true;
        }
      }
      if (!obs.scored && dz <= rearHit) {
        obs.scored = true;
        const lateral = Math.abs(laneBody.x - obstacleLateralX(obs));
        // Active lane-switching velocity or same-lane obstacle jump/dash clearance
        const isSwerving = Math.abs(laneBody.vx) > 0.6;
        const isActionClear = lateral < 1.2 && (jumpT > 0 || dashT > 0);
        if (lateral < nearMissWin && (isSwerving || isActionClear)) {
          const perfect = lateral < perfectMissWin;
          registerNearMiss(score, perfect);
          addOverclock(perfect ? PERFECT_MISS_CHARGE : NEAR_MISS_CHARGE);
          nearMissSpeed = Math.min(14, nearMissSpeed + NEAR_MISS_SPEED_BONUS);
          shake = Math.max(shake, perfect ? 0.28 : 0.16);
          haptic(perfect ? 'success' : 'tap', perfect ? 0.75 : 0.45);
        }
      }
    }

    slipstreaming = frameSlipstream;
    if (slipstreaming) {
      slipstreamSpeed = Math.min(SLIPSTREAM_SPEED_BONUS, slipstreamSpeed + 18 * dt);
    } else {
      slipstreamTimer = 0;
      slipstreamSpeed = Math.max(0, slipstreamSpeed - 14 * dt);
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      if (obstacles[i].z < z - OBSTACLE_DESPAWN_BEHIND || !obstacles[i].alive) {
        scene.remove(obstacles[i].mesh);
        disposeObject(obstacles[i].mesh);
        obstacles.splice(i, 1);
      }
    }
  }

  function applyPowerup(kind: PowerupKind): void {
    registerPowerupPickup(score, kind);
    if (kind === 'shield') {
      shieldCharges = Math.min(2, shieldCharges + 1);
    } else if (kind === 'magnet') {
      magnetT = powerDur;
    } else if (kind === 'multiplier') {
      multiplierT = powerDur;
      score.scorePowerMul = MULTIPLIER_POWER;
    } else if (kind === 'slowmo') {
      slowmoT = powerDur * 0.85;
    }
  }

  function updatePickups(dt: number): void {
    const baseMagR = magnetRange(upgrades.magnetBonus, magnetT > 0);
    const magR = overdriveT > 0 ? Math.max(9.0, baseMagR) : baseMagR;
    for (const p of pickups) {
      if (!p.alive) continue;
      if (p.mesh.userData.spin) {
        (p.mesh.userData.spin as THREE.Object3D).rotation.z += dt * 4;
      }
      p.mesh.position.y = Math.sin(performance.now() * 0.006 + p.z) * 0.15;
      if (magR > 0) {
        const dz = p.z - z;
        const carX = trackOffset(z) + laneBody.x;
        const pX = trackOffset(p.z) + laneToX(p.lane);
        const dist = Math.hypot(dz, carX - pX);
        if (dist < magR && dist > 0.2) {
          // Pull along track toward the car; snap lane if close enough laterally.
          p.z += ((z + 0.5 - p.z) / dist) * Math.min(22, 48 * dt);
          if (Math.abs(carX - pX) < magR * 0.85) {
            p.lane = laneBody.targetLane;
          }
          placePickup(p);
        }
      }
      const dz = p.z - z;
      if (dz < 1.1 && dz > -0.8) {
        const carX = trackOffset(z) + laneBody.x;
        const pX = trackOffset(p.z) + laneToX(p.lane);
        if (Math.abs(carX - pX) < 1.35) {
          p.alive = false;
          p.mesh.visible = false;
          if (p.kind === 'boost') {
            registerBoostPickup(score);
            boostT = BOOST_DURATION;
            shake = Math.max(shake, 0.1);
            haptic('tap', 0.5);
          } else {
            applyPowerup(p.kind);
            shake = Math.max(shake, 0.12);
            haptic('place', 0.55);
          }
        }
      }
    }
    for (let i = pickups.length - 1; i >= 0; i--) {
      if (!pickups[i].alive || pickups[i].z < z - OBSTACLE_DESPAWN_BEHIND) {
        scene.remove(pickups[i].mesh);
        disposeObject(pickups[i].mesh);
        pickups.splice(i, 1);
      }
    }
  }

  function triggerCrash(escaped = false): void {
    if (phase !== 'running') return;
    phase = 'over';
    engineAudio.stop();
    airstrikeReticle.visible = false;
    if (!escaped) {
      shake = 0.55;
      boostT = 0;
      overdriveT = 0;
      hitstopT = HITSTOP_DURATION;
      haptic('error');
      breakCombo(score);
    }
    const credits =
      creditsFromRun({
        score: score.score,
        avoids: score.avoids,
        pickups: score.pickups,
        powerups: score.powerups,
      }) +
      overdriveSmashes * chassis.overdriveCreditBonus;
    result = finalizeRun(score, credits, !pursuit, pursuit?.contractId);
    if (pursuit) {
      const stars = escaped ? pursuitStars(pursuit) : 0;
      result.escape = {
        stars,
        grazes: pursuit.grazes,
        hits: pursuit.hits,
        gap: Math.ceil(pursuit.gap),
      };
      if (stars) pursuitContractRecord(pursuit.contractId, difficulty, stars);
    }
    overCb?.(result);
    emitHud(true);
  }

  function executeDash(): void {
    const midJump = jumpT > 0;
    dashT = DASH_DURATION;
    dashIframeT = DASH_IFRAME;
    dashCd = dashCdMax;
    registerDash(score);
    if (midJump) {
      // Pressing dash mid-jump cancels float into a fast-fall air-slam shockwave
      jumpT = 0;
      superJump = false;
      camDipVel = Math.min(camDipVel, -11.4);
      spawnEmpRing(0xa3e635, 0.4);
      const laneRange = chassis.slamAdjacent ? 1 : 0;
      let slammed = 0;
      for (const obs of obstacles) {
        if (!obs.alive || !isSmashableBySlam(obs.kind)) continue;
        const dz = obs.z - z;
        if (dz >= -2 && dz <= 11 && Math.abs(obs.lane - laneBody.targetLane) <= laneRange) {
          shatterObstacle(obs, overdriveT > 0, true, slammed >= 2);
          slammed += 1;
        }
      }
      if (slammed === 0) playSlam();
      shake = Math.max(shake, slammed > 0 ? 0.34 : 0.24);
      haptic('impact', slammed > 0 ? 0.85 : 0.6);
    } else {
      shake = Math.max(shake, 0.12);
      haptic('tap', 0.4);
    }
  }

  function snapshot() {
    const hud = toHud(score, speed, boostT, hudExtras());
    if (pursuit) hud.pursuit = pursuitHud(pursuit, z, speed, laneBody.targetLane);
    return hud;
  }

  function hudExtras() {
    return {
      dashCd,
      dashReady: dashCd <= 0 && phase === 'running',
      jumpAir: jumpT > 0,
      shake,
      powers: {
        shield: shieldCharges > 0,
        magnet: magnetT,
        multiplier: multiplierT,
        slowmo: slowmoT,
      },
      overclock,
      empReady: phase === 'running' && overdriveT <= 0 && overclock >= EMP_COST,
      overdriveReady:
        phase === 'running' && !pursuit && overdriveT <= 0 && overclock >= OVERDRIVE_COST,
      overdriveT,
      overdriveMax: OVERDRIVE_DURATION + overdriveExtendUsed,
      slipstreaming,
      zoneId: currentZone.id,
      zoneName: currentZone.name,
      zoneLoop: currentZoneInfo.loop,
      airstrikeWarn:
        pursuit && pursuit.airstrikeLane !== null && pursuit.airstrikeWarnSec > 0
          ? {
              lane: pursuit.airstrikeLane,
              progress: Math.max(
                0,
                Math.min(1, 1 - pursuit.airstrikeTimer / pursuit.airstrikeWarnSec),
              ),
            }
          : null,
    };
  }

  function emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - lastHudEmit < 50) return;
    lastHudEmit = now;
    hudCb?.(snapshot());
  }

  function tickPowers(dt: number): void {
    if (magnetT > 0) magnetT = Math.max(0, magnetT - dt);
    if (multiplierT > 0) {
      multiplierT = Math.max(0, multiplierT - dt);
      if (multiplierT <= 0) score.scorePowerMul = 1;
    }
    if (slowmoT > 0) slowmoT = Math.max(0, slowmoT - dt);
    if (overdriveT > 0) overdriveT = Math.max(0, overdriveT - dt);
    if (shieldFlashT > 0) shieldFlashT = Math.max(0, shieldFlashT - dt);
    if (jumpT > 0) {
      jumpT = Math.max(0, jumpT - dt);
      if (jumpT <= 0) {
        camDipVel = Math.min(camDipVel, superJump ? -8.4 : -5.4);
        superJump = false;
      }
    }
    if (dashT > 0) dashT = Math.max(0, dashT - dt);
    if (dashCd > 0) dashCd = Math.max(0, dashCd - dt);
    if (dashIframeT > 0) dashIframeT = Math.max(0, dashIframeT - dt);
    if (shieldIframeT > 0) shieldIframeT = Math.max(0, shieldIframeT - dt);
    if (nearMissSpeed > 0) {
      nearMissSpeed = Math.max(0, nearMissSpeed - NEAR_MISS_SPEED_DECAY * dt);
    }

    // Process buffered inputs
    if (jumpBufferT > 0) {
      jumpBufferT = Math.max(0, jumpBufferT - dt);
      if (jumpT <= 0 && dashT <= 0) {
        superJump = false;
        jumpT = JUMP_DURATION;
        jumpBufferT = 0;
      }
    }
    if (dashBufferT > 0) {
      dashBufferT = Math.max(0, dashBufferT - dt);
      if (dashCd <= 0 && dashT <= 0) {
        executeDash();
        dashBufferT = 0;
      }
    }
  }

  // At maximum boost a 50ms frame travels nearly 5m, enough to skip
  // both a 2.3m obstacle and a 1.9m pickup window. Sample at most 1/60s apart.
  function advanceRun(rawDt: number): void {
    const steps = Math.ceil(rawDt * 60);
    if (steps <= 0) return;
    const slice = rawDt / steps;
    for (let i = 0; i < steps && phase === 'running'; i++) {
      if (hitstopT > 0) {
        hitstopT = Math.max(0, hitstopT - slice);
        continue;
      }
      const dt = slowmoT > 0 ? slice * SLOWMO_SCALE : slice;
      if (boostT > 0) boostT = Math.max(0, boostT - slice);
      tickPowers(slice);
      const feverBonus = isFever(score.combo) ? 4 : 0;
      const dashBonus = dashT > 0 ? DASH_SPEED_BONUS : 0;
      const overdriveBonus = overdriveT > 0 ? OVERDRIVE_SPEED_BONUS : 0;
      const chargeBonus = onChargeStrip ? 6 : 0;
      speed = Math.min(
        maxSpeed +
          (boostT > 0 ? 8 : 0) +
          dashBonus * 0.35 +
          overdriveBonus +
          slipstreamSpeed * 0.6 +
          chargeBonus * 0.5,
        baseSpeed +
          z * SPEED_RAMP_PER_METER +
          (boostT > 0 ? BOOST_SPEED : 0) +
          feverBonus +
          nearMissSpeed +
          dashBonus +
          overdriveBonus +
          slipstreamSpeed +
          chargeBonus,
      );
      const step = pursuit ? Math.min(pursuit.finish - z, speed * dt) : speed * dt;
      z += step;

      if (!pursuit) {
        const nextInfo = getZoneAt(z);
        currentZoneInfo = nextInfo;
        currentZone = nextInfo.zone;
        if (nextInfo.zoneNumber > currentZoneNumber) {
          currentZoneNumber = nextInfo.zoneNumber;
          registerZoneShift(score, currentZone.name);
          shake = Math.max(shake, 0.22);
          haptic('success', 0.65);
        }
      }

      addDistanceScore(score, step, pursuit ? 1 : currentZone.scoreMul);
      tickScoreTimers(score, slice);
      updateCar(dt);
      updateFeatures(dt);
      updateObstacles(dt);
      if (phase !== 'running') break;
      if (pursuit) {
        advancePursuit(pursuit, z, step, speed);
        if (pursuit.airstrikeEnabled) {
          const strike = tickPursuitAirstrike(pursuit, dt, laneBody.targetLane, z, speed);
          if (strike === 'warn') {
            playAirstrikeWarn();
          } else if (strike === 'hit') {
            playAirstrikeBoom();
            breakCombo(score);
            shake = Math.max(shake, 0.5);
            haptic('impact', 0.9);
          } else if (strike === 'dodged') {
            registerAirstrikeDodge(score);
          }
        }
        if (pursuit.gap <= 0 || z >= pursuit.finish) {
          triggerCrash(pursuit.gap > 0);
          break;
        }
      }
      updatePickups(dt);
      spawnObstacles();
    }
  }

  function tick(): void {
    raf = requestAnimationFrame(tick);
    // Keep the briefing and pause screen still until a resize invalidates the frame.
    if (phase === 'paused' && !needsDraw) return;
    needsDraw = false;
    try {
      const elapsed = clock.getDelta();
      if (phase === 'running' && budget.sample(elapsed)) {
        renderer.setPixelRatio(pixelRatio(budget.level, compact));
      }
      const rawDt = Math.min(0.05, elapsed);
      if (hitstopT > 0) {
        hitstopT = Math.max(0, hitstopT - rawDt);
        if (shake > 0) shake = Math.max(0, shake - rawDt * 0.5);
        updateCamera(rawDt);
        emitHud();
        renderer.render(scene, camera);
        return;
      }
      const dt = slowmoT > 0 ? rawDt * SLOWMO_SCALE : rawDt;
      if (phase === 'running') {
        advanceRun(rawDt);
        if (pursuit) skyline?.update(z, pursuit.gap);
        updateAirstrikeReticle(rawDt);
        updateTrails(rawDt);
        updateVfx(rawDt);
        rebuildRoad();
        rebuildCity();
        rebuildPortals();
        if (shake > 0) shake = Math.max(0, shake - rawDt * 1.1);
      } else {
        updateCar(0);
        updateAirstrikeReticle(0);
        updateTrails(rawDt);
        updateVfx(rawDt);
        if (shake > 0) shake = Math.max(0, shake - rawDt * 0.5);
      }
      engineAudio.update({
        speed,
        maxSpeed,
        boosting: boostT > 0,
        dashing: dashT > 0,
        overdrive: overdriveT > 0,
        slipstreaming,
        slowmo: slowmoT > 0,
        paused: phase !== 'running',
      });
      updateSkyBackdrop(phase === 'paused' ? 0 : dt);
      updateCamera(dt);
      emitHud();
      renderer.render(scene, camera);
    } catch (err) {
      if (!tickErrorLogged) {
        tickErrorLogged = true;
        console.error('Cyber Neon Rush tick error', err);
      }
    }
  }

  return {
    mount(el: HTMLElement) {
      mountedEl = el;
      if (renderer.domElement && typeof el.appendChild === 'function') {
        el.appendChild(renderer.domElement);
        if (renderer.domElement.style) {
          renderer.domElement.style.width = '100%';
          renderer.domElement.style.height = '100%';
          renderer.domElement.style.display = 'block';
        }
      }
      resize();
      resizeObserver.observe(el);
      updateCar(0);
      updateSkyBackdrop(0);
      updateCamera(0);
      if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(tick);
    },
    unmount() {
      if (raf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(raf);
      }
      raf = 0;
      resizeObserver.disconnect();
      engineAudio.dispose();
      if (mountedEl && renderer.domElement?.parentElement === mountedEl) {
        mountedEl.removeChild(renderer.domElement);
      }
      mountedEl = null;
      clearGroup(roadGroup);
      clearGroup(cityGroup);
      clearFeatures();
      clearPortals();
      clearTrails();
      clearVfx();
      for (const obs of obstacles) {
        scene.remove(obs.mesh);
        disposeObject(obs.mesh);
      }
      obstacles.length = 0;
      for (const p of pickups) {
        scene.remove(p.mesh);
        disposeObject(p.mesh);
      }
      pickups.length = 0;
      scene.remove(airstrikeReticle);
      disposeObject(airstrikeReticle);
      if (skyline) disposeObject(skyline.group);
      skyBackdrop?.dispose();
      renderer.dispose();
    },
    start() {
      resetRun();
    },
    setPaused(paused: boolean) {
      if (phase === 'over') return;
      phase = paused ? 'paused' : 'running';
      if (paused) {
        budget.reset();
        engineAudio.stop();
      } else {
        clock.start();
        engineAudio.start();
      }
    },
    nudgeLane(dir: -1 | 1) {
      if (phase !== 'running') return;
      const target = clampLane(laneBody.targetLane + dir);
      if (pursuit && target !== laneBody.targetLane) pursuit.changeAt = z;
      laneBody.targetLane = target;
    },
    jump() {
      if (phase !== 'running') return;
      if (jumpT <= 0 && dashT <= 0) {
        superJump = false;
        jumpT = JUMP_DURATION;
        jumpBufferT = 0;
      } else {
        jumpBufferT = INPUT_BUFFER_DURATION;
      }
    },
    dash() {
      if (phase !== 'running') return;
      if (dashCd <= 0 && dashT <= 0) {
        executeDash();
        dashBufferT = 0;
      } else {
        dashBufferT = INPUT_BUFFER_DURATION;
      }
    },
    triggerOverclock() {
      return triggerOverclock();
    },
    step(dt: number) {
      if (Number.isFinite(dt) && dt > 0) advanceRun(dt);
    },
    getHud() {
      return snapshot();
    },
    getPhase() {
      return phase;
    },
    getResult() {
      return result;
    },
    onHud(cb) {
      hudCb = cb;
    },
    onGameOver(cb) {
      overCb = cb;
    },
  };
}
