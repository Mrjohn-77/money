// Text sizes are one step larger than Tailwind's defaults so the app is easy to read on a phone
module.exports = {
  theme: {
    extend: {
      fontFamily: { sans: ['Prompt', 'sans-serif'] },
      fontSize: { xs: ['13px', '18px'], sm: ['15px', '22px'] }
    }
  }
};
