// Text sizes are one step larger than Tailwind's defaults so the app is easy to read on a phone
module.exports = {
  theme: {
    extend: {
      // The original green, one step deeper so white text on it is easy to read
      colors: {
        emerald: {
          50: '#eaf7f1', 100: '#cfeee0', 200: '#a5dcc5', 300: '#6fc7a5', 400: '#2fa67c',
          500: '#07875f', 600: '#066f4f', 700: '#075a42', 800: '#084a37', 900: '#083d2e'
        }
      },
      fontFamily: { sans: ['Prompt', 'sans-serif'] },
      fontSize: { xs: ['13px', '18px'], sm: ['15px', '22px'] }
    }
  }
};
