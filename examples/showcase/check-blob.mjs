import { put, get, del } from "@vercel/blob";
import { randomUUID } from "node:crypto";

// This diagnostic is never called during build, restore or seed.
if (process.env.CHECK_PRIVATE_MEDIA !== "1")
  throw Error("Set CHECK_PRIVATE_MEDIA=1 to run the private Blob diagnostic");
const token =
  process.env.BLOB_PRIVATE_READ_WRITE_TOKEN ??
  process.env.BLOB_READ_WRITE_TOKEN;
if (
  !token ||
  !process.env.POSTFORGE_PRIVATE_STORE_ID ||
  "store_" + token.split("_")[3] !== process.env.POSTFORGE_PRIVATE_STORE_ID
) {
  throw Error("Unexpected private media store");
}
const marker = randomUUID();
const path = "checks/" + marker + ".txt";
const blob = await put(path, marker, {
  access: "private",
  token,
  addRandomSuffix: false,
});
try {
  const result = await get(blob.pathname, {
    access: "private",
    useCache: false,
    token,
  });
  if (
    !result?.stream ||
    (await new Response(result.stream).text()) !== marker
  ) {
    throw Error("Private media check failed");
  }
} finally {
  await del(blob.url, { token });
}
console.log("Private media round-trip succeeded");
