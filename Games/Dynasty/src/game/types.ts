export type Position = 'P' | 'C' | 'IF' | 'OF';

export interface Attributes {
  contact: number;
  power: number;
  speed: number;
  fielding: number;
  eye: number;
  velocity: number;
  control: number;
  breaking: number;
  stamina: number;
  guts: number;
}

export type AttrKey = keyof Attributes;

export type Level = 'major' | 'farm';

export interface Player {
  id: string;
  name: string;
  position: Position;
  age: number;
  attrs: Attributes;
  /** True ceiling. Never shown — the scouting band is all the player ever sees. */
  potential: number;
  /** Scouting estimate of `potential`; widens or narrows with scouting spend. */
  band: { low: number; high: number };
  salary: number;
  /** Contract years remaining, including the season about to be played. */
  years: number;
  level: Level;
  /** Seasons still missed through injury. */
  injuredSeasons: number;
  /** Drafted by the player's own club rather than acquired. */
  homegrown: boolean;
  teamId: string;
}

export interface Team {
  id: string;
  name: string;
  /** Ratings the AI clubs are steered by; the human club ignores these. */
  aiMode: 'contend' | 'rebuild' | 'balanced';
  players: Player[];
  wins: number;
  losses: number;
}

export type Expectation = 'rebuild' | 'hold' | 'playoffs' | 'title';

export interface BoardState {
  expectation: Expectation;
  trust: number;
  /** Seasons in a row with trust under the danger line. */
  dangerYears: number;
}

export interface Finance {
  cash: number;
  ticketPrice: number;
  marketing: number;
  scouting: number;
  training: number;
}

export interface SeasonLedger {
  year: number;
  tickets: number;
  merch: number;
  broadcast: number;
  sponsor: number;
  boardBonus: number;
  salaries: number;
  luxuryTax: number;
  spending: number;
  upkeep: number;
  net: number;
  attendance: number;
}

export interface SeasonRecord {
  year: number;
  wins: number;
  losses: number;
  finish: number;
  playoffResult: '未晉級' | '準決賽敗' | '總冠軍賽敗' | '總冠軍';
  expectation: Expectation;
  met: boolean;
  net: number;
  heat: number;
  trust: number;
}

export type Phase =
  | 'board'
  | 'spring'
  | 'block'
  | 'deadline'
  | 'draft'
  | 'contracts'
  | 'budget'
  | 'storyline'
  | 'over';

export interface Option {
  id: string;
  label: string;
  hint: string;
  cost?: number;
  disabled?: boolean;
  disabledReason?: string;
  /** Extra lines rendered under the option, e.g. a scouting band. */
  detail?: string[];
}

export interface Decision {
  phase: Phase;
  title: string;
  prompt: string;
  options: Option[];
  key?: string;
}

export interface LogEntry {
  id: number;
  label: string;
  text: string;
  tone: 'normal' | 'good' | 'bad' | 'great';
}

/** Key-game categories that earn a 比賽精華 replay. */
export type HighlightKind = 'playoff' | 'rivalry' | 'milestone';

export interface HighlightBeat {
  /** Inning / moment label, e.g. 「七局下」. */
  moment: string;
  text: string;
  /** Optional die face (1–6) for the skippable dice animation. */
  die?: number;
  tone?: LogEntry['tone'];
}

/** Deterministic text play-by-play for a decisive game, attached to a Report. */
export interface GameHighlight {
  kind: HighlightKind;
  title: string;
  subtitle: string;
  homeName: string;
  awayName: string;
  finalScore: string;
  beats: HighlightBeat[];
}

export type StorylineKind =
  | 'rookie-breakout'
  | 'slump-comeback'
  | 'veteran-last'
  | 'contract-dispute';

/** One living player arc; choices have mechanical consequences. */
export interface ActiveStoryline {
  id: string;
  kind: StorylineKind;
  playerId: string;
  playerName: string;
  /** 0 = opening card; later stages are follow-ups. */
  stage: number;
  yearStarted: number;
  abilityAtStart: number;
  /** True after the arc has no further cards. */
  closed: boolean;
}

export interface Report {
  label: string;
  headline: string;
  lines: string[];
  ledger: SeasonLedger | null;
  standings: { teamId: string; name: string; wins: number; losses: number }[] | null;
  tone: LogEntry['tone'];
  /** Skippable play-by-play reel for playoffs / rivalry / milestones. */
  highlight?: GameHighlight | null;
}

export interface Summary {
  score: number;
  verdict: string;
  epitaph: string;
  titles: number;
  playoffs: number;
  totalNet: number;
  homegrownStars: number;
  seasonsServed: number;
  fired: boolean;
}

export interface GameState {
  seedCode: string;
  seed: number;
  gmName: string;
  teamId: string;
  /** Active career-challenge id, or null for free play. */
  challengeId: string | null;

  year: number;
  seasonIndex: number;
  phase: Phase;
  block: number;

  teams: Team[];
  board: BoardState;
  finance: Finance;
  heat: number;
  farmLevel: number;
  /** Set for the season in progress; folded into history at season end. */
  morale: number;
  /** Strength added by this season's training programme. */
  trainingBonus: number;
  /** Multiplier on farm development at the next offseason. */
  farmBoost: number;

  draftPool: Player[];
  history: SeasonRecord[];
  ledgers: SeasonLedger[];
  log: LogEntry[];
  decisions: string[];
  seenEvents: string[];
  /** Regular-season situations already shown, so a tenure does not repeat one. */
  seenSituations: string[];
  /** Which situation the current block decision was built from. */
  blockSituation: string | null;
  /** Re-shops used at this year's trade deadline. Capped — see engine.ts. */
  deadlineShops: number;
  /** Spring-training scenarios already shown, so a tenure does not repeat one. */
  seenTrainingScenarios: string[];
  /** Which scenario the current spring-training decision was built from. */
  trainingScenario: string | null;
  /** Post-season budget scenarios already shown, so a tenure does not repeat one. */
  seenBudgetScenarios: string[];
  /** Which scenario the current budget decision was built from. */
  budgetScenario: string | null;

  /**
   * Ability remembered at the previous offseason, keyed by player id. Used to
   * detect breakouts and slumps without inventing per-game box scores.
   */
  playerAbilityMemory: Record<string, number>;
  /** In-progress player story arcs (rookie breakout, slump, veteran, dispute). */
  storylines: ActiveStoryline[];
  /** Storyline kinds already opened this tenure — each kind fires at most once. */
  seenStorylineKinds: StorylineKind[];
  /** Active storyline waiting for a choice card, or null. */
  pendingStorylineId: string | null;
  /** Phase to resume after the storyline card is resolved. */
  resumePhase: Phase | null;
  /** Baseball-Life graduate already offered as a draft/FA option this tenure. */
  lifeBridgeOffered: boolean;
  /** Number of key expiring contracts triaged this offseason. */
  contractsTriagedCount: number;
  /** Total number of key expiring contracts to triage this offseason (top 2-3). */
  contractsTriageTotal: number;

  decision: Decision | null;
  report: Report | null;
  over: boolean;
  summary: Summary | null;
}

export const TENURE = 10;
