/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // "Wire" — signal blue, the cool operating accent
        primary: { 50: '#F0FDFA', 100: '#CCFBF1', 200: '#99F6E4', 300: '#5EEAD4', 400: '#2DD4BF', 500: '#14B8A6', 600: '#0D9488', 700: '#0F766E', 800: '#115E59', 900: '#134E4A' },
        // "Ink" — carbon/graphite neutrals, a hair warm, never blue-black
        dark: { 50: '#F5F4F2', 100: '#E7E5E1', 200: '#CFCCC6', 300: '#A6A29A', 400: '#87837B', 500: '#6B675F', 600: '#514E47', 700: '#38352F', 800: '#211F1B', 900: '#151310', 950: '#0C0B09' },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
