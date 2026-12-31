import type { CSSProperties } from 'react';
import type { Stage } from './game/types';

export type SceneTheme = Stage | 'draft' | 'title';

const THEME_IMAGES: Record<SceneTheme, string> = {
  title: 'title-bg.jpg',
  highschool: 'chapter-highschool.jpg',
  amateur: 'chapter-highschool.jpg',
  draft: 'chapter-draft.jpg',
  pro: 'chapter-pro-stadium.jpg',
  over: 'chapter-hall-of-fame.jpg',
};

/** Reuses the title hero or chapter art as a full-screen scene backdrop. */
export function sceneBackgroundStyle(theme: SceneTheme = 'title'): CSSProperties {
  const fileName = THEME_IMAGES[theme] || 'title-bg.jpg';
  const topGlow =
    theme === 'over'
      ? 'radial-gradient(900px 460px at 50% 0%, rgba(251, 191, 36, 0.16), transparent 65%)'
      : theme === 'pro'
        ? 'radial-gradient(960px 500px at 50% 0%, rgba(16, 185, 129, 0.14), transparent 65%)'
        : 'radial-gradient(900px 460px at 50% 0%, rgba(251, 191, 36, 0.12), transparent 65%)';
  return {
    backgroundImage: [
      topGlow,
      'linear-gradient(180deg, rgba(6, 12, 24, 0.56) 0%, rgba(6, 12, 24, 0.78) 46%, rgba(5, 10, 20, 0.96) 100%)',
      `url(${import.meta.env.BASE_URL}${fileName})`,
    ].join(', '),
    backgroundSize: 'cover',
    backgroundPosition: 'center top',
    backgroundAttachment: 'fixed',
  };
}
