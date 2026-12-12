/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './lab.html', './game.html', './library.html', './about.html', './assets/showcase.js', './assets/menu.js'],
  theme: {
    extend: {
      colors: {
        /* Warm tactile boutique tabletop palette */
        primary: '#1E4D38',
        secondary: '#B68D4C',
        cta: '#B68D4C',
        walnut: '#2C1F17',
        baize: '#1E4D38',
        brass: '#B68D4C',
        parchment: '#F5EFE6',
      },
      fontFamily: {
        serif: ['Playfair Display', 'ui-serif', 'Georgia', 'Noto Serif TC', 'serif'],
        heading: ['Playfair Display', 'ui-serif', 'Georgia', 'Noto Serif TC', 'serif'],
        tc: ['Noto Sans TC', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
