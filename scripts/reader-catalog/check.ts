import assert from "node:assert/strict";
import { closeDb, db } from "../../src/db/get-db";
import { lookupPublished } from "../../src/modules/public/reader-contract";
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
  const slug = data!.cards[0].post.slug;
  assert.equal((await lookupPublished(slug)).state, "hit");
  await Promise.all(["edit A", "edit B"].map(title => catalogTransaction(async tx => {
    await tx.update(posts).set({ title }).where(eq(posts.id, id));
  })));
  const [live] = await db.select({ title: posts.title }).from(posts).where(eq(posts.id, id));
  const edited = await lookupPublished(slug);
  assert.equal(edited.state, "hit");
  assert.equal(edited.card.post.title, live.title);
  await catalogTransaction(async tx => {
    await tx.update(posts).set({status:"draft"}).where(eq(posts.id,id));
  });
  assert.equal((await readCatalog())?.cards.some(card => card.post.id === id), false);
  assert.equal((await lookupPublished(slug)).state, "absent");
  await catalogTransaction(tx => tx.update(posts).set({ status: "published" }).where(eq(posts.id, id)));
  assert.equal((await lookupPublished(slug)).state, "hit");
  await catalogTransaction(tx => tx.delete(posts).where(eq(posts.id, id)));
  assert.equal((await lookupPublished(slug)).state, "absent");
  await assert.rejects(catalogTransaction(async () => { throw Error("rollback"); }), /rollback/);
  assert.equal((await readCatalog())?.cards.length, data!.cards.length - 1);
}
check().finally(closeDb);
