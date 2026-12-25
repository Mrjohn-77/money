// Text sizes are one step larger than Tailwind's defaults so the app is easy to read on a phone
module.exports = {
  theme: {
    extend: {
      // The original green, as a pastel: 100-300 for surfaces and buttons, 600+ for text
      colors: {
        emerald: {
          50: '#f0faf5', 100: '#dcf4e9', 200: '#bfe9d7', 300: '#93dabd', 400: '#5cc29b',
          500: '#2f9e78', 600: '#12795a', 700: '#0d674b', 800: '#0b563f', 900: '#0a4a36'
        }
      },
      fontFamily: { sans: ['Prompt', 'sans-serif'] },
      fontSize: { xs: ['13px', '18px'], sm: ['15px', '22px'] }
    }
  }
};
