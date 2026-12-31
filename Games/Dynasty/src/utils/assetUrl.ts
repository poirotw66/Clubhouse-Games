import { CLUBS } from '../game/config';

/**
 * Resolves a public/ asset relative to the current document base URI so files
 * load reliably both at root dev (`http://localhost:3000/`) and under nested
 * GitHub Pages paths (`/Clubhouse-Games/Games/Dynasty/dist/`).
 */
export function publicAsset(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      return new URL(clean, document.baseURI).href;
    } catch {
      // fall through to Vite BASE_URL
    }
  }
  const base = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return `${base.endsWith('/') ? base : `${base}/`}${clean}`;
}

export interface ClubVisualTheme {
  accent: string;
  accentSoft: string;
  border: string;
  glow: string;
  en: string;
  badgeTag: string;
}

export const CLUB_THEMES: Record<string, ClubVisualTheme> = {
  lions: {
    accent: '#fbbf24',
    accentSoft: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(251, 191, 36, 0.48)',
    glow: 'rgba(245, 158, 11, 0.25)',
    en: 'SOUTHERN LIONS',
    badgeTag: '老牌豪門',
  },
  angels: {
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.16)',
    border: 'rgba(56, 189, 248, 0.48)',
    glow: 'rgba(56, 189, 248, 0.25)',
    en: 'TAOYUAN ANGELS',
    badgeTag: '金元艦隊',
  },
  cannons: {
    accent: '#f87171',
    accentSoft: 'rgba(239, 68, 68, 0.16)',
    border: 'rgba(248, 113, 113, 0.48)',
    glow: 'rgba(239, 68, 68, 0.25)',
    en: 'TAICHUNG CANNONS',
    badgeTag: '暴力打線',
  },
  eagles: {
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.16)',
    border: 'rgba(52, 211, 153, 0.48)',
    glow: 'rgba(52, 211, 153, 0.25)',
    en: 'TAINAN EAGLES',
    badgeTag: '頂級農場',
  },
  dolphins: {
    accent: '#22d3ee',
    accentSoft: 'rgba(34, 211, 238, 0.16)',
    border: 'rgba(34, 211, 238, 0.48)',
    glow: 'rgba(34, 211, 238, 0.25)',
    en: 'NEW TAIPEI DOLPHINS',
    badgeTag: '均衡中堅',
  },
  volcano: {
    accent: '#fb923c',
    accentSoft: 'rgba(249, 115, 22, 0.18)',
    border: 'rgba(251, 146, 60, 0.50)',
    glow: 'rgba(249, 115, 22, 0.28)',
    en: 'KAOHSIUNG VOLCANO',
    badgeTag: '衛冕勁旅',
  },
};

export function clubTheme(teamId: string): ClubVisualTheme {
  return CLUB_THEMES[teamId] ?? CLUB_THEMES.eagles;
}

export function clubCrestUrl(teamId: string, format: 'jpg' | 'svg' = 'jpg'): string {
  return publicAsset(`clubs/${teamId}.${format}`);
}

export function clubIdByName(name: string): string | null {
  const hit = CLUBS.find((c) => c.name === name || c.id === name);
  return hit ? hit.id : null;
}
