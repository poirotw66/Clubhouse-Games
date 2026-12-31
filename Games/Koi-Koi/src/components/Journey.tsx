import { useState } from 'react';
import { getCharacterById, getCharacterImageUrl } from '../characters';
import { getCardImageUrl } from '../cardImages';
import { DIFFICULTY_LABELS } from '../utils/botAi';
import { getPersonality } from '../utils/personalities';
import { gradeJourney, OATHS, SEASONS, seasonCount, type Journey, type Oath } from '../utils/journey';
import type { GameState } from '../types';

/** A layered landscape, drawn in the palette of the active season. */
function Garden() {
  return <div className="kk-garden" aria-hidden="true">
    <svg viewBox="0 0 900 344" preserveAspectRatio="xMidYMid slice">
      <circle cx="626" cy="108" r="67" fill="var(--moon)"/>
      <path d="M54 140h225m-71-12h128m221-44h228m-92-11h188" fill="none" stroke="#ffedcc" strokeWidth="5" opacity=".55" strokeLinecap="round"/>
      <path d="M0 203 178 115 284 172 443 79 558 149 632 137 870 235H0Z" fill="var(--ridge)"/>
      <path d="m362 127 81-48 82 49-43-11-14 8-22-16-27 16-12-8z" fill="#ffeecf" opacity=".85"/>
      <path d="M0 185Q94 122 209 168T434 208Q552 154 620 185L804 105 900 173V242H0" fill="var(--ink)" opacity=".7"/>
      <path d="M0 226H900V344H0Z" fill="var(--lake)"/>
      {Array.from({length: 14}, (_, i) => <path key={i} d={`M${605 - i * 3} ${235 + i * 8}h${48 + i * 6}`} stroke="var(--moon)" opacity=".56" strokeWidth={i % 3 + 1}/>)}
      <path d="M0 226q220-89 418 10l68 22-346 37L0 344Zm900-74-138 40-110 53 92 12 156 66Z" fill="var(--ink)"/>
      <path d="M513 237h-10l5-65h8zM566 237h-10l-3-65h8zM492 170h84v8h-84zm5 15h75v6h-75Z" fill="#a3362a"/>
      <path d="M485 161Q532 168 583 161L578 170H491Z" fill="#271820"/>
      <path d="M740 299Q785 259 775 138L704 160l65-39L756 80l27 32 80-60-60 82-5 95 67-57-53 68-39 65Z" fill="var(--ink)"/>
      {[[748,90,40],[695,126,28],[799,60,42],[843,74,33],[894,25,65],[854,158,32],[897,131,50],[733,115,21]].map(([x,y,r], i) =>
        <g key={i} transform={`translate(${x} ${y})`}>
          <ellipse rx={r * 1.4} ry={r} fill="var(--leaf)"/>
          <ellipse cy={-r / 2} rx={r * 1.25} ry={r * .61} fill="var(--bloom)"/>
          <path d="M-28 8h44M-10 15h22" stroke="#fff7ce" opacity=".45" strokeWidth="2"/>
        </g>)}
      <path d="M0 344v-39l159-22 176 24 139 37Zm900 0V238l-55 18-50 26-97 12-90 50Z" fill="var(--ink)"/>
    </svg>
    {Array.from({length: 15}, (_, i) => <i key={i} style={{ left: (i * 37) % 100 + '%', animationDelay: -i * 1.74 + 's' }}/>)}
  </div>;
}

function seals(count: number) {
  return '◆'.repeat(count) + '◇'.repeat(3 - count);
}

interface AtlasProps {
  stamps: number[];
  initial: Journey;
  onBegin: (run: Journey) => void;
  onExit: () => void;
  saved: boolean;
}

export function JourneyAtlas({ stamps, initial, onBegin, onExit, saved }: AtlasProps) {
  const [index, select] = useState(initial.index);
  const [oath, setOath] = useState(initial.oath);
  const season = SEASONS[index];
  const host = getCharacterById(season.host);
  const style = getPersonality(host.id);
  return <main className="kk-atlas" data-season={season.id}>
    <header><button onClick={onExit}>‹ 回到選單</button><h1>四季花旅</h1><b>{stamps.reduce((a, b) => a+b, 0)} / 12 印</b></header>
    <div className="kk-landscape">
      <Garden key={season.id}/>
      <div><small>花 札 巡 禮　·　0{index + 1}</small><h2>{season.name}</h2>
        <p>{season.months.join('、')} 月</p></div>
    </div>
    <nav aria-label="選擇季節">
      {SEASONS.map((s, i) => <button key={s.id} aria-pressed={index === i} onClick={() => select(i)}>
        <img alt="" src={getCardImageUrl(s.emblem)}/><span>{s.name[0]}<small>{seals(stamps[i])}</small></span>
      </button>)}
    </nav>
    <div className="kk-vows">
      <section>
        <img src={getCharacterImageUrl(host)} alt=""/>
        <div><h3>{host.name}　<small>{style.styleTag} · {DIFFICULTY_LABELS[season.difficulty]}</small></h3><p>{style.blurb}</p></div>
      </section>
      <fieldset><legend>選擇誓願</legend>
        {(['collect','press'] as Oath[]).map(v => <label key={v}><input type="radio" name="oath" checked={v === oath} onChange={() => setOath(v)}/>{OATHS[v]}</label>)}
      </fieldset>
    </div>
    <footer>
      <p>一局定勝負。勝出、達願各一印，達願並成役收分再得一印。{!saved && '無法儲存，紀錄只留在本頁。'}</p>
      <button onClick={() => onBegin({index, oath})}>入座對局 →</button>
    </footer>
  </main>;
}

export function JourneyHeader({ run, state }: { run: Journey; state: GameState }) {
  const season = SEASONS[run.index];
  const host = getCharacterById(season.host);
  return <div className="kk-season-bar" data-season={season.id}>
    <Garden/>
    <img alt="" src={getCharacterImageUrl(host)}/>
    <div><b>{season.name}　對手・{host.name}</b>
      <p>{run.oath === 'collect' ? `收集 ${season.months.join('、')} 月牌　${seasonCount(run.index, state.playerCaptured)} / 4` :
        state.koiKoiCount.player ? '已喊來來，再成役收分' : OATHS.press}</p></div>
  </div>;
}

export function JourneyResult({run, state, saved, atlas, retry}: {
  run: Journey; state: GameState; saved: boolean; atlas: () => void; retry: () => void;
}) {
  const season = SEASONS[run.index];
  const host = getCharacterById(season.host);
  const result = gradeJourney(run, state);
  const lines = getPersonality(host.id).catchphrases;
  return <main className="kk-atlas kk-season-end" data-season={season.id}>
    <div className="club-report" aria-hidden="true" />
    <div className="kk-landscape"><Garden/><div><small>{season.name}</small><h2>{result.won ? '本季勝出' : host.name + '勝出'}</h2><p>{seals(result.marks)}</p></div></div>
    <h2 className="kk-num">你 {state.playerScore}　／　{host.name} {state.botScore}</h2>
    <p>「{result.won ? lines.lose : lines.win}」</p>
    <p className="kk-num">{result.fulfilled ? '誓願達成' : '尚未達願'}　·　{run.oath === 'collect' ? `當季牌 ${result.collected} / 4` : OATHS.press}</p>
    <p>{state.draw ? '流局，莊家得一分' : (result.won ? state.playerYaku : state.botYaku).map(y => y.name).join('、')}</p>
    {!saved && <p>無法儲存，紀錄只留在本頁。</p>}
    <footer><button onClick={retry}>再戰本季</button><button onClick={atlas}>回到四季花旅 →</button></footer>
  </main>;
}
