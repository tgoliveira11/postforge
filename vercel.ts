// The standard template does not require a Vercel scheduler.
export const config = process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1" &&
  (process.env.EMAIL_PROVIDER !== "outpost-server")
  ? { crons: [{ path: "/api/cron/outpost", schedule: "*/30 * * * *" }] }
  : {};
