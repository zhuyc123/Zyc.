/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: "#07111f",
        panel: "#0d1929",
        cobalt: "#2867e8",
        cyan: "#33c5d7",
        coral: "#f07867",
        silver: "#b9c5d6",
      },
      boxShadow: {
        panel: "0 18px 60px rgba(0, 0, 0, 0.22)",
      },
    },
  },
  plugins: [],
};
