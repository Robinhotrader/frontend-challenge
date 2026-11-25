import path from "node:path"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const browserPath = path.resolve(fileURLToPath(new URL("../.playwright-browsers", import.meta.url)))
const command = process.platform === "win32" ? "npx.cmd" : "npx"
const result = spawnSync(command, ["playwright", "install", "chromium"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browserPath },
})

process.exit(result.status ?? 1)
