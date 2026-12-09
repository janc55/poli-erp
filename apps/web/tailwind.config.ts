import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#FDF2F2',
          100: '#FBE3E3',
          200: '#F5C2C3',
          300: '#EE9A9B',
          400: '#E56264',
          500: '#EE312E',
          600: '#C82022',
          700: '#A31B1D',
          800: '#911A1C',
          900: '#6E1416',
        },
        brand: {
          red: '#C82022',
          'red-dark': '#911A1C',
          'red-bright': '#EE312E',
          gray: '#58595B',
          'gray-light': '#8A8B8F',
          surface: '#F5F5F5',
          'surface-dark': '#151518',
          'card-dark': '#1F2023',
        },
      },
    },
  },
  plugins: [],
};

export default config;
