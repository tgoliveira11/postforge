function hosted() {
  return process.env.POSTFORGE_SHOWCASE_DEPLOYMENT === "1" &&
    process.env.POSTFORGE_THEME?.trim() === "showcase";
}

export function idlePilot() {
  return hosted() && process.env.POSTFORGE_SHOWCASE_IDLE === "1";
}

export function measureSql() {
  return hosted() && process.env.POSTFORGE_SHOWCASE_SQL_METRICS === "1";
}
