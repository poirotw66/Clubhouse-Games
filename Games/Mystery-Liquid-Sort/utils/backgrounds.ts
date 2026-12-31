/**
 * Background system for the game
 * Supports multiple background types: gradients and high-resolution apothecary scenes.
 */

/**
 * Resolve a public asset path cleanly from document.baseURI in browser runtime
 * (works under standalone `./`, Capacitor, and GitHub Pages subpaths),
 * with a safe Vite BASE_URL fallback in non-DOM environments (Node checks).
 */
export function publicAsset(path: string): string {
    const normalized = path.replace(/^\/+/, '');
    if (typeof document !== 'undefined' && document.baseURI) {
        try {
            return new URL(normalized, document.baseURI).href;
        } catch {
            // Fall through to BASE_URL resolution
        }
    }
    const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';
    const cleanBase = base.endsWith('/') ? base : `${base}/`;
    return `${cleanBase}${normalized}`;
}

export interface BackgroundConfig {
    id: number;
    name: string;
    zhName?: string;
    subtitle?: string;
    accent?: string;
    type: 'gradient' | 'image';
    // For gradient backgrounds
    gradient?: {
        from: string;
        to: string;
        radial?: {
            color: string;
            opacity: number;
        };
    };
    // For image backgrounds (relative path under public/)
    imagePath?: string;
    imageUrl?: string;
    overlay?: string; // Overlay color with opacity for readability
}

/** Default showcase scene: freshly painted Bioluminescent Alchemy Lab */
export const DEFAULT_SCENE_ID = 16;

const BG_STORAGE_KEY = 'mls_background_id';
const BG_PINNED_KEY = 'mls_background_pinned';

/**
 * Background configurations
 * 12 gradient atmospheres + 9 illustrated scenes = 21 total
 */
export const BACKGROUNDS: BackgroundConfig[] = [
    // Classic 12 gradient atmospheres (1-12)
    {
        id: 1,
        name: 'Arcane Amethyst',
        zhName: '紫晶奧術',
        type: 'gradient',
        accent: '#c084fc',
        gradient: {
            from: '#24143b',
            to: '#080914',
            radial: { color: 'rgba(168,85,247,0.22)', opacity: 0.22 }
        }
    },
    {
        id: 2,
        name: 'Deep Sapphire',
        zhName: '深海藍寶',
        type: 'gradient',
        accent: '#38bdf8',
        gradient: {
            from: '#121a36',
            to: '#070b18',
            radial: { color: 'rgba(56,189,248,0.22)', opacity: 0.22 }
        }
    },
    {
        id: 3,
        name: 'Abyssal Cyan',
        zhName: '幽淵青碧',
        type: 'gradient',
        accent: '#22d3ee',
        gradient: {
            from: '#091d2e',
            to: '#060c18',
            radial: { color: 'rgba(6,182,212,0.2)', opacity: 0.2 }
        }
    },
    {
        id: 4,
        name: 'Astral Dream',
        zhName: '星界幻夢',
        type: 'gradient',
        accent: '#a855f7',
        gradient: {
            from: '#2d1866',
            to: '#0e0722',
            radial: { color: 'rgba(168,85,247,0.24)', opacity: 0.24 }
        }
    },
    {
        id: 5,
        name: 'Emerald Vial',
        zhName: '翠玉秘境',
        type: 'gradient',
        accent: '#34d399',
        gradient: {
            from: '#102920',
            to: '#06110d',
            radial: { color: 'rgba(34,197,94,0.18)', opacity: 0.18 }
        }
    },
    {
        id: 6,
        name: 'Crimson Elixir',
        zhName: '緋紅靈藥',
        type: 'gradient',
        accent: '#f87171',
        gradient: {
            from: '#2f1419',
            to: '#120709',
            radial: { color: 'rgba(239,68,68,0.18)', opacity: 0.18 }
        }
    },
    {
        id: 7,
        name: 'Molten Copper',
        zhName: '熔金暮光',
        type: 'gradient',
        accent: '#fb923c',
        gradient: {
            from: '#382011',
            to: '#120a06',
            radial: { color: 'rgba(249,115,22,0.22)', opacity: 0.22 }
        }
    },
    {
        id: 8,
        name: 'Teal Twilight',
        zhName: '青煙微光',
        type: 'gradient',
        accent: '#2dd4bf',
        gradient: {
            from: '#11292b',
            to: '#061113',
            radial: { color: 'rgba(20,184,166,0.2)', opacity: 0.2 }
        }
    },
    {
        id: 9,
        name: 'Rose Mist',
        zhName: '玫瑰迷霧',
        type: 'gradient',
        accent: '#f472b6',
        gradient: {
            from: '#2f152c',
            to: '#120712',
            radial: { color: 'rgba(236,72,153,0.18)', opacity: 0.18 }
        }
    },
    {
        id: 10,
        name: 'Alchemist Gold',
        zhName: '琥珀金光',
        type: 'gradient',
        accent: '#fbbf24',
        gradient: {
            from: '#312510',
            to: '#110d06',
            radial: { color: 'rgba(234,179,8,0.22)', opacity: 0.22 }
        }
    },
    {
        id: 11,
        name: 'Obsidian Indigo',
        zhName: '曜石靛夜',
        type: 'gradient',
        accent: '#818cf8',
        gradient: {
            from: '#16163a',
            to: '#070718',
            radial: { color: 'rgba(99,102,241,0.2)', opacity: 0.2 }
        }
    },
    {
        id: 12,
        name: 'Jade Sanctum',
        zhName: '翡翠聖殿',
        type: 'gradient',
        accent: '#10b981',
        gradient: {
            from: '#123428',
            to: '#061410',
            radial: { color: 'rgba(16,185,129,0.2)', opacity: 0.2 }
        }
    },

    // 9 Regenerated High-Resolution Scenes (13-21)
    {
        id: 16,
        name: 'Alchemy Lab',
        zhName: '鍊金秘境工坊',
        subtitle: '輝光藥劑與黃銅蒸餾器',
        accent: '#38bdf8',
        type: 'image',
        imagePath: 'backgrounds/alchemy-lab.jpg',
        imageUrl: publicAsset('backgrounds/alchemy-lab.jpg'),
        overlay: 'rgba(6,8,18,0.48)'
    },
    {
        id: 18,
        name: 'Aquarium',
        zhName: '深海螢光水族',
        subtitle: '幽藍水母與珊瑚微光',
        accent: '#22d3ee',
        type: 'image',
        imagePath: 'backgrounds/aquarium.jpg',
        imageUrl: publicAsset('backgrounds/aquarium.jpg'),
        overlay: 'rgba(5,12,24,0.45)'
    },
    {
        id: 13,
        name: 'Taiwan Night Market',
        zhName: '台灣燈籠夜市',
        subtitle: '紅金燈海與煙火微醺',
        accent: '#f59e0b',
        type: 'image',
        imagePath: 'backgrounds/taiwan-night-market.jpg',
        imageUrl: publicAsset('backgrounds/taiwan-night-market.jpg'),
        overlay: 'rgba(10,7,14,0.52)'
    },
    {
        id: 14,
        name: 'Taipei Street',
        zhName: '台北霓虹街景',
        subtitle: '雨夜招牌與都市流光',
        accent: '#60a5fa',
        type: 'image',
        imagePath: 'backgrounds/taipei-street.jpg',
        imageUrl: publicAsset('backgrounds/taipei-street.jpg'),
        overlay: 'rgba(7,9,20,0.52)'
    },
    {
        id: 15,
        name: 'Traditional Taiwan Alley',
        zhName: '古巷紅燈秘道',
        subtitle: '靜謐石板與暖金燈籠',
        accent: '#fb923c',
        type: 'image',
        imagePath: 'backgrounds/taiwan-alley.jpg',
        imageUrl: publicAsset('backgrounds/taiwan-alley.jpg'),
        overlay: 'rgba(12,8,12,0.50)'
    },
    {
        id: 17,
        name: 'Neon Arcade',
        zhName: '霓虹賽博遊樂場',
        subtitle: '紫青霓光與復古機台',
        accent: '#e879f9',
        type: 'image',
        imagePath: 'backgrounds/neon-arcade.jpg',
        imageUrl: publicAsset('backgrounds/neon-arcade.jpg'),
        overlay: 'rgba(10,6,22,0.50)'
    },
    {
        id: 19,
        name: 'Bamboo Garden',
        zhName: '月夜竹林秘庭',
        subtitle: '翠影螢火與清雅石燈',
        accent: '#34d399',
        type: 'image',
        imagePath: 'backgrounds/bamboo-garden.jpg',
        imageUrl: publicAsset('backgrounds/bamboo-garden.jpg'),
        overlay: 'rgba(5,14,12,0.48)'
    },
    {
        id: 20,
        name: 'Neon Rooftop',
        zhName: '星夜霓虹天台',
        subtitle: '俯瞰都會光海與星際夜風',
        accent: '#818cf8',
        type: 'image',
        imagePath: 'backgrounds/neon-rooftop.jpg',
        imageUrl: publicAsset('backgrounds/neon-rooftop.jpg'),
        overlay: 'rgba(6,8,22,0.50)'
    },
    {
        id: 21,
        name: 'Candy Shop',
        zhName: '幻彩糖果藥舖',
        subtitle: '繽紛晶罐與甜蜜琉璃光',
        accent: '#f472b6',
        type: 'image',
        imagePath: 'backgrounds/candy-shop.jpg',
        imageUrl: publicAsset('backgrounds/candy-shop.jpg'),
        overlay: 'rgba(14,7,18,0.46)'
    }
];

/** The 9 freshly illustrated image scenes (ordered with Alchemy Lab first). */
export const SCENE_BACKGROUNDS: BackgroundConfig[] = BACKGROUNDS.filter((bg) => bg.type === 'image');

/** The 12 classic arcane gradient atmospheres. */
export const GRADIENT_BACKGROUNDS: BackgroundConfig[] = BACKGROUNDS.filter((bg) => bg.type === 'gradient');

/** Resolve a background's live imageUrl dynamically via publicAsset. */
export function resolveBackgroundUrl(bg: BackgroundConfig): string | undefined {
    if (bg.imagePath) return publicAsset(bg.imagePath);
    return bg.imageUrl;
}

/**
 * Get background by ID
 */
export function getBackgroundById(id: number): BackgroundConfig | undefined {
    return BACKGROUNDS.find(bg => bg.id === id);
}

/**
 * Get random background
 */
export function getRandomBackground(): BackgroundConfig {
    const randomIndex = Math.floor(Math.random() * SCENE_BACKGROUNDS.length);
    return SCENE_BACKGROUNDS[randomIndex] ?? BACKGROUNDS[0];
}

/**
 * Get background by level (for adventure & pack modes).
 * Cycles through the 9 illustrated apothecary scenes so every level feels lush.
 */
export function getBackgroundByLevel(level: number): BackgroundConfig {
    const pool = SCENE_BACKGROUNDS.length > 0 ? SCENE_BACKGROUNDS : BACKGROUNDS;
    const index = Math.abs(Math.max(1, level) - 1) % pool.length;
    return pool[index];
}

/**
 * Whether the player pinned their chosen scene across all modes.
 */
export function isBackgroundPinned(): boolean {
    try {
        return localStorage.getItem(BG_PINNED_KEY) === '1';
    } catch {
        return false;
    }
}

export function setBackgroundPinned(pinned: boolean): void {
    try {
        localStorage.setItem(BG_PINNED_KEY, pinned ? '1' : '0');
    } catch {
        /* private mode */
    }
}

/**
 * Get saved background preference from localStorage (defaults to Alchemy Lab scene).
 */
export function getSavedBackground(): BackgroundConfig {
    try {
        const savedId = localStorage.getItem(BG_STORAGE_KEY);
        if (savedId) {
            const bg = getBackgroundById(parseInt(savedId, 10));
            if (bg) return bg;
        }
    } catch {
        /* private mode */
    }
    return getBackgroundById(DEFAULT_SCENE_ID) ?? BACKGROUNDS[0];
}

/**
 * Save background preference to localStorage.
 */
export function saveBackground(id: number): void {
    try {
        localStorage.setItem(BG_STORAGE_KEY, id.toString());
    } catch {
        /* private mode */
    }
}
