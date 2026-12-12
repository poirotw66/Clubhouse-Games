import { Sliders, Radio, Sparkles } from 'lucide-react';

const tabs = [
  { id: 'cockpit', title: '調色艙', Icon: Sliders },
  { id: 'radar', title: '雷達', Icon: Radio },
  { id: 'starmap', title: '星圖', Icon: Sparkles },
] as const;
export type MobileTab = typeof tabs[number]['id'];

export function TacticalMobileBar({ activeTab, onTabChange, memorizing }: {
  activeTab: MobileTab;
  memorizing: boolean;
  onTabChange: (tab: MobileTab) => void;
}) {
  return (
    <nav aria-label="切換遊戲面板" className="mobile-panels lg:hidden w-full max-w-md mx-auto mb-3">
      {tabs.map(({ id, title, Icon }) => (
        <button disabled={memorizing && id !== 'cockpit'} key={id} type="button" onClick={() => onTabChange(id)}
          aria-pressed={activeTab === id} className="panel-switch disabled:opacity-40">
          <Icon size={15} aria-hidden />{title}
        </button>
      ))}
    </nav>
  );
}
