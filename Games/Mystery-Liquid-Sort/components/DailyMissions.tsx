import React from 'react';
import { DailyMission } from '../types';
import { Check, Gift, X, Star } from 'lucide-react';
import { sounds } from '../utils/sound';
import { useLocale } from '../context/LocaleContext';
import { t } from '../utils/i18n';

interface DailyMissionsProps {
  isOpen: boolean;
  onClose: () => void;
  missions: DailyMission[];
  onClaim: (missionId: string) => void;
}

export const DailyMissions: React.FC<DailyMissionsProps> = ({ isOpen, onClose, missions, onClaim }) => {
  const { locale } = useLocale();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md animate-in fade-in duration-200 px-3 md:px-4 safe-top safe-bottom safe-left safe-right"
      onClick={onClose}
    >
      <div
        className="mls-glass-panel w-full max-w-sm rounded-3xl overflow-hidden relative flex flex-col max-h-[85vh] md:max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-amber-300/20 bg-gradient-to-r from-[#121c3a]/95 via-[#1c163d]/92 to-[#101e36]/95 flex justify-between items-center z-10">
          <div className="flex items-center gap-2.5">
            <div className="bg-amber-400/20 border border-amber-300/40 p-2 rounded-xl shadow-[0_0_12px_rgba(245,196,81,0.22)]">
              <Gift className="text-amber-300 w-5 h-5 animate-bounce-short" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-black text-amber-100 tracking-wide">
                {t('mission.daily_title', locale)}
              </h2>
              <p className="text-cyan-200/75 text-[10px] md:text-xs font-mono">DAILY ALCHEMY</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="touch-target w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-white/15 flex items-center justify-center text-white/75 active:text-white transition-colors touch-active"
            aria-label="關閉"
          >
            <X size={18} />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3.5 md:p-4 space-y-3 no-scrollbar">
          {missions.map(mission => {
            const isCompleted = mission.progress >= mission.target;
            const percent = Math.min(100, (mission.progress / mission.target) * 100);

            return (
              <div
                key={mission.id}
                className={`
                  relative p-3.5 rounded-2xl border transition-all
                  ${mission.isClaimed
                    ? 'bg-black/30 border-white/6 opacity-60'
                    : 'bg-white/5 border-amber-300/18 hover:border-amber-300/35'}
                `}
              >
                <div className="flex justify-between items-start mb-2">
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="font-bold text-white mb-0.5 text-sm md:text-base">
                      {t(mission.descriptionKey, locale)}
                    </div>
                    <div className="text-[11px] text-slate-300/65 font-mono tabular-nums">
                      {t('mission.progress', locale)}:{' '}
                      <span className={isCompleted ? 'text-emerald-300 font-bold' : 'text-white'}>
                        {mission.progress}
                      </span>{' '}
                      / {mission.target}
                    </div>
                  </div>

                  {/* Reward Badge */}
                  <div className="flex items-center gap-1.5 bg-black/45 px-2.5 py-1 rounded-xl border border-amber-300/30 flex-shrink-0">
                    <div className="w-2.5 h-2.5 bg-amber-300 rounded-full shadow-[0_0_8px_rgba(250,204,21,0.85)]" />
                    <span className="text-amber-100 font-black text-xs md:text-sm tabular-nums">
                      +{mission.reward}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 bg-black/50 rounded-full overflow-hidden mb-3 border border-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isCompleted
                        ? 'bg-gradient-to-r from-emerald-400 to-cyan-300 shadow-[0_0_10px_rgba(52,211,153,0.65)]'
                        : 'bg-gradient-to-r from-cyan-500 to-indigo-400'
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>

                {/* Action Button */}
                {mission.isClaimed ? (
                  <div className="w-full py-2.5 flex items-center justify-center gap-2 text-white/35 font-bold text-xs md:text-sm bg-black/25 rounded-xl">
                    <Check size={14} /> {t('mission.claimed', locale)}
                  </div>
                ) : isCompleted ? (
                  <button
                    type="button"
                    onClick={() => {
                      sounds.win();
                      onClaim(mission.id);
                    }}
                    className="touch-target w-full py-2.5 bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 rounded-xl font-black text-slate-950 shadow-[0_0_18px_rgba(250,204,21,0.4)] active:scale-95 transition-all flex items-center justify-center gap-2 touch-active"
                  >
                    <Star size={14} fill="currentColor" />{' '}
                    <span className="text-xs md:text-sm">{t('mission.claim_reward', locale)}</span>
                  </button>
                ) : (
                  <div className="w-full py-2.5 text-center text-slate-400/75 font-bold text-xs md:text-sm border border-white/10 rounded-xl bg-black/20">
                    {t('mission.in_progress', locale)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
