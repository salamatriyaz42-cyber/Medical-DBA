import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172b28",
        muted: "#6d7f7b",
        canvas: "#f5f8f6",
        brand: "#16866f",
        "brand-dark": "#106854",
        line: "#e5ece8"
      },
      boxShadow: {
        card: "0 8px 26px rgba(19, 53, 44, 0.045)"
      }
    }
  },
  plugins: []
};

export default config;
