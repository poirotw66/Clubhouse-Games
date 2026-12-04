import React from 'react';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import type { BlackjackSettings, GameRulesConfig } from '../utils/storage';

interface RulesPanelProps {
  settings: BlackjackSettings;
  disabled: boolean;
  onChange: (next: BlackjackSettings) => void;
  onClose: () => void;
  onOpenLore?: () => void;
}

function patchRules(
  settings: BlackjackSettings,
  patch: Partial<GameRulesConfig>,
): BlackjackSettings {
  return { ...settings, rules: { ...settings.rules, ...patch } };
}

export const RulesPanel: React.FC<RulesPanelProps> = ({
  settings,
  disabled,
  onChange,
  onClose,
  onOpenLore,
}) => {
  const r = settings.rules;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-3">
      <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-[#1f1510] border border-[#c8a45c]/35 shadow-2xl p-4 sm:p-5 text-[#f5ede0]">
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#c8a45c]/20">
          <h2 className="text-lg font-black tracking-wider text-[#f3dfb4]">規則與模式</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#2d1e15] hover:bg-[#3d291d] border border-[#c8a45c]/25 font-bold touch-manipulation"
            aria-label="關閉"
          >
            ✕
          </button>
        </div>

        <fieldset disabled={disabled} className="space-y-3 disabled:opacity-50">
          <label className="block text-xs font-bold text-[#c7b79e] tracking-wider">
            莊家軟 17
            <select
              className="mt-1 w-full min-h-[44px] rounded-xl bg-[#150e0a] border border-[#c8a45c]/25 px-3 text-sm text-[#f5ede0]"
              value={r.dealerRule}
              onChange={e =>
                onChange(patchRules(settings, { dealerRule: e.target.value as 'H17' | 'S17' }))
              }
            >
              <option value="H17">H17（軟 17 要牌）</option>
              <option value="S17">S17（軟 17 停牌）</option>
            </select>
          </label>

          <label className="block text-xs font-bold text-[#c7b79e] tracking-wider">
            副數
            <select
              className="mt-1 w-full min-h-[44px] rounded-xl bg-[#150e0a] border border-[#c8a45c]/25 px-3 text-sm text-[#f5ede0]"
              value={r.deckCount}
              onChange={e =>
                onChange(patchRules(settings, { deckCount: Number(e.target.value) }))
              }
            >
              {[1, 2, 4, 6, 8].map(n => (
                <option key={n} value={n}>
                  {n} 副
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold text-[#c7b79e] tracking-wider">
            Blackjack 賠率
            <select
              className="mt-1 w-full min-h-[44px] rounded-xl bg-[#150e0a] border border-[#c8a45c]/25 px-3 text-sm text-[#f5ede0]"
              value={r.bjPayout}
              onChange={e =>
                onChange(
                  patchRules(settings, { bjPayout: e.target.value as '3:2' | '6:5' }),
                )
              }
            >
              <option value="3:2">3:2</option>
              <option value="6:5">6:5</option>
            </select>
          </label>

          <label className="block text-xs font-bold text-[#c7b79e] tracking-wider">
            最多分牌手數
            <select
              className="mt-1 w-full min-h-[44px] rounded-xl bg-[#150e0a] border border-[#c8a45c]/25 px-3 text-sm text-[#f5ede0]"
              value={r.maxSplitHands}
              onChange={e =>
                onChange(patchRules(settings, { maxSplitHands: Number(e.target.value) }))
              }
            >
              {[2, 3, 4].map(n => (
                <option key={n} value={n}>
                  {n} 手
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-3 min-h-[44px] text-sm font-bold text-[#f5ede0]">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#c8a45c]"
              checked={r.doubleAfterSplit}
              onChange={e =>
                onChange(patchRules(settings, { doubleAfterSplit: e.target.checked }))
              }
            />
            分牌後可加倍（DAS）
          </label>

          <label className="flex items-center gap-3 min-h-[44px] text-sm font-bold text-[#f5ede0]">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#c8a45c]"
              checked={r.resplitAces}
              onChange={e =>
                onChange(patchRules(settings, { resplitAces: e.target.checked }))
              }
            />
            允許再分 A
          </label>

          <label className="block text-xs font-bold text-[#c7b79e] tracking-wider">
            投降
            <select
              className="mt-1 w-full min-h-[44px] rounded-xl bg-[#150e0a] border border-[#c8a45c]/25 px-3 text-sm text-[#f5ede0]"
              value={r.surrender}
              onChange={e =>
                onChange(
                  patchRules(settings, {
                    surrender: e.target.value as 'early' | 'late' | 'none',
                  }),
                )
              }
            >
              <option value="early">提前投降（Early）</option>
              <option value="late">延遲投降（Late）</option>
              <option value="none">不開放</option>
            </select>
          </label>

          <label className="block text-xs font-bold text-[#c7b79e] tracking-wider">
            牌靴穿透（切牌位置）
            <input
              type="range"
              min={50}
              max={90}
              step={5}
              value={Math.round(r.penetration * 100)}
              onChange={e =>
                onChange(patchRules(settings, { penetration: Number(e.target.value) / 100 }))
              }
              className="mt-2 w-full accent-[#c8a45c]"
            />
            <span className="text-[#f3dfb4] text-sm">{Math.round(r.penetration * 100)}%</span>
          </label>
        </fieldset>

        <div className="mt-4 pt-3 border-t border-[#c8a45c]/20 space-y-2">
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-bold">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#c8a45c]"
              checked={settings.hintsEnabled}
              onChange={e => onChange({ ...settings, hintsEnabled: e.target.checked })}
            />
            允許基本策略提示
          </label>
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-bold">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#c8a45c]"
              checked={settings.feedbackEnabled}
              onChange={e => onChange({ ...settings, feedbackEnabled: e.target.checked })}
            />
            局後對錯回饋
          </label>
          <label className="flex items-center gap-3 min-h-[44px] text-sm font-bold">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#c8a45c]"
              checked={settings.mode === 'counting'}
              onChange={e =>
                onChange({
                  ...settings,
                  mode: e.target.checked ? 'counting' : 'standard',
                  showCount: e.target.checked ? settings.showCount : false,
                })
              }
            />
            算牌練習模式（Hi-Lo）
          </label>
          {settings.mode === 'counting' && (
            <label className="flex items-center gap-3 min-h-[44px] text-sm font-bold pl-2">
              <input
                type="checkbox"
                className="w-5 h-5 accent-[#c8a45c]"
                checked={settings.showCount}
                onChange={e => onChange({ ...settings, showCount: e.target.checked })}
              />
              顯示 Running／True Count
            </label>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-[#c8a45c]/20 space-y-2">
          <h3 className="text-sm font-black tracking-wider text-[#e4c680]">邊注 · Perfect Pairs</h3>
          <p className="text-[12px] text-[#c7b79e] leading-relaxed whitespace-pre-line">
            {`發牌前可另下邊注（最多為主注一半）。只看玩家最初兩張是否完全同點（J≠Q）：
· 完美對（同花色同點）賠 25:1
· 同色對（同色異花）賠 12:1
· 混色對賠 6:1
· 非對子則輸掉邊注；不影響主注。
錫標賽中不開放邊注。`}
          </p>
        </div>

        <div className="mt-3 pt-3 border-t border-[#c8a45c]/20 space-y-1">
          <h3 className="text-sm font-black tracking-wider text-[#8fd3ae]">每日牌靴／錫標賽</h3>
          <p className="text-[12px] text-[#c7b79e] leading-relaxed">
            從「模式」進入：每日以台北日期種子固定牌靴；錫標賽固定買入與手數、對戰具名
            CPU，賽中不可免費救濟。詳見模式面板。
          </p>
        </div>

        <div className="mt-4 pt-3 border-t border-[#c8a45c]/20">
          <JuiceSettingsPanel className="text-[#f5ede0]" />
        </div>

        {disabled && (
          <p className="mt-3 text-xs text-[#e4c680]">請在下注階段變更規則（會重建牌靴）。</p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          {onOpenLore && (
            <button
              type="button"
              onClick={onOpenLore}
              className="w-full min-h-[44px] rounded-xl border border-[#c8a45c]/40 bg-[#2d1e15] hover:bg-[#3c281c] text-[#f3dfb4] font-bold text-sm tracking-wide touch-manipulation"
            >
              📜 文化由來與決策圖鑑
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-gradient-to-b from-[#d9b66b] to-[#b78a3a] hover:from-[#e3c47d] hover:to-[#c49644] text-[#23140b] font-black tracking-widest touch-manipulation"
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
