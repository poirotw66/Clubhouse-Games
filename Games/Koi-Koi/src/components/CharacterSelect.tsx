import React from 'react';
import { ANIMAL_CHARACTERS, getCharacterImageUrl } from '../characters';
import { getPersonality } from '../utils/personalities';
import { AvatarImage } from './AvatarImage';

interface CharacterSelectProps {
  selectedId: string;
  onSelect: (id: string) => void;
  compact?: boolean;
  /** Defaults to player cosmetic select; `opponent` shows style tags. */
  mode?: 'player' | 'opponent';
  title?: string;
}

export const CharacterSelect: React.FC<CharacterSelectProps> = ({
  selectedId,
  onSelect,
  compact = false,
  mode = 'player',
  title,
}) => {
  const heading = title ?? (mode === 'opponent' ? '選擇對手' : '選擇你的角色');
  const selectedPersonality = mode === 'opponent' ? getPersonality(selectedId) : null;

  return (
    <div className={compact ? 'w-full' : 'w-full max-w-4xl mx-auto'}>
      <div className="flex items-center justify-between mb-3.5">
        <h2 className="font-display text-base sm:text-lg font-bold text-gold-light tracking-wide">{heading}</h2>
        <p className="kk-num text-xs text-cream/60 px-2.5 py-0.5 rounded-full border border-gold/25 bg-black/25">
          共 {ANIMAL_CHARACTERS.length} 位
        </p>
      </div>
      <div
        className={`grid gap-2.5 sm:gap-3 ${
          compact ? 'grid-cols-5 sm:grid-cols-10' : 'grid-cols-2 sm:grid-cols-5'
        }`}
      >
        {ANIMAL_CHARACTERS.map(character => {
          const isSelected = selectedId === character.id;
          const personality = mode === 'opponent' ? getPersonality(character.id) : null;
          const tip =
            mode === 'opponent' && personality
              ? `${personality.styleTag} — ${personality.blurb}`
              : character.description;
          return (
            <button
              key={character.id}
              type="button"
              onClick={() => onSelect(character.id)}
              className={`group relative rounded-xl p-2.5 sm:p-3 text-left transition-all duration-200 border cursor-pointer
                ${
                  isSelected
                    ? 'border-gold bg-gradient-to-b from-vermillion/24 to-indigo-deep/85 shadow-[0_8px_24px_rgba(220,38,38,0.28),inset_0_1px_0_rgba(253,224,71,0.3)] scale-[1.02]'
                    : 'border-gold/22 bg-indigo-deep/52 hover:border-gold/55 hover:bg-indigo-mid/65 hover:-translate-y-0.5'
                }`}
              aria-pressed={isSelected}
              title={tip}
            >
              {isSelected && (
                <span
                  className="absolute top-2 right-2 h-2 w-2 rounded-full bg-gold-light shadow-[0_0_8px_rgba(253,224,71,0.9)]"
                  aria-hidden="true"
                />
              )}
              <div
                className={`mx-auto mb-2 overflow-hidden rounded-full border-2 transition-all shadow-md
                  ${compact ? 'w-10 h-10 sm:w-12 sm:h-12' : 'w-16 h-16 sm:w-20 sm:h-20'}
                  ${isSelected ? 'border-gold ring-2 ring-vermillion/45' : 'border-gold/35 group-hover:border-gold/75'}`}
              >
                <AvatarImage src={getCharacterImageUrl(character)} alt={character.name} />
              </div>
              {!compact && (
                <>
                  <p className="font-display text-sm font-bold text-cream text-center truncate">
                    {character.name}
                  </p>
                  <p className="text-[11px] text-gold-light/70 text-center truncate mt-0.5">
                    {mode === 'opponent' && personality
                      ? personality.styleTag
                      : character.animal}
                  </p>
                </>
              )}
              {compact && (
                <p className="text-[9px] text-cream/75 text-center truncate hidden sm:block">
                  {character.name}
                </p>
              )}
            </button>
          );
        })}
      </div>
      {mode === 'opponent' && selectedPersonality && (
        <p className="mt-3.5 text-center text-xs text-gold-light/85 min-h-[2.25rem] rounded-xl border border-gold/20 bg-black/25 px-3 py-2">
          {selectedPersonality.blurb}
        </p>
      )}
    </div>
  );
};
