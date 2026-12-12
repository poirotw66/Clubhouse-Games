export const schools = [
  { name: '日冕', color: '#ffc66d', hint: '貼近核心，連線傷害再增 75%' },
  { name: '潮汐', color: '#70f7f5', hint: '多兩層護盾，脈衝保護兩秒' },
  { name: '稜光', color: '#fa96e9', hint: '擦彈充能加倍，脈衝傷害加倍' },
];
export const forms = [
  { name: '織月蛾', move: '花瓣旋舞，跟著空隙移動', color: '#ed7aee', hp: 110 },
  { name: '鏡海鯨', move: '潮汐追蹤，紅芒鎖定後換邊', color: '#65e8ff', hp: 140 },
  { name: '焚星冠', move: '雙螺旋交錯，保留脈衝突圍', color: '#ffad66', hp: 175 },
];
type Orb = { x: number; y: number; vx: number; vy: number; near: boolean; gold: boolean };
export type Phase = 'ready' | 'run' | 'tune' | 'lost' | 'clear';
export type Effect = 'pulse' | 'hurt' | 'graze' | 'victory' | 'lost' | 'tune';

export class Eclipse {
  phase: Phase = 'ready';
  form = 0;
  life = 4;
  hp = forms[0].hp;
  orbs: Orb[] = [];
  x = 180;
  y = 380;
  bx = 180;
  time = 0;
  stageTime = 0;
  wave = 0;
  next = 0.4;
  grace = 0;
  blast = 0;
  charge = 70;
  grazes = 0;
  hits = 0;
  power = 1;
  score = 0;
  aim = 0;
  constructor(
    public school: number,
    public effect: (event: Effect) => void = () => {},
  ) {
    if (school === 1) this.life += 2;
  }
  get close() {
    return Math.hypot(this.x - this.bx, this.y - 95) < 190;
  }
  get remaining() {
    return Math.max(0, 24 - this.stageTime);
  }

  begin(repair = false) {
    if (this.phase === 'tune') {
      if (repair) {
        this.life += 2;
        this.charge = 100;
      } else this.power += 0.35;
      this.form++;
      this.hp = forms[this.form].hp;
      this.orbs = [];
      this.x = this.bx = 180;
      this.y = 380;
      this.next = 0.4;
      this.wave = this.stageTime = this.blast = this.grace = 0;
    }
    this.phase = 'run';
  }
  pulse() {
    if (this.phase !== 'run' || this.charge < 100) return;
    this.charge = 0;
    this.grace = this.school === 1 ? 2 : 0.9;
    this.blast = 0.55;
    this.hp -= this.school === 2 ? 32 : 16;
    this.score += this.orbs.length * 3;
    this.orbs = [];
    this.effect('pulse');
    this.resolve();
  }
  private resolve() {
    if (this.hp <= 0) {
      this.hp = 0;
      this.score += 1000 + Math.ceil(this.remaining * 60);
      this.phase = this.form === 2 ? 'clear' : 'tune';
      this.effect(this.phase === 'clear' ? 'victory' : 'tune');
    } else if (!this.life || !this.remaining) {
      this.phase = 'lost';
      this.effect('lost');
    }
  }
  private emit(angle: number, speed: number, gold = false) {
    this.orbs.push({
      x: this.bx,
      y: 95,
      vx: Math.sin(angle) * speed,
      vy: Math.cos(angle) * speed,
      near: false,
      gold,
    });
  }
  private pattern() {
    const w = this.wave++;
    if (this.form === 0) {
      for (let i = -6; i <= 6; i++)
        this.emit(i * 0.28 + Math.sin(w * 0.8) * 0.34, i % 2 ? 98 : 82, i % 2 === 0);
      this.next += 0.52;
    } else if (this.form === 1) {
      if (w % 5 === 0) this.aim = Math.atan2(this.x - this.bx, this.y - 95);
      if (w % 5 === 1 || w % 5 === 2) {
        for (let i = -2; i <= 2; i++) this.emit(this.aim + i * 0.145, 160, true);
      } else {
        for (let i = -4; i <= 4; i++) this.emit(i * 0.4 + ((w * 0.093) % 0.4), 79);
      }
      this.next += w % 5 === 0 ? 0.62 : 0.32;
    } else {
      for (let i = -2; i <= 2; i++) {
        this.emit(i * 0.71 + ((w * 0.087) % 0.71), 112);
        this.emit(i * 0.71 - ((w * 0.087) % 0.71), 87, true);
      }
      this.next += 0.31;
    }
  }

  tick(dt: number, dx: number, dy: number) {
    if (this.phase !== 'run') return;
    this.time += dt;
    this.stageTime += dt;
    this.grace = Math.max(0, this.grace - dt);
    this.blast = Math.max(0, this.blast - dt);
    this.x = Math.max(10, Math.min(350, this.x + dx));
    this.y = Math.max(152, Math.min(468, this.y + dy));
    this.bx = 180 + Math.sin(this.stageTime * 0.97) * 71;
    this.hp -= dt * this.power * (this.close ? (this.school === 0 ? 22.75 : 13) : 9);
    this.charge = Math.min(100, this.charge + 6 * dt);
    if (this.stageTime >= this.next) this.pattern();
    this.orbs = this.orbs.filter((o) => {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      const d = Math.hypot(o.x - this.x, o.y - this.y);
      if (d < 8 && this.grace <= 0) {
        this.grace = 1.45;
        this.life--;
        this.hits++;
        this.effect('hurt');
        return false;
      }
      if (!o.near && d >= 8 && d < 23 && !this.grace) {
        o.near = true;
        this.grazes++;
        this.score += 45;
        this.charge = Math.min(100, this.charge + (this.school === 2 ? 20 : 10));
        this.effect('graze');
      }
      return o.x >= -8 && o.x <= 368 && o.y < 490 && o.y > -8;
    });
    this.resolve();
  }
}
