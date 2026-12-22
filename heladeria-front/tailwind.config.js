const daisyuiThemes = require('daisyui/src/theming/themes');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [
     require('daisyui'),
  ],
  daisyui: {
    themes: [
      {
        light: {
          ...daisyuiThemes.light,
          primary: '#2563eb',
          'primary-content': '#ffffff',
          secondary: '#1d4ed8',
          'secondary-content': '#ffffff',
          accent: '#3b82f6',
          'accent-content': '#ffffff'
        }
      },
      {
        dark: {
          ...daisyuiThemes.dark,
          primary: '#60a5fa',
          'primary-content': '#0b1220',
          secondary: '#93c5fd',
          'secondary-content': '#0b1220',
          accent: '#3b82f6',
          'accent-content': '#ffffff',
          'base-100': '#111827',
          'base-200': '#0b1220',
          'base-300': '#243041',
          'base-content': '#e5e7eb'
        }
      },
      "cupcake",
      "bumblebee",
      "synthwave",
      "retro",
      "valentine",
      "halloween"
    ],
  },
}
