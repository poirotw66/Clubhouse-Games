/** A folding-paper finch and three cut-paper portraits unique to this table. */
export function Finch() {
  return (
    <svg viewBox="0 0 100 92" width="64" aria-hidden="true">
      <circle cx="50" cy="44" r="38" fill="none" stroke="#f2ce84" strokeWidth="1" />
      <path fill="#e5ad55" d="M47 54 4 4l12 36 26 18-20 26 30-16 19-28z" />
      <path fill="#fff3bd" d="M6 5 45 31l10 17 11-25 20 2-18 8-7 22-20 19 6-19z"/>
      <path fill="#be753d" d="m86 25-8 2 14 6-16-1zM4 4l14 25 27 21zM45 53 19 42l16 15z"/>
      <path fill="#ffe595" d="M53 39 80 3 63 30zM29 74 9 80l31-22z"/>
      <circle cx="73" cy="27" r="1.7" fill="#51242b"/>
    </svg>
  );
}

export function Portrait({ id }: { id: number }) {
  const accent = ['#c64a48', '#3d8d86', '#6e5797'][id];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="finch-portrait">
      <rect width="100" height="100" fill={accent} />
      <path d="M0 50 50 0l50 50-50 50z" fill="#fff9c6" opacity=".2"/>
      <path d="M8 104Q11 76 45 75Q88 72 94 104Z" fill="#1e1e32"/>
      <path d="M36 63v20l15 12 12-19-4-19" fill="#cf805a"/>
      <path d="M26 26H74L71 61 56 76H46L30 62 21 48Z" fill="#ffe0aa"/>
      <path d="M51 34 55 56l-7 2 7 2-3 15 10-4 9-10 4-28Z" fill="#eea570"/>
      <path d="m32 43 12 1m13 0 11-3" stroke="#211c26" strokeWidth="3"/>
      <path d="M34 49h10m14 0h9" stroke="#211c26" strokeWidth="2"/>
      <circle cx="40" cy="50" r="2"/><circle cx="61" cy="50" r="2"/>
      {id === 0 && <>
        <path d="M35 78Q5 75 17 32Q23 2 51 7Q77 4 83 40L90 76 64 78 72 41 63 26Q52 38 34 39L37 29 28 39 34 67Z" fill="#351a25"/>
        <path d="m22 45 5-20L46 14 28 31zM85 69l-7-27 2 31" fill="#883039"/>
        <path d="m72 30 7-11 4 12-6 6zM29 65l-3 11-3-11 3-4" fill="#ffc563"/>
        <path d="m44 62 18-2q-8 12-18 2" fill="#b22630"/>
        <path d="M33 78 54 100l-20-8-10-10m36 18 6-24 11 6" fill={accent} />
      </>}
      {id === 1 && <>
        <path d="M23 28Q46 9 75 27L69 56l-2-23-34 1-3 22Z" fill="#28202a"/>
        <path d="M3 33 22 23 28 7 50 12 69 5 77 26 97 32Z" fill="#273342"/>
        <path d="M23 22H75L77 28H20Z" fill="#f2b75c"/>
        <path d="M44 57 54 60 60 57 71 68 54 64 34 67Z" fill="#543036"/>
        <path d="M32 73 51 90l16-19-6 29H43Z" fill="#ffedc9"/>
        <path d="m48 88 8-1-2 6 4 7H46l5-7z" fill={accent}/>
      </>}
      {id === 2 && <>
        <path d="M30 62Q5 53 22 23T62 17Q87 16 78 46L58 29Q49 39 28 38Z" fill="#211c30"/>
        <circle cx="69" cy="16" r="14" fill="#211c30"/>
        <path d="m56 14 34 12" stroke="#ffcb6e" strokeWidth="4"/>
        <path d="M30 47h18v9H31Zm24 0h18v9H55Zm-6 2h6" stroke="#302b40" strokeWidth="2.5" fill="none"/>
        <path d="M43 65q7 3 15-3H46Z" fill="#b1263b"/>
        <path d="M33 72 64 99 32 91Zm34 0L49 98h15Z" fill="#e3c2d4"/>
        <path d="m23 50-3 18 6 2" stroke="#ffd48f" strokeWidth="2" fill="none"/>
      </>}
    </svg>
  );
}
