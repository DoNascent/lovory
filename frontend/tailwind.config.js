/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'system-ui',
          'sans-serif',
        ],
        serif: ['"Noto Serif SC"', '"Songti SC"', 'Georgia', 'serif'],
      },
      colors: {
        cream: {
          50: '#FDFBF7',
          100: '#F8F2E8',
          200: '#EFE3D1',
          300: '#E2CEB3',
        },
        warm: {
          ink: '#3A2E28',
          muted: '#7E6C60',
          accent: '#D97B66',
          rose: '#E89B93',
          gold: '#D9A760',
        },
      },
      boxShadow: {
        soft: '0 10px 30px -10px rgba(74, 52, 38, 0.14)',
        paper: '0 20px 50px -15px rgba(58, 46, 40, 0.22)',
      },
    },
  },
  plugins: [],
};
