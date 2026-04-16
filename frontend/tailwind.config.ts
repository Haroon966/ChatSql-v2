import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-syne)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "ui-monospace", "monospace"],
        display: ["var(--font-syne)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      keyframes: {
        chatsqlFadeUp: {
          from: { opacity: "0", transform: "translateY(20px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        chatsqlHexPulse: {
          "0%, 100%": {
            boxShadow:
              "0 0 40px rgba(240, 78, 35, 0.25), 0 0 80px rgba(240, 78, 35, 0.1)",
          },
          "50%": {
            boxShadow:
              "0 0 60px rgba(240, 78, 35, 0.5), 0 0 120px rgba(240, 78, 35, 0.2)",
          },
        },
        chatsqlDotBounce: {
          "0%, 60%, 100%": { transform: "translateY(0)", opacity: "0.4" },
          "30%": { transform: "translateY(-5px)", opacity: "1" },
        },
        chatsqlBlink: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.3" },
        },
      },
      animation: {
        "chatsql-fade-up": "chatsqlFadeUp 0.5s ease both",
        "chatsql-hex": "chatsqlHexPulse 3s ease-in-out infinite",
        "chatsql-dot": "chatsqlDotBounce 1s ease-in-out infinite",
        "chatsql-blink": "chatsqlBlink 2.5s ease-in-out infinite",
      },
      colors: {
        brand: {
          50: "var(--brand-50)",
          100: "var(--brand-100)",
          500: "var(--brand-500)",
          600: "var(--brand-600)",
          700: "var(--brand-700)",
        },
        surface: {
          0: "var(--surface-0)",
          1: "var(--surface-1)",
          2: "var(--surface-2)",
          3: "var(--surface-3)",
        },
        text: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        border: "var(--border)",
        "border-strong": "var(--border-strong)",
        success: "var(--success)",
        warning: "var(--warning)",
        error: "var(--error)",
        info: "var(--info)",
        muted: "var(--text-muted)",
      },
    },
  },
  plugins: [],
} satisfies Config;
