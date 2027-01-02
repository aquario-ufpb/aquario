import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "happy-dom",
    setupFiles: ["./vitest.setup.ts"],
    globals: true,
    // PostgreSQL suites share a disposable schema; SIGAA tests truncate its fixtures.
    fileParallelism: !process.env.PLANNER_TEST_DATABASE_URL && !process.env.SIGAA_TEST_DATABASE_URL,
    include: ["src/**/*.integration.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
  resolve: {
    alias: {
      "@/content": resolve(__dirname, "./content"),
      "@": resolve(__dirname, "./src"),
    },
  },
});
