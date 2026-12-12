// Sample elapsed time, not simulation steps. Ignore isolated stalls and page suspension.
export class RenderBudget {
  private elapsed = 0;
  private count = 0;
  private headroom = 0;
  private pressure = 0;
  private cooldown = 0;
  level: number;

  constructor(level = 0) {
    this.level = level === 1 || level === 2 ? level : 0;
  }

  reset() {
    this.elapsed = this.count = this.headroom = this.pressure = 0;
  }

  sample(seconds: number): boolean {
    if (!(seconds > 0) || seconds > .35) {
      this.reset();
      return false;
    }
    this.elapsed += Math.min(.12, seconds);
    this.count++;
    this.cooldown = Math.max(0, this.cooldown - seconds);
    if (this.elapsed < .5) return false;
    const average = this.elapsed / this.count;
    this.count = this.elapsed = 0;
    this.pressure = average > 1 / 36 ? this.pressure + 1 : 0;
    this.headroom = average < 1 / 52 ? this.headroom + 1 : 0;
    if (this.pressure >= 2 && this.level < 2) {
      this.level++;
      // Avoid repeatedly trying a quality tier the device just failed to sustain.
      this.cooldown = 20;
    } else if (!this.cooldown && this.headroom >= 12 && this.level > 0) {
      this.level--;
    } else return false;
    this.reset();
    return true;
  }
}

export function pixelRatio(level: number, touch: boolean, dpr = window.devicePixelRatio || 1) {
  return Math.min(dpr, level === 2 ? .8 : level === 1 ? 1 : touch ? 1.5 : 2);
}
