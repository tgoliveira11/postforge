import postgres from "postgres";

export function demoUrl(env: Record<string, string | undefined>) {
  const url = env.DEMO_DATABASE_URL ?? "";
  if (
    env.NODE_ENV === "production" ||
    env.VERCEL ||
    env.VERCEL_ENV ||
    env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1" ||
    !/^postgres(?:ql)?:\/\/postforge_demo:[a-zA-Z0-9_-]+@127\.0\.0\.1:55439\/postforge_demo_test$/.test(
      url,
    )
  ) {
    throw new Error(
      "Use the disposable local DEMO_DATABASE_URL in examples/showcase/README.md",
    );
  }
  return url;
}

export async function withEmptyDemo(
  run: (sql: postgres.Sql, url: string) => Promise<void>,
) {
  const url = demoUrl(process.env);
  const sql = postgres(url, { max: 1, connect_timeout: 5 });
  try {
    // Session lock serializes seed and restore, including across MCP connections.
    await sql`select pg_advisory_lock(55439)`;
    const [state] = await sql`
      select current_database() as db, current_user as actor,
        exists(select 1 from users) or exists(select 1 from posts)
        or exists(select 1 from tags) or exists(select 1 from categories)
        or exists(select 1 from assets) as populated`;
    if (
      state.db !== "postforge_demo_test" ||
      state.actor !== "postforge_demo" ||
      state.populated
    ) {
      throw new Error("Expected an empty, migrated PostForge demo database");
    }
    await run(sql, url);
  } finally {
    await sql.end();
  }
}
