import { useState, type ReactElement } from 'react';
import {
  BRANCH_B_UNLOCK_CLEARS,
  CHAIN_RADIUS,
  ENEMY_DEFS,
  TOWER_DEFS,
  type EnemyType,
  type TowerBranchDef,
  type TowerDef,
  type TowerType,
} from '../game/constants';
import {
  DEFAULT_MESH_EFFICIENCY,
  RATED_ANGULAR_VELOCITY,
  calculateTowerTorqueBoost,
} from '../game/torque';

interface EnemyCodexModalProps {
  onClose: () => void;
}

type CodexTab = 'enemies' | 'towers';

interface EnemyCodexEntry {
  type: EnemyType;
  name: string;
  role: string;
  description: string;
  counters: string;
  weakness: string;
}

const CODEX_DATA: Record<EnemyType, EnemyCodexEntry> = {
  grunt: {
    type: 'grunt',
    name: '步兵玩偶',
    role: '基礎突擊部隊',
    description: '標準發條機關步兵，無護甲，移動平穩。通常成群結隊出現作為先鋒。',
    counters: '發條弩台、齒輪磨盤均能輕鬆處決。',
    weakness: '所有塔種皆可有效傷害。',
  },
  runner: {
    type: 'runner',
    name: '疾走鼠',
    role: '極速突破斥候',
    description: '發條齒輪疾走鼠，體型小巧但移動速度極快（2.6 格/秒），極易在防禦漏洞處溜走。',
    counters: '部署冰霜噴罐進行群體減速，或以電磁線圈連鎖連擊擊殺。',
    weakness: '生命極低，懼怕連鎖與群體緩速。',
  },
  ironclad: {
    type: 'ironclad',
    name: '鐵皮兵',
    role: '重裝前線盾衛',
    description: '外層包覆厚實鍛造鋼甲（護甲 6），每下攻擊固定扣減 6 點傷害。低傷害射擊幾乎無效！',
    counters: '必須使用破甲彈簧錘或高等迫擊砲。發條弩台建議走破甲分支（A 分支穿甲釘）。',
    weakness: '移動緩慢，懼怕高額破甲單發爆發。',
  },
  kite: {
    type: 'kite',
    name: '紙鳶',
    role: '高空飛行偵察機',
    description: '飛行機關，完全無視地面迷宮與城牆路障，直接沿直線由入口飛向出口！',
    counters: '地面專用塔（弩台、磨盤、冰霜、彈簧錘）無法對空！必須佈署電磁線圈或發條迫擊砲。',
    weakness: '血量偏薄，對空塔命中即可迅速摧毀。',
  },
  gearbug: {
    type: 'gearbug',
    name: '齒輪蟲',
    role: '裝甲掠襲蟲',
    description: '兼具 4 點護甲與 1.9 格/秒高速的機關甲蟲，常出現在中後期混編波次。',
    counters: '電磁線圈跳躍電擊或彈簧錘重擊。',
    weakness: '成群時懼怕濺射與連鎖閃電。',
  },
  bloater: {
    type: 'bloater',
    name: '腫脹兵',
    role: '超高耐久蒸氣肉盾',
    description: '巨大的蓄壓蒸氣機關人，擁有高達 120 點生命值（無護甲），會替後排單位吸收大量單體傷害。',
    counters: '發條迫擊砲範圍轟炸與齒輪磨盤貼身碾壓。',
    weakness: '移動極慢（0.85 格/秒），懼怕長時間迷宮拉扯與範圍持續碾壓。',
  },
  shellbug: {
    type: 'shellbug',
    name: '鐵殼甲蟲',
    role: '重裝甲飛行要塞',
    description: '融合飛行能力與 5 點厚實護甲的空中噩夢！防空不足或穿甲不足時極容易失守。',
    counters: '發條迫擊砲（B 分支穿空彈破甲）與高等電磁線圈（B 分支聚能雷）集中攔截。',
    weakness: '懼怕高階對空單發重傷害與穿甲砲擊。',
  },
  boss: {
    type: 'boss',
    name: '發條泰坦 (首領)',
    role: '毀滅級巨型機關',
    description: '重型發條泰坦領主，擁有 600+ 巨額生命與 10 點極致護甲，突破防線將直接扣除 5 點城池生命！',
    counters: '全城發條超頻（按 F 鍵）集中爆發！迷宮步數拉到極致，彈簧錘破甲配合迫擊砲重擊。',
    weakness: '移動緩慢，在超頻火力與極限迷宮中會被持續瓦解。',
  },
};

const ENEMY_ORDER: EnemyType[] = [
  'grunt',
  'runner',
  'ironclad',
  'kite',
  'gearbug',
  'bloater',
  'shellbug',
  'boss',
];

const TOWER_ORDER: TowerType[] = ['crossbow', 'grinder', 'frost', 'coil', 'hammer', 'mortar'];

const TOWER_ROLES: Record<TowerType, { subtitle: string; tip: string }> = {
  crossbow: {
    subtitle: '高性價比連射砲台・迷宮砌牆主力',
    tip: '造價低、射程長且射速高，適合前期拉長迷宮並提供穩定單體火力。',
  },
  grinder: {
    subtitle: '近距旋轉鋸輪・轉角清群專家',
    tip: '擺在迷宮髮夾彎內側可同時覆蓋多段路徑，持續範圍碾壓密集敵潮。',
  },
  frost: {
    subtitle: '低溫蒸氣噴霧・控場增傷核心',
    tip: '本身無傷害，但可大幅拉長敵軍停留火力區的時間，放大全隊輸出。',
  },
  coil: {
    subtitle: '高壓弧光線圈・防空連鎖清雜',
    tip: `可對空且每次攻擊於 ${CHAIN_RADIUS} 格內彈跳連鎖，專剋紙鳶群與高速疾走鼠。`,
  },
  hammer: {
    subtitle: '重型彈簧撞錘・極致單發破甲',
    tip: '基礎即具破甲穿透，專打高護甲的鐵皮兵、齒輪蟲與發條泰坦首領。',
  },
  mortar: {
    subtitle: '超遠程蒸氣迫擊砲・對空重轟',
    tip: '全場最長射程且兼顧對空與濺射，能跨牆支援多路並瓦解腫脹兵與鐵殼甲蟲。',
  },
};

interface CapabilityBadge {
  label: string;
  className: string;
}

function getTowerCapabilityBadges(def: TowerDef): CapabilityBadge[] {
  const badges: CapabilityBadge[] = [];
  const base = def.levels[0];

  if (def.targetsAir) {
    badges.push({
      label: '✈️ 對空',
      className: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
    });
  }
  if (def.splashRadius > 0) {
    badges.push({
      label: `💥 濺射 ${def.splashRadius}格`,
      className: 'bg-orange-500/20 text-orange-200 border-orange-400/45',
    });
  }
  if (def.slowPercent > 0) {
    badges.push({
      label: `❄️ 緩速 ${Math.round(def.slowPercent * 100)}%`,
      className: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45',
    });
  }
  if (def.chainTargets > 1) {
    badges.push({
      label: `⚡ 連鎖 ×${def.chainTargets}`,
      className: 'bg-violet-500/20 text-violet-200 border-violet-400/45',
    });
  }
  if ((base.armorPierce ?? 0) > 0) {
    badges.push({
      label: `🔨 破甲 +${base.armorPierce}`,
      className: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
    });
  }
  if (badges.length === 0) {
    badges.push({
      label: '🎯 高速連射',
      className: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    });
  }
  return badges;
}

function getBranchStatPills(def: TowerDef, branch: TowerBranchDef): string[] {
  const s = branch.stats;
  const pills: string[] = [];
  if (s.damage > 0) {
    pills.push(`傷 ${s.damage}`);
  }
  if (s.slowPercent != null && s.slowPercent > 0) {
    pills.push(`緩速 ${Math.round(s.slowPercent * 100)}%`);
  }
  if (s.slowDurationSec != null && s.slowDurationSec > 0) {
    pills.push(`持續 ${s.slowDurationSec}s`);
  }
  pills.push(`程 ${s.range}`);
  pills.push(`速 ${s.fireRate}/s`);

  const pierce = s.armorPierce ?? 0;
  if (pierce > 0) pills.push(`破甲 +${pierce}`);

  const splash = s.splashRadius ?? (def.splashRadius > 0 ? def.splashRadius : 0);
  if (splash > 0) pills.push(`濺射 ${splash}格`);

  const chain = s.chainTargets ?? def.chainTargets;
  if (chain > 1) pills.push(`連鎖 ×${chain}`);

  if (s.targetsAir ?? def.targetsAir) pills.push('對空');
  return pills;
}

const RATED_BOOST_PCT = Math.round((calculateTowerTorqueBoost(RATED_ANGULAR_VELOCITY) - 1) * 100);
const MAX_BOOST_PCT = Math.round(
  (calculateTowerTorqueBoost(RATED_ANGULAR_VELOCITY * 1.5) - 1) * 1000,
) / 10;
const MESH_EFFICIENCY_PCT = Math.round(DEFAULT_MESH_EFFICIENCY * 100);

export function EnemyCodexModal({ onClose }: EnemyCodexModalProps): ReactElement {
  const [activeTab, setActiveTab] = useState<CodexTab>('enemies');

  return (
    <dialog
      className="m-auto w-full max-w-none bg-transparent p-3 sm:p-4 backdrop:bg-black/80 backdrop:backdrop-blur-sm"
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
      onCancel={onClose}
      aria-labelledby="ck-codex-title"
      onClick={onClose}
    >
      <div
        className="relative mx-auto w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border-2 border-amber-700/70 bg-gradient-to-b from-[#251a0d] via-[#1b1308] to-[#140e06] p-4 sm:p-5 text-amber-50 shadow-[0_24px_60px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(251,191,36,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Steampunk brass header */}
        <div className="flex items-start justify-between gap-3 border-b border-amber-700/45 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/50 bg-amber-900/40 text-base shadow-inner"
                aria-hidden="true"
              >
                ⚙️
              </span>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-400/80">
                  CLOCKWORK ARCHIVE · 皇家機關工坊機密檔案
                </p>
                <h2 id="ck-codex-title" className="text-lg sm:text-xl font-extrabold tracking-wide text-amber-100">
                  發條守城圖鑑手冊
                </h2>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-amber-200/75">
              查閱敵軍弱點、防禦塔二階分支藍圖與相鄰齒輪扭矩連動規則，構築無懈可擊的城防迷宮。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] shrink-0 rounded-lg border border-amber-800/60 bg-black/30 hover:bg-amber-900/40 text-amber-200/90 flex items-center justify-center text-lg transition-colors cursor-pointer"
            aria-label="關閉圖鑑"
          >
            ✕
          </button>
        </div>

        {/* Dual-Tab Navigation */}
        <div
          role="tablist"
          aria-label="圖鑑分類"
          className="mt-3.5 mb-4 grid grid-cols-2 gap-2 rounded-xl border border-amber-800/50 bg-black/35 p-1"
        >
          <button
            type="button"
            role="tab"
            id="ck-tab-enemies"
            aria-selected={activeTab === 'enemies'}
            aria-controls="ck-panel-enemies"
            onClick={() => setActiveTab('enemies')}
            className={`min-h-[44px] rounded-lg px-3 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'enemies'
                ? 'bg-gradient-to-b from-amber-500/35 to-amber-700/40 text-amber-50 border border-amber-400/70 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                : 'text-amber-200/65 border border-transparent hover:text-amber-100 hover:bg-white/5'
            }`}
          >
            <span aria-hidden="true">📖</span>
            <span>敵軍圖鑑</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/35 text-amber-300/90">
              {ENEMY_ORDER.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            id="ck-tab-towers"
            aria-selected={activeTab === 'towers'}
            aria-controls="ck-panel-towers"
            onClick={() => setActiveTab('towers')}
            className={`min-h-[44px] rounded-lg px-3 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'towers'
                ? 'bg-gradient-to-b from-amber-500/35 to-amber-700/40 text-amber-50 border border-amber-400/70 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
                : 'text-amber-200/65 border border-transparent hover:text-amber-100 hover:bg-white/5'
            }`}
          >
            <span aria-hidden="true">🛠️</span>
            <span>防禦塔藍圖與齒輪連動</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/35 text-amber-300/90">
              {TOWER_ORDER.length}
            </span>
          </button>
        </div>

        {/* Tab 1: Enemy Dossier */}
        {activeTab === 'enemies' && (
          <div
            role="tabpanel"
            id="ck-panel-enemies"
            aria-labelledby="ck-tab-enemies"
            className="space-y-3"
          >
            {ENEMY_ORDER.map((type) => {
              const def = ENEMY_DEFS[type];
              const info = CODEX_DATA[type];
              const isBoss = type === 'boss';
              return (
                <article
                  key={type}
                  className={`rounded-xl border p-3.5 flex flex-col sm:flex-row gap-3.5 items-start shadow-md ${
                    isBoss
                      ? 'border-rose-500/60 bg-gradient-to-r from-rose-950/40 via-[#1f130a]/90 to-black/45 shadow-[0_0_24px_rgba(225,29,72,0.18)]'
                      : 'border-amber-800/50 bg-gradient-to-r from-[#24190c]/80 to-black/35'
                  }`}
                >
                  <div className="flex items-center gap-3 shrink-0">
                    <div
                      className={`p-0.5 rounded-xl bg-gradient-to-br shadow-lg ${
                        isBoss
                          ? 'from-rose-400/80 via-amber-500/70 to-rose-900'
                          : 'from-amber-400/70 via-amber-700/60 to-amber-950'
                      }`}
                    >
                      <img
                        src={`${import.meta.env.BASE_URL}enemies/${type}.jpg`}
                        alt={info.name}
                        className="w-16 h-16 rounded-[10px] object-cover bg-[#130d06] block"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                    <div className="sm:hidden">
                      <p className="font-bold text-amber-100 text-sm">{info.name}</p>
                      <p className={`text-xs ${isBoss ? 'text-rose-300' : 'text-amber-400'}`}>
                        {info.role}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 text-xs">
                    <div className="hidden sm:flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <p className="font-bold text-amber-100 text-sm">
                        {info.name}
                        <span
                          className={`ml-2 text-xs font-normal ${
                            isBoss ? 'text-rose-300' : 'text-amber-400'
                          }`}
                        >
                          · {info.role}
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                        <span className="px-1.5 py-0.5 rounded bg-black/45 border border-amber-800/50 text-amber-200">
                          ❤ {def.hp}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/45 border border-amber-800/50 text-amber-300">
                          🛡️ 護甲 {def.armor}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/45 border border-amber-800/50 text-amber-200">
                          ⚡ {def.speed}格/s
                        </span>
                        {def.flying && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/45 text-sky-200 font-semibold">
                            🚀 飛行
                          </span>
                        )}
                        {def.lifeCost > 1 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/50 text-rose-200 font-semibold">
                            突破 -{def.lifeCost}❤
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sm:hidden flex flex-wrap items-center gap-1.5 font-mono text-[11px] mb-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-black/45 border border-amber-800/50 text-amber-200">
                        ❤ {def.hp}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-black/45 border border-amber-800/50 text-amber-300">
                        🛡️ 護甲 {def.armor}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-black/45 border border-amber-800/50 text-amber-200">
                        ⚡ {def.speed}格/s
                      </span>
                      {def.flying && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/45 text-sky-200 font-semibold">
                          🚀 飛行
                        </span>
                      )}
                      {def.lifeCost > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/50 text-rose-200 font-semibold">
                          突破 -{def.lifeCost}❤
                        </span>
                      )}
                    </div>

                    <p className="text-amber-100/85 leading-relaxed mb-2">{info.description}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-2 border-t border-amber-900/40">
                      <p className="rounded-lg bg-rose-950/25 border border-rose-900/35 px-2.5 py-1.5 text-rose-200/95">
                        <span className="font-bold text-rose-300">弱點：</span>
                        {info.weakness}
                      </p>
                      <p className="rounded-lg bg-emerald-950/25 border border-emerald-900/35 px-2.5 py-1.5 text-emerald-200/95">
                        <span className="font-bold text-emerald-300">應對方案：</span>
                        {info.counters}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Tab 2: Tower Blueprints & Torque Linkage Rules */}
        {activeTab === 'towers' && (
          <div
            role="tabpanel"
            id="ck-panel-towers"
            aria-labelledby="ck-tab-towers"
            className="space-y-4"
          >
            {/* Torque Overdrive Callout Box */}
            <section className="rounded-xl border border-amber-500/55 bg-gradient-to-br from-amber-950/60 via-[#24190a] to-black/50 p-4 shadow-[inset_0_1px_0_rgba(251,191,36,0.22)]">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-lg" aria-hidden="true">⚙️</span>
                <h3 className="text-sm sm:text-base font-extrabold text-amber-200 tracking-wide">
                  齒輪連動規則說明 · 扭矩超頻傳動網
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-amber-100/85">
                <div className="rounded-lg border border-amber-700/40 bg-black/35 p-2.5">
                  <p className="font-bold text-amber-300 mb-1">1. 正交相鄰自動嚙合</p>
                  <p className="leading-relaxed text-[11px]">
                    將防禦塔擺放在上下左右相鄰格（距離 1 格），底座黃銅齒輪將自動嚙合並亮起金色連動光束。佈防前懸停空位可即時預覽{' '}
                    <span className="font-mono text-amber-300 font-bold">+連動</span> 節點。
                  </p>
                </div>
                <div className="rounded-lg border border-amber-700/40 bg-black/35 p-2.5">
                  <p className="font-bold text-amber-300 mb-1">2. 扭矩傳導與射速加成</p>
                  <p className="leading-relaxed text-[11px]">
                    驅動齒輪將角速度（額定 {RATED_ANGULAR_VELOCITY} rad/s）傳遞給相鄰塔，提供最高{' '}
                    <span className="font-mono text-emerald-300 font-bold">+{RATED_BOOST_PCT}%</span>{' '}
                    射速加成（極限超頻{' '}
                    <span className="font-mono text-amber-200 font-bold">+{MAX_BOOST_PCT}%</span>
                    ）。每多一節傳動保留{' '}
                    <span className="font-mono text-amber-300">{MESH_EFFICIENCY_PCT}%</span>{' '}
                    機械效率，構築 2–3 座核心叢集最省金幣。
                  </p>
                </div>
                <div className="rounded-lg border border-amber-700/40 bg-black/35 p-2.5">
                  <p className="font-bold text-amber-300 mb-1">3. 錯向嚙合與全城超頻</p>
                  <p className="leading-relaxed text-[11px]">
                    相鄰齒輪採正反交錯旋轉傳力，須避免奇數閉環造成機械卡齒；蒸氣滿壓後按{' '}
                    <kbd className="px-1 py-0.5 rounded bg-amber-900/70 border border-amber-500/50 font-mono text-[10px] text-amber-100">
                      F
                    </kbd>{' '}
                    啟動全城發條超頻（8 秒 1.6x 射速），讓連動陣列瞬間爆發。
                  </p>
                </div>
              </div>
            </section>

            {/* 6 Clockwork Towers */}
            <div className="space-y-3.5">
              {TOWER_ORDER.map((type, idx) => {
                const def = TOWER_DEFS[type];
                const base = def.levels[0];
                const lv1 = def.levels[1];
                const role = TOWER_ROLES[type];
                const badges = getTowerCapabilityBadges(def);
                const [branchA, branchB] = def.branches;

                return (
                  <article
                    key={type}
                    className="rounded-xl border border-amber-800/55 bg-gradient-to-b from-[#23180c]/85 to-black/40 p-3.5 shadow-md"
                  >
                    {/* Tower Header & Base Stats */}
                    <div className="flex flex-col sm:flex-row gap-3 items-start">
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="relative p-0.5 rounded-xl bg-gradient-to-br from-amber-300/75 via-amber-600/70 to-amber-950 shadow-lg">
                          <img
                            src={`${import.meta.env.BASE_URL}towers/${type}.jpg`}
                            alt={def.name}
                            className="w-16 h-16 rounded-[10px] object-cover bg-[#140e06] block"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                          <span className="absolute -top-1.5 -left-1.5 h-5 min-w-[20px] px-1 rounded-md border border-amber-400/70 bg-[#1b1207] font-mono text-[10px] font-bold text-amber-200 flex items-center justify-center shadow">
                            {idx + 1}
                          </span>
                        </div>
                        <div className="sm:hidden">
                          <h4 className="font-extrabold text-amber-100 text-sm">{def.name}</h4>
                          <p className="text-[11px] text-amber-400">{role.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 w-full">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="hidden sm:block">
                            <h4 className="font-extrabold text-amber-100 text-sm inline">
                              {def.name}
                            </h4>
                            <span className="ml-2 text-xs text-amber-400">· {role.subtitle}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {badges.map((b) => (
                              <span
                                key={b.label}
                                className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-tight ${b.className}`}
                              >
                                {b.label}
                              </span>
                            ))}
                          </div>
                        </div>

                        <p className="mt-1 text-xs text-amber-200/80 leading-relaxed">{role.tip}</p>

                        {/* Base L0 + L1 Stats Strip */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-200 font-bold">
                            造價 {base.cost}G
                          </span>
                          <span className="px-2 py-0.5 rounded bg-black/45 border border-amber-900/50 text-amber-100">
                            {base.damage > 0
                              ? `傷害 ${base.damage} → ${lv1.damage}`
                              : `減速 ${Math.round(def.slowPercent * 100)}%`}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-black/45 border border-amber-900/50 text-amber-100">
                            射程 {base.range} → {lv1.range}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-black/45 border border-amber-900/50 text-amber-100">
                            射速 {base.fireRate} → {lv1.fireRate}/s
                          </span>
                          <span className="px-2 py-0.5 rounded bg-black/35 border border-amber-900/40 text-amber-300/80">
                            Lv.2 升級 +{lv1.cost}G
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* L2 Branch A & Branch B Capstone Cards */}
                    <div className="mt-3 pt-3 border-t border-amber-900/40 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Branch A: Forged Brass-Gold */}
                      <div className="rounded-lg border border-amber-500/45 bg-gradient-to-br from-amber-950/40 to-black/45 p-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/50 font-mono text-[10px] font-extrabold text-amber-200">
                              L2 分支 A
                            </span>
                            <span className="font-bold text-amber-100 text-xs">{branchA.name}</span>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-amber-300">
                            {branchA.stats.cost}G
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-200/80 leading-snug mb-1.5">
                          {branchA.blurb}
                        </p>
                        <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                          {getBranchStatPills(def, branchA).map((pill) => (
                            <span
                              key={pill}
                              className="px-1.5 py-0.5 rounded bg-black/45 border border-amber-700/40 text-amber-200/90"
                            >
                              {pill}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Branch B: Arcane Cyan */}
                      <div className="rounded-lg border border-cyan-500/40 bg-gradient-to-br from-cyan-950/35 to-black/45 p-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 font-mono text-[10px] font-extrabold text-cyan-200">
                              L2 分支 B
                            </span>
                            <span className="font-bold text-cyan-50 text-xs">{branchB.name}</span>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-cyan-300">
                            {branchB.stats.cost}G
                          </span>
                        </div>
                        <p className="text-[11px] text-cyan-100/80 leading-snug mb-1.5">
                          {branchB.blurb}
                        </p>
                        <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                          {getBranchStatPills(def, branchB).map((pill) => (
                            <span
                              key={pill}
                              className="px-1.5 py-0.5 rounded bg-black/45 border border-cyan-700/40 text-cyan-200/90"
                            >
                              {pill}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <p className="text-center text-[11px] text-amber-300/65">
              提示：自由模式通關 {BRANCH_B_UNLOCK_CLEARS} 個挑戰任務即可解鎖全塔「L2 分支 B」；午夜鐘聲戰役模式預設全分支開放。
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 rounded-xl bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-[#1b1105] font-extrabold text-sm min-h-[44px] shadow-lg transition-all cursor-pointer"
        >
          返回戰場
        </button>
      </div>
    </dialog>
  );
}
