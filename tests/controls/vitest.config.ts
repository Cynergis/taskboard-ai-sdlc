import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["tests/controls/**/*.test.ts"], testTimeout: 30_000 } });
