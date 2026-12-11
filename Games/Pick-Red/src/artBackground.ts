import type { CSSProperties } from 'react';

/** Keep the table texture behind the title without repeating cover lettering. */
export function titleBackgroundStyle(): CSSProperties {
  return {
    backgroundImage: [
      'radial-gradient(ellipse 75% 520px at 50% 10%, rgba(6, 64, 44, 0.55), rgba(4, 19, 15, 0.96))',
      `url(${import.meta.env.BASE_URL}felt.jpg)`,
    ].join(', '),
  };
}

/** Table felt with a readable overlay. */
export function feltBackgroundStyle(): CSSProperties {
  return {
    backgroundColor: '#061811',
    backgroundImage: [
      'linear-gradient(rgba(6, 24, 17, 0.72), rgba(6, 24, 17, 0.55))',
      `url(${import.meta.env.BASE_URL}felt.jpg)`,
    ].join(', '),
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}
