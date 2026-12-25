import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: "#FAF8F3",
        ivory: "#FFFDF9",
        charcoal: "#292735",
        slateMuted: "#777481",
        lavender: "#E9E1F8",
        butter: "#F7E9B5",
        peach: "#F4D9CD",
        mint: "#D9EDE2",
        powder: "#DCE8F5",
        accentPurple: "#8875B9",
        accentCoral: "#D98F7C",
        accentGreen: "#6C9B83",
      },
      fontFamily: {
        editorial: ["var(--font-outfit)", "system-ui", "sans-serif"],
        playful: ["var(--font-fredoka)", "var(--font-outfit)", "system-ui", "sans-serif"],
        sans: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      borderRadius: {
        card: "16px",
        control: "12px",
        subtle: "10px",
      },
      boxShadow: {
        editorial: "0 1px 2px rgba(41, 39, 53, 0.04), 0 8px 24px -12px rgba(41, 39, 53, 0.08)",
        soft: "0 2px 10px -4px rgba(41, 39, 53, 0.07)",
      },
    },
  },
  plugins: [],
};

export default config;
