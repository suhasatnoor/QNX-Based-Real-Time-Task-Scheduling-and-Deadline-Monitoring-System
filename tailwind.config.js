/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        scada: {
          bg: '#070b12',
          surface: '#0d1420',
          panel: '#111a29',
          elevated: '#172336',
          border: '#1f2d42',
          borderStrong: '#2c405e',
          cyan: '#22d3ee',
          blue: '#3b82f6',
          healthy: '#10b981',
          warning: '#f59e0b',
          critical: '#ef4444',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
