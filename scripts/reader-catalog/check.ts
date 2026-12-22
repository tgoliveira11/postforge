import assert from "node:assert/strict";
import { closeDb } from "../../src/db/get-db";
import { readCatalog } from "../../src/modules/public/catalog";
import { catalogTransaction } from "../../src/modules/public/catalog-writer";
import { posts } from "../../src/modules/posts/posts.schema";
import { eq } from "drizzle-orm";

async function check() {
  assert.equal(process.env.READER_CATALOG_STORE, "fixture");
  const data = await readCatalog();
  assert.equal(data?.settings.find(row => row.key === "blogTitle")?.value, "Reader fixture");
  const id = data?.cards[0]?.post.id;
  assert.ok(id);
  await catalogTransaction(async tx => {
    await tx.update(posts).set({status:"draft"}).where(eq(posts.id,id));
  });
  assert.equal((await readCatalog())?.cards.some(card => card.post.id === id), false);
  await assert.rejects(catalogTransaction(async () => { throw Error("rollback"); }), /rollback/);
  assert.equal((await readCatalog())?.cards.length, data!.cards.length - 1);
}
check().finally(closeDb);
