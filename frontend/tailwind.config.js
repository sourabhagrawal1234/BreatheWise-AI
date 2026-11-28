/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          900: '#0A2820',
          800: '#123C32',
          700: '#1E5245',
        },
        forest: {
          950: '#04261E',
          900: '#064E3B',
          800: '#0B5D4D',
          700: '#0E7460',
          50: '#ECFDF5',
        },
        teal: {
          50: '#F0FDFA',
          100: '#CCFBF1',
          500: '#14B8A6',
          600: '#0D9488',
          700: '#0F766E',
        },
        aqi: {
          good: '#10B981',
          satisfactory: '#84CC16',
          moderate: '#EAB308',
          poor: '#F97316',
          veryPoor: '#EF4444',
          severe: '#7F1D1D',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
