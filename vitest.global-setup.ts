import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

const TEST_DATABASE_URL = "file:./test.db";

export function setup(): void {
  rmSync("test.db", { force: true });
  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  execSync(`${npxCmd} prisma migrate deploy`, {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
  });
}

