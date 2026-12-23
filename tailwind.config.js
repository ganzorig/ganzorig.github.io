/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fraunces"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: '#060709',
        bone: '#F2EFE9',
        champagne: '#D8B888',
        aurora: '#123544',
        alabaster: '#F4F3EF',
        charcoal: '#111317',
        brass: '#9E7B47',
      },
    },
  },
  plugins: [],
};
