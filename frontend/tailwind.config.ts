import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
          hover: "var(--primary-hover)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
          border: "var(--accent-border)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        brand: {
          50: "#f0f7f7",
          100: "#dceeee",
          200: "#b8dada",
          300: "#8ec1c1",
          400: "#4da0a0",
          500: "#197f7f",
          600: "#0f6666", // Restrained Industrial Teal
          700: "#0d5252",
          800: "#0b4141",
          900: "#083030",
          950: "#051d1d",
        },
        slate: {
          50: "#f5f6f8",
          100: "#eef0f3",
          200: "#dfe3e8",
          300: "#c7cdd6",
          400: "#8e98a8",
          500: "#636e7e",
          600: "#475263",
          700: "#313b4a",
          800: "#1e2736",
          900: "#0f1722",
        },
      },
      fontFamily: {
        sans: ["var(--font-dm-sans)", "DM Sans", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Plus Jakarta Sans", "system-ui", "sans-serif"],
        heading: ["var(--font-display)", "Plus Jakarta Sans", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "IBM Plex Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px 0 rgba(15, 23, 34, 0.04)",
        hover: "0 2px 6px -1px rgba(15, 23, 34, 0.06)",
        modal: "0 16px 32px -8px rgba(15, 23, 34, 0.12), 0 4px 12px -4px rgba(15, 23, 34, 0.06)",
      },
      borderRadius: {
        DEFAULT: "0.375rem",
        md: "0.375rem",
        lg: "0.5rem",
        xl: "0.625rem",
      },
    },
  },
  plugins: [],
};

export default config;
