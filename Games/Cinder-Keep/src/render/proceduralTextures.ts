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

  // Base background
  ctx.fillStyle = isFrost ? '#243242' : '#33292b';
  ctx.fillRect(0, 0, 256, 256);

  // Micro-texture noise
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const alpha = 0.04 + Math.random() * 0.08;
    const light = Math.random() > 0.5;

    ctx.fillStyle = light
      ? isFrost ? `rgba(224, 242, 254, ${alpha})` : `rgba(254, 215, 170, ${alpha})`
      : `rgba(0, 0, 0, ${alpha * 1.5})`;

    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Stone slab tile border lines
  ctx.strokeStyle = isFrost ? 'rgba(15, 23, 42, 0.6)' : 'rgba(20, 14, 16, 0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);

  // Inner subtle highlight
  ctx.strokeStyle = isFrost ? 'rgba(186, 230, 253, 0.2)' : 'rgba(251, 146, 60, 0.15)';
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, 244, 244);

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
