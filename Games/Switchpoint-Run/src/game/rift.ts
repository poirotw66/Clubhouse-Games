export const sections = [
  { name: '琥珀港', sky: '#593d86', haze: '#ffb56d', water: '#884c76', ridge: '#673955', sun: '#ffedaa' },
  { name: '極光峽', sky: '#101757', haze: '#49d2ca', water: '#1e7291', ridge: '#164764', sun: '#e6fcff' },
  { name: '熔岩峰', sky: '#28153e', haze: '#ff6954', water: '#a83639', ridge: '#571f49', sun: '#ffd96d' },
];
export type Action = 'jump' | 'duck' | 'left' | 'right';
export type Scenario = 'tour' | 'limit';
export type Gate = { at: number; kind: 'jump' | 'duck'; done: boolean };
type Cue = 'choice' | 'hit' | 'clear' | 'jump' | 'duck' | 'perfect' | 'win' | 'loss';
export const LEG = 420;
export const FINISH = LEG * sections.length;
export const LOCK = 95;
const layouts = [
  ['JDJD', 'DJJD'],
  ['DJDJ', 'JJDD'],
  ['JDDJ', 'DDJJ'],
];

export class Rift {
  phase: 'ready' | 'run' | 'win' | 'loss' = 'ready';
  metres = 0;
  elapsed = 0;
  routes: number[] = [];
  selected = -1;
  turn = -1;
  gates: Gate[] = [];
  gap = 3;
  hits = 0;
  perfect = 0;
  cleared = 0;
  points = 0;
  combo = 0;
  animation = 0;
  pose: 'jump' | 'duck' | null = null;
  alert = '';
  alertTime = 0;
  damage = 0;
  constructor(
    public mode: Scenario,
    public cue: (event: Cue) => void = () => {},
  ) {
    if (mode === 'limit') this.gap = 2;
  }
  get section() {
    return Math.min(2, Math.floor(this.metres / LEG));
  }
  get offset() {
    return this.metres - this.section * LEG;
  }
  get open() {
    return this.routes.length === this.section;
  }
  get branch() {
    return this.open ? this.selected : this.routes[this.section];
  }
  get speed() {
    return (
      30 + this.section * 3 + (this.mode === 'limit' ? 7 : 0) + (this.branch === 1 && !this.open ? 8 : 0)
    );
  }
  get next() {
    return this.gates.find((g) => !g.done);
  }
  get eta() {
    return this.next ? (this.next.at - this.metres) / this.speed : Infinity;
  }
  get stars() {
    return this.phase === 'win' ? 1 + Number(!this.hits) + Number(this.routes.every((d) => d === 1)) : 0;
  }
  get hint() {
    if (this.open) return '← 修復線　高速線 →';
    if (this.eta > 1.45) return '';
    return this.next?.kind === 'jump' ? '↑ 跳過斷橋' : '↓ 滑過閘門';
  }
  private flash(text: string) {
    this.alert = text;
    this.alertTime = 0.78;
  }
  act(action: Action) {
    if (this.phase !== 'run') return;
    if (action === 'left' || action === 'right') {
      if (!this.open) return;
      this.selected = action === 'left' ? -1 : 1;
      this.cue('choice');
      return;
    }
    if (this.pose !== null) return;
    this.pose = action;
    this.animation = 0.78;
    this.cue(action);
  }
  private lock() {
    this.routes.push(this.selected);
    if (this.selected < 0) {
      this.gap = Math.min(4, this.gap + 1);
      this.flash('修復線　車距 ' + this.gap);
    } else {
      this.points += 250;
      this.flash('高速線　+250');
    }
    const hard = this.mode === 'limit';
    const layout =
      layouts[this.section][this.selected === 1 ? 1 : 0] + (hard ? (this.section === 1 ? 'J' : 'D') : '');
    this.gates = layout.split('').map((code, i) => ({
      at: this.section * LEG + 167 + i * (hard ? 55 : 70),
      kind: code === 'J' ? 'jump' : 'duck',
      done: false,
    }));
    this.cue('choice');
  }
  tick(dt: number) {
    if (this.phase !== 'run') return;
    this.turn += (this.branch - this.turn) * Math.min(1, dt * 14);
    const previous = this.section;
    this.elapsed += dt;
    this.metres = Math.min(FINISH, this.metres + dt * this.speed);
    this.animation = Math.max(0, this.animation - dt);
    if (!this.animation) this.pose = null;
    this.damage = Math.max(0, this.damage - dt);
    this.alertTime = Math.max(0, this.alertTime - dt);
    if (this.section !== previous) {
      this.selected = -1;
      this.gates = [];
      this.alert = '';
      this.cue('choice');
    }
    if (this.open && this.offset >= LOCK) this.lock();
    const gate = this.next;
    if (gate && this.metres >= gate.at) {
      gate.done = true;
      if (this.pose === gate.kind && this.animation >= 0.07 && this.animation <= 0.71) {
        const precise = Math.abs(this.animation - 0.39) <= 0.12;
        this.combo++;
        this.cleared++;
        if (precise) this.perfect++;
        const earned =
          (100 + (precise ? 60 : 0) + Math.min(10, this.combo) * 10) * (this.branch === 1 ? 2 : 1);
        this.points += earned;
        this.flash((precise ? '完美' : '通過') + '　+' + earned);
        this.cue(precise ? 'perfect' : 'clear');
      } else {
        this.gap--;
        this.hits++;
        this.combo = 0;
        this.damage = 0.54;
        this.flash('車距 −1');
        this.cue('hit');
        if (this.gap === 0) {
          this.phase = 'loss';
          this.cue('loss');
          return;
        }
      }
    }
    if (this.metres === FINISH) {
      this.phase = 'win';
      this.points += this.gap * 100;
      this.cue('win');
    }
  }
}
