
/* Taiwan Traditional Chinese localization, CJK canvas typography, and DOM overlay controls. */
const I18N = (() => {
  const BIOME_ZH = {
    ashen: { name: '灰燼山口', boss: '骸骨巨人／食人魔', swatch: '#ff8a3c', desc: '烽火初燃的斷崖古道' },
    frost: { name: '霜降河谷', boss: '霜巨人', swatch: '#8fc7ff', desc: '冰川裂谷與極寒風雪' },
    fen: { name: '微光泥沼', boss: '蛛后', swatch: '#70ffa0', desc: '螢火迷霧與沼澤枯柳' },
    ember: { name: '熔火裂谷', boss: '熔岩巨像', swatch: '#ff5a2a', desc: '岩漿瀑布與餘燼飛灰' },
    dunes: { name: '暮色台地', boss: '埋骨之王', swatch: '#e8b04a', desc: '沙暴峽谷與古墓遺跡' },
  };

  const TOWER_ZH = {
    archer: { name: '火箭哨塔', short: '箭塔', desc: ['連射燃燒箭。', '可攻擊飛行敵人。'] },
    bombard: { name: '迫擊砲塔', short: '砲塔', desc: ['砲彈爆炸波及周圍。', '僅攻擊地面敵人。'] },
    spire: { name: '風暴尖塔', short: '電塔', desc: ['連鎖閃電並附帶緩速。', '可攻擊飛行敵人。'] },
    guard: { name: '衛兵營', short: '衛兵', desc: ['派遣步兵駐守道路', '近戰攔截地面敵人。'] },
  };

  const MONSTER_ZH = {
    skel: ['骷髏兵'],
    rat: ['巨鼠', '速度快、血量薄，常成群出沒。'],
    slime: ['史萊姆', '倒下時會分裂為兩隻小史萊姆。'],
    slimelet: ['小史萊姆'],
    knight: ['骷髏騎士', '厚重護甲能擋下大半箭矢傷害。'],
    bat: ['蝙蝠', '飛越道路上空，須靠箭塔或風暴尖塔擊落。'],
    ghoul: ['食屍鬼', '受傷越重，奔跑速度越快。'],
    spider: ['洞穴蜘蛛', '身形靈活，會穿過衛兵防線。'],
    scarab: ['聖甲蟲', '成群鑽行，會繞過道路衛兵。'],
    wolf: ['恐狼', '奔襲迅捷，近戰咬合力強。'],
    bomber: ['爆破兵', '火藥桶引爆時會波及敵我雙方。'],
    wraith: ['幽魂', '虛化隱身時能避開箭矢與刀劍。'],
    toad: ['沼澤蟾蜍', '以長距離跳躍推進防線。'],
    wisp: ['鬼火', '飛行極快，血量低卻難以捕捉。'],
    drummer: ['戰鼓手', '鼓聲能使周遭敵軍全面加速。'],
    gargoyle: ['石像鬼', '高空飛行且具備抗箭石甲。'],
    necro: ['死靈法師', '行進途中會不斷召喚骷髏兵。'],
    mummy: ['木乃伊', '倒下後會湧出成群聖甲蟲。'],
    brute: ['巨魔', '若未持續攻擊便會不斷回復生命。'],
    golem: ['石魔', '抗箭矢且難以受到緩速影響。'],
    brood: ['蛛母', '倒下時會釋出大批洞穴蜘蛛。'],
    giant: ['骸骨巨人', '體型龐大且步履沉重，須集中火力擊殺。'],
    ogre: ['食人魔', '重擊可將攔路衛兵震飛擊退。'],
    jotun: ['霜巨人', '震地重踏會短暫凍結附近防禦塔。'],
    queen: ['蛛后', '行軍途中持續孵化洞穴蜘蛛。'],
    colossus: ['熔岩巨像', '護甲厚重，瀕死時會加速突進。'],
    king: ['埋骨之王', '不斷召喚木乃伊隨行進攻。'],
  };

  const LABELS = {
    Cinderwatch: '餘燼守城',
    'AI commander': 'AI 守城中',
    'You command': '你在指揮',
    'Tap for the AI': '點此交回 AI',
    'Click here for the AI': '點此交回 AI',
    'Tap a pad to play': '點空塔位接手',
    'Click a pad to take over': '點空塔位接手',
    'Build here': '在此建塔',
    'Choose a tower': '選擇防禦塔',
    'Hover or press 1 to 4': '移到塔上或按 1–4',
    'to see what each does.': '查看射程與用途。',
    'Tap one to see what it does,': '點選查看射程與用途，',
    'then tap it again to build.': '再點一次即可建造。',
    'Tap again to build': '再點一次建造',
    'Not enough gold yet': '金幣不足',
    'Archer tower': '火箭哨塔',
    Bombard: '迫擊砲塔',
    'Storm spire': '風暴尖塔',
    'Guard post': '衛兵營',
    'Fast flaming arrows.': '連射燃燒箭。',
    'Can hit flyers.': '可攻擊飛行敵人。',
    'Slow shells that burst.': '砲彈爆炸波及周圍。',
    'Ground targets only.': '僅攻擊地面敵人。',
    'Chain lightning that slows.': '連鎖閃電並附帶緩速。',
    'Footmen who block': '派遣步兵駐守道路',
    'and duel on the road.': '近戰攔截地面敵人。',
    Paused: '已暫停',
    'Full screen': '全螢幕',
    'Follow the fight': '跟隨戰況',
    'Zoom in (+)': '放大 (+)',
    'Zoom out (-)': '縮小 (-)',
    Sound: '音效',
    'Sound is off (M)': '已靜音 (M)',
    'Sound is on (M)': '音效開啟 (M)',
    'Click for sound': '開啟音效',
    'Tap for sound': '開啟音效',
    'Speed (Tab)': '速度 (Tab)',
    'Resume (P)': '繼續 (P)',
    'Pause (P)': '暫停 (P)',
    'Max level': '已滿級',
    'Boss defeated': '首領已擊敗',
    'The fire has died': '烽火熄滅',
    'A new pass awaits': '前往下一座要塞',
    'The pass holds': '守住要塞',
    'The beacon is out': '烽火熄滅',
    'The commander plays until you take over.': '點空塔位即可接手守城',
    'The commander plays': 'AI 正在守城',
    'until you take over.': '點空塔位即可接手',
    'Click a pad to build': '點空塔位建造',
    'Tap a pad to build': '點空塔位建造',
    '1-4 pick a tower': '1–4 選塔',
    'Space calls the next wave': '空白鍵提前迎戰',
    'Wheel zooms, drag moves the view': '滾輪縮放、拖曳平移',
    'Drag to look around': '拖曳平移視角',
    'Pinch or double-tap to zoom': '雙指或連點縮放',
    'Tap to call': '提前迎戰',
    'Call now': '提前迎戰',
    'Ashen Pass': '灰燼山口',
    Frostfall: '霜降河谷',
    Mirefen: '微光泥沼',
    Emberscar: '熔火裂谷',
    Duskmesa: '暮色台地',
  };

  function translate(input) {
    const value = String(input);
    if (LABELS[value]) return LABELS[value];
    if (value.includes(' · ')) {
      return value.split(' · ').map(translate).join(' · ');
    }
    return value
      .replace(/^Wave (\d+)$/, '第 $1 波')
      .replace(/^Next wave in (\d+)$/, '下波倒數 $1')
      .replace(/^(Tap to call|Call now)$/, '提前迎戰')
      .replace(/^(\d+) on the road$/, '路上有 $1 名敵人')
      .replace(/^Best run: wave (\d+)$/, '最高紀錄 第 $1 波')
      .replace(/^New: /, '新敵人　')
      .replace(/^Boss: /, '首領　')
      .replace(/^Upgrade (\d+)$/, '升級 $1')
      .replace(/^Confirm \+/, '確認 +')
      .replace(/^Sell \+/, '出售 +')
      .replace(/^Next: /, '下級 ')
      .replace(/\bRange\s+/i, '射程 ')
      .replace(/\bDamage\s+/i, '傷害 ')
      .replace(/(\d+)\s+footmen$/, '$1 名衛兵')
      .replace(/(\d+)\s+health$/, '$1 生命')
      .replace(/(\d+)\s+kills$/, '$1 次擊殺')
      .replace(/^(.+): click a pad$/, (_, tower) => (LABELS[tower] || tower) + '：點空塔位');
  }

  const CJK_RE = /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;
  const FONT_FAMILY = '"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", "Heiti TC", system-ui, sans-serif';
  // Reference font size in unscaled PX units (PX.CAP is 7, PX.LINE is 9).
  const UNIT_PX = 7.4;
  const REF_SCALE = 10;
  let installed = false;

  function install() {
    if (installed) return;
    installed = true;

    for (const biome of BIOMES) {
      biome.enName = biome.name;
      const entry = BIOME_ZH[biome.key];
      if (entry) biome.name = entry.name;
    }

    for (const kind of Object.keys(TOWER_ZH)) {
      if (!TOWER[kind]) continue;
      TOWER[kind].name = TOWER_ZH[kind].name;
      TOWER[kind].short = TOWER_ZH[kind].short;
      TOWER[kind].desc = TOWER_ZH[kind].desc.slice();
    }

    for (const kind of Object.keys(MONSTER_ZH)) {
      if (!MON[kind]) continue;
      const [name, tip] = MONSTER_ZH[kind];
      MON[kind].name = name;
      if (MON[kind].tip && tip) MON[kind].tip = tip;
    }

    const baseMeasure = PX.measure;
    const baseText = PX.text;
    const ruler = document.createElement('canvas').getContext('2d');
    const widths = new Map();

    function measureCjk(label) {
      let w = widths.get(label);
      if (w === undefined) {
        if (widths.size >= 512) widths.clear();
        ruler.font = `600 ${UNIT_PX * REF_SCALE}px ${FONT_FAMILY}`;
        // Add 1 unscaled px cushion so plates never clip CJK glyphs on any OS font metric.
        w = Math.ceil(ruler.measureText(label).width / REF_SCALE) + 1;
        widths.set(label, w);
      }
      return w;
    }

    PX.measure = value => {
      const label = translate(value);
      return CJK_RE.test(label) ? measureCjk(label) : baseMeasure(label);
    };

    PX.text = (ctx, value, x, y, scale, color, opts) => {
      const label = translate(value);
      if (!CJK_RE.test(label)) return baseText(ctx, label, x, y, scale, color, opts);
      const s = Math.max(1, Math.round(scale || 1));
      const op = opts || {};
      const wpx = measureCjk(label) * s;
      const a = op.alpha === undefined ? 1 : op.alpha;
      if (a <= 0) return wpx;

      const fontPx = Math.max(11, Math.round(UNIT_PX * s));
      const dx = Math.round(x);
      const dy = Math.round(y + 3.5 * s);

      ctx.save();
      ctx.font = `600 ${fontPx}px ${FONT_FAMILY}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = op.align === 'c' ? 'center' : op.align === 'r' ? 'right' : 'left';
      if (a < 1) ctx.globalAlpha *= a;
      if (op.shadow) {
        ctx.fillStyle = op.shadow;
        ctx.fillText(label, dx + s, dy + s);
      }
      if (op.outline) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, Math.round(s * 1.35));
        ctx.strokeStyle = op.outline;
        ctx.strokeText(label, dx, dy);
      }
      ctx.fillStyle = color || '#ffffff';
      ctx.fillText(label, dx, dy);
      ctx.restore();
      return wpx;
    };
  }

  return {
    install,
    translate,
    biomes: BIOME_ZH,
    towers: TOWER_ZH,
    monsters: MONSTER_ZH,
    isCjk: str => CJK_RE.test(String(str)),
  };
})();
