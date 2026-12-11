/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Kanit', 'sans-serif'],
      },
      colors: {
        tcsRed: '#D91F26',
        tcsRedDark: '#B3151B',
        tcsRedSoft: '#FEF2F2',
        tcsInk: '#111827',
        tcsMuted: '#6B7280',
        tcsBorder: '#E5E7EB',
        tcsBg: '#F8F9FA',
      },
      borderRadius: {
        card: '24px',
        hero: '36px',
      },
    },
  },
  plugins: [],
};
