import { expect, it } from "vitest";
import { GET } from "./route";

it("returns a static 404 for the retired worker URL", () => {
  expect(GET().status).toBe(404);
});
