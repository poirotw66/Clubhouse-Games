/* Traditional Chinese HUD adapter for Cinderwatch's public PX drawing interface. */
function localizeBattlefield(PX, monsters) {
  const labels = {
    'AI commander':'AI 守城中', 'You command':'你在指揮', 'Tap for the AI':'點此交回 AI', 'Click here for the AI':'點此交回 AI',
    'Tap a pad to play':'點空塔位接手', 'Click a pad to take over':'點空塔位接手', 'Build here':'在此建塔', 'Choose a tower':'選擇防禦塔',
    'Hover or press 1 to 4':'移到塔上或按 1–4', 'to see what each does.':'查看射程與用途', 'Tap one to see what it does,':'點選查看射程與用途', 'then tap it again to build.':'再點一次建造',
    'Tap again to build':'再點一次建造', 'Not enough gold yet':'金幣不足', 'Archer tower':'火箭哨塔', 'Bombard':'迫擊砲塔', 'Storm spire':'風暴尖塔', 'Guard post':'衛兵營',
    'Fast flaming arrows.':'連射燃燒箭', 'Can hit flyers.':'可攻擊飛行敵人', 'Slow shells that burst.':'砲彈爆炸波及周圍', 'Ground targets only.':'僅攻擊地面敵人',
    'Chain lightning that slows.':'連鎖閃電可緩速', 'Footmen who block':'派兵上路攔截', 'and duel on the road.':'與地面敵人近戰',
    'Paused':'已暫停', 'Full screen':'全螢幕', 'Follow the fight':'跟隨戰況', 'Zoom in (+)':'放大 (+)', 'Zoom out (-)':'縮小 (-)',
    'Sound':'音效', 'Sound is off (M)':'已靜音 (M)', 'Sound is on (M)':'音效開啟 (M)', 'Click for sound':'開啟音效', 'Tap for sound':'開啟音效',
    'Speed (Tab)':'速度 (Tab)', 'Resume (P)':'繼續 (P)', 'Pause (P)':'暫停 (P)', 'Max level':'已滿級',
    'Boss defeated':'首領已擊敗', 'The fire has died':'烽火熄滅', 'A new pass awaits':'前往下一座要塞', 'The pass holds':'守住要塞', 'The beacon is out':'烽火熄滅',
    'The commander plays until you take over.':'點塔位即可接手守城', 'The commander plays':'AI 正在守城', 'until you take over.':'點塔位即可接手',
    'Click a pad to build':'點塔位建造', 'Tap a pad to build':'點塔位建造', '1-4 pick a tower':'1–4 選塔', 'Space calls the next wave':'空白鍵提前迎戰',
    'Wheel zooms, drag moves the view':'滾輪縮放，拖曳移動', 'Drag to look around':'拖曳移動視角', 'Pinch or double-tap to zoom':'雙指或連點兩下縮放',
    'Ashen Pass':'灰燼山口', 'Frostfall':'霜降河谷', 'Mirefen':'微光泥沼', 'Emberscar':'熔火裂谷', 'Duskmesa':'暮色台地',
  };
  const enemies = {
    skel:['骷髏兵'], rat:['巨鼠','速度快，成群出沒。'], slime:['史萊姆','倒下時分裂為兩隻。'], slimelet:['小史萊姆'],
    knight:['骷髏騎士','護甲能擋下大半箭傷。'], bat:['蝙蝠','飛越道路，需用弓箭或雷擊。'], ghoul:['食屍鬼','受傷越重，跑得越快。'],
    spider:['洞穴蜘蛛','能穿過衛兵防線。'], scarab:['聖甲蟲','會繞過衛兵。'], wolf:['恐狼','迅捷且咬合力強。'], bomber:['爆破兵','火藥桶會炸傷敵我雙方。'],
    wraith:['幽魂','隱身時能避開箭矢與刀劍。'], toad:['沼澤蟾蜍','長距離跳躍前進。'], wisp:['鬼火','飛得極快，血量很低。'],
    drummer:['戰鼓手','鼓聲使附近敵人加速。'], gargoyle:['石像鬼','能飛行，且有抗箭護甲。'], necro:['死靈法師','行進時召喚骷髏兵。'],
    mummy:['木乃伊','倒下後湧出聖甲蟲。'], brute:['巨魔','需持續攻擊以壓制回血。'], golem:['石魔','能抵抗箭傷和緩速。'],
    brood:['蛛母','倒下時釋出幼蛛。'], giant:['骸骨巨人','行進緩慢，需集中火力。'], ogre:['食人魔','能擊退攔路的衛兵。'],
    jotun:['霜巨人','震地時凍結附近防禦塔。'], queen:['蛛后','持續孵化蜘蛛。'], colossus:['熔岩巨像','瀕死時加速突進。'], king:['埋骨之王','會召喚木乃伊同行。'],
  };
  for (const [kind, [name, tip]] of Object.entries(enemies)) {
    monsters[kind].name = name;
    if (monsters[kind].tip && tip) monsters[kind].tip = tip;
  }

  function translate(input) {
    const value = String(input);
    if (labels[value]) return labels[value];
    if (value.includes(' · ')) return value.split(' · ').map(translate).join(' · ');
    return value.replace(/^Wave (\d+)$/, '第 $1 波').replace(/^Next wave in (\d+)$/, '下波倒數 $1')
      .replace(/^(Tap to call|Call now)$/, '提前迎戰').replace(/^(\d+) on the road$/, '路上有 $1 名敵人')
      .replace(/^Best run: wave (\d+)$/, '最高紀錄 第 $1 波').replace(/^New: /, '新敵人　').replace(/^Boss: /, '首領　')
      .replace(/^Upgrade (\d+)$/, '升級 $1').replace(/^Confirm \+/, '確認 +').replace(/^Sell \+/, '出售 +')
      .replace(/^Next: /, '下級 ').replace(/range /i, '射程 ').replace(/damage /i, '傷害 ')
      .replace(/ footmen$/, ' 名衛兵').replace(/ health$/, ' 生命').replace(/ kills$/, ' 次擊殺')
      .replace(/^(.+): click a pad$/, (_, tower) => (labels[tower] || tower) + '：點選塔位');
  }

  const pixelMeasure = PX.measure, pixelText = PX.text;
  const font = '600 10px system-ui, "Microsoft JhengHei", sans-serif';
  const ruler = document.createElement('canvas').getContext('2d');
  ruler.font = font;
  const widths = new Map();
  function width(label) {
    if (!widths.has(label)) {
      if (widths.size >= 512) widths.clear();
      widths.set(label, Math.ceil(ruler.measureText(label).width));
    }
    return widths.get(label);
  }
  PX.measure = value => {
    const label = translate(value);
    return /[\u3400-\u9fff]/.test(label) ? width(label) : pixelMeasure(label);
  };
  PX.text = (ctx, value, x, y, scale, color, options = {}) => {
    const label = translate(value);
    if (!/[\u3400-\u9fff]/.test(label)) return pixelText(ctx, label, x, y, scale, color, options);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = options.align === 'c' ? 'center' : options.align === 'r' ? 'right' : 'left';
    ctx.globalAlpha *= options.alpha ?? 1;
    if (options.outline) { ctx.lineWidth = 1.3; ctx.strokeStyle = options.outline; ctx.strokeText(label, 0, 3.8); }
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 3.8);
    ctx.restore();
    return width(label) * scale;
  };
}
