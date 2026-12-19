import { defineConfig } from "vitest/config";

export default defineConfig({ test: { setupFiles: ["../../packages/_shared/test/locale-zh.ts"] } });
