import { defineConfig } from "vitest/config";

export default defineConfig({ test: { setupFiles: ["../_shared/test/locale-zh.ts"] } });
