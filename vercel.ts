// The standard template does not require a Vercel scheduler.
export const config = process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1"
  ? { crons: [{ path: "/api/cron/outpost", schedule: "*/30 * * * *" }] }
  : {};
