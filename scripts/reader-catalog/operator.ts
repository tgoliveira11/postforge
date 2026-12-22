import { closeDb } from "../../src/db/get-db";
import { catalogBinding, initializeObject, readObject, replaceObject } from "../../src/modules/public/catalog-store";
import { catalogTransaction } from "../../src/modules/public/catalog-writer";
import { parseCatalog, settingKeys } from "../../src/modules/public/catalog";
import { blogSettings } from "../../src/modules/settings/blog-settings.schema";
import { z } from "zod";

async function run() {
  const target = catalogBinding();
  if (!target) throw Error("Catalog disabled");
  const action = process.argv[2];
  if (action === "init") {
    await initializeObject(target);
    console.log(target.url || target.file);
    return;
  }
  if (action === "fence") {
    await replaceObject(target, JSON.stringify({ state: "pending" }));
    return;
  }
  if (action === "refresh") await catalogTransaction(async () => {});
  else if (action === "settings") {
    const key = z.enum(settingKeys).parse(process.argv[3]);
    const value = z.string().parse(process.argv[4]);
    await catalogTransaction(async tx => {
      await tx.insert(blogSettings).values({key,value})
        .onConflictDoUpdate({target:blogSettings.key,set:{value,updatedAt:new Date()}});
    });
  } else if (action !== "status") throw Error("Unknown action");
  const { body } = await readObject(target);
  const data = parseCatalog(body, target.namespace);
  if (!data) throw Error("Invalid projection");
  console.log(JSON.stringify({state:"ready",bytes:Buffer.byteLength(body),cards:data.cards.length,media:data.media.length}));
}

run().catch(() => {
  console.error("Catalog operation failed or catalog not ready. Check configuration and committed state before retrying.");
  process.exitCode = 1;
}).finally(closeDb);
