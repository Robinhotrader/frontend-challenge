import { access, mkdir, readFile, writeFile } from "node:fs/promises"
import { spawn, spawnSync } from "node:child_process"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const projectRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)))
const config = JSON.parse(await readFile(path.join(projectRoot, "lighthouse-audit.config.json"), "utf8"))
const profileFilter = process.argv.find((argument) => argument.startsWith("--profile="))?.split("=")[1]
const profiles = profileFilter ? config.profiles.filter((profile) => profile === profileFilter) : config.profiles
if (!profiles.length) throw new Error(`Perfil Lighthouse desconhecido: ${profileFilter}`)

const reportDirectory = path.join(projectRoot, config.reportDirectory)
await mkdir(reportDirectory, { recursive: true })
const chromeCandidates = [
  process.env.CHROME_PATH,
  process.env.ProgramFiles && path.join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe"),
  process.env["ProgramFiles(x86)"] && path.join(process.env["ProgramFiles(x86)"], "Google/Chrome/Application/chrome.exe"),
].filter(Boolean)
let chromePath
for (const candidate of chromeCandidates) {
  try {
    await access(candidate)
    chromePath = candidate
    break
  } catch { /* continue through standard installation locations */ }
}

const preview = spawn(process.execPath, [path.join(projectRoot, "node_modules/vite/bin/vite.js"), "preview", "--host", "127.0.0.1", "--port", String(config.previewPort), "--strictPort"], {
  cwd: projectRoot,
  stdio: "ignore",
})
const previewUrl = new URL(config.baseUrl)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitForPreview() {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (preview.exitCode !== null) throw new Error(`Vite Preview encerrou com código ${preview.exitCode}.`)
    try {
      const response = await fetch(config.baseUrl)
      if (response.ok) return
    } catch { /* preview is still starting */ }
    await wait(500)
  }
  throw new Error(`Vite Preview não respondeu em ${config.baseUrl}.`)
}

function runLighthouse(url, outputPrefix, profile) {
  const npmCli = process.env.npm_execpath
  const command = npmCli ? process.execPath : process.platform === "win32" ? "npx.cmd" : "npx"
  const args = [
    ...(npmCli ? [npmCli, "exec", "--yes", "--package", `lighthouse@${config.version}`, "--", "lighthouse"] : ["--yes", `lighthouse@${config.version}`]), url,
    "--output=html", "--output=json", `--output-path=${outputPrefix}`,
    `--only-categories=${config.categories.join(",")}`,
    "--chrome-flags=--headless=new", "--quiet", "--locale=pt-BR",
  ]
  if (profile === "desktop") args.push("--preset=desktop")
  if (chromePath) args.push(`--chrome-path=${chromePath}`)
  return spawnSync(command, args, { cwd: projectRoot, encoding: "utf8", shell: !npmCli && process.platform === "win32" })
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right)
  return sorted[Math.floor(sorted.length / 2)] ?? null
}

let chromeVersion = "resolved by Lighthouse/Puppeteer"
if (chromePath) {
  const versionResult = spawnSync(chromePath, ["--version"], { encoding: "utf8", windowsHide: true })
  if (versionResult.status === 0) chromeVersion = versionResult.stdout.trim()
}

const result = {
  configuration: config,
  environment: {
    date: new Date().toISOString(),
    operatingSystem: `${os.type()} ${os.release()} (${os.arch()})`,
    node: process.version,
    lighthouse: `${config.version} requested by config`,
    chromePath: chromePath ?? "resolved by Lighthouse/Puppeteer",
    chrome: chromeVersion,
    build: "npm run build; npm run preview; MSW enabled by default",
    baseUrl: config.baseUrl,
  },
  runs: [],
  medians: {},
  thresholdResults: {},
}

try {
  await waitForPreview()
  let failed
  for (const route of config.routes) {
    for (const profile of profiles) {
      const key = `${route.name}-${profile}`
      result.medians[key] = { categories: {}, metrics: {} }
      const scores = []
      const metricValues = Object.fromEntries(config.metrics.map((metric) => [metric, []]))
      for (let run = 1; run <= config.runsPerPageAndProfile; run += 1) {
        const url = new URL(route.path, previewUrl).toString()
        const prefix = path.join(reportDirectory, `${route.name}-${profile}-${run}`)
        const processResult = runLighthouse(url, prefix, profile)
        if (processResult.error || processResult.status !== 0) {
          const output = processResult.stderr || processResult.stdout || processResult.error?.message || ""
          failed = output.includes("ERR_SSL_CIPHER_OPERATION_FAILED")
            ? "O npm não conseguiu baixar Lighthouse: ERR_SSL_CIPHER_OPERATION_FAILED (falha TLS do ambiente)."
            : `Lighthouse saiu com código ${processResult.status ?? "indisponível"}; confira a saída do comando para detalhes.`
          result.runs.push({ route: route.name, profile, run, url, status: "failed", error: failed })
          break
        }
        const jsonPath = `${prefix}.report.json`
        let report
        try {
          report = JSON.parse(await readFile(jsonPath, "utf8"))
        } catch (error) {
          failed = `Não foi possível ler ${jsonPath}: ${error.message}`
          result.runs.push({ route: route.name, profile, run, url, status: "failed", error: failed })
          break
        }
        result.environment.lighthouse = report.lighthouseVersion
        result.environment.browserUserAgent = report.userAgent
        const categories = Object.fromEntries(Object.entries(report.categories ?? {}).map(([name, category]) => [name, Math.round(category.score * 100)]))
        const metrics = Object.fromEntries(config.metrics.map((metric) => {
          const value = report.audits?.[metric]?.numericValue ?? null
          if (value !== null) metricValues[metric].push(value)
          return [metric, { value, display: report.audits?.[metric]?.displayValue ?? null }]
        }))
        scores.push(categories)
        result.runs.push({ route: route.name, profile, run, url, status: "passed", categories, metrics, html: `${route.name}-${profile}-${run}.report.html`, json: `${route.name}-${profile}-${run}.report.json` })
      }
      if (failed) break
      for (const category of config.categories) {
        result.medians[key].categories[category] = median(scores.map((score) => score[category]).filter(Number.isFinite))
      }
      for (const metric of config.metrics) result.medians[key].metrics[metric] = median(metricValues[metric])
      result.thresholdResults[key] = Object.fromEntries(config.categories.map((category) => [category, {
        target: config.targets[category],
        median: result.medians[key].categories[category],
        passed: result.medians[key].categories[category] !== null && result.medians[key].categories[category] >= config.targets[category],
      }]))
    }
    if (failed) break
  }
  result.complete = !failed && result.runs.length === config.routes.length * profiles.length * config.runsPerPageAndProfile
  if (failed) result.error = failed
  await writeFile(path.join(reportDirectory, "summary.json"), `${JSON.stringify(result, null, 2)}\n`)
  if (failed) {
    console.error("Auditoria interrompida; detalhes foram salvos em reports/lighthouse/summary.json")
    console.error(failed)
    process.exitCode = 1
  } else {
    console.log(`Auditoria concluída: ${result.runs.length} medições. Resumo: reports/lighthouse/summary.json`)
  }
} finally {
  preview.kill()
}
