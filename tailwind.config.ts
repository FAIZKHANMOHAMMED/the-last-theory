import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: "#07080c",
          900: "#0b0d14",
          850: "#10131d",
          800: "#151926",
          700: "#1e2436",
          600: "#2a3249",
        },
        accent: {
          amber: "#f59e0b",
          crimson: "#e11d48",
          cyan: "#06b6d4",
          emerald: "#10b981",
          violet: "#8b5cf6",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-space-grotesk)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
      boxShadow: {
        glow: "0 0 24px -4px rgba(245, 158, 11, 0.25)",
        cyanGlow: "0 0 24px -4px rgba(6, 182, 212, 0.3)",
        crimsonGlow: "0 0 24px -4px rgba(225, 29, 72, 0.3)",
      },
    },
  },
  plugins: [],
};

export default config;
