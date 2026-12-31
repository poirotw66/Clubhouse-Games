import React from 'react';
import { OPPONENT_AVATAR_URL } from '../avatars';
import { AvatarImage } from './AvatarImage';

interface PlayerAvatarProps {
  role: 'player' | 'bot';
  name: string;
  score: number;
  roundPoints: number;
  isActive: boolean;
  isDealer: boolean;
  koiKoi: boolean;
  size?: 'sm' | 'lg';
  avatarSrc?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  role,
  name,
  score,
  roundPoints,
  isActive,
  isDealer,
  koiKoi,
  size = 'sm',
  avatarSrc,
}) => {
  const resolvedAvatar = avatarSrc ?? (role === 'player' ? undefined : OPPONENT_AVATAR_URL);
  const sizeClass = size === 'lg' ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-16 h-16 sm:w-20 sm:h-20';

  return (
    <div className={`flex flex-col items-center gap-2 ${role === 'player' ? 'sm:items-end' : 'sm:items-start'}`}>
      <div className="relative">
        <div
          className={`${sizeClass} rounded-full overflow-hidden border-[3px] shadow-xl transition-all duration-300 ring-2 ring-lacquer/90
            ${isActive ? 'avatar-active border-gold scale-105' : 'border-gold/55'}
            ${role === 'player' ? 'bg-cream' : 'bg-indigo-deep'}`}
        >
          {resolvedAvatar ? (
            <AvatarImage src={resolvedAvatar} alt={name} />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-cream text-indigo-deep font-display text-xl">
              ?
            </div>
          )}
        </div>
        {isDealer && (
          <span
            className="absolute -top-1 -right-1 rounded-md bg-gradient-to-b from-red-500 to-red-700 px-1.5 py-0.5 text-[10px] font-display font-extrabold text-cream shadow-md border border-gold/80"
            title="本局莊家（親）"
          >
            莊
          </span>
        )}
        {koiKoi && (
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-gold-light via-gold to-amber-500 px-2.5 py-0.5 text-[10px] font-display font-extrabold text-lacquer border border-vermillion/60 shadow-lg">
            來來 Koi-Koi
          </span>
        )}
      </div>
      <div className={`text-center ${role === 'player' ? 'sm:text-right' : 'sm:text-left'}`}>
        <p className="font-display text-sm sm:text-base font-bold text-cream tracking-wide">{name}</p>
        <p className="kk-num text-[11px] text-cream/70 mt-0.5">
          總分 <span className="text-gold-light font-bold">{score}</span>
          <span className="mx-1 text-gold/40">·</span>
          本局 <span className="text-gold-light font-bold">{roundPoints}</span>
        </p>
      </div>
    </div>
  );
};
