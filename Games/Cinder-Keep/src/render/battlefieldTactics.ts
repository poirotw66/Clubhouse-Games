import * as THREE from 'three';
import { ENTRANCES, EXIT } from '../game/constants.ts';
import { reconstructFlowPath } from '../game/pathfinding.ts';
import type { Cell, FlowField, GameState, SoundEvent, Tower } from '../game/types.ts';

const UPPER_LIMIT = 160;
const BLOCK_COLOR = 0xf56854;
const GOLD_COLOR = 0xf3c374;
const PREVIEW_COLOR = 0x61e2c0;

export class BattlefieldTactics extends THREE.Group {
  private route = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: GOLD_COLOR, transparent: true, opacity: 0.48, depthWrite: false,
  }), UPPER_LIMIT * 3);
  private range = new THREE.Mesh(new THREE.RingGeometry(0.989, 1, 80), new THREE.MeshBasicMaterial({
    color: PREVIEW_COLOR, transparent: true, opacity: 0.66, depthWrite: false,
  }));
  private links = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: GOLD_COLOR, transparent: true, opacity: 0.83, depthWrite: false,
  }), 4);
  private healthBack = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: 0x11151e, depthWrite: false,
  }), UPPER_LIMIT);
  private healthFront = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: 0xffffff, depthWrite: false,
  }), UPPER_LIMIT);
  private readonly splashGeometry = new THREE.RingGeometry(0.82, 1, 34);
  private readonly effects: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; age: number; life: number; radius: number }[] = [];
  private readonly pose = new THREE.Object3D();
  private readonly cameraRight = new THREE.Vector3();
  private readonly previewCenter = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private currentField?: FlowField;
  private trialField?: FlowField;
  private drawnField?: FlowField;
  private selected?: Tower;
  private placing = false;

  constructor() {
    super();
    this.range.visible = false;
    for (const batch of [this.route, this.links, this.healthBack, this.healthFront]) {
      batch.count = 0;
      batch.frustumCulled = false;
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    this.healthBack.renderOrder = 2;
    this.healthFront.renderOrder = 3;
    this.add(this.route, this.links, this.range, this.healthBack, this.healthFront);
  }

  setPlacement(cell: Cell | null, flow?: FlowField, range?: number, links: Cell[] = []): void {
    this.placing = Boolean(cell);
    this.trialField = flow;
    this.links.count = 0;
    if (cell && flow && range) {
      this.previewCenter.set(cell.x, cell.y, 0.2);
      this.showRange(this.previewCenter, range, PREVIEW_COLOR);
      this.pose.quaternion.identity();
      for (const link of links) {
        this.pose.position.set((cell.x + link.x) / 2, (cell.y + link.y) / 2, 0.21);
        this.pose.scale.set(0.73, 0.071, 1);
        this.pose.rotation.z = Math.atan2(link.y - cell.y, link.x - cell.x);
        this.pose.updateMatrix();
        this.links.setMatrixAt(this.links.count++, this.pose.matrix);
      }
      this.links.instanceMatrix.needsUpdate = true;
    } else {
      this.range.visible = false;
    }
    this.updateRoute();
  }

  private showRange(center: THREE.Vector3, radius: number, color: number): void {
    this.range.visible = true;
    this.range.position.copy(center);
    this.range.scale.setScalar(radius);
    this.range.material.color.setHex(color);
  }

  private updateRoute(): void {
    const field = this.trialField ?? this.currentField;
    if (!field || field === this.drawnField) return;
    this.drawnField = field;
    this.route.material.color.setHex(this.trialField ? PREVIEW_COLOR : GOLD_COLOR);
    this.route.material.opacity = this.trialField ? 0.87 : 0.45;
    this.route.count = 0;
    const visited = new Set<string>();
    for (const origin of ENTRANCES) {
      const path = reconstructFlowPath(field, origin);
      if (!path) continue;
      for (let index = 1; index < path.length; index++) {
        const from = path[index - 1];
        const to = path[index];
        const key = `${from.x},${from.y}`;
        if (visited.has(key)) continue;
        visited.add(key);
        this.pose.quaternion.identity();
        this.pose.rotation.z = Math.atan2(to.y - from.y, to.x - from.x);
        for (const amount of [0.15, 0.5, 0.85]) {
          this.pose.position.set(THREE.MathUtils.lerp(from.x, to.x, amount), THREE.MathUtils.lerp(from.y, to.y, amount), 0.182);
          this.pose.scale.set(0.12, 0.053, 1);
          this.pose.updateMatrix();
          this.route.setMatrixAt(this.route.count++, this.pose.matrix);
        }
      }
    }
    this.route.instanceMatrix.needsUpdate = true;
  }

  playEffects(events: SoundEvent[]): void {
    for (const event of events) {
      const impact = event.type === 'mortar_hit';
      const build = event.type === 'build' || event.type === 'upgrade';
      const breach = event.type === 'beacon_hit';
      if ((!impact && !build && !breach) || event.x === undefined || event.y === undefined) continue;
      if (this.effects.length >= 20) break;
      const material = new THREE.MeshBasicMaterial({ color: breach ? BLOCK_COLOR : build ? PREVIEW_COLOR : GOLD_COLOR,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(this.splashGeometry, material);
      mesh.position.set(event.x, event.y, 0.21);
      this.add(mesh);
      this.effects.push({ mesh, age: 0, life: build ? 0.48 : 0.6, radius: build ? 0.79 : 1.85 });
    }
  }

  sync(state: GameState, camera: THREE.Quaternion, dt: number): void {
    this.visible = state.biome.transitionPhase === 'idle';
    if (!this.visible) return;
    this.currentField = state.flowField;
    this.updateRoute();
    this.selected = state.towers.find((tower) => tower.id === state.selectedTowerId);
    if (!this.placing) {
      if (this.selected) {
        this.previewCenter.set(this.selected.x, this.selected.y, 0.2);
        this.showRange(this.previewCenter, this.selected.range, GOLD_COLOR);
      } else this.range.visible = false;
    }

    this.cameraRight.set(1, 0, 0).applyQuaternion(camera);
    this.healthBack.count = 0;
    this.healthFront.count = 0;
    for (const enemy of state.enemies) {
      if ((!enemy.isBoss && enemy.hp === enemy.maxHp) || enemy.hp <= 0) continue;
      if (this.healthBack.count >= UPPER_LIMIT) break;
      const width = enemy.isBoss ? 1.4 : 0.53;
      const fraction = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
      const height = enemy.isBoss ? 0.091 : 0.067;
      this.pose.position.set(enemy.x, enemy.y, enemy.z + (enemy.isBoss ? 2.42 : enemy.isAir ? 0.74 : 1.04));
      this.pose.quaternion.copy(camera);
      this.pose.scale.set(width, height, 1);
      this.pose.updateMatrix();
      this.healthBack.setMatrixAt(this.healthBack.count++, this.pose.matrix);
      this.pose.position.addScaledVector(this.cameraRight, (fraction - 1) * width * 0.5);
      this.pose.scale.set(width * fraction, height * 0.56, 1);
      this.pose.updateMatrix();
      const slot = this.healthFront.count++;
      this.healthFront.setMatrixAt(slot, this.pose.matrix);
      this.healthFront.setColorAt(slot, this.tint.setHex(enemy.isBoss ? 0xf66f54 : 0xe9ad70));
    }
    this.healthBack.instanceMatrix.needsUpdate = true;
    this.healthFront.instanceMatrix.needsUpdate = true;
    if (this.healthFront.instanceColor) this.healthFront.instanceColor.needsUpdate = true;

    for (let index = this.effects.length - 1; index >= 0; index--) {
      const effect = this.effects[index];
      effect.age += dt;
      const progress = effect.age / effect.life;
      if (progress >= 1) {
        this.remove(effect.mesh);
        effect.mesh.material.dispose();
        this.effects.splice(index, 1);
      } else {
        effect.mesh.scale.setScalar(0.13 + effect.radius * Math.sin(progress * Math.PI / 2));
        effect.mesh.material.opacity = (1 - progress) ** 2;
      }
    }
  }

  dispose(): void {
    for (const object of [this.route, this.range, this.links, this.healthBack, this.healthFront]) {
      object.geometry.dispose();
      object.material.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
    }
    this.splashGeometry.dispose();
    for (const effect of this.effects) effect.mesh.material.dispose();
  }
}
