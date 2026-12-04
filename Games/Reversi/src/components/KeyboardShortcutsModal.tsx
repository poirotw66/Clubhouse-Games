import type { ReactElement } from 'react';
import { Keyboard, X } from 'lucide-react';

export interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  action: string;
  description: string;
}

const SHORTCUT_GROUPS: { groupName: string; shortcuts: ShortcutItem[] }[] = [
  {
    groupName: '棋盤游標操作',
    shortcuts: [
      {
        keys: ['W', 'A', 'S', 'D'],
        action: '上下左右移動游標',
        description: '在 8×8 棋盤格線上移動，即時預覽落子座標與翻轉範圍',
      },
      {
        keys: ['↑', '←', '↓', '→'],
        action: '方向鍵移動',
        description: '使用方向鍵於棋盤上定位落點',
      },
      {
        keys: ['Space', 'Enter'],
        action: '確認落子',
        description: '於目前游標所在的合法格落子並翻轉棋子',
      },
    ],
  },
  {
    groupName: '對局輔助快捷鍵',
    shortcuts: [
      {
        keys: ['H'],
        action: '走法提示',
        description: '由引擎或殘局解算器標示建議落點',
      },
      {
        keys: ['Z', 'U'],
        action: '悔棋',
        description: '返回上一步（殘局謎題中使用會影響評星）',
      },
      {
        keys: ['T'],
        action: '棋盤透視開關',
        description: '切換翻子數、安定子與角旁 C/X 格提醒標記',
      },
      {
        keys: ['P'],
        action: 'Pass 跳過回合',
        description: '當盤面無合法落點時跳過本回合',
      },
      {
        keys: ['?'],
        action: '快捷鍵指南',
        description: '開啟或關閉本快捷鍵說明視窗',
      },
    ],
  },
];

export function KeyboardShortcutsModal({
  isOpen,
  onClose,
}: KeyboardShortcutsModalProps): ReactElement | null {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      onClick={onClose}
    >
      <div
        className="rv-walnut-panel rounded-2xl max-w-lg w-full p-6 text-left space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#d5b27a]/18 pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-5 h-5 text-[#d5b27a]" />
            <h2 id="shortcuts-title" className="rv-serif text-lg font-bold text-[#f7ecd8]">
              鍵盤操作指南
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#bfa98a] hover:text-[#fff6e6] hover:bg-white/10 transition-colors"
            aria-label="關閉快捷鍵指南"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shortcuts List */}
        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.groupName} className="space-y-2">
              <h3 className="text-xs font-semibold text-[#e2be7f] tracking-wider">
                {group.groupName}
              </h3>
              <div className="space-y-1.5">
                {group.shortcuts.map((sc) => (
                  <div
                    key={sc.action}
                    className="flex items-start justify-between gap-3 bg-[#19100b]/80 p-2.5 rounded-xl border border-[#d5b27a]/16"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[#f3e6d0]">{sc.action}</p>
                      <p className="text-[11px] text-[#b49d7e]">{sc.description}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 mt-0.5">
                      {sc.keys.map((k) => (
                        <kbd
                          key={k}
                          className="rv-mono px-2 py-1 text-xs font-semibold bg-[#2e1e13] border border-[#d5b27a]/35 rounded-md text-[#f8efe0] shadow-sm"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rv-baize-cta w-full py-2.5 rounded-xl font-semibold text-sm transition-colors cursor-pointer"
          >
            返回對局
          </button>
        </div>
      </div>
    </div>
  );
}
