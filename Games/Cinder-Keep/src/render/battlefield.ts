import * as THREE from 'three';
import { GRID_H, GRID_W } from '../game/constants.ts';
import type { BiomeId } from '../game/types.ts';

const PALETTES = {
  ashen_pass: [0x39404a, 0x252932, 0xff7d36, 0x766a60],
  frostfall: [0x697e94, 0x293e59, 0x9de8ff, 0xa4c1cb],
  mirefen: [0x3c5148, 0x172b29, 0x8befb1, 0x78926a],
  emberscar: [0x512d35, 0x291c28, 0xff4d2d, 0x955244],
  duskmesa: [0xa46e4f, 0x533850, 0xffc677, 0xb5916d],
} satisfies Record<BiomeId, readonly [number, number, number, number]>;

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

// Joined rock shelves give the gridded fortress an irregular, layered silhouette.
function rockShelf(): THREE.BufferGeometry {
  const random = seededRandom(623);
  const rings = [
    { width: 1, height: 1, z: -0.14, tilt: 0.22 },
    { width: 1.04, height: 1.09, z: -0.55, tilt: 0.43 },
    { width: 0.93, height: 0.93, z: -1.06, tilt: 0.58 },
    { width: 0.76, height: 0.78, z: -1.73, tilt: 0.87 },
    { width: 0.55, height: 0.53, z: -2.39, tilt: 1.08 },
    { width: 0.11, height: 0.18, z: -2.9, tilt: 0.59 },
  ];
  const perimeter = [
    ...Array.from({ length: 13 }, (_, index) => [index / 13, 0]),
    ...Array.from({ length: 9 }, (_, index) => [1, index / 9]),
    ...Array.from({ length: 13 }, (_, index) => [1 - index / 13, 1]),
    ...Array.from({ length: 9 }, (_, index) => [0, 1 - index / 9]),
  ];
  const vertices = rings.map((ring) => perimeter.map(([x, y]) => new THREE.Vector3(
    (x - 0.5) * (GRID_W + 0.75) * ring.width + (random() - 0.5) * ring.tilt + 5.5,
    (y - 0.5) * (GRID_H + 0.75) * ring.height + (random() - 0.5) * ring.tilt + 3.5,
    ring.z + (random() - 0.5) * ring.tilt * 0.48,
  )));
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  for (let ring = 0; ring < vertices.length - 1; ring++) {
    const upper = vertices[ring];
    const lower = vertices[ring + 1];
    for (let edge = 0; edge < perimeter.length; edge++) {
      const next = (edge + 1) % perimeter.length;
      for (const triangle of [[upper[edge], lower[edge], upper[next]], [upper[next], lower[edge], lower[next]]]) {
        color.setScalar(0.91 - ring * 0.128 - random() * 0.28);
        for (const point of triangle) {
          positions.push(point.x, point.y, point.z);
          colors.push(color.r, color.g, color.b);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const moundGeometry = new THREE.IcosahedronGeometry(1, 0);
const shardGeometry = new THREE.CylinderGeometry(0.13, 0.42, 1, 5).rotateX(Math.PI / 2);

export class BattlefieldScenery extends THREE.Group {
  private readonly cliffMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  private readonly boulderMaterial = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
  private readonly shardMaterial = new THREE.MeshStandardMaterial({ roughness: 0.62, emissiveIntensity: 0.18 });
  private readonly rimLight = new THREE.MeshBasicMaterial({ toneMapped: false });
  private readonly driftMaterial = new THREE.MeshStandardMaterial({ roughness: 1 });
  private readonly drift: THREE.InstancedMesh;
  private readonly center = new THREE.Object3D();

  constructor() {
    super();
    const shelf = new THREE.Mesh(rockShelf(), this.cliffMaterial);
    shelf.receiveShadow = true;
    this.add(shelf);

    const random = seededRandom(38507);
    const boulders = new THREE.InstancedMesh(moundGeometry, this.boulderMaterial, 103);
    const shards = new THREE.InstancedMesh(shardGeometry, this.shardMaterial, 38);
    const glints = new THREE.InstancedMesh(moundGeometry, this.rimLight, 12);
    boulders.receiveShadow = true;
    shards.receiveShadow = true;
    const tint = new THREE.Color();
    const rimPoint = (index: number, spread: number) => {
      const side = index % 4;
      const along = random();
      const offset = random() * spread;
      if (side === 0) this.center.position.set(-0.73 - offset, along * 8 - 0.5, -0.2);
      if (side === 1) this.center.position.set(11.76 + offset, along * 8 - 0.5, -0.2);
      if (side === 2) this.center.position.set(along * 12 - 0.5, -0.74 - offset, -0.2);
      if (side === 3) this.center.position.set(along * 12 - 0.5, 7.76 + offset, -0.2);
    };
    for (let index = 0; index < boulders.count; index++) {
      rimPoint(index, 0.52);
      const size = 0.13 + random() * 0.33;
      this.center.scale.set(size * 1.5, size, size * (0.8 + random()));
      this.center.rotation.set(random() * 2, random() * 2, random() * 5);
      this.center.position.z -= random() * 0.45;
      this.center.updateMatrix();
      boulders.setMatrixAt(index, this.center.matrix);
      boulders.setColorAt(index, tint.setScalar(0.5 + random() * 0.55));
    }
    for (let index = 0; index < shards.count; index++) {
      rimPoint(index, 0.32);
      const size = 0.17 + random() * 0.5;
      this.center.scale.set(size, size, size * (1.1 + random() * 1.9));
      this.center.rotation.set(random() * 0.7, random() * 0.6, random() * 5);
      this.center.updateMatrix();
      shards.setMatrixAt(index, this.center.matrix);
      if (index < glints.count) {
        this.center.position.z += size * 0.62;
        this.center.scale.setScalar(0.032 + random() * 0.02);
        this.center.updateMatrix();
        glints.setMatrixAt(index, this.center.matrix);
      }
    }
    this.drift = new THREE.InstancedMesh(moundGeometry, this.driftMaterial, 31);
    this.drift.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.drift.frustumCulled = false;
    this.add(boulders, shards, glints, this.drift);
    this.setBiome('ashen_pass');
    this.animate(0);
  }

  setBiome(biome: BiomeId): void {
    const [stone, depth, light, shard] = PALETTES[biome];
    this.cliffMaterial.color.set(stone);
    this.boulderMaterial.color.set(stone);
    this.driftMaterial.color.set(depth);
    this.shardMaterial.color.set(shard);
    this.shardMaterial.emissive.set(light);
    this.rimLight.color.set(light);
  }

  animate(time: number): void {
    const random = seededRandom(109);
    for (let index = 0; index < this.drift.count; index++) {
      const angle = index * 2.399 + Math.sin(time * 0.05 + index) * 0.06;
      const radius = 7.1 + random() * 7;
      const size = 0.09 + random() * 0.35;
      this.center.position.set(5.5 + Math.cos(angle) * radius, 3.5 + Math.sin(angle) * radius * 0.65,
        -1.1 - random() * 3 + Math.sin(time * 0.28 + index) * 0.42);
      this.center.rotation.set(time * 0.09 + index, time * 0.11, index);
      this.center.scale.set(size, size * 0.7, size * 1.55);
      this.center.updateMatrix();
      this.drift.setMatrixAt(index, this.center.matrix);
    }
    this.drift.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.children[0].traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    for (const material of [this.cliffMaterial, this.boulderMaterial, this.shardMaterial, this.rimLight, this.driftMaterial]) {
      material.dispose();
    }
    for (const object of this.children) {
      if (object instanceof THREE.InstancedMesh) object.dispose();
    }
  }
}
