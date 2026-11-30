import type { TorqueLink, TorqueNetwork, Tower } from './types.ts';

/**
 * Resolves torque connections between adjacent towers on the 12x8 keep grid.
 * Adjacent towers (orthogonal 4-neighbors) transmit mechanical torque via brass conduits,
 * accelerating internal clockwork escapements and increasing tower fire rate.
 */
export function resolveTorqueNetwork(
  towers: Tower[],
): TorqueNetwork {
  const links: TorqueLink[] = [];
  const towerBoosts = new Map<string, number>();

  // Map position to tower
  const posMap = new Map<string, Tower>();
  for (const t of towers) {
    posMap.set(`${t.x},${t.y}`, t);
    towerBoosts.set(t.id, 1.0);
  }

  // Find orthogonal connections (right and down to avoid duplicate links)
  const connectedPairs: [Tower, Tower][] = [];
  const adjacency = new Map<string, string[]>();
  for (const t of towers) {
    adjacency.set(t.id, []);
  }

  const checkDirs = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
  ];

  for (const t of towers) {
    for (const d of checkDirs) {
      const neighbor = posMap.get(`${t.x + d.dx},${t.y + d.dy}`);
      if (neighbor) {
        connectedPairs.push([t, neighbor]);
        adjacency.get(t.id)!.push(neighbor.id);
        adjacency.get(neighbor.id)!.push(t.id);

        links.push({
          id: `link_${t.id}_${neighbor.id}`,
          fromTowerId: t.id,
          toTowerId: neighbor.id,
          fromX: t.x,
          fromY: t.y,
          toX: neighbor.x,
          toY: neighbor.y,
          power: 1.0,
        });
      }
    }
  }

  // Calculate connected components for network resonance bonus
  const visited = new Set<string>();
  const componentSizes = new Map<string, number>();

  for (const t of towers) {
    if (!visited.has(t.id)) {
      const component: string[] = [];
      const queue = [t.id];
      visited.add(t.id);

      while (queue.length > 0) {
        const curId = queue.shift()!;
        component.push(curId);
        for (const neighborId of adjacency.get(curId) ?? []) {
          if (!visited.has(neighborId)) {
            visited.add(neighborId);
            queue.push(neighborId);
          }
        }
      }

      for (const id of component) {
        componentSizes.set(id, component.length);
      }
    }
  }

  // Calculate individual synergy boost
  for (const t of towers) {
    const neighborCount = adjacency.get(t.id)?.length ?? 0;
    const netSize = componentSizes.get(t.id) ?? 1;

    // +15% per neighbor (max +60% for 4 neighbors) + 10% if part of a cluster >= 3 towers
    let multiplier = 1.0 + neighborCount * 0.15;
    if (netSize >= 3) {
      multiplier += 0.10;
    }

    towerBoosts.set(t.id, Math.round(multiplier * 100) / 100);
  }

  return { links, towerBoosts };
}
