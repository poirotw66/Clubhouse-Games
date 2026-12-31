import React from 'react';

interface ChipTheme {
  body: string;
  edgeDark: string;
  stripe: string;
  centerBg: string;
  centerBorder: string;
  text: string;
  highValue?: boolean;
}

const CHIP_PALETTES: ChipTheme[] = [
  // Slot 0: Heritage Crimson Clay ($10, $50, $200, ...)
  {
    body: '#a3262e',
    edgeDark: '#5b1116',
    stripe: '#f6ebd4',
    centerBg: '#fcf6ea',
    centerBorder: '#bf3a42',
    text: '#611319',
  },
  // Slot 1: Forest Emerald Clay ($25, $100, ...)
  {
    body: '#176143',
    edgeDark: '#0b3524',
    stripe: '#f2e6ce',
    centerBg: '#fcf6ea',
    centerBorder: '#28855e',
    text: '#0e3c29',
  },
  // Slot 2: Royal Sapphire Clay ($50, $250, ...)
  {
    body: '#1e436e',
    edgeDark: '#0f2540',
    stripe: '#f2e6ce',
    centerBg: '#fcf6ea',
    centerBorder: '#35679f',
    text: '#122b48',
  },
  // Slot 3: Obsidian & 24K Gold VIP Clay ($100, $500, $1K+ ...)
  {
    body: '#1b1817',
    edgeDark: '#080706',
    stripe: '#e5c16c',
    centerBg: '#faf0d7',
    centerBorder: '#c89d42',
    text: '#2a1c0e',
    highValue: true,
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
    background: `repeating-conic-gradient(from -10deg, ${theme.stripe} 0deg 15deg, ${theme.body} 15deg 45deg)`,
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
      className={`bj-clay-chip group relative w-11 h-11 sm:w-[3.4rem] sm:h-[3.4rem] rounded-full p-[4.5px] flex items-center justify-center transition-all duration-150 hover:-translate-y-1.5 hover:scale-[1.04] active:translate-y-0 active:scale-95 disabled:opacity-30 disabled:hover:translate-y-0 disabled:hover:scale-100 disabled:cursor-not-allowed touch-manipulation select-none ${
        theme.highValue ? 'bj-chip-gold-shimmer' : ''
      }`}
      style={{
        ...chipRingStyle(theme),
        boxShadow: `0 4px 0 ${theme.edgeDark}, 0 8px 16px rgba(0,0,0,0.52), inset 0 1.5px 1px rgba(255,250,235,0.45)`,
      }}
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
          className="absolute -top-1.5 -right-1 text-[9px] leading-none px-1.5 py-0.5 rounded-full bg-[#1a1009] text-[#f2d48c] border border-[#d8b464]/60 font-mono shadow hidden sm:inline"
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

/** Realistic Las Vegas 3D stacked clay chip tower(s) rendered inside the felt betting circle. */
export const FeltChipStack: React.FC<FeltChipStackProps> = ({ amount, denominations }) => {
  if (amount <= 0) return null;

  // Decompose wager into up to 10 visual chips from highest to lowest denomination.
  const sorted = denominations
    .map((value, idx) => ({ value, idx }))
    .sort((a, b) => b.value - a.value);

  const chips: { value: number; idx: number }[] = [];
  let rem = amount;
  for (const denom of sorted) {
    while (rem >= denom.value && chips.length < 10) {
      chips.push(denom);
      rem -= denom.value;
    }
  }
  if (chips.length === 0) {
    chips.push({ value: amount, idx: 0 });
  }

  // Split into two realistic side-by-side casino towers when > 5 chips
  const splitTwo = chips.length > 5;
  const colA = splitTwo ? chips.slice(0, Math.ceil(chips.length / 2)) : chips;
  const colB = splitTwo ? chips.slice(Math.ceil(chips.length / 2)) : [];

  const renderTower = (
    tower: { value: number; idx: number }[],
    offsetX: number,
    offsetY: number,
    showTotalOnTop: boolean,
  ) => (
    <div
      className="relative w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center"
      style={{ transform: `translate(${offsetX}px, ${offsetY}px)` }}
    >
      {/* Grounded contact shadow on velvet felt */}
      <div
        className="absolute bottom-0 w-11 h-4 sm:w-12 sm:h-5 rounded-full bg-black/55 blur-[3px]"
        style={{ transform: 'translateY(4px)' }}
      />
      {tower.map((chip, i) => {
        const theme = getChipTheme(chip.idx);
        const lift = i * 4;
        // Subtle organic casino hand-stack jitter
        const jitterX = ((i * 7 + chip.idx * 3) % 3 - 1) * 1.1;
        const isTop = i === tower.length - 1;
        return (
          <div
            key={`${chip.value}-${i}`}
            className={`bj-clay-chip bj-stack-chip absolute w-10 h-10 sm:w-11 sm:h-11 rounded-full p-[3.5px] flex items-center justify-center ${
              theme.highValue && isTop ? 'bj-chip-gold-shimmer' : ''
            }`}
            style={{
              ...chipRingStyle(theme),
              transform: `translate(${jitterX}px, ${-lift}px)`,
              zIndex: i + 1,
              boxShadow: `0 3px 0 ${theme.edgeDark}, 0 5px 8px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,248,225,0.5)`,
            }}
          >
            <div
              className="w-full h-full rounded-full flex items-center justify-center border border-dashed font-black text-[9.5px] sm:text-[10.5px] tabular-nums"
              style={{
                backgroundColor: theme.centerBg,
                borderColor: theme.centerBorder,
                color: theme.text,
              }}
            >
              {isTop && showTotalOnTop ? formatDenomination(amount) : isTop ? formatDenomination(chip.value) : ''}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: splitTwo ? '5.2rem' : '3.4rem', height: '3.4rem' }}
      aria-hidden="true"
    >
      {splitTwo ? (
        <>
          {renderTower(colB, -12, 3, false)}
          {renderTower(colA, 12, -1, true)}
        </>
      ) : (
        renderTower(colA, 0, 2, true)
      )}
    </div>
  );
};
