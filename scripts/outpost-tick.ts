import { closeDb } from "@/db/get-db";
import { readEmailProvider } from "@/lib/env";
import { getOutpost } from "@/lib/email/outpost";
import { loadEnvFiles } from "@/lib/load-env";

async function main() {
  loadEnvFiles();
  if (readEmailProvider()?.toLowerCase() !== "outpost") {
    throw new Error("Set EMAIL_PROVIDER=outpost to run the Outpost worker");
  }

  const outpost = getOutpost();
  const delivered = await outpost.send_worker.tick();
  const retained = await outpost.retention_worker.tick();
  console.log({ claimed: delivered.claimed, purged: retained.operationalProcessed });
}

main()
  .catch(() => {
    console.error("Outpost worker failed. Check its database and email configuration.");
    process.exitCode = 1;
  })
  .finally(closeDb);
