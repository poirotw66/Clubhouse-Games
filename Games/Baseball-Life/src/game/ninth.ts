export const memories = [
  {
    age: 16,
    cup: '夏季縣賽',
    venue: '河岸球場',
    team: '青川高中',
    rival: '海星高中',
    score: 2,
    pitch: '外角直球',
    title: '第一件背號球衣',
    story: '雨停了。教練遞來沾著紅土的 17 號球衣，留給你一小時自由練習。',
    choices: ['跟捕手讀球路', '練習把球打過圍網', '陪隊長練起跑'],
  },
  {
    age: 18,
    cup: '全國決賽',
    venue: '南港球場',
    team: '青川高中',
    rival: '南陵工業',
    score: 3,
    pitch: '內角滑球',
    title: '看台上的球探',
    story: '第三排多了兩位拿著測速槍的陌生人。這是學長們最後一次穿校隊球衣。',
    choices: ['關掉手機，複習對戰影片', '挑一支重一點的球棒', '排練搶攻暗號'],
  },
  {
    age: 25,
    cup: '冠軍第七戰',
    venue: '港都巨蛋',
    team: '台南飛鷹',
    rival: '高雄火山',
    score: 3,
    pitch: '指叉球',
    title: '重逢在第七戰',
    story: '高中時的搭檔站在一壘。總教練走過來，問你這一球要怎麼打。',
    choices: ['記住投手出手的瞬間', '鎖定一球挑戰滿貫', '相信隊友能多搶一壘'],
  },
];

export const talents = ['專注', '長打', '默契'];
export const effects = ['指針減速', '強振區加寬', '巧打區加寬，最多多推兩壘'];
export const goals = ['三壘有人', '二、三壘有人', '滿壘'];
export type Inning = {
  training: number;
  hits: number;
  runs: number;
  strikes: number;
  label: string;
  win: boolean;
};
export interface NinthState {
  history: Inning[];
  round: number;
  talent: number[];
  training: number | null;
  strikes: number;
  stage: 'story' | 'box' | 'recap' | 'finish';
}

export function beginNinth(): NinthState {
  return { history: [], round: 0, talent: [0, 0, 0], training: null, strikes: 0, stage: 'story' };
}

export function zone(state: NinthState, power: boolean) {
  const [focus, bat, team] = state.talent;
  const { round, strikes } = state;
  const center = [54, 37, 66, 46][(round + strikes) % 4];
  const radius = power ? 6.5 + bat * 2 : 14 + team;
  const duration = 1350 - round * 160 + focus * 185 + strikes * 125;
  const bases = power ? 4 : 1 + Math.min(2, team);
  return { center, radius, duration, bases };
}

export function decide(state: NinthState, selection: number): NinthState {
  if (state.stage !== 'story' || ![0, 1, 2].includes(selection)) return state;
  const talent = state.talent.slice();
  talent[selection]++;
  return { ...state, training: selection, talent, stage: 'box' };
}

export function swing(state: NinthState, power: boolean, position: number): NinthState {
  if (state.stage !== 'box' || state.training === null || !Number.isFinite(position)) return state;
  const { center, radius, bases } = zone(state, power);
  const gap = Math.abs(position - center);
  const miss = gap > radius;
  if (miss && state.strikes < 2) return { ...state, strikes: state.strikes + 1 };
  // A well-placed contact hit finds the alley. Runners read the signal and advance an extra base.
  const hits = miss ? 0 : power ? 4 : gap <= radius * 0.32 ? 2 : 1;
  const runs = hits === 4 ? state.round + 2 : miss ? 0 : Math.min(state.round + 1, bases + hits - 1);
  const label = ['三振', '一壘安打', '二壘安打', '', '全壘打'][hits];
  const inning = {
    training: state.training,
    strikes: state.strikes + Number(miss),
    hits,
    runs,
    label,
    win: runs > state.round,
  };
  return { ...state, stage: 'recap', history: [...state.history, inning] };
}

export function advance(state: NinthState): NinthState {
  if (state.stage !== 'recap') return state;
  if (state.round === 2) return { ...state, stage: 'finish' };
  return { ...state, stage: 'story', round: state.round + 1, strikes: 0, training: null };
}

export type NinthAction = number | 'next' | { power: boolean; position: number };
export function nextNinth(state: NinthState, action: NinthAction) {
  if (action === 'next') return advance(state);
  if (typeof action === 'number') return decide(state, action);
  if (action && typeof action.power === 'boolean') return swing(state, action.power, action.position);
  return state;
}

export function readNinth(raw: string | null): NinthAction[] {
  if (!raw) return [];
  try {
    const actions = JSON.parse(raw);
    if (!Array.isArray(actions) || actions.length > 15) return [];
    let state = beginNinth();
    for (const action of actions) {
      const next = nextNinth(state, action);
      if (next === state) return [];
      state = next;
    }
    return actions;
  } catch {
    return [];
  }
}
