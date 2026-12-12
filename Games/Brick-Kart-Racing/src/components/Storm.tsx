import {useEffect, useRef} from 'react';
import {formatTime} from '../engine/race';
import {roadCondition, sectorCoach, WEATHER, type StormRun} from '../engine/storm';

export function StormBar({run}: {run: StormRun}) {
  const {index, weather} = roadCondition(run);
  const last = run.splits.at(-1);
  const review = last && run.current.seconds < 2.2;
  return <div className="storm-bar">
    <div>{WEATHER.map((w, i) => <strong key={w.name} style={{color: i === index ? w.color : undefined}}>
      {i < index ? (run.splits[i].offRoad < .5 ? '★' : '✓') : 'S' + (i + 1)} {w.name}
    </strong>)}</div>
    <span>{review ? 'S' + index + '  ' + formatTime(last.seconds) : weather.tip}</span>
  </div>;
}

type ReportProps = {run: StormRun; record: boolean; onRetry: () => void; onMenu: () => void};
export function StormReport({run, record, onRetry, onMenu}: ReportProps) {
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const stars = run.splits.filter(s => s.offRoad < .5).length;
  return <dialog className="storm-report" ref={modal} onCancel={onMenu}
    onKeyDown={e => { if (e.key.toLowerCase() === 'r') onRetry(); }} aria-labelledby="storm-title">
    <header>
      <small>STORM / 01　·　{run.tire === 'rain' ? '雨胎' : '競速胎'}{record && '　·　最佳紀錄'}</small>
      <h2 id="storm-title">風暴單圈　{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</h2>
      <strong>{formatTime(run.started)}</strong>
    </header>
    {run.splits.map((split, i) => <section key={i}>
      <b style={{color: WEATHER[i].color}}>S{i+1}　{WEATHER[i].name}{split.offRoad < .5 && ' ★'}</b>
      <strong>{formatTime(split.seconds)}</strong>
      <small>極速 {Math.round(split.peak)} km/h　·　離開賽道 {split.offRoad.toFixed(2)} 秒　·　加速 {split.boosts} 次</small>
      {run.previous[i] && <small>{split.seconds < run.previous[i] ? '刷新分段紀錄' : '距離最佳分段　+' + (split.seconds - run.previous[i]).toFixed(2) + ' 秒'}</small>}
      <p>{sectorCoach(split, i)}</p>
    </section>)}
    <footer><button onClick={onMenu}>回車庫</button><button className="kart-start" onClick={onRetry}>再跑一圈</button></footer>
  </dialog>;
}

export function StormPit({run}: {run: StormRun}) {
  const {index, grip, weather} = roadCondition(run);
  return <div className="storm-pit">
    <small>STORM　/　分段計時</small>
    <h2 style={{color:weather.color}}>{weather.name}　·　{run.tire === 'rain' ? '雨胎' : '競速胎'}</h2>
    <p>路面抓地係數　{Math.round(grip*100)}%</p>
    <div className="storm-grip"><i style={{width:grip*100+'%',background:weather.color}} /></div>
    {WEATHER.map((w, i) => {
      const split = run.splits[i] ?? (i === index ? run.current : null);
      const best = run.previous[i];
      return <section key={w.name} aria-current={i === index}>
        <b style={{color:w.color}}>S{i+1}　{w.name}</b>
        <strong>{split ? formatTime(split.seconds) : '—'}</strong>
        <p>{i < run.splits.length ? (split!.offRoad < .5 ? '★ 守住路線' : '離開賽道') : w.tip}</p>
        {best && <small>最佳　{formatTime(best)}</small>}
      </section>;
    })}
    <p>本段離開賽道　{run.current.offRoad.toFixed(2)} 秒</p>
    <small>每段少於 0.5 秒即可得星</small>
  </div>;
}
