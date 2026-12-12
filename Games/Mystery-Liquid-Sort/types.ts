
// Const object (not enum) so Node --experimental-strip-types can import this module.
export const Color = {
  RED: '#ef4444',
  BLUE: '#3b82f6',
  GREEN: '#22c55e',
  YELLOW: '#eab308',
  PURPLE: '#a855f7',
  ORANGE: '#f97316',
  CYAN: '#06b6d4',
  GRAY: '#9ca3af', // Placeholder for empty
} as const;

export type Color = (typeof Color)[keyof typeof Color];

export type GameMode =
  | 'adventure'
  | 'quick_play'
  | 'puzzle_pack'
  | 'mix_challenge'
  | 'mechanism_pack'
  | 'daily';

/** Quick-play challenge rule overlay (normal = classic unlimited). */
export type QpVariant = 'normal' | 'moves' | 'timed';

/** Cosmetic bottle frame unlocked with coins. */
export type BottleSkinId = 'classic' | 'amber' | 'frost' | 'obsidian';

/** Cosmetic liquid surface style unlocked with coins. */
export type LiquidSkinId = 'plain' | 'shimmer' | 'prism';

export interface Layer {
  color: Color;
  isHidden: boolean; // If true, displays '?'
  id: string; // Unique ID for animation keys
}

export interface BottleData {
  id: string;
  layers: Layer[];
  capacity: number;
  isCompleted: boolean; // True if full and single color
  /**
   * True when this bottle belongs to a board where liquid mixing (see
   * services/gameLogic.ts: MIXING_MIN_LEVEL, MIX_RESULTS) is allowed.
   * Optional and defaults to falsy — bottles built outside generateLevel
   * (e.g. the "buy a bottle" power-up in Game.tsx) simply don't opt in.
   */
  mixingEnabled?: boolean;
  /**
   * Blocked bottles cannot be selected as source or target until unlocked
   * (mechanism pack: unlock one per order delivery, board order).
   */
  isBlocked?: boolean;
}

export interface Order {
  id: string;
  color: Color; // The color required by the customer
  isCompleted: boolean;
  isLocked: boolean; // Only visible orders can be fulfilled
}

export interface GameState {
  mode: GameMode;
  level: number; // In quick play, this represents difficulty tier
  difficultyLabel?: string; // e.g. "Easy", "Hard"
  coins: number;
  undoCount?: number;
  bottles: BottleData[];
  orders: Order[]; // Replaces completedBottles. Tracks customer requests.
  selectedBottleId: string | null;
  history: { bottles: BottleData[], orders: Order[], item?: boolean }[];
  isWin: boolean;
  initialBoardState?: { bottles: BottleData[], orders: Order[] }; // To allow consistent restarts
}

// --- NEW: Daily Mission Types ---
export type MissionType = 'POUR' | 'WIN_LEVEL' | 'USE_ITEM';

export interface DailyMission {
  id: string;
  type: MissionType;
  descriptionKey: string;  // i18n key, e.g. 'mission.pour'
  target: number;     // Goal value (e.g., 50 pours)
  progress: number;   // Current value
  reward: number;     // Coins
  isClaimed: boolean;
}
