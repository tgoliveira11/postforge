import edition from "./edition.json";
import { withEmptyDemo } from "./database";

withEmptyDemo(async (sql) => {
  await sql.begin(async (tx) => {
    await tx`insert into users(id,email,auth_provider)
      values(${edition.posts[0].created_by},'edition@example.invalid','credentials')`;
    for (const table of [
      "categories",
      "tags",
      "posts",
      "assets",
      "post_tags",
    ] as const) {
      for (const row of edition[table])
        await tx`insert into ${tx(table)} ${tx(row)}`;
    }
  });
  console.log("Restored four articles. Use UPLOAD_LOCAL_DIR=./showcase/media");
}).catch(() => {
  console.error(
    "Restore failed. Check DEMO_DATABASE_URL and use an empty migrated local demo database.",
  );
  process.exitCode = 1;
});
