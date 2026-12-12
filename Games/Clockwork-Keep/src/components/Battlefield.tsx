import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import {
  formatBiomeWaveRange,
  getBiomeForWave,
  type BiomeConfig,
} from '../game/biomes';
import { GRID_H, GRID_W, TOWER_DEFS, type TowerType } from '../game/constants';
import { resolveTowerStats } from '../game/economy';
import { makeEmptyOccupancy, reconstructPath, wouldSealExit } from '../game/pathfinding';
import {
  boardFloorImage,
  enemySprite,
  preloadBattlefieldSprites,
  towerSprite,
} from '../game/sprites';
import { resolveTowerTorqueLinks, type TowerTorqueNetworkResult } from '../game/torque';
import type { Cell, Enemy, GameState } from '../game/types';
import {
  CELL,
  createVfxManager,
  drawAmbientParticles,
  drawBrassGear,
  drawFloorDecals,
  drawVfx,
  spawnCombatVfx,
  spawnOverdriveVfx,
  updateTowerAimAngles,
  updateVfx,
  type VfxManager,
} from './battlefieldVfx';

preloadBattlefieldSprites();

const BOARD_W = GRID_W * CELL;
const BOARD_H = GRID_H * CELL;

const TOWER_COLORS: Record<TowerType, string> = {
  crossbow: '#d97706',
  grinder: '#94a3b8',
  frost: '#38bdf8',
  coil: '#a78bfa',
  hammer: '#c45c26',
  mortar: '#6b8f3a',
};

const ENEMY_COLORS: Record<Enemy['type'], string> = {
  grunt: '#f59e0b',
  runner: '#f472b6',
  ironclad: '#64748b',
  kite: '#5eead4',
  gearbug: '#c4b5fd',
  bloater: '#b45309',
  shellbug: '#475569',
  boss: '#ef4444',
};

interface BattlefieldProps {
  state: GameState;
  hoverCell: Cell | null;
  selectedTowerType: TowerType | null;
  selectedTowerId: number | null;
  onCellHover: (cell: Cell | null) => void;
  onCellClick: (x: number, y: number) => void;
  previewDelta?: number | null;
  isSealed?: boolean;
  frozen?: boolean;
  isAttract?: boolean;
}

function buildOccupancyFrom(state: GameState) {
  const grid = makeEmptyOccupancy(state.gridW, state.gridH);
  for (const r of state.rocks) grid[r.y][r.x] = true;
  for (const t of state.towers) grid[t.y][t.x] = true;
  return grid;
}

function isEntranceCell(state: GameState, x: number, y: number): boolean {
  return state.entrances.some((e) => e.x === x && e.y === y);
}

function drawPathLine(
  ctx: CanvasRenderingContext2D,
  path: Cell[],
  color: string,
  dashed: boolean,
  dashOffset = 0,
): void {
  if (path.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dashed) {
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -dashOffset;
  }
  ctx.beginPath();
  path.forEach((c, i) => {
    const px = c.x * CELL + CELL / 2;
    const py = c.y * CELL + CELL / 2;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  if (dashed && path.length > 2) {
    ctx.setLineDash([]);
    for (let i = 0; i < path.length - 1; i += 2) {
      const c1 = path[i];
      const c2 = path[i + 1];
      const mx = ((c1.x + c2.x) / 2) * CELL + CELL / 2;
      const my = ((c1.y + c2.y) / 2) * CELL + CELL / 2;
      const angle = Math.atan2(c2.y - c1.y, c2.x - c1.x);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-3, -4);
      ctx.lineTo(3, 0);
      ctx.lineTo(-3, 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawBoardFloor(ctx: CanvasRenderingContext2D, biome: BiomeConfig): void {
  ctx.fillStyle = '#0e0a05';
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  const floor = boardFloorImage();
  if (floor.complete && floor.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.drawImage(floor, 0, 0, BOARD_W, BOARD_H);
    ctx.restore();
  }

  // Dark steampunk base tint so additive projectiles and lightning pop
  ctx.fillStyle = 'rgba(12, 9, 5, 0.58)';
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  // Subtle biome ambient tint overlay
  ctx.fillStyle = biome.tintColor;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  // Deep radial edge vignette
  const vignette = ctx.createRadialGradient(
    BOARD_W / 2,
    BOARD_H / 2,
    BOARD_H * 0.28,
    BOARD_W / 2,
    BOARD_H / 2,
    BOARD_W * 0.66,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(0.65, 'rgba(6, 4, 2, 0.28)');
  vignette.addColorStop(1, biome.vignetteColor);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
}

function drawTopLeftBevel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + h - 5);
  ctx.lineTo(x + 1, y + radius);
  ctx.quadraticCurveTo(x + 1, y + 1, x + radius, y + 1);
  ctx.lineTo(x + w - 5, y + 1);
  ctx.stroke();
}

function drawBeveledRock(ctx: CanvasRenderingContext2D, px: number, py: number): void {
  const pad = 4;
  const w = CELL - pad * 2;
  const h = CELL - pad * 2;
  const rx = px + pad;
  const ry = py + pad;
  const radius = 7;

  // 2.5D bottom/right cast shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.roundRect(rx + 3, ry + 4, w, h, radius);
  ctx.fill();

  // Raised stone/iron wall body
  const grad = ctx.createLinearGradient(rx, ry, rx + w, ry + h);
  grad.addColorStop(0, '#443320');
  grad.addColorStop(0.55, '#2e2214');
  grad.addColorStop(1, '#1d150c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(rx, ry, w, h, radius);
  ctx.fill();

  drawTopLeftBevel(ctx, rx, ry, w, h, radius, 'rgba(245, 208, 140, 0.24)');

  // Bottom/right shadow bevel
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.68)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(rx + w - 1, ry + 4);
  ctx.lineTo(rx + w - 1, ry + h - 5);
  ctx.quadraticCurveTo(rx + w - 1, ry + h - 1, rx + w - 5, ry + h - 1);
  ctx.lineTo(rx + 4, ry + h - 1);
  ctx.stroke();

  // Center foundry iron plate & brass rivets
  const cx = px + CELL / 2;
  const cy = py + CELL / 2;
  ctx.fillStyle = 'rgba(20, 14, 9, 0.55)';
  ctx.beginPath();
  ctx.roundRect(cx - 12, cy - 12, 24, 24, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 130, 70, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = 'rgba(217, 159, 89, 0.5)';
  for (const [dx, dy] of [
    [-7, -7],
    [7, -7],
    [-7, 7],
    [7, 7],
  ]) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGridAndPortals(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  dashOffset: number,
): void {
  for (let y = 0; y < state.gridH; y++) {
    for (let x = 0; x < state.gridW; x++) {
      const px = x * CELL;
      const py = y * CELL;
      const isRock = state.rocks.some((r) => r.x === x && r.y === y);
      const isEntrance = isEntranceCell(state, x, y);
      const isExit = x === state.exit.x && y === state.exit.y;

      ctx.fillStyle =
        (x + y) % 2 === 0 ? 'rgba(28, 21, 12, 0.34)' : 'rgba(18, 13, 8, 0.44)';
      ctx.fillRect(px, py, CELL, CELL);

      // Subtle 2.5D tile bevel: top/left highlight & bottom/right edge shadow
      ctx.strokeStyle = 'rgba(255, 224, 170, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 0.5, py + CELL - 0.5);
      ctx.lineTo(px + 0.5, py + 0.5);
      ctx.lineTo(px + CELL - 0.5, py + 0.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.beginPath();
      ctx.moveTo(px + CELL - 0.5, py + 0.5);
      ctx.lineTo(px + CELL - 0.5, py + CELL - 0.5);
      ctx.lineTo(px + 0.5, py + CELL - 0.5);
      ctx.stroke();

      if (isRock) {
        drawBeveledRock(ctx, px, py);
      }

      if (isEntrance) {
        ctx.save();
        ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
        ctx.fillRect(px + 2, py + 2, CELL - 4, CELL - 4);
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 13px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('入口', px + CELL / 2, py + CELL / 2 + 5);
        ctx.restore();
      }

      if (isExit) {
        const cx = px + CELL / 2;
        const cy = py + CELL / 2;
        const pulse = 0.5 + 0.5 * Math.sin(dashOffset * 0.45);
        ctx.save();
        // Subtle glowing keep/core aura
        ctx.globalCompositeOperation = 'lighter';
        const coreAura = ctx.createRadialGradient(cx, cy, 4, cx, cy, CELL * (0.72 + 0.1 * pulse));
        coreAura.addColorStop(0, `rgba(251, 146, 60, ${0.42 + pulse * 0.18})`);
        coreAura.addColorStop(0.55, `rgba(239, 68, 68, ${0.22 + pulse * 0.1})`);
        coreAura.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = coreAura;
        ctx.beginPath();
        ctx.arc(cx, cy, CELL * 0.85, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(248, 113, 113, 0.24)';
        ctx.fillRect(px + 2, py + 2, CELL - 4, CELL - 4);
        ctx.strokeStyle = `rgba(251, 146, 60, ${0.65 + pulse * 0.25})`;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
        ctx.fillStyle = '#fecaca';
        ctx.font = 'bold 13px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('出口', cx, cy + 5);
        ctx.restore();
      }
    }
  }
}

function drawPlacementPreview(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  occupancy: boolean[][],
  hoverCell: Cell | null,
  selectedTowerType: TowerType | null,
  previewDelta: number | null | undefined,
  dashOffset: number,
): void {
  if (!hoverCell || !selectedTowerType) return;

  const { x, y } = hoverCell;
  const inBounds = x >= 0 && x < state.gridW && y >= 0 && y < state.gridH;
  const occupied =
    inBounds &&
    (state.rocks.some((r) => r.x === x && r.y === y) ||
      state.towers.some((t) => t.x === x && t.y === y) ||
      isEntranceCell(state, x, y) ||
      (x === state.exit.x && y === state.exit.y));

  let previewLegal = false;
  if (inBounds && !occupied) {
    const seals = wouldSealExit(
      occupancy,
      x,
      y,
      state.gridW,
      state.gridH,
      state.entrances,
      state.exit,
    );
    previewLegal = !seals;
    if (!seals) {
      const trial = occupancy.map((row) => row.slice());
      trial[y][x] = true;
      for (const portal of state.entrances) {
        const newPath = reconstructPath(trial, state.gridW, state.gridH, portal, state.exit);
        if (newPath) drawPathLine(ctx, newPath, 'rgba(74, 222, 128, 0.85)', true, dashOffset);
      }
    }
    const def = TOWER_DEFS[selectedTowerType];
    const range = def.levels[0].range;
    ctx.beginPath();
    ctx.arc(x * CELL + CELL / 2, y * CELL + CELL / 2, range * CELL, 0, Math.PI * 2);
    ctx.fillStyle = seals ? 'rgba(248,113,113,0.12)' : 'rgba(74,222,128,0.12)';
    ctx.fill();
    ctx.strokeStyle = seals ? 'rgba(248,113,113,0.6)' : 'rgba(74,222,128,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.fillStyle = previewLegal ? 'rgba(74,222,128,0.25)' : 'rgba(248,113,113,0.25)';
  if (inBounds) {
    ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    if (!occupied) {
      const badgeY = y * CELL - 10;
      const badgeX = x * CELL + CELL / 2;
      ctx.save();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (!previewLegal) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.92)';
        ctx.beginPath();
        ctx.roundRect(badgeX - 30, badgeY - 10, 60, 20, 10);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText('⛔ 封路', badgeX, badgeY);
      } else if (previewDelta != null && previewDelta !== 0) {
        const text = previewDelta > 0 ? `+${previewDelta} 步` : `${previewDelta} 步`;
        ctx.fillStyle =
          previewDelta > 0 ? 'rgba(16, 185, 129, 0.92)' : 'rgba(245, 158, 11, 0.92)';
        ctx.beginPath();
        ctx.roundRect(badgeX - 26, badgeY - 10, 52, 20, 10);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, badgeX, badgeY);
      }
      ctx.restore();
    }
  }
}

function drawTorqueNetwork(
  ctx: CanvasRenderingContext2D,
  torqueResult: TowerTorqueNetworkResult,
  dashOffset: number,
  overdriveRemaining: number,
): void {
  const isOverdrive = overdriveRemaining > 0;
  const gearSpeed = isOverdrive ? 3.0 : 1.0;

  for (const link of torqueResult.links) {
    const px1 = link.x1 * CELL + CELL / 2;
    const py1 = link.y1 * CELL + CELL / 2;
    const px2 = link.x2 * CELL + CELL / 2;
    const py2 = link.y2 * CELL + CELL / 2;
    const mx = (px1 + px2) / 2;
    const my = (py1 + py2) / 2;
    const angle = Math.atan2(py2 - py1, px2 - px1);
    const perpX = -Math.sin(angle);
    const perpY = Math.cos(angle);

    if (link.isPotential) {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(dashOffset * 0.8);
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -dashOffset * 1.2;
      ctx.beginPath();
      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
      ctx.stroke();

      drawBrassGear(
        ctx,
        mx,
        my,
        7.5,
        6,
        dashOffset * 0.25 * gearSpeed,
        'rgba(56, 189, 248, 0.8)',
        'rgba(224, 242, 254, 0.6)',
      );
      ctx.restore();
    } else {
      ctx.save();
      // Outer brass conduit housing casing
      ctx.strokeStyle = 'rgba(28, 18, 9, 0.9)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
      ctx.stroke();

      // Inner glowing brass transmission rod
      const grad = ctx.createLinearGradient(px1, py1, px2, py2);
      if (isOverdrive) {
        grad.addColorStop(0, 'rgba(251, 191, 36, 0.95)');
        grad.addColorStop(0.5, 'rgba(254, 240, 138, 1.0)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0.95)');
      } else {
        grad.addColorStop(0, 'rgba(180, 110, 30, 0.85)');
        grad.addColorStop(0.5, 'rgba(245, 158, 11, 0.95)');
        grad.addColorStop(1, 'rgba(180, 110, 30, 0.85)');
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = isOverdrive ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
      ctx.stroke();

      // Interlocking micro-gears at tile seam
      const gearR = 6.2;
      const gearOffset = 3.6;
      const angA = dashOffset * 0.22 * gearSpeed;
      const angB = -angA + Math.PI / 6;

      drawBrassGear(
        ctx,
        mx - perpX * gearOffset,
        my - perpY * gearOffset,
        gearR,
        6,
        angA,
        isOverdrive ? '#fde047' : '#d97706',
        isOverdrive ? '#fef08a' : '#78350f',
      );
      drawBrassGear(
        ctx,
        mx + perpX * gearOffset,
        my + perpY * gearOffset,
        gearR,
        6,
        angB,
        isOverdrive ? '#fde047' : '#b45309',
        isOverdrive ? '#fef08a' : '#78350f',
      );

      ctx.restore();
    }
  }
}

import { chapters,linked } from '../game/campaign';

function drawTowers(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  hoverCell: Cell | null,
  selectedTowerType: TowerType | null,
  selectedTowerId: number | null,
  dashOffset: number,
  vfx?: VfxManager,
): void {
  for (const t of state.towers) {
    const cx = t.x * CELL + CELL / 2;
    const cy = t.y * CELL + CELL / 2;
    if (state.campaign && linked(t,state.towers)) {
      ctx.save();
      ctx.strokeStyle='#ffd270';
      ctx.shadowColor='#ffae38';
      ctx.shadowBlur=6;
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.arc(cx,cy,CELL*.46,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }
    const isSelected = t.id === selectedTowerId;
    const isHovered =
      hoverCell !== null && hoverCell.x === t.x && hoverCell.y === t.y && !selectedTowerType;
    const isFocused = isSelected || isHovered;
    const range = resolveTowerStats(t).range;

    // Aim angle & recoil
    const vis = vfx?.towerVisuals.get(t.id);
    const aimAngle = vis?.currentAimAngle ?? -Math.PI / 2;
    const recoil = vis?.recoilOffset ?? 0;
    const recoilX = -Math.cos(aimAngle) * recoil;
    const recoilY = -Math.sin(aimAngle) * recoil;

    if (isFocused) {
      const pulse = 0.5 + 0.5 * Math.sin(dashOffset * 0.6);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, range * CELL, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(250, 204, 21, ${0.08 + 0.06 * pulse})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(253, 224, 71, ${0.75 + 0.25 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 5]);
      ctx.lineDashOffset = -dashOffset * 0.9;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, range * CELL, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 7]);
      ctx.stroke();
      ctx.restore();
    }

    const size = CELL * 0.72;
    const half = size / 2;
    const cornerRadius = 7;

    // 1) Base chassis with cast shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.roundRect(cx - half + 3, cy - half + 5, size, size, cornerRadius);
    ctx.fill();

    const img = towerSprite(t.type);
    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cx - half, cy - half, size, size, cornerRadius);
      ctx.clip();
      ctx.drawImage(img, cx - half, cy - half, size, size);
      ctx.restore();
    } else {
      ctx.fillStyle = TOWER_COLORS[t.type];
      ctx.beginPath();
      ctx.roundRect(cx - half, cy - half, size, size, cornerRadius);
      ctx.fill();
    }

    drawTopLeftBevel(ctx, cx - half, cy - half, size, size, cornerRadius, 'rgba(255, 238, 195, 0.28)');

    ctx.beginPath();
    ctx.strokeStyle = isSelected ? '#fde68a' : 'rgba(0,0,0,0.7)';
    ctx.lineWidth = isSelected ? 3 : 1.6;
    ctx.roundRect(cx - half, cy - half, size, size, cornerRadius);
    ctx.stroke();
    ctx.restore();

    // 2) Directional Turret Barrel / Weapon Mount with Recoil
    ctx.save();
    ctx.translate(cx + recoilX, cy + recoilY);
    ctx.rotate(aimAngle);

    const barrelColor = isSelected ? '#fde68a' : '#1e1b18';
    const barrelTrim = isSelected ? '#d97706' : '#92400e';
    ctx.fillStyle = barrelColor;
    ctx.strokeStyle = barrelTrim;
    ctx.lineWidth = 1.5;

    if (t.type === 'crossbow') {
      ctx.beginPath();
      ctx.moveTo(8, -12);
      ctx.lineTo(12, 0);
      ctx.lineTo(8, 12);
      ctx.stroke();
      ctx.fillRect(0, -2.5, 18, 5);
      ctx.strokeRect(0, -2.5, 18, 5);
    } else if (t.type === 'mortar') {
      ctx.beginPath();
      ctx.roundRect(-2, -5.5, 20, 11, [0, 3, 3, 0]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(16, -6.5, 3.5, 13);
    } else if (t.type === 'coil') {
      ctx.fillRect(2, -4.5, 16, 3);
      ctx.fillRect(2, 1.5, 16, 3);
      ctx.strokeStyle = '#c084fc';
      ctx.strokeRect(2, -4.5, 16, 3);
      ctx.strokeRect(2, 1.5, 16, 3);
    } else if (t.type === 'hammer') {
      ctx.fillRect(-2, -3, 14, 6);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(12, -7, 7, 14);
      ctx.strokeRect(12, -7, 7, 14);
    } else if (t.type === 'grinder') {
      ctx.beginPath();
      ctx.arc(8, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (t.type === 'frost') {
      ctx.fillRect(0, -3.5, 15, 7);
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(0, -3.5, 15, 7);
    }

    // 3) L2 Branch Visual Silhouette Differences
    if (t.level === 2 && t.branch) {
      if (t.branch === 'a') {
        // Branch A: Heavy Forged Brass / Amber Crenelated Gear Flange & Core
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.2;
        ctx.fillStyle = 'rgba(180, 83, 9, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fde68a';
        for (let g = 0; g < 6; g++) {
          const ang = (g * Math.PI) / 3;
          ctx.fillRect(Math.cos(ang) * 12.5 - 2, Math.sin(ang) * 12.5 - 2, 4, 4);
        }
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.restore();
      } else if (t.branch === 'b') {
        // Branch B: Crystalline Hexagonal Arcane Cyan Focusing Ring & Prongs
        ctx.save();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.2;
        ctx.fillStyle = 'rgba(6, 182, 212, 0.35)';
        ctx.beginPath();
        for (let h = 0; h < 6; h++) {
          const ang = (h * Math.PI) / 3;
          const hx = Math.cos(ang) * 14;
          const hy = Math.sin(ang) * 14;
          if (h === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#67e8f9';
        for (const spikeAng of [-0.45, 0, 0.45]) {
          ctx.fillRect(Math.cos(spikeAng) * 14 - 1.5, Math.sin(spikeAng) * 14 - 1.5, 3.5, 3.5);
        }
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#a5f3fc';
        ctx.fill();
        ctx.restore();
      }
    }

    // 4) Additive Muzzle Flash Burst at Barrel Tip
    if (vis && vis.muzzleFlashLife > 0) {
      const flashAlpha = Math.min(1, vis.muzzleFlashLife / 0.1);
      const barrelTip = size * 0.52;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = flashAlpha;

      const flareGrad = ctx.createRadialGradient(barrelTip, 0, 1, barrelTip, 0, 14);
      flareGrad.addColorStop(0, '#ffffff');
      flareGrad.addColorStop(0.35, vis.muzzleFlashColor);
      flareGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(barrelTip, 0, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = vis.muzzleFlashColor;
      ctx.beginPath();
      ctx.moveTo(barrelTip, -3);
      ctx.lineTo(barrelTip + 12, 0);
      ctx.lineTo(barrelTip, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Overdrive additive clockwork energy arcs
    if (state.overdriveRemaining > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(cx, cy);
      ctx.rotate(dashOffset * 0.16 * (t.id % 2 === 0 ? 1 : -1));
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i <= t.level; i++) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(cx - 12 + i * 12, cy + size / 2 - 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (t.level === 2 && t.branch) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.beginPath();
      ctx.arc(cx + size / 2 - 8, cy - size / 2 + 8, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.branch === 'b' ? '#67e8f9' : '#fde68a';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.branch.toUpperCase(), cx + size / 2 - 8, cy - size / 2 + 8);
    }
  }
}

function traceEnemySilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  flying: boolean,
): void {
  ctx.beginPath();
  if (flying) {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
}

function drawEnemies(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  dashOffset: number,
  vfx?: VfxManager,
): void {
  for (const e of state.enemies) {
    const cx = e.worldX * CELL;
    const cy = e.worldY * CELL;
    const r =
      e.type === 'boss' ? 18 : e.type === 'ironclad' || e.type === 'bloater' ? 14 : 10;
    if (state.campaign && e.type === chapters[state.campaign.chapter].elite) {
      ctx.save();
      ctx.lineWidth=2;
      ctx.strokeStyle=chapters[state.campaign.chapter].effect==='rush' ? '#ff9545' : '#6ef0d9';
      ctx.beginPath();
      ctx.arc(cx,cy,r+3,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }
    const img = enemySprite(e.type);
    const size = r * 2.2;

    // Grounded 2.5D contact shadow (further below for flying units)
    ctx.save();
    ctx.fillStyle = e.flying ? 'rgba(0, 0, 0, 0.32)' : 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, cy + r * (e.flying ? 1.15 : 0.72), r * 0.85, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      traceEnemySilhouette(ctx, cx, cy, r, e.flying);
      ctx.clip();
      ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
      ctx.restore();

      traceEnemySilhouette(ctx, cx, cy, r, e.flying);
      ctx.strokeStyle = e.flying ? '#ffffff' : ENEMY_COLORS[e.type];
      ctx.lineWidth = e.type === 'boss' ? 3 : 2;
      ctx.stroke();

      if (e.type === 'boss') {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.58)';
        ctx.lineWidth = 1.6;
        ctx.arc(cx, cy, r + 3 + Math.sin(dashOffset * 0.4) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      traceEnemySilhouette(ctx, cx, cy, r, e.flying);
      ctx.fillStyle = ENEMY_COLORS[e.type];
      ctx.strokeStyle = e.flying ? '#ffffff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }

    // Brief (~80ms) white hit-flash on damage
    const flashRemaining = vfx?.hitFlashes.get(e.id) ?? 0;
    if (flashRemaining > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.9, (flashRemaining / 0.08) * 0.85);
      ctx.fillStyle = '#ffffff';
      traceEnemySilhouette(ctx, cx, cy, r, e.flying);
      ctx.fill();
    }
    ctx.restore();

    const barW = r * 2.2;
    const pct = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.fillRect(cx - barW / 2, cy - r - 9, barW, 4);
    ctx.fillStyle = pct > 0.4 ? '#4ade80' : '#f87171';
    ctx.fillRect(cx - barW / 2, cy - r - 9, barW * pct, 4);
  }
}

function drawBiomeBadge(ctx: CanvasRenderingContext2D, biome: BiomeConfig, wave: number): void {
  const label = `${biome.name} · ${formatBiomeWaveRange(wave)}`;
  ctx.save();
  ctx.font = 'bold 11px system-ui, sans-serif';
  const textWidth = ctx.measureText(label).width;
  const pillW = Math.ceil(textWidth + 26);
  const pillH = 22;
  const px = 12;
  const py = BOARD_H - pillH - 10;

  ctx.fillStyle = biome.badgeBg;
  ctx.beginPath();
  ctx.roundRect(px, py, pillW, pillH, 11);
  ctx.fill();

  ctx.strokeStyle = biome.accentColor;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.fillStyle = biome.accentColor;
  ctx.beginPath();
  ctx.arc(px + 11, py + pillH / 2, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = biome.badgeText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + 19, py + pillH / 2 + 0.5);
  ctx.restore();
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  hoverCell: Cell | null,
  selectedTowerType: TowerType | null,
  selectedTowerId: number | null,
  previewDelta?: number | null,
  dashOffset = 0,
  vfx?: VfxManager,
): void {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);

  const biome = getBiomeForWave(state.wave);
  const shakeX = vfx ? vfx.shakeOffsetX : 0;
  const shakeY = vfx ? vfx.shakeOffsetY : 0;

  ctx.save();
  if (shakeX !== 0 || shakeY !== 0) {
    ctx.translate(shakeX, shakeY);
  }

  drawBoardFloor(ctx, biome);
  drawGridAndPortals(ctx, state, dashOffset);

  const occupancy = buildOccupancyFrom(state);
  for (const portal of state.entrances) {
    const currentPath = reconstructPath(occupancy, state.gridW, state.gridH, portal, state.exit);
    if (currentPath) drawPathLine(ctx, currentPath, 'rgba(250, 204, 21, 0.55)', true, dashOffset);
  }

  drawPlacementPreview(
    ctx,
    state,
    occupancy,
    hoverCell,
    selectedTowerType,
    previewDelta,
    dashOffset,
  );

  // Persistent fading floor decals beneath towers & enemies
  if (vfx) drawFloorDecals(ctx, vfx);

  // Torque transmission conduits and meshing micro-gears between adjacent towers
  const torqueCandidate = selectedTowerType ? hoverCell : null;
  const torqueResult = resolveTowerTorqueLinks(state.towers, torqueCandidate);
  drawTorqueNetwork(ctx, torqueResult, dashOffset, state.overdriveRemaining);

  drawTowers(ctx, state, hoverCell, selectedTowerType, selectedTowerId, dashOffset, vfx);
  drawEnemies(ctx, state, dashOffset, vfx);

  if (vfx) {
    drawVfx(ctx, vfx);
    drawAmbientParticles(ctx, vfx);
  }

  ctx.restore();

  // Steampunk Corner Gears (anchored cleanly outside world camera shake)
  const gearSpeed = state.overdriveRemaining > 0 ? 3.0 : 1.0;
  const gearAng = dashOffset * 0.12 * gearSpeed;
  drawBrassGear(ctx, 22, 22, 16, 10, gearAng, 'rgba(146, 64, 14, 0.85)', '#f59e0b');
  drawBrassGear(ctx, 45, 30, 11, 8, -gearAng * 1.45, 'rgba(120, 53, 15, 0.85)', '#d97706');
  drawBrassGear(ctx, BOARD_W - 22, 22, 16, 10, -gearAng, 'rgba(146, 64, 14, 0.85)', '#f59e0b');
  drawBrassGear(
    ctx,
    BOARD_W - 45,
    30,
    11,
    8,
    gearAng * 1.45,
    'rgba(120, 53, 15, 0.85)',
    '#d97706',
  );

  if (state.overdriveRemaining > 0) {
    ctx.save();
    const pulse = 0.5 + 0.5 * Math.sin(dashOffset * 0.5);
    ctx.strokeStyle = `rgba(245, 158, 11, ${0.45 + pulse * 0.4})`;
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, BOARD_W - 5, BOARD_H - 5);
    ctx.restore();
  }

  drawBiomeBadge(ctx, biome, state.wave);
}

export function Battlefield({
  state,
  hoverCell,
  selectedTowerType,
  selectedTowerId,
  onCellHover,
  onCellClick,
  previewDelta,
  isSealed,
  isAttract = false,
  frozen = false,
}: BattlefieldProps): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [keyboardCell, setKeyboardCell] = useState<Cell>({ x: 1, y: 4 });
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const [, setSpritesTick] = useState(0);

  const vfxRef = useRef<VfxManager>(createVfxManager(isAttract));
  vfxRef.current.isAttract = isAttract;
  const isAttractRef = useRef(isAttract);
  isAttractRef.current = isAttract;

  const prevTowersRef = useRef<Map<number, number>>(new Map());
  const prevEnemiesRef = useRef<Map<number, number>>(new Map());
  const prevComboRef = useRef(0);
  const prevOverdriveRef = useRef(0);

  const stateRef = useRef(state);
  stateRef.current = state;
  const hoverCellRef = useRef(hoverCell);
  hoverCellRef.current = hoverCell;
  const selectedTowerTypeRef = useRef(selectedTowerType);
  selectedTowerTypeRef.current = selectedTowerType;
  const selectedTowerIdRef = useRef(selectedTowerId);
  selectedTowerIdRef.current = selectedTowerId;
  const previewDeltaRef = useRef(previewDelta);
  previewDeltaRef.current = previewDelta;
  const isSealedRef = useRef(isSealed);
  isSealedRef.current = isSealed;

  useEffect(() => {
    preloadBattlefieldSprites();
    const imgs = [
      ...(['crossbow', 'grinder', 'frost', 'coil', 'hammer', 'mortar'] as const).map(towerSprite),
      ...(
        ['grunt', 'runner', 'ironclad', 'kite', 'gearbug', 'bloater', 'shellbug', 'boss'] as const
      ).map(enemySprite),
    ];
    const bump = () => setSpritesTick((n) => n + 1);
    for (const img of imgs) {
      if (!img.complete) img.addEventListener('load', bump);
    }
    return () => {
      for (const img of imgs) img.removeEventListener('load', bump);
    };
  }, []);

  // Detect combat events when state updates
  useEffect(() => {
    const vfx = vfxRef.current;
    const prevT = prevTowersRef.current;
    const prevE = prevEnemiesRef.current;

    spawnCombatVfx(vfx, state, prevT, prevE, prevComboRef.current, isAttract);

    if (state.overdriveRemaining > 0 && prevOverdriveRef.current <= 0) {
      spawnOverdriveVfx(vfx, state, isAttract);
    }
    prevOverdriveRef.current = state.overdriveRemaining;
    prevComboRef.current = state.currentCombo;

    const nextT = new Map<number, number>();
    for (const t of state.towers) nextT.set(t.id, t.cooldown);
    prevTowersRef.current = nextT;

    const nextE = new Map<number, number>();
    for (const e of state.enemies) nextE.set(e.id, e.hp);
    prevEnemiesRef.current = nextE;
  }, [state, isAttract]);

  // Preserve the animation clock and particle lifetimes while reading or paused.
  const animationMs = useRef(0);
  useLayoutEffect(() => {
    if (frozen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const vfx = vfxRef.current;
      updateTowerAimAngles(vfx, stateRef.current.towers, stateRef.current.enemies);
      updateVfx(vfx, dt, stateRef.current.wave, isAttractRef.current);

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== BOARD_W * dpr || canvas.height !== BOARD_H * dpr) {
        canvas.width = BOARD_W * dpr;
        canvas.height = BOARD_H * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      animationMs.current += dt * 1000;
      const dashOffset = (animationMs.current / 35) % 20;
      draw(
        ctx,
        stateRef.current,
        hoverCellRef.current,
        selectedTowerTypeRef.current,
        selectedTowerIdRef.current,
        previewDeltaRef.current,
        dashOffset,
        vfx,
      );
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [frozen]);

  function cellFromEvent(e: { clientX: number; clientY: number }): Cell | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const scaleX = BOARD_W / rect.width;
    const scaleY = BOARD_H / rect.height;
    const lx = (e.clientX - rect.left) * scaleX;
    const ly = (e.clientY - rect.top) * scaleY;
    const gx = Math.floor(lx / CELL);
    const gy = Math.floor(ly / CELL);
    if (gx < 0 || gx >= GRID_W || gy < 0 || gy >= GRID_H) return null;
    return { x: gx, y: gy };
  }

  return (
    <div className="w-full max-w-3xl mx-auto" style={{ aspectRatio: `${GRID_W} / ${GRID_H}` }}>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block', borderRadius: 12, touchAction: 'pan-y' }}
        className="border border-amber-900/50 shadow-2xl"
        onPointerMove={(e) => {
          if (!isAttract && e.pointerType !== 'touch' && !keyboardFocused) onCellHover(cellFromEvent(e));
        }}
        onPointerLeave={() => {
          if (!keyboardFocused) onCellHover(null);
        }}
        onClick={(e) => {
          const cell = cellFromEvent(e);
          if (!isAttract && cell) onCellClick(cell.x, cell.y);
        }}
        onFocus={(e) => {
          if (!e.currentTarget.matches(':focus-visible')) return;
          setKeyboardFocused(true);
          onCellHover(keyboardCell);
        }}
        onBlur={() => {
          setKeyboardFocused(false);
          onCellHover(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onCellClick(keyboardCell.x, keyboardCell.y);
            return;
          }
          const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
          const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
          if (!dx && !dy) return;
          e.preventDefault();
          const next = {
            x: Math.max(0, Math.min(GRID_W - 1, keyboardCell.x + dx)),
            y: Math.max(0, Math.min(GRID_H - 1, keyboardCell.y + dy)),
          };
          setKeyboardFocused(true);
          setKeyboardCell(next);
          onCellHover(next);
        }}
        tabIndex={isAttract ? undefined : 0}
        role={isAttract ? 'img' : 'application'}
        aria-label="發條守城戰場"
        aria-describedby={isAttract ? undefined : 'ck-battleboard-instructions'}
      />
      {!isAttract && (
        <p id="ck-battleboard-instructions" className="sr-only">
          使用方向鍵移動，按 Enter 放塔或選塔。
        </p>
      )}
      {keyboardFocused && (
        <p className="sr-only" aria-live="polite">第 {keyboardCell.x + 1} 欄，第 {keyboardCell.y + 1} 列</p>
      )}
    </div>
  );
}
