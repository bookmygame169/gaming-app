import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // ps5-helper runs its own tests with node:test (npm test in that folder).
    exclude: ["**/node_modules/**", "ps5-helper/**"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
