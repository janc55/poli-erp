import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FFF1F0',
          100: '#FFDAD8',
          200: '#FBB8B4',
          300: '#F58D88',
          400: '#F25B56',
          500: '#EE312E',
          600: '#C82022',
          700: '#A51B1D',
          800: '#911A1C',
          900: '#711416',
          950: '#3E0A0B',
        },
        // El gris más oscuro permitido en el sitio público es #58595B.
        // Se usa como texto, acento y superficie secundaria, nunca como campo dominante.
        ink: {
          DEFAULT: '#58595B',
          50: '#F7F7F8',
          100: '#F0F0F2',
          200: '#E3E4E6',
          300: '#CACBCE',
          400: '#747578',
          500: '#646567',
          600: '#58595B',
          700: '#58595B',
          800: '#58595B',
          900: '#58595B',
          950: '#58595B',
        },
        paper: '#FFFFFF',
        mist: '#F5F5F5',
        cloud: '#ECEDEF',
      },
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '4xl': '2rem',
      },
      boxShadow: {
        lift: '0 24px 60px -34px rgba(88, 89, 91, 0.42)',
        float: '0 14px 36px -22px rgba(88, 89, 91, 0.38)',
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translate3d(0, 0, 0)' },
          '100%': { transform: 'translate3d(-50%, 0, 0)' },
        },
        heroLine: {
          '0%': { transform: 'translate3d(0, 108%, 0) rotate(1.5deg)' },
          '100%': { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
        },
        heroPhoto: {
          '0%': { opacity: '0', transform: 'translate3d(28px, 28px, 0) scale(1.04)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0) scale(1)' },
        },
        heroRise: {
          '0%': { opacity: '0', transform: 'translate3d(0, 22px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        pulseDash: {
          '0%': { strokeDashoffset: '120' },
          '100%': { strokeDashoffset: '0' },
        },
        statusBlink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
        stampSettle: {
          '0%': { opacity: '0', transform: 'scale(1.35) rotate(-18deg)' },
          '100%': { opacity: '1', transform: 'scale(1) rotate(0deg)' },
        },
      },
      animation: {
        marquee: 'marquee 34s linear infinite',
        'marquee-slow': 'marquee 52s linear infinite',
        'spin-slow': 'spin 28s linear infinite',
        'spin-slower': 'spin 44s linear infinite reverse',
        'pulse-line': 'pulseDash 2.8s cubic-bezier(0.16, 1, 0.3, 1) infinite',
        'status-blink': 'statusBlink 2.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
