import { test, expect, type Page } from '@playwright/test'

async function entrar(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('E-mail cadastrado').fill(email)
  await page.getByRole('button', { name: 'Receber código' }).tap()
  const aviso = page.getByText(/o código é/)
  await expect(aviso).toBeVisible()
  const code = (await aviso.locator('b').innerText()).trim()
  await page.getByLabel('Código de acesso').fill(code)
  await page.getByRole('button', { name: 'Entrar' }).tap()
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
}

test('login por código, demanda aberta pela atleta chega à fila da equipe', async ({ page, browser }, info) => {
  const assunto = `Dúvida sobre anuidade ${info.project.name}`
  await entrar(page, 'anabeatriz.costa@email.com')
  await expect(page.getByText('Ana', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Nova solicitação' }).first().tap()
  await page.getByRole('button', { name: /Dúvida ou orientação/ }).tap()
  await page.locator('#nd-subject').fill(assunto)
  await page.locator('#nd-desc').fill('Como faço para pagar a anuidade pelo app?')
  await page.getByRole('button', { name: 'Enviar solicitação' }).tap()
  await expect(page.getByText(assunto).first()).toBeVisible()

  // Nota interna da equipe nunca chega ao aparelho da atleta
  const st = await page.request.get('/api/state')
  const body = await st.json()
  expect(body.db.demands.find((d: { id: string }) => d.id === 'd1').events.some((e: { visibility: string }) => e.visibility === 'interna')).toBe(false)

  const ctx2 = await browser.newContext({ ...info.project.use })
  const p2 = await ctx2.newPage()
  await entrar(p2, 'juliana.prado@cblp.org.br')
  await p2.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Demandas' }).tap()
  await expect(p2.getByText(assunto).first()).toBeVisible()
  await ctx2.close()
})

test('sair apaga os dados do aparelho', async ({ page }) => {
  await entrar(page, 'lucas.alves@email.com')
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Conta' }).tap()
  await page.getByRole('button', { name: /^Sair/ }).tap()
  await page.getByRole('dialog').getByRole('button', { name: 'Sair' }).tap()
  await expect(page.getByLabel('E-mail cadastrado')).toBeVisible()
  const stored = await page.evaluate(() => localStorage.getItem('cblp-app-server-v1') ?? '')
  expect(stored).not.toContain('Lucas')
})

test('conferência pública da carteirinha pelo servidor', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Conferir carteirinha' }).tap()
  await page.getByLabel(/Código da carteirinha/).fill('CBLP-024318-4AT')
  await page.getByRole('button', { name: 'Conferir' }).tap()
  await expect(page.getByText('Carteirinha autêntica')).toBeVisible()
  await expect(page.getByText('Ana B. C.')).toBeVisible()
})

test('homologação: entrar tocando numa conta de demonstração', async ({ page }) => {
  await page.goto('/')
  const contas = page.getByTestId('contas-demo')
  await expect(contas.getByRole('button')).toHaveCount(12)
  await contas.getByRole('button', { name: /Marcos Vianna/ }).tap()
  const aviso = page.getByText(/o código é/)
  await expect(aviso).toBeVisible()
  await page.getByLabel('Código de acesso').fill((await aviso.locator('b').innerText()).trim())
  await page.getByRole('button', { name: 'Entrar' }).tap()
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
})
