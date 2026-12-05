/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        cherry: {
          DEFAULT: 'var(--primary)',
          from: 'var(--primary-from)',
          to: 'var(--primary-to)',
          hover: 'var(--primary-hover)',
          soft: 'var(--primary-soft)',
        },
        mint: {
          DEFAULT: 'var(--success)',
        },
        golden: {
          DEFAULT: 'var(--warning)',
        },
        coral: {
          DEFAULT: 'var(--danger)',
        },
      },
    },
  },
  plugins: [],
};
