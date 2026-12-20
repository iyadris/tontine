import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: "ut", include: ["test/suite/**/*.ut.test.ts"] } },
      { resolve: { alias }, test: { name: "it", include: ["test/suite/**/*.it.test.ts"] } },
    ],
  },
});
