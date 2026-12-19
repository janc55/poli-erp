import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FFF6F5',
          100: '#FDE8E6',
          200: '#F9C9C5',
          300: '#F29C96',
          400: '#E85D57',
          500: '#EE312E',
          600: '#C82022',
          700: '#A31B1D',
          800: '#911A1C',
          900: '#6E1416',
        },
        ink: {
          50: '#F7F7F8',
          100: '#EDEDEF',
          200: '#D9DADD',
          300: '#B9BABE',
          400: '#8A8B8F',
          500: '#58595B',
          600: '#3F4043',
          700: '#2F3033',
          800: '#232427',
          900: '#17181A',
        },
        cream: '#FBF8F5',
      },
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 18px 45px -24px rgba(47, 48, 51, 0.28)',
        card: '0 12px 34px -22px rgba(145, 26, 28, 0.35)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      animation: {
        'fade-up': 'fadeUp 0.7s cubic-bezier(0.22, 1, 0.36, 1) both',
        'soft-pulse': 'softPulse 5s ease-in-out infinite',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(18px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        softPulse: {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.55' },
          '50%': { transform: 'scale(1.06)', opacity: '0.8' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
