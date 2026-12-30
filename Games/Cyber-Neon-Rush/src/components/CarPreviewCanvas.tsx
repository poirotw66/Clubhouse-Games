import { useEffect, useRef, type ReactElement } from 'react';
import * as THREE from 'three';
import { createCarMesh } from '../engine/meshes';
import { COSMETIC_CATALOG, type CosmeticId } from '../engine/progress';

interface CarPreviewCanvasProps {
  cosmeticId: CosmeticId;
}

/** Procedural radial cyber-grid texture for the reflective showroom pedestal disk. */
function createPedestalGridTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const rMax = size * 0.48;

  ctx.clearRect(0, 0, size, size);

  // Subtle radial energy core under the hovering chassis
  const coreGrad = ctx.createRadialGradient(cx, cy, rMax * 0.05, cx, cy, rMax);
  coreGrad.addColorStop(0, 'rgba(165, 243, 252, 0.42)');
  coreGrad.addColorStop(0.45, 'rgba(34, 211, 238, 0.14)');
  coreGrad.addColorStop(0.85, 'rgba(244, 114, 182, 0.08)');
  coreGrad.addColorStop(1, 'rgba(5, 8, 22, 0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, size, size);

  // Concentric cyber telemetry rings
  const ringRadii = [0.22, 0.42, 0.62, 0.79, 0.94];
  ringRadii.forEach((ratio, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rMax * ratio, 0, Math.PI * 2);
    ctx.strokeStyle =
      idx === ringRadii.length - 1
        ? 'rgba(165, 243, 252, 0.82)'
        : idx % 2 === 0
          ? 'rgba(34, 211, 238, 0.48)'
          : 'rgba(244, 114, 182, 0.36)';
    ctx.lineWidth = idx === ringRadii.length - 1 ? 2.5 : 1.5;
    if (idx === 1 || idx === 3) {
      ctx.setLineDash([12, 10]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // 12 radial cyber sector lines + perimeter calibration ticks
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const isMajor = i % 2 === 0;
    const innerR = isMajor ? rMax * 0.22 : rMax * 0.79;
    const outerR = rMax * 0.94;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
    ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
    ctx.strokeStyle = isMajor ? 'rgba(103, 232, 249, 0.36)' : 'rgba(244, 114, 182, 0.38)';
    ctx.lineWidth = isMajor ? 1.5 : 1.2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Lightweight virtual neon light-box environment map for clearcoat reflections. */
function createShowroomEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x050916);

    const disposables: Array<{ dispose: () => void }> = [];
    const addPanel = (
      w: number,
      h: number,
      color: number,
      pos: [number, number, number],
      look: [number, number, number],
    ) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      mesh.lookAt(...look);
      envScene.add(mesh);
      disposables.push(geo, mat);
    };

    // Overhead cool softbox + dual cyber cyan/magenta accent lightbars
    addPanel(14, 3.2, 0xdbeafe, [0, 7, 0], [0, 0, 0]);
    addPanel(12, 2.2, 0x22d3ee, [6.5, 2.8, 3.5], [0, 0.4, 0]);
    addPanel(12, 2.2, 0xf472b6, [-6.5, 2.6, -2.5], [0, 0.4, 0]);
    addPanel(10, 1.8, 0x38bdf8, [0, 2.2, -7.2], [0, 0.4, 0]);
    addPanel(10, 1.6, 0xa855f7, [0, 1.6, 7.2], [0, 0.4, 0]);

    const envRT = pmrem.fromScene(envScene, 0.04);
    disposables.forEach((d) => d.dispose());
    pmrem.dispose();
    return envRT;
  } catch {
    return null;
  }
}

function disposeCarGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

export function CarPreviewCanvas({ cosmeticId }: CarPreviewCanvasProps): ReactElement {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const cosmeticRef = useRef<CosmeticId>(cosmeticId);
  cosmeticRef.current = cosmeticId;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 180;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.72, 4.35);
    camera.lookAt(0, 0.42, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    // Baked studio neon reflections so clearcoat carbon-titanium supercars gleam
    const envRT = createShowroomEnvMap(renderer);
    if (envRT) {
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.9;
    }

    const initialCosmetic = COSMETIC_CATALOG[cosmeticRef.current];
    const initialEmissive = initialCosmetic.emissive;

    // Multi-point showroom lighting rig
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x111827, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.25);
    keyLight.position.set(3.4, 4.8, 3.8);
    scene.add(keyLight);

    const accentFill = new THREE.DirectionalLight(initialEmissive, 1.85);
    accentFill.position.set(-3.2, 2.3, 1.8);
    scene.add(accentFill);

    // Subtle dramatic back rim spotlight carving out rear aero & canopy clearcoat
    const rimSpotTarget = new THREE.Object3D();
    rimSpotTarget.position.set(0, 0.45, 0);
    scene.add(rimSpotTarget);

    const rimSpot = new THREE.SpotLight(0xf472b6, 18, 16, Math.PI / 4.2, 0.65, 1.15);
    rimSpot.position.set(-1.35, 3.55, -4.15);
    rimSpot.target = rimSpotTarget;
    scene.add(rimSpot);

    // Underglow point light casting chassis tint onto the glossy pedestal disk
    const underglow = new THREE.PointLight(initialEmissive, 2.6, 5.2, 2);
    underglow.position.set(0, 0.24, 0);
    scene.add(underglow);

    // Hologram showroom pedestal with glossy cyber-grid reflections
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.y = -0.05;

    const gridTex = createPedestalGridTexture();

    const outerRingGeom = new THREE.RingGeometry(1.62, 1.71, 64);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: initialEmissive,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const outerRing = new THREE.Mesh(outerRingGeom, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.015;
    pedestalGroup.add(outerRing);

    const innerRingGeom = new THREE.RingGeometry(1.18, 1.23, 48);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
    });
    const innerRing = new THREE.Mesh(innerRingGeom, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.012;
    pedestalGroup.add(innerRing);

    const diskGeom = new THREE.CircleGeometry(1.62, 64);
    const diskMat = new THREE.MeshPhysicalMaterial({
      color: 0x050b18,
      metalness: 0.84,
      roughness: 0.16,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
      map: gridTex ?? undefined,
      emissive: new THREE.Color(initialEmissive),
      emissiveMap: gridTex ?? undefined,
      emissiveIntensity: 0.72,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const disk = new THREE.Mesh(diskGeom, diskMat);
    disk.rotation.x = -Math.PI / 2;
    pedestalGroup.add(disk);

    // Faint rising holographic rim collar around pedestal perimeter
    const collarGeom = new THREE.CylinderGeometry(1.66, 1.71, 0.16, 48, 1, true);
    const collarMat = new THREE.MeshBasicMaterial({
      color: initialEmissive,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const collar = new THREE.Mesh(collarGeom, collarMat);
    collar.position.y = 0.07;
    pedestalGroup.add(collar);

    scene.add(pedestalGroup);

    // Car mesh holder
    let carMesh = createCarMesh(cosmeticRef.current);
    carMesh.position.set(0, 0.08, 0);
    scene.add(carMesh);

    let currentLoadedCosmetic = cosmeticRef.current;

    // Pointer drag rotation with gentle inertia resume
    let isDragging = false;
    let prevX = 0;
    let rotY = 0.52;
    const baseSpin = reducedMotion ? 0.0025 : 0.011;
    let rotSpeed = baseSpin;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      rotSpeed = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      prevX = e.clientX;
      rotY += dx * 0.015;
    };

    const onPointerUp = () => {
      isDragging = false;
      rotSpeed = baseSpin;
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 180;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', onResize);

    const startTime = performance.now();
    let rafId = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const t = (now - startTime) * 0.001;

      // Hot-swap car mesh and showroom accent lighting when cosmetic changes
      if (cosmeticRef.current !== currentLoadedCosmetic) {
        scene.remove(carMesh);
        disposeCarGroup(carMesh);
        currentLoadedCosmetic = cosmeticRef.current;
        carMesh = createCarMesh(currentLoadedCosmetic);
        carMesh.position.set(0, 0.08, 0);
        scene.add(carMesh);

        const nextEmissive = COSMETIC_CATALOG[currentLoadedCosmetic].emissive;
        outerRingMat.color.setHex(nextEmissive);
        diskMat.emissive.setHex(nextEmissive);
        collarMat.color.setHex(nextEmissive);
        accentFill.color.setHex(nextEmissive);
        underglow.color.setHex(nextEmissive);
      }

      rotY += rotSpeed;
      carMesh.rotation.y = rotY;

      if (!reducedMotion) {
        const hoverWave = Math.sin(t * 2.15);
        carMesh.position.y = 0.09 + hoverWave * 0.042;
        carMesh.rotation.x = Math.sin(t * 1.4) * 0.016;
        carMesh.rotation.z = Math.cos(t * 1.65) * 0.02;

        // Subtle showroom glow breathing synced with hover rhythm
        underglow.intensity = 2.45 + hoverWave * 0.45;
        outerRingMat.opacity = 0.76 + (hoverWave * 0.5 + 0.5) * 0.2;
        diskMat.emissiveIntensity = 0.65 + (hoverWave * 0.5 + 0.5) * 0.22;

        // Gentle idle plasma shimmer on car thrusters
        const thrusters = carMesh.userData.thrusterMeshes as THREE.Mesh[] | undefined;
        if (Array.isArray(thrusters)) {
          const pulse = 0.76 + Math.sin(t * 9.5) * 0.1;
          for (const flame of thrusters) {
            flame.scale.z = pulse;
          }
        }
      } else {
        carMesh.position.y = 0.08;
        carMesh.rotation.x = 0;
        carMesh.rotation.z = 0;
      }

      pedestalGroup.rotation.y = -rotY * 0.45;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);

      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }

      scene.remove(carMesh);
      disposeCarGroup(carMesh);
      outerRingGeom.dispose();
      outerRingMat.dispose();
      innerRingGeom.dispose();
      innerRingMat.dispose();
      diskGeom.dispose();
      diskMat.dispose();
      collarGeom.dispose();
      collarMat.dispose();
      gridTex?.dispose();
      envRT?.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="relative w-full h-44 rounded-lg overflow-hidden cursor-grab active:cursor-grabbing border border-cyan-500/40 bg-gradient-to-b from-[#07111f]/80 to-[#050816]/95 shadow-[0_0_24px_rgba(34,211,238,0.22)]"
      title="拖曳可 360 度旋轉預覽車體"
    >
      <div className="absolute top-2 left-3 text-[10px] tracking-widest uppercase font-display text-cyan-400/80 pointer-events-none">
        3D HOLO TURNTABLE // 全息車台
      </div>
      <div className="absolute bottom-2 right-3 text-[10px] tracking-wider font-display text-muted/70 pointer-events-none">
        左右拖曳旋轉
      </div>
    </div>
  );
}
