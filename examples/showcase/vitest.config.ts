import { defineConfig } from "vitest/config";
import base from "../../vitest.config";
import { demoUrl } from "./database";

// Check before Vitest reads any project .env files.
demoUrl(process.env);
export default defineConfig({
  ...base,
  test: { ...base.test, include: ["examples/showcase/seed.ts"] },
});
