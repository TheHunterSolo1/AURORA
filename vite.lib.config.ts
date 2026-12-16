import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
  const minified = mode === "minified";
  return {
    build: {
      outDir: "dist",
      emptyOutDir: false,
      minify: minified,
      lib: {
        entry: "src/api/index.ts",
        formats: ["es"],
        fileName: () => minified ? "aurora.min.js" : "aurora.js",
      },
    },
  };
});
