import { useRef } from 'react';
import './campaign.css';

export default function Campaign() {
  const battlefield = useRef<HTMLIFrameElement>(null);
  return (
    <main className="campaign">
      <nav aria-label="戰場導覽">
        <a href="../../" aria-label="返回遊戲總覽">‹ 總覽</a>
        <h1>餘燼守城 <small>／ 烽火戰役</small></h1>
        <a href="?mode=maze" title="切換到發條築迷宮模式">築迷宮 ›</a>
      </nav>
      <iframe title="Cinderwatch 烽火戰役，點選空塔位即可接手" ref={battlefield}
        src="./cinderwatch/index.html" allow="fullscreen; screen-wake-lock"
        onLoad={() => battlefield.current?.focus()} />
    </main>
  );
}
