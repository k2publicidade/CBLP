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
  await expect(page.getByRole('heading', { name: /, Ana$/ })).toBeVisible()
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
  const stored = await page.evaluate(() => localStorage.getItem('cblp-app-server-v2') ?? 'nada')
  expect(stored).not.toBe('nada')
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
  await expect(contas.getByRole('button')).toHaveCount(16)
  await contas.getByRole('button', { name: /Marcos Vianna/ }).tap()
  const aviso = page.getByText(/o código é/)
  await expect(aviso).toBeVisible()
  await page.getByLabel('Código de acesso').fill((await aviso.locator('b').innerText()).trim())
  await page.getByRole('button', { name: 'Entrar' }).tap()
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
})

test('cadastro novo com arquivos reais, confirmado pela entidade e analisado pela Secretaria', async ({ page, browser }, info) => {
  test.setTimeout(150_000)
  const n = Date.now() % 1e6
  // Nome próprio por cadastro: os aparelhos testados em sequência usam a mesma base.
  const nome = `Marina Teste ${String(n).replace(/\d/g, (d) => 'abcdefghij'[+d])}`
  const email = `novo.atleta${n}@exemplo.com`
  const foto = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')

  await page.goto('/')
  await page.getByRole('button', { name: 'Criar conta' }).tap()
  const exemplo = page.getByRole('button', { name: 'Dados de exemplo' })
  const seguir = page.getByRole('button', { name: 'Continuar' })
  await page.getByLabel('E-mail', { exact: true }).fill(email)
  await page.getByLabel('Celular').fill('21999990000')
  await seguir.tap()
  await page.getByLabel('Código de verificação').fill((await page.getByText(/o código é/).locator('b').innerText()).trim())
  await seguir.tap()
  await page.getByRole('radio', { name: /Atleta/ }).tap()
  await page.locator('#su-inst').selectOption((await page.locator('#su-inst option').filter({ hasText: /Força Carioca/ }).first().getAttribute('value'))!)
  await seguir.tap()
  await expect(page.getByRole('heading', { name: 'Dados pessoais' })).toBeVisible()
  await exemplo.tap()
  await page.getByLabel('Nome completo').first().fill(nome)
  await seguir.tap()
  await expect(page.getByRole('heading', { name: 'Dados do perfil' })).toBeVisible()
  await exemplo.tap(); await seguir.tap()
  await expect(page.getByRole('heading', { name: 'Documentos' })).toBeVisible()
  const cartoes = page.locator('[data-doc]')
  for (let i = 0; i < await cartoes.count(); i++) {
    const cartao = cartoes.nth(i)
    if (/enviar depois/.test(await cartao.innerText())) continue
    const imagem = !(await cartao.locator('input').getAttribute('accept'))!.includes('pdf')
    await cartao.locator('input').setInputFiles(imagem ? { name: 'foto.png', mimeType: 'image/png', buffer: foto } : { name: 'documento.pdf', mimeType: 'application/pdf', buffer: pdf })
    await expect(cartao.getByText('Trocar')).toBeVisible()
  }
  await seguir.tap()
  await page.locator('label[for="ac-privacidade"]').tap()
  await page.locator('label[for="ac-uso"]').tap()
  await page.getByRole('button', { name: 'Enviar cadastro' }).tap()
  await expect(page.getByText('Cadastro pendente').first()).toBeVisible()
  const eu = (await (await page.request.get('/api/state')).json()) as { userId: string; db: { documents: { personId?: string; versions: { fileId?: string }[] }[] } }
  const arquivo = eu.db.documents.find((d) => (d as { ownerId?: string }).ownerId === eu.userId && d.versions[0]?.fileId)!.versions[0].fileId!
  expect((await page.request.get(`/api/files/${arquivo}`)).ok()).toBe(true)

  const outra = async (quem: string) => { const ctx = await browser.newContext({ ...info.project.use }); const p = await ctx.newPage(); await entrar(p, quem); return p }
  // A entidade confirma o vínculo, mas não abre os documentos.
  const demo = (await (await page.request.get('/api/demo')).json()) as { accounts: { id: string; email: string }[] }
  const mail = (id: string) => demo.accounts.find((a) => a.id === id)!.email
  const clube = await outra(mail('p_tatiane'))
  expect((await clube.request.get(`/api/files/${arquivo}`)).ok()).toBe(false)
  const acao = (p: Page, name: string, args: unknown) => p.request.post('/api/action', { data: { name, args, online: true }, headers: { Origin: 'http://127.0.0.1:8790' } })
  await clube.getByText(/vínculos? para confirmar/).first().tap()
  await clube.getByRole('button', { name: new RegExp(nome) }).first().tap()
  await clube.getByRole('button', { name: 'Confirmar vínculo' }).first().tap()
  const confirmar = clube.getByRole('dialog').getByRole('button', { name: /Confirmar/ })
  if (await confirmar.isVisible().catch(() => false)) await confirmar.tap()
  await expect(clube.getByRole('button', { name: 'Confirmar vínculo' })).toHaveCount(0)
  expect((await acao(clube, 'setReviewStatus', { kind: 'pessoa', id: eu.userId, to: 'ativo' })).status()).toBe(403)

  // A Secretaria abre o cadastro, que entra em análise, e o titular acompanha.
  const sec = await outra(mail('p_rafael'))
  expect((await sec.request.get(`/api/files/${arquivo}`)).ok()).toBe(true)
  await sec.getByText(/\d+ cadastros? para analisar/).first().tap()
  await sec.getByRole('button', { name: new RegExp(nome) }).first().tap()
  await expect(sec.getByRole('button', { name: 'Aprovar', exact: true })).toBeDisabled()
  await page.reload()
  await expect(page.getByText('Cadastro em análise').first()).toBeVisible()
})
