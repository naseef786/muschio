/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        ivory: "rgb(var(--bg-canvas-rgb, 255 255 255) / <alpha-value>)",
        nearBlack: "rgb(var(--text-primary-rgb, 10 10 10) / <alpha-value>)",
        mutedStone: "rgb(var(--text-muted-rgb, 115 115 115) / <alpha-value>)",
        fineBorder: "rgb(var(--border-subtle-rgb, 240 240 240) / <alpha-value>)",
        gold: {
          DEFAULT: "#C5A880",
          dark: "#9A7B4F",
          light: "#E5D3B8",
        },
        accent: {
          DEFAULT: "rgb(var(--accent-olive-rgb, 70 81 59) / <alpha-value>)",
          hover: "rgb(var(--accent-olive-hover-rgb, 53 62 45) / <alpha-value>)",
          subtle: "rgba(70, 81, 59, 0.08)",
        },
        olive: {
          DEFAULT: "rgb(var(--accent-olive-rgb, 70 81 59) / <alpha-value>)",
          hover: "rgb(var(--accent-olive-hover-rgb, 53 62 45) / <alpha-value>)",
          subtle: "rgba(70, 81, 59, 0.08)",
        },
        luxury: {
          canvas: "rgb(var(--bg-canvas-rgb, 255 255 255) / <alpha-value>)",
          surface: "rgb(var(--bg-surface-rgb, 255 255 255) / <alpha-value>)",
          surface2: "rgb(var(--bg-surface-2-rgb, 248 248 248) / <alpha-value>)",
          text: "rgb(var(--text-primary-rgb, 10 10 10) / <alpha-value>)",
          muted: "rgb(var(--text-muted-rgb, 115 115 115) / <alpha-value>)",
          border: "rgb(var(--border-subtle-rgb, 240 240 240) / <alpha-value>)",
          borderBold: "rgb(var(--border-bold-rgb, 224 224 224) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["var(--font-figtree)", "Figtree", "Inter", "Plus Jakarta Sans", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        serif: ["var(--font-figtree)", "Figtree", "Cormorant Garamond", "serif"],
        arabic: ["var(--font-arabic)", "Cairo", "Tajawal", "sans-serif"],
      },
      letterSpacing: {
        luxury: "0.2em",
        editorial: "0.1em",
      },
      boxShadow: {
        luxury: "0 10px 30px -10px rgba(0, 0, 0, 0.05)",
        "luxury-dark": "0 10px 30px -10px rgba(0, 0, 0, 0.5)",
        glow: "0 10px 28px -8px rgb(var(--accent-olive-rgb, 70 81 59) / 0.24)",
      },
      animation: {
        "fade-in": "fadeIn 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards",
        "slide-up": "slideUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
