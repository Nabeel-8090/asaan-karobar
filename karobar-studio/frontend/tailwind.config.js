/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Montserrat', 'Inter', 'Helvetica', 'Arial', 'sans-serif'],
      },
      colors: {
        metaBlue: '#0064E0',
        metaBlueHover: '#0143B5',
        metaBlueLight: '#E8F3FF',
        charcoal: '#1C2B33',
        slateCopy: '#5D6C7B',
        softSurface: '#F1F4F7',
        warmSurface: '#F7F8FA',
        dividerGray: '#DEE3E9',
        storeSuccess: '#007D1E',
        storeError: '#C80A28',
      },
      borderRadius: {
        card: '20px',
      },
    },
  },
  plugins: [],
};
