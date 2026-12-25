// Text sizes are one step larger than Tailwind's defaults so the app is easy to read on a phone.
// Colours are CSS variables: dark mode swaps their values, so the same classes work in both modes.
const plugin = require('tailwindcss/plugin');
const base = require('tailwindcss/colors');
const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const rgb = hex => hex.replace('#', '').match(/../g).map(h => parseInt(h, 16)).join(' ');
const shades = list => Object.fromEntries(steps.map((s, i) => [s, list[i]]));

const light = {
  slate: base.slate,
  // The original green as a pastel: 100-300 for surfaces and buttons, 600+ for text
  emerald: shades(['#f0faf5', '#dcf4e9', '#bfe9d7', '#93dabd', '#5cc29b', '#2f9e78', '#12795a', '#0d674b', '#0b563f', '#0a4a36'])
};
const dark = {
  slate: shades(['#1c2823', '#24322c', '#33443c', '#475a51', '#7e9188', '#9dafa6', '#b9c7c0', '#d3ddd8', '#e8eeeb', '#f4f7f5']),
  emerald: shades(['#1a3329', '#1d3d30', '#28564a', '#2c7a5f', '#4fb892', '#5cc29b', '#79d3b2', '#8fdcbf', '#a9e6cf', '#e3f8ef'])
};
for (const name of ['orange', 'yellow', 'green', 'teal', 'sky', 'blue', 'indigo', 'violet', 'pink', 'red', 'rose', 'amber', 'stone']) {
  const c = base[name];
  light[name] = c;
  dark[name] = shades([c[950], c[900], c[800], c[500], c[400], c[400], c[400], c[300], c[200], c[100]]);
}
const vars = set => Object.fromEntries(Object.entries(set).flatMap(([n, c]) => steps.map(s => [`--${n}-${s}`, rgb(c[s])])));
const colors = Object.fromEntries(Object.keys(light).map(n => [n, Object.fromEntries(steps.map(s => [s, `rgb(var(--${n}-${s}) / <alpha-value>)`]))]));

module.exports = {
  theme: {
    extend: {
      colors: { ...colors, white: 'rgb(var(--white) / <alpha-value>)' },
      fontFamily: { sans: ['Prompt', 'sans-serif'] },
      fontSize: { xs: ['13px', '18px'], sm: ['15px', '22px'] }
    }
  },
  plugins: [plugin(({ addBase }) => addBase({
    ':root': { ...vars(light), '--white': '255 255 255', '--page': '241 248 245', '--head-1': '#a9e2cb', '--head-2': '#dcf4e9', '--save-off': '#4f7f6d', 'color-scheme': 'light' },
    // Printing always uses the light colours
    '@media screen': {
      '.dark': { ...vars(dark), '--white': '21 30 26', '--page': '14 21 18', '--head-1': '#1d4838', '--head-2': '#1a3329', '--save-off': '#8fb3a4', 'color-scheme': 'dark' }
    }
  }))]
};
