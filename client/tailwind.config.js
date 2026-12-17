/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.js', './public/index.html'],
  theme: {
    // Replaces Tailwind's default colours, so only this palette can be used.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#ffffff',
      tomato: { DEFAULT: '#f06543', light: '#f5846a', tint: '#fde8e2', deep: '#a3371a' }, // deep: readable as text
      sandy: { DEFAULT: '#f09d51', tint: '#fbe3cb' },
      linen: { DEFAULT: '#e0dfd5', light: '#f1f0ea' },
      platinum: '#e8e9eb',
      gunmetal: { DEFAULT: '#313638', deep: '#1c1f20', soft: '#454b4e', muted: '#555c5f', line: '#7c8386' },
      mist: '#bfc4c6', // secondary text on gunmetal
    },
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      keyframes: {
        fade: { from: { opacity: 0 } },
        rise: { from: { opacity: 0, transform: 'translateY(10px)' } },
        pop: { '0%': { transform: 'scale(0.4)' }, '60%': { transform: 'scale(1.15)' } },
        mark: { from: { transform: 'scaleX(0)' } },
        halo: { '0%': { transform: 'scale(1)', opacity: 0.6 }, '80%, 100%': { transform: 'scale(1.6)', opacity: 0 } },
      },
      animation: {
        fade: 'fade 200ms ease-out',
        rise: 'rise 350ms ease-out backwards',
        pop: 'pop 300ms ease-out',
        mark: 'mark 500ms ease-out backwards',
        halo: 'halo 1.6s ease-out infinite',
      },
    },
  },
  plugins: [],
};
