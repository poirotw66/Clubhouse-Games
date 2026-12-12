import React from 'react';

interface ChipTheme {
  body: string;
  stripe: string;
  centerBg: string;
  centerBorder: string;
  text: string;
}

const CHIP_PALETTES: ChipTheme[] = [
  // Slot 0: Heritage Crimson Clay ($10, $50, $200, ...)
  {
    body: '#9b2c2c',
    stripe: '#f4ead5',
    centerBg: '#faf4e6',
    centerBorder: '#b83e3e',
    text: '#5c1414',
  },
  // Slot 1: Forest Emerald Clay ($25, $100, ...)
  {
    body: '#1c5e41',
    stripe: '#f0e4cc',
    centerBg: '#faf4e6',
    centerBorder: '#2a7a56',
    text: '#113c29',
  },
  // Slot 2: Club Navy Clay ($50, $250, ...)
  {
    body: '#234263',
    stripe: '#efe3ca',
    centerBg: '#faf4e6',
    centerBorder: '#355f8c',
    text: '#162c45',
  },
  // Slot 3: Obsidian & Antique Brass Clay ($100, $500, ...)
  {
    body: '#231d1a',
    stripe: '#d4af5f',
    centerBg: '#f6ebd4',
    centerBorder: '#b99244',
    text: '#291c12',
  },
];

function formatDenomination(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) return `$${amount / 1000}K`;
  return `$${amount}`;
}

function getChipTheme(index: number): ChipTheme {
  return CHIP_PALETTES[index % CHIP_PALETTES.length];
}

function chipRingStyle(theme: ChipTheme): React.CSSProperties {
  return {
    background: `repeating-conic-gradient(from -10deg, ${theme.stripe} 0deg 16deg, ${theme.body} 16deg 45deg)`,
  };
}

export interface ClayChipButtonProps {
  amount: number;
  index: number;
  disabled?: boolean;
  hotkey?: number;
  onClick: () => void;
}

export const ClayChipButton: React.FC<ClayChipButtonProps> = ({
  amount,
  index,
  disabled,
  hotkey,
  onClick,
}) => {
  const theme = getChipTheme(index);

  return (
    <button
      type="button"
      aria-label={`$${amount}`}
      disabled={disabled}
      onClick={onClick}
      className="bj-clay-chip group relative w-11 h-11 sm:w-[3.35rem] sm:h-[3.35rem] rounded-full p-[4px] flex items-center justify-center transition-transform duration-150 hover:-translate-y-1 active:translate-y-0 disabled:opacity-30 disabled:hover:translate-y-0 disabled:cursor-not-allowed touch-manipulation select-none"
      style={chipRingStyle(theme)}
    >
      <span
        className={`w-full h-full rounded-full flex items-center justify-center border-2 border-dashed font-black tracking-tight tabular-nums shadow-inner ${
          formatDenomination(amount).length >= 4
            ? 'text-[10.5px] sm:text-[12px]'
            : 'text-xs sm:text-[13px]'
        }`}
        style={{
          backgroundColor: theme.centerBg,
          borderColor: theme.centerBorder,
          color: theme.text,
        }}
      >
        {formatDenomination(amount)}
      </span>
      {hotkey != null && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 text-[9px] leading-none px-1 py-0.5 rounded-full bg-[#24150d] text-[#e4c680] border border-[#c8a45c]/50 font-mono hidden sm:inline"
        >
          {hotkey}
        </span>
      )}
    </button>
  );
};

export interface FeltChipStackProps {
  amount: number;
  denominations: number[];
}

/** Visual stack of ceramic chips rendered inside the felt betting circle. */
export const FeltChipStack: React.FC<FeltChipStackProps> = ({ amount, denominations }) => {
  if (amount <= 0) return null;

  // Decompose wager into up to 6 visual chips from highest to lowest denomination.
  const sorted = denominations
    .map((value, idx) => ({ value, idx }))
    .sort((a, b) => b.value - a.value);

  const stack: { value: number; idx: number }[] = [];
  let rem = amount;
  for (const denom of sorted) {
    while (rem >= denom.value && stack.length < 6) {
      stack.push(denom);
      rem -= denom.value;
    }
  }
  if (stack.length === 0) {
    stack.push({ value: amount, idx: 0 });
  }

  return (
    <div className="relative w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center" aria-hidden="true">
      {stack.map((chip, i) => {
        const theme = getChipTheme(chip.idx);
        const lift = i * 3.5;
        return (
          <div
            key={`${chip.value}-${i}`}
            className="bj-clay-chip bj-stack-chip absolute w-11 h-11 sm:w-12 sm:h-12 rounded-full p-[3.5px] flex items-center justify-center"
            style={{
              ...chipRingStyle(theme),
              transform: `translateY(${-lift}px)`,
              zIndex: i + 1,
            }}
          >
            <div
              className="w-full h-full rounded-full flex items-center justify-center border border-dashed font-black text-[10px] sm:text-[11px] tabular-nums"
              style={{
                backgroundColor: theme.centerBg,
                borderColor: theme.centerBorder,
                color: theme.text,
              }}
            >
              {i === stack.length - 1 ? formatDenomination(amount) : ''}
            </div>
          </div>
        );
      })}
    </div>
  );
};
