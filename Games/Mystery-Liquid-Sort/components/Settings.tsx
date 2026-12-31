import React from 'react';
import { X, Palette } from 'lucide-react';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { useLocale } from '../context/LocaleContext';
import { t } from '../utils/i18n';
import { getSoundEnabled, setSoundEnabled } from '../utils/sound';
import type { Locale } from '../utils/i18n';

interface SettingsProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenThemes?: () => void;
  currentSceneName?: string;
}

export const Settings: React.FC<SettingsProps> = ({
  isOpen,
  onClose,
  onOpenThemes,
  currentSceneName,
}) => {
  const { locale, setLocale } = useLocale();
  const [soundOn, setSoundOn] = React.useState(() => getSoundEnabled());

  React.useEffect(() => {
    if (isOpen) setSoundOn(getSoundEnabled());
  }, [isOpen]);

  const handleSoundToggle = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const handleLocaleChange = (next: Locale) => {
    setLocale(next);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md animate-in fade-in duration-200 px-3 md:px-4 safe-top safe-bottom safe-left safe-right"
      onClick={onClose}
    >
      <div
        className="mls-glass-panel w-full max-w-sm rounded-3xl overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 md:p-5 border-b border-amber-300/20 bg-gradient-to-r from-[#141935]/95 via-[#1d1539]/90 to-[#101c31]/95 flex justify-between items-center">
          <h2 className="text-lg md:text-xl font-black text-amber-100 tracking-wide">
            {t('settings.title', locale)}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="touch-target w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white/75 hover:text-white transition-colors touch-active"
            aria-label="關閉"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 md:p-6 space-y-5">
          {onOpenThemes && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-black/35 border border-amber-300/20 p-3">
              <div className="min-w-0">
                <div className="text-xs font-black text-amber-200 tracking-wider">工坊光影場景</div>
                <div className="text-[11px] text-slate-300/75 truncate">
                  {currentSceneName ?? '9 大精繪場景切換'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenThemes();
                }}
                className="touch-target px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500/25 to-amber-400/25 border border-amber-300/45 text-amber-100 font-bold text-xs flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all flex-shrink-0"
              >
                <Palette size={15} className="text-cyan-300" />
                <span>切換場景</span>
              </button>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-white font-bold text-sm md:text-base">{t('settings.sound', locale)}</span>
            <button
              type="button"
              onClick={handleSoundToggle}
              className={`touch-target px-4 md:px-5 py-2 rounded-xl font-bold text-xs md:text-sm border transition-all touch-active ${
                soundOn
                  ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.22)]'
                  : 'bg-white/8 border-white/15 text-slate-300/70'
              }`}
            >
              {soundOn ? t('settings.sound_on', locale) : t('settings.sound_off', locale)}
            </button>
          </div>

          <div>
            <span className="text-white font-bold block mb-2.5 text-sm md:text-base">{t('settings.language', locale)}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleLocaleChange('zh-TW')}
                className={`touch-target flex-1 py-2.5 rounded-xl font-bold text-xs md:text-sm border transition-all touch-active ${
                  locale === 'zh-TW'
                    ? 'bg-gradient-to-r from-amber-400/25 to-cyan-500/25 border-amber-300/50 text-amber-100'
                    : 'bg-white/8 border-white/10 text-slate-300/75 hover:bg-white/12'
                }`}
              >
                繁體中文
              </button>
              <button
                type="button"
                onClick={() => handleLocaleChange('en')}
                className={`touch-target flex-1 py-2.5 rounded-xl font-bold text-xs md:text-sm border transition-all touch-active ${
                  locale === 'en'
                    ? 'bg-gradient-to-r from-amber-400/25 to-cyan-500/25 border-amber-300/50 text-amber-100'
                    : 'bg-white/8 border-white/10 text-slate-300/75 hover:bg-white/12'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10">
            <span className="text-amber-100 font-bold block mb-2 text-sm md:text-base">手感與打擊反饋</span>
            <JuiceSettingsPanel className="text-white" />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="touch-target w-full py-3 bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl font-bold text-white transition-colors touch-active text-sm md:text-base"
          >
            {t('settings.close', locale)}
          </button>
        </div>
      </div>
    </div>
  );
};
