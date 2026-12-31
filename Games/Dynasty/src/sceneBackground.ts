import type { CSSProperties } from 'react';
import { publicAsset } from './utils/assetUrl';

/** Full-screen executive war-room hero backdrop (Title & Summary screens). */
export function sceneBackgroundStyle(): CSSProperties {
  return {
    backgroundImage: [
      'radial-gradient(1200px 680px at 50% -8%, rgba(16, 185, 129, 0.16), transparent 62%)',
      'linear-gradient(180deg, rgba(4, 12, 18, 0.56) 0%, rgba(5, 14, 21, 0.86) 52%, rgba(4, 10, 16, 0.96) 100%)',
      `url("${publicAsset('title-bg.jpg')}")`,
    ].join(', '),
    backgroundPosition: 'center top',
    backgroundSize: 'cover',
    backgroundAttachment: 'fixed',
  };
}

/** Atmospheric night-stadium backdrop for the active Front-Office War Room. */
export function stadiumBackdropStyle(): CSSProperties {
  return {
    backgroundImage: [
      'radial-gradient(1100px 560px at 50% -10%, rgba(16, 185, 129, 0.15), transparent 62%)',
      'linear-gradient(180deg, rgba(5, 13, 20, 0.80) 0%, rgba(5, 13, 20, 0.92) 48%, rgba(4, 10, 16, 0.98) 100%)',
      `url("${publicAsset('stadium-night.jpg')}")`,
    ].join(', '),
    backgroundPosition: 'center top',
    backgroundSize: 'cover',
    backgroundAttachment: 'fixed',
  };
}

/** Banner backdrop for the Winter Meetings VIP pass card. */
export function winterTicketStyle(): CSSProperties {
  return {
    backgroundImage: [
      'linear-gradient(102deg, rgba(6, 78, 70, 0.90) 8%, rgba(8, 22, 38, 0.72) 60%, rgba(15, 23, 42, 0.88) 100%)',
      `url("${publicAsset('stadium-night.jpg')}")`,
    ].join(', '),
    backgroundPosition: 'center 52%',
    backgroundSize: 'cover',
  };
}
