import * as THREE from 'three';

let stoneTexture: THREE.CanvasTexture | null = null;
let frostStoneTexture: THREE.CanvasTexture | null = null;
let scorchTexture: THREE.CanvasTexture | null = null;
let particleDotTexture: THREE.CanvasTexture | null = null;

function createCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Creates procedural stone pavers with stone flecks and tile grid lines.
 */
export function getStoneTexture(isFrost: boolean = false): THREE.CanvasTexture {
  if (isFrost && frostStoneTexture) return frostStoneTexture;
  if (!isFrost && stoneTexture) return stoneTexture;

  const canvas = createCanvas(256, 256);
  if (!canvas) {
    return new THREE.CanvasTexture({} as HTMLCanvasElement);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  let seed = isFrost ? 3104 : 49035;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  ctx.fillStyle = isFrost ? '#afbfc7' : '#b3aca1';
  ctx.fillRect(0, 0, 256, 256);

  for (let index = 0; index < 60; index++) {
    const x = random() * 256;
    const y = random() * 256;
    const radius = 7 + random() * 65;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, index % 2 ? '#fff7e831' : '#30203048');
    gradient.addColorStop(1, '#64554c00');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // Micro-texture noise
  for (let i = 0; i < 4000; i++) {
    const x = random() * 256;
    const y = random() * 256;
    const alpha = 0.06 + random() * 0.2;
    const light = random() > 0.5;

    ctx.fillStyle = light
      ? isFrost ? `rgba(224, 242, 254, ${alpha})` : `rgba(254, 215, 170, ${alpha})`
      : `rgba(0, 0, 0, ${alpha * 1.5})`;

    ctx.fillRect(x, y, 1 + random() * 3, 1 + random() * 3);
  }

  for (let index = 0; index < 18; index++) {
    const horizontal = index % 2;
    const edge = index % 4 < 2 ? 1 : 255;
    const seedX = horizontal ? random() * 256 : edge;
    const seedY = horizontal ? edge : random() * 256;
    let x = seedX;
    let y = seedY;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 6; step++) {
      x += horizontal ? (random() - 0.5) * 17 : (x < 128 ? 1 : -1) * random() * 13;
      y += horizontal ? (y < 128 ? 1 : -1) * random() * 13 : (random() - 0.5) * 17;
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = 0.7 + random() * 1.5;
    ctx.strokeStyle = isFrost ? '#e0eff0a0' : '#4f363b89';
    ctx.stroke();
  }

  ctx.strokeStyle = isFrost ? '#e7f8f86b' : '#d4bb9c76';
  ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, 246, 246);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;

  if (isFrost) {
    frostStoneTexture = texture;
  } else {
    stoneTexture = texture;
  }

  return texture;
}

/**
 * Creates a circular scorch mark texture with burned center and feather edge.
 */
export function getScorchTexture(): THREE.CanvasTexture {
  if (scorchTexture) return scorchTexture;

  const canvas = createCanvas(128, 128);
  if (!canvas) return new THREE.CanvasTexture({} as HTMLCanvasElement);

  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(15, 10, 10, 0.9)');
  grad.addColorStop(0.3, 'rgba(30, 15, 12, 0.8)');
  grad.addColorStop(0.65, 'rgba(80, 30, 15, 0.4)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  scorchTexture = new THREE.CanvasTexture(canvas);
  return scorchTexture;
}

/**
 * Creates soft glowing round dot texture for falling particles (snow/embers).
 */
export function getParticleDotTexture(): THREE.CanvasTexture {
  if (particleDotTexture) return particleDotTexture;

  const canvas = createCanvas(64, 64);
  if (!canvas) return new THREE.CanvasTexture({} as HTMLCanvasElement);

  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.8)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  particleDotTexture = new THREE.CanvasTexture(canvas);
  return particleDotTexture;
}
