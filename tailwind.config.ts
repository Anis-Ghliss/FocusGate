import type { Config } from 'tailwindcss'

export default {
  darkMode: 'class',
  content: ['./popup.html', './challenge.html', './options.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: '#09090b',
          raised: '#111113',
          overlay: '#18181b',
        },
        line: '#27272a',
        accent: {
          DEFAULT: '#34d399',
          dim: '#065f46',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        mono: ['SF Mono', 'JetBrains Mono', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config
