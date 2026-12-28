import { useState, type ReactElement } from 'react';
import {
  COSMETIC_CATALOG,
  UPGRADE_COST,
  UPGRADE_LABELS,
  UPGRADE_MAX,
  type CosmeticId,
  type MetaSave,
  type UpgradeId,
} from '../engine/progress';
import { CarPreviewCanvas } from './CarPreviewCanvas';

const UPGRADE_ORDER: UpgradeId[] = [
  'powerDuration',
  'startShield',
  'magnetBonus',
  'dashCooldown',
  'nearMissBonus',
];

const COSMETIC_ORDER: CosmeticId[] = ['cyan', 'magenta', 'lime', 'ice', 'gold'];

interface MetaHubProps {
  meta: MetaSave;
  onBuyUpgrade: (id: UpgradeId) => void;
  onBuyCosmetic: (id: CosmeticId) => void;
  onEquipCosmetic: (id: CosmeticId) => void;
  onClaimMission: (id: string) => void;
  onClose: () => void;
}

export function MetaHub({
  meta,
  onBuyUpgrade,
  onBuyCosmetic,
  onEquipCosmetic,
  onClaimMission,
  onClose,
}: MetaHubProps): ReactElement {
  const [previewCosmetic, setPreviewCosmetic] = useState<CosmeticId>(meta.equippedCosmetic);

  return (
    <div
      className="howto-shell"
      role="dialog"
      aria-modal="true"
      aria-label="車庫與任務"
      onClick={onClose}
    >
      <div className="meta-card" onClick={(e) => e.stopPropagation()}>
        <div className="meta-header">
          <h2 className="font-display text-2xl neon-text">車庫</h2>
          <p className="meta-credits">
            霓虹幣 <strong>{meta.credits.toLocaleString('zh-Hant')}</strong>
          </p>
        </div>

        {/* 3D Holographic vehicle turntable preview & paint selection */}
        <section className="meta-section car-preview-section" aria-label="3D 車體全息展示與塗裝">
          <div className="flex items-center justify-between mb-1.5 px-0.5">
            <span className="font-display text-xs tracking-wider text-cyan-400">
              全息車型：{COSMETIC_CATALOG[previewCosmetic].name}
            </span>
            <span className="font-display text-xs text-muted">
              {previewCosmetic === meta.equippedCosmetic
                ? '裝備中'
                : meta.unlockedCosmetics.includes(previewCosmetic)
                  ? '已解鎖'
                  : `解鎖需 ${COSMETIC_CATALOG[previewCosmetic].cost} 幣`}
            </span>
          </div>

          <CarPreviewCanvas cosmeticId={previewCosmetic} />

          {(() => {
            const spec = COSMETIC_CATALOG[previewCosmetic];
            const accentHex = `#${spec.emissive.toString(16).padStart(6, '0')}`;
            return (
              <div
                className="chassis-spec-card mt-2.5"
                style={{
                  borderColor: `${accentHex}88`,
                  boxShadow: `0 0 18px ${accentHex}22`,
                }}
              >
                <div className="chassis-spec-head">
                  <span className="chassis-codename font-display" style={{ color: accentHex }}>
                    {spec.codename}
                  </span>
                  <span className="chassis-sep" aria-hidden="true">
                    //
                  </span>
                  <span className="chassis-archetype" style={{ borderColor: `${accentHex}77`, color: accentHex }}>
                    {spec.archetype}
                  </span>
                </div>
                <div className="chassis-spec-row">
                  <span className="chassis-tag is-perk">優勢</span>
                  <span className="chassis-spec-text is-perk">{spec.perk}</span>
                </div>
                <div className="chassis-spec-row">
                  <span className="chassis-tag is-tradeoff">代價</span>
                  <span className="chassis-spec-text is-tradeoff">{spec.tradeoff}</span>
                </div>
              </div>
            );
          })()}

          <div className="cosmetic-grid mt-3">
            {COSMETIC_ORDER.map((id) => {
              const cat = COSMETIC_CATALOG[id];
              const unlocked = meta.unlockedCosmetics.includes(id);
              const equipped = meta.equippedCosmetic === id;
              const isSelected = previewCosmetic === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`cosmetic-chip${equipped ? ' is-equipped' : ''}${isSelected ? ' is-preview' : ''}${unlocked ? '' : ' is-locked'}`}
                  style={{
                    borderColor: `#${cat.emissive.toString(16).padStart(6, '0')}`,
                    boxShadow:
                      equipped || isSelected
                        ? `0 0 16px #${cat.trail.toString(16).padStart(6, '0')}88`
                        : undefined,
                  }}
                  onClick={() => {
                    setPreviewCosmetic(id);
                    if (unlocked) onEquipCosmetic(id);
                    else onBuyCosmetic(id);
                  }}
                >
                  <span
                    className="cosmetic-swatch"
                    style={{ background: `#${cat.emissive.toString(16).padStart(6, '0')}` }}
                  />
                  <span className="cosmetic-name">{cat.name}</span>
                  <span className="cosmetic-cost">
                    {equipped ? '裝備中' : unlocked ? '裝備' : `${cat.cost} 幣`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Permanent Upgrades */}
        <section className="meta-section" aria-label="永久升級">
          <h3 className="meta-section-title">永久升級</h3>
          <ul className="upgrade-list">
            {UPGRADE_ORDER.map((id) => {
              const level = meta.upgrades[id];
              const max = UPGRADE_MAX[id];
              const maxed = level >= max;
              const cost = maxed ? 0 : UPGRADE_COST[id][level];
              const canBuy = !maxed && meta.credits >= cost;
              const info = UPGRADE_LABELS[id];
              return (
                <li key={id} className="upgrade-row">
                  <div>
                    <div className="upgrade-name">
                      {info.name}{' '}
                      <span className="upgrade-lv">
                        Lv.{level}/{max}
                      </span>
                    </div>
                    <div className="upgrade-desc">{info.desc}</div>
                  </div>
                  <button
                    type="button"
                    className="upgrade-buy"
                    disabled={!canBuy}
                    onClick={() => onBuyUpgrade(id)}
                  >
                    {maxed ? '滿級' : `${cost} 幣`}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Daily Missions */}
        <section className="meta-section" aria-label="每日任務">
          <h3 className="meta-section-title">今日任務</h3>
          <ul className="mission-list">
            {meta.missions.map((m) => {
              const done = m.progress >= m.target;
              return (
                <li key={m.id} className="mission-row">
                  <div className="mission-info">
                    <div className="mission-label">{m.label}</div>
                    <div className="mission-bar">
                      <div
                        className="mission-fill"
                        style={{ width: `${Math.min(100, (m.progress / m.target) * 100)}%` }}
                      />
                    </div>
                    <div className="mission-meta">
                      {Math.min(m.progress, m.target)} / {m.target} ・ 獎勵 {m.reward}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mission-claim"
                    disabled={!done || m.claimed}
                    onClick={() => onClaimMission(m.id)}
                  >
                    {m.claimed ? '已領' : done ? '領取' : '進行中'}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <button type="button" className="cta" onClick={onClose}>
          返回選單
        </button>
      </div>
    </div>
  );
}
