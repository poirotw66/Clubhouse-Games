import { useEffect, useRef, useState } from 'react';
import { CINDER_KEEP_LORE } from '@clubhouse/shared/originLoreData';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { soundEngine } from './game/audio.ts';
import { runAutoCommander } from './game/autoCommander.ts';
import { BIOME_CONFIGS, ENTRANCES, GRID_H, GRID_W, TOWER_DEFS } from './game/constants.ts';
import { createInitialState, inspectPlacement, placeTower, sellTower, startNextWave, stepGame, upgradeTower } from './game/engine.ts';
import type { Cell, GameState, TowerType } from './game/types.ts';
import { getWaveConfig } from './game/waves.ts';
import { DioramaRenderer } from './render/DioramaRenderer.ts';
import './maze.css';

const TOWERS = ['crossbow', 'mortar', 'coil', 'guard'] satisfies TowerType[];
const TOWER_LABELS = {
  crossbow: { symbol: '➶', short: '弩塔', role: '高速對空', tone: 'bow' },
  mortar: { symbol: '✺', short: '迫擊砲', role: '地面濺射', tone: 'mortar' },
  coil: { symbol: 'ϟ', short: '電塔', role: '連鎖破甲', tone: 'coil' },
  guard: { symbol: '⛨', short: '守衛營', role: '攔截敵軍', tone: 'guard' },
};
const PLACEMENT_LABELS = {
  blocked: '這裡無法建造',
  occupied: '等敵軍離開這一格',
  sealed: '必須保留通往晶核的路',
  unaffordable: '金幣不足',
  transition: '要塞重組後即可建造',
};
const MUTE_KEY = 'cinder-keep.maze.muted';
const BEST_KEY = 'cinder-keep.maze.best-wave';

function stored(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function save(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Storage may be blocked in embedded browsers. */ }
}

function snapshot(state: GameState) {
  const selected = state.towers.find((tower) => tower.id === state.selectedTowerId);
  const boss = state.enemies.find((enemy) => enemy.isBoss);
  return {
    wave: state.wave,
    gold: state.gold,
    lives: state.lives,
    maxLives: state.maxLives,
    score: state.score,
    speed: state.speed,
    paused: state.isPaused,
    manual: state.isManual,
    inWave: state.inWave,
    enemies: state.enemies.length + state.pendingSpawns.length,
    countdown: Math.max(0, state.timeUntilNextWave),
    biome: state.biome.id,
    transition: state.biome.transitionPhase !== 'idle',
    over: state.gameOver,
    selected: selected ? { ...selected } : null,
    boss: boss ? { name: boss.name.split(' (')[0], health: boss.hp / boss.maxHp } : null,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<DioramaRenderer | null>(null);
  const [initialState] = useState(createInitialState);
  const stateRef = useRef(initialState);
  const buildRef = useRef<TowerType | null>(null);
  const hoverRef = useRef<Cell | null>(null);
  const keyboardCell = useRef<Cell>({ x: 5, y: 3 });
  const sellRef = useRef<string | null>(null);
  const loreRef = useRef(false);
  const [initialBest] = useState(() => Math.max(0, Number(stored(BEST_KEY)) || 0));
  const bestRef = useRef(initialBest);

  const [ui, setUi] = useState(() => snapshot(stateRef.current));
  const [build, setBuild] = useState<TowerType | null>(null);
  const [muted, setMuted] = useState(() => stored(MUTE_KEY) === '1');
  const [showLore, setShowLore] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [sellArmed, setSellArmed] = useState(false);
  const [placementHint, setPlacementHint] = useState('');
  const [rendererFailed, setRendererFailed] = useState(false);
  const [retryRenderer, setRetryRenderer] = useState(0);

  function update() {
    setUi(snapshot(stateRef.current));
  }

  function cancelSell() {
    sellRef.current = null;
    setSellArmed(false);
  }

  function preview(cell: Cell | null) {
    hoverRef.current = cell;
    const type = buildRef.current;
    const renderer = rendererRef.current;
    if (!cell || !type) {
      renderer?.setPlacement(null);
      setPlacementHint('');
      return;
    }
    const state = stateRef.current;
    const result = inspectPlacement(state, type, cell.x, cell.y);
    if (result.kind !== 'ready') {
      renderer?.setPlacement(cell);
      setPlacementHint(PLACEMENT_LABELS[result.kind]);
      return;
    }
    const links = state.towers.filter((tower) => Math.abs(tower.x - cell.x) + Math.abs(tower.y - cell.y) === 1);
    renderer?.setPlacement(cell, result.flowField, TOWER_DEFS[type].range[0], links);
    const changes = [];
    const extraSteps = ENTRANCES.map(({ x, y }) => result.flowField.distance[y][x] - state.flowField.distance[y][x]);
    if (extraSteps[0] > 0 && extraSteps.every((steps) => steps === extraSteps[0])) {
      changes.push('敵軍多走 ' + extraSteps[0] + ' 格');
    } else {
      extraSteps.forEach((steps, index) => {
        if (steps > 0) changes.push((index === 0 ? '下方入口' : '上方入口') + ' +' + steps + ' 格');
      });
    }
    if (links.length) changes.push(links.length + ' 條扭力連結');
    setPlacementHint(changes.join(' · '));
  }

  function selectBuild(type: TowerType | null) {
    buildRef.current = type;
    setBuild(type);
    stateRef.current.selectedTowerId = null;
    cancelSell();
    update();
    preview(hoverRef.current);
  }

  function takeControl() {
    stateRef.current.isManual = true;
  }

  function toggleCommander() {
    stateRef.current.isManual = !stateRef.current.isManual;
    selectBuild(null);
  }

  function boardAction(cell: Cell | null) {
    const state = stateRef.current;
    if (!cell || state.gameOver || loreRef.current) return;
    takeControl();
    const type = buildRef.current;
    const tower = state.towers.find((item) => item.x === cell.x && item.y === cell.y);
    if (tower) {
      selectBuild(null);
      state.selectedTowerId = tower.id;
    } else if (type) {
      if (placeTower(state, type, cell.x, cell.y)) selectBuild(null);
      else preview(cell);
    } else {
      state.selectedTowerId = null;
      cancelSell();
    }
    update();
  }

  function upgrade() {
    const state = stateRef.current;
    if (state.selectedTowerId && upgradeTower(state, state.selectedTowerId)) {
      cancelSell();
      update();
    }
  }

  function sell() {
    const state = stateRef.current;
    const id = state.selectedTowerId;
    if (!id) return;
    if (sellRef.current === id) {
      sellTower(state, id);
      cancelSell();
      update();
    } else {
      sellRef.current = id;
      setSellArmed(true);
    }
  }

  function callWave() {
    const state = stateRef.current;
    if (state.inWave || state.gameOver || state.isPaused || state.biome.transitionPhase !== 'idle') return;
    takeControl();
    startNextWave(state, true);
    update();
  }

  function togglePause() {
    stateRef.current.isPaused = !stateRef.current.isPaused;
    update();
  }

  function changeSpeed() {
    const state = stateRef.current;
    state.speed = state.speed === 3 ? 1 : state.speed === 1 ? 2 : 3;
    update();
  }

  function toggleSound() {
    setMuted((currentlyMuted) => {
      const next = !currentlyMuted;
      soundEngine.setMuted(next);
      save(MUTE_KEY, next ? '1' : '0');
      return next;
    });
  }

  function restart() {
    stateRef.current = createInitialState();
    takeControl();
    selectBuild(null);
    preview(null);
    rendererRef.current?.resetCamera();
  }

  function openLore() {
    loreRef.current = true;
    setShowLore(true);
  }

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: DioramaRenderer;
    try {
      renderer = new DioramaRenderer(mount, boardAction, preview);
    } catch {
      setRendererFailed(true);
      return;
    }
    setRendererFailed(false);
    rendererRef.current = renderer;
    soundEngine.setMuted(stored(MUTE_KEY) === '1');

    let lastTime = performance.now();
    let timer = 0;
    let animation = 0;
    let lastField = stateRef.current.flowField;
    let lastGold = stateRef.current.gold;
    let lastPlacement = '';

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const state = stateRef.current;
      if (!loreRef.current) {
        runAutoCommander(state, dt);
        const events = stepGame(state, dt);
        renderer.playEffects(events);
        if (!document.hidden) {
          for (const event of events) soundEngine.play(event.type, state.isManual);
        }
      }
      if (state.isManual && state.stats.wavesCleared > bestRef.current) {
        bestRef.current = state.stats.wavesCleared;
        save(BEST_KEY, String(bestRef.current));
      }
      renderer.sync(state, dt);
      renderer.render();

      timer += dt;
      if (timer >= 0.1) {
        timer = 0;
        const cell = hoverRef.current;
        const type = buildRef.current;
        if (cell && type) {
          const placement = inspectPlacement(state, type, cell.x, cell.y).kind;
          if (lastField !== state.flowField || lastGold !== state.gold || placement !== lastPlacement) preview(cell);
          lastPlacement = placement;
        }
        lastField = state.flowField;
        lastGold = state.gold;
        update();
      }
      animation = requestAnimationFrame(frame);
    };
    animation = requestAnimationFrame(frame);

    const handleKey = (event: KeyboardEvent) => {
      if (showInputTarget(event.target) || event.altKey || event.ctrlKey || event.metaKey || loreRef.current) return;
      const key = event.key.toLowerCase();
      const type = TOWERS[Number(key) - 1];
      if (type) {
        if (!event.repeat) {
          takeControl();
          selectBuild(type);
        }
      } else if (key === 'escape') {
        selectBuild(null);
        preview(null);
        setShowHelp(false);
      } else if (key === 'u') {
        if (!event.repeat) upgrade();
      } else if (key === 'x') {
        if (!event.repeat) sell();
      } else if (key === 'c') {
        if (!event.repeat) toggleCommander();
      } else if (key === 'p') {
        if (!event.repeat) togglePause();
      } else if (key === 'm') {
        if (!event.repeat) toggleSound();
      } else if (key === ' ') {
        event.preventDefault();
        if (!event.repeat) callWave();
      } else if (key === 'f' || key === '0') {
        renderer.resetCamera();
      } else if (key === 'v') {
        if (!event.repeat) changeSpeed();
      } else if (key === '+' || key === '=') {
        renderer.zoomBy(1.2);
      } else if (key === '-') {
        renderer.zoomBy(1 / 1.2);
      } else if (event.target === mount && key === 'enter') {
        boardAction(keyboardCell.current);
      } else {
        const dx = key === 'arrowleft' || key === 'a' ? 1 : key === 'arrowright' || key === 'd' ? -1 : 0;
        const dy = key === 'arrowup' || key === 'w' ? 1 : key === 'arrowdown' || key === 's' ? -1 : 0;
        if (dx || dy) {
          event.preventDefault();
          if (event.target === mount && key.startsWith('arrow')) {
            keyboardCell.current = {
              x: Math.max(0, Math.min(GRID_W - 1, keyboardCell.current.x - dx)),
              y: Math.max(0, Math.min(GRID_H - 1, keyboardCell.current.y - dy)),
            };
            preview(keyboardCell.current);
          } else renderer.panBy(25 * dx, 25 * dy);
        }
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      cancelAnimationFrame(animation);
      window.removeEventListener('keydown', handleKey);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [retryRenderer]);

  const tower = ui.selected;
  const towerDef = tower ? TOWER_DEFS[tower.type] : null;
  const upgradeCost = tower && tower.level !== 3 ? TOWER_DEFS[tower.type].cost[tower.level] : null;
  const refund = tower && towerDef ? Math.floor(towerDef.cost.slice(0, tower.level).reduce((sum, cost) => sum + cost, 0) * 0.7) : 0;
  const biome = BIOME_CONFIGS[ui.biome];
  const upcoming = getWaveConfig(Math.max(1, ui.wave + (ui.inWave ? 0 : 1)));
  const waveTitle = ui.transition ? '要塞正在重組' : ui.boss ? '首領來襲' : ui.inWave ? '守城中' : '備戰';
  const waveBonus = Math.round(ui.countdown * 6);
  const renderControls = !ui.over && !rendererFailed;
  const buildLabel = build ? TOWER_DEFS[build].name : null;
  const instruction = placementHint || (buildLabel ? '選擇地格建造' : '');

  return (
    <main className="maze-shell" data-biome={ui.biome}>
      <div ref={mountRef} className="maze-stage" tabIndex={0} aria-label="守城棋盤。方向鍵移動建造選取，Enter 確定。"
        onFocus={() => preview(keyboardCell.current)} onBlur={() => preview(null)} />
      <header className="maze-top">
        <div className="maze-navigation">
          <a className="maze-link" href="../../"><span aria-hidden="true">←</span> 返回總覽</a>
          <a className="maze-link" href="?">烽火戰役 <span aria-hidden="true">↗</span></a>
        </div>
        <div className="maze-actions">
          <button type="button" className={ui.manual ? 'maze-command is-manual' : 'maze-command'}
            onClick={toggleCommander} aria-pressed={ui.manual} title="切換指揮模式 [C]">
            <i aria-hidden="true" />
            <span>{ui.manual ? '玩家指揮中' : 'AI 巡航中'}</span>
            <b>{ui.manual ? '交還' : '接管'}</b>
          </button>
          <button type="button" className="maze-tool" onClick={openLore} aria-label="開啟秘卷">秘卷</button>
          <button type="button" className="maze-tool maze-help" aria-label="操作說明" aria-expanded={showHelp} onClick={() => setShowHelp(!showHelp)}>?</button>
        </div>
      </header>

      <section className="maze-brief" aria-label="戰場資訊">
        <div className="maze-kicker"><span aria-hidden="true">◆</span> 迷宮守城</div>
        <h1>{biome.name}</h1>
        <div className="maze-wave"><span>第 {ui.wave || 1} 波</span><span>{waveTitle}</span></div>
      </section>

      <section className="maze-resources" aria-label="守城資源">
        <div className="maze-bank"><span className="maze-resource-icon" aria-hidden="true">◈</span><span>金幣</span><b>{ui.gold}</b></div>
        <div className="maze-life"><span className="maze-resource-icon" aria-hidden="true">◆</span>
          <span>晶核</span><b>{ui.lives}<small> / {ui.maxLives}</small></b>
          <meter min={0} max={ui.maxLives} value={ui.lives} aria-label="晶核耐久" />
        </div>
      </section>

      {ui.boss && <aside className="maze-boss"><strong>{ui.boss.name}</strong><meter min={0} max={1} value={ui.boss.health} aria-label="首領生命" /></aside>}
      {ui.paused && <div className="maze-paused" role="status">戰鬥暫停</div>}
      {showHelp && <aside className="maze-guide" aria-label="操作說明">
        <button type="button" onClick={() => setShowHelp(false)} aria-label="關閉操作說明">×</button>
        <h2>築路守城</h2>
        <p>每座塔都會改變地面敵軍的路線。金色虛線示意目前路線，綠色虛線顯示試建後的路線。</p>
        <p>將防禦塔緊鄰佈置可接通扭力網絡，加快射速。</p>
        <p><kbd>1–4</kbd> 選塔　<kbd>Space</kbd> 召波　<kbd>C</kbd> 接管　<kbd>F</kbd> 復位</p>
      </aside>}

      {renderControls && <div className="maze-bottom">
        <div className="maze-controls" aria-label="戰場控制">
          <button type="button" className="maze-tool" onClick={() => rendererRef.current?.zoomBy(1 / 1.2)} aria-label="縮小視角">−</button>
          <button type="button" className="maze-tool" onClick={() => rendererRef.current?.zoomBy(1.2)} aria-label="放大視角">+</button>
          <button type="button" className="maze-tool" onClick={() => rendererRef.current?.resetCamera()} aria-label="重設視角" title="重設視角 [F]">⌖</button>
          <span aria-hidden="true" />
          <button type="button" className="maze-tool" onClick={togglePause} aria-label={ui.paused ? '繼續' : '暫停'} title="暫停 [P]">{ui.paused ? '▶' : 'Ⅱ'}</button>
          <button type="button" className="maze-tool" onClick={changeSpeed} aria-label={'遊戲速度 ' + ui.speed + ' 倍'} title="調整速度 [V]">{ui.speed}×</button>
          <button type="button" className="maze-tool" onClick={toggleSound} aria-label={muted ? '開啟音效' : '關閉音效'} aria-pressed={muted} title="音效 [M]">{muted ? '靜音' : '音效'}</button>
        </div>
        <div className="maze-build">
          {tower && towerDef && <aside className="maze-inspector" aria-label="塔樓資訊">
            <div>
              <h2>{towerDef.name} <small>{tower.level} 階</small></h2>
              <p>傷害 {tower.damage} · 射程 {tower.range} · 扭力 +{Math.round((tower.torqueSynergy - 1) * 100)}%</p>
            </div>
            <div className="maze-inspector-actions">
              {upgradeCost !== null && <button type="button" onClick={upgrade} disabled={ui.gold < upgradeCost} title="升級 [U]">升級 ◈ {upgradeCost}</button>}
              <button type="button" onClick={sell} className={sellArmed ? 'confirm-sell' : ''} title="拆解 [X]">{sellArmed ? '確認拆解' : '拆解'} +{refund}</button>
              <button type="button" onClick={() => selectBuild(null)} aria-label="關閉塔樓資訊">×</button>
            </div>
          </aside>}
          <div className="maze-build-heading"><span>部署防禦</span>{instruction && <span role="status">{instruction}</span>}</div>
          <div className="maze-build-grid">
            {TOWERS.map((type, index) => {
              const def = TOWER_DEFS[type];
              const details = TOWER_LABELS[type];
              return <button key={type} type="button" className="maze-card" data-tone={details.tone}
                data-affordable={ui.gold >= def.cost[0]} aria-pressed={build === type}
                aria-label={def.name + '，' + def.cost[0] + ' 金幣'} title={def.desc}
                onClick={() => { takeControl(); selectBuild(build === type ? null : type); }}>
                <span className="maze-card-icon" aria-hidden="true">{details.symbol}</span>
                <span className="maze-card-text"><strong>{details.short}</strong><span>{details.role}</span></span>
                <span className="maze-card-cost"><kbd>{index + 1}</kbd><b>◈ {def.cost[0]}</b></span>
              </button>;
            })}
          </div>
        </div>
        <div className="maze-next">
          <div>
            <span>{ui.transition ? '換防中' : ui.inWave ? '剩餘敵軍' : '下一波'}</span>
            <strong>{ui.inWave ? ui.enemies : ui.transition ? '請稍候' : upcoming.bossName?.split(' (')[0] || '第 ' + upcoming.waveNumber + ' 波'}</strong>
          </div>
          <button type="button" onClick={callWave} disabled={ui.inWave || ui.paused || ui.transition} title="提前召波 [Space]">
            召波 {waveBonus > 0 && !ui.inWave && !ui.transition && <small>+{waveBonus}</small>}
          </button>
        </div>
      </div>}

      {(ui.over || rendererFailed) && <div className="maze-end-shade">
        <section className="maze-end" role="dialog" aria-modal="true" aria-label={rendererFailed ? '無法載入戰場' : '守城陷落'}>
          <div className="maze-kicker"><span aria-hidden="true">◆</span> 迷宮守城</div>
          <h2>{rendererFailed ? '無法載入戰場' : '守城陷落'}</h2>
          {rendererFailed ? <p>請確認瀏覽器支援 WebGL，或重新載入戰場。</p> :
            <dl><div><dt>抵達波次</dt><dd>{ui.wave}</dd></div><div><dt>終局得分</dt><dd>{ui.score}</dd></div><div><dt>最佳守住波次</dt><dd>{bestRef.current}</dd></div></dl>}
          <button type="button" onClick={rendererFailed ? () => setRetryRenderer(retryRenderer + 1) : restart}>{rendererFailed ? '重新載入' : '再次守城'}</button>
        </section>
      </div>}
      {showLore && <OriginLoreModal dossier={CINDER_KEEP_LORE} onClose={() => {
        loreRef.current = false;
        setShowLore(false);
      }} />}
    </main>
  );
}

function showInputTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(target.tagName));
}
