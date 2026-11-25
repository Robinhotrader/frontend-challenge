import { expect, test, type Page } from "@playwright/test"

const email = "ana@kurio.test"
const password = "jungle123"

async function startDemo(page: Page) {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Explore o mercado" })).toBeVisible()
  const controls = page.locator(".demo-controls")
  if (!(await controls.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await controls.locator("summary").click()
  }
  const reload = page.waitForNavigation({ waitUntil: "load" })
  await page.getByRole("button", { name: "Restaurar dados de teste" }).click()
  await reload
  await expect(page.locator(".nft-card").first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => {
    window.scrollTo(0, 0)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
}

async function addNft(page: Page) {
  await page.goto("/nft/nft-002")
  await expect(page.getByRole("heading", { name: "Sage Nomad #009" })).toBeVisible()
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click()
  await expect(page.getByRole("status").filter({ hasText: "NFT adicionado ao carrinho." })).toBeVisible()
}

async function signIn(page: Page) {
  await page.goto("/login?redirect=%2Fcheckout")
  await page.getByLabel("E-mail", { exact: true }).fill(email)
  await page.getByLabel("Senha", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await page.waitForURL(/\/checkout/)
}

async function waitForVisualAssets(page: Page, expectedCardImages?: number) {
  if (expectedCardImages !== undefined) {
    await expect(page.locator(".nft-card img")).toHaveCount(expectedCardImages)
  }
  await page.evaluate(async () => {
    await document.fonts.ready
    const images = Array.from(document.images)
    await Promise.all(images.map(async (image) => {
      const loaded = new Promise<void>((resolve, reject) => {
        if (image.complete && image.naturalWidth > 0) {
          resolve()
          return
        }
        image.addEventListener("load", () => resolve(), { once: true })
        image.addEventListener("error", () => reject(new Error(`Falha ao carregar ${image.currentSrc || image.src}`)), { once: true })
      })
      image.loading = "eager"
      image.src = image.currentSrc || image.src
      await loaded
      await image.decode()
    }))
  })
}

test.beforeEach(async ({ page }) => {
  await startDemo(page)
})

test("regressão visual da página inicial no desktop", async ({ page }) => {
  await waitForVisualAssets(page, 9)
  await expect(page).toHaveScreenshot("home-desktop.png", { fullPage: true, animations: "disabled" })
})

test("regressão visual do detalhe no desktop", async ({ page }) => {
  await page.goto("/nft/nft-001")
  await expect(page.getByRole("heading", { name: "Emerald Ape #042" })).toBeVisible()
  await waitForVisualAssets(page)
  await expect(page).toHaveScreenshot("detail-desktop.png", { fullPage: true, animations: "disabled" })
})

test("regressão visual do carrinho no desktop", async ({ page }) => {
  await addNft(page)
  await page.goto("/cart")
  await expect(page.getByRole("heading", { name: "Carrinho", exact: true })).toBeVisible()
  await waitForVisualAssets(page)
  await expect(page).toHaveScreenshot("cart-desktop.png", { fullPage: true, animations: "disabled" })
})

test("regressão visual do pagamento no desktop", async ({ page }) => {
  await addNft(page)
  await signIn(page)
  await expect(page.getByText("Total da compra")).toBeVisible()
  await waitForVisualAssets(page)
  await expect(page).toHaveScreenshot("checkout-desktop.png", { fullPage: true, animations: "disabled" })
})

test("regressão visual da navegação e início no celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(page.getByRole("heading", { name: "Explore o mercado" })).toBeVisible()
  await waitForVisualAssets(page, 9)
  await expect(page).toHaveScreenshot("home-mobile.png", { fullPage: true, animations: "disabled" })
})
