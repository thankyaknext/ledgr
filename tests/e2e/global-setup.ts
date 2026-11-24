import { execSync } from "node:child_process";

/** Reset demo data so every run starts from the same state. Set E2E_SKIP_SEED=1 to skip. */
export default function globalSetup() {
  if (process.env.E2E_SKIP_SEED === "1") return;
  execSync("npm run db:seed", { stdio: "inherit" });
}
