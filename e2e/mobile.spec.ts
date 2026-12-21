import { test, expect, type Page } from '@playwright/test'

// Fluxos principais em cada aparelho: entram com as contas de demonstração, percorrem as telas
// e verificam que nada estoura a largura da tela e que os botões têm área de toque adequada.

async function entrar(page: Page, nome: RegExp) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByRole('button', { name: nome }).first().tap()
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
}

async function semRolagemHorizontal(page: Page) {
  // O que o usuário sente: a página ou uma área de rolagem que passa a rolar para os lados.
  const problemas = await page.evaluate(() => {
    const out: string[] = []
    const d = document.documentElement
    if (d.scrollWidth > d.clientWidth + 1) out.push(`página (${d.scrollWidth}px > ${d.clientWidth}px)`)
    document.querySelectorAll('.scroll-area').forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 1) {
        const culpado = [...el.querySelectorAll('*')].find((c) => c.getBoundingClientRect().right > el.getBoundingClientRect().right + 1 && !c.closest('.no-scrollbar') && !c.closest('svg'))
        out.push(`área de rolagem (${el.scrollWidth}px > ${el.clientWidth}px) por ${culpado ? culpado.tagName.toLowerCase() + ' "' + (culpado.textContent || '').trim().slice(0, 40) + '"' : '?'}`)
      }
    })
    return out
  })
  expect(problemas, `rolagem horizontal: ${problemas.join(' · ')}`).toEqual([])
}

async function alvosDeToque(page: Page) {
  const pequenos = await page.evaluate(() =>
    [...document.querySelectorAll('nav[aria-label="Navegação principal"] button, main button')]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32) && getComputedStyle(e).visibility !== 'hidden' })
      .map((e) => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)))
  expect(pequenos, `botões menores que 32 px: ${pequenos.join(' | ')}`).toEqual([])
}

async function foto(page: Page, nome: string) {
  await test.info().attach(nome, { body: await page.screenshot(), contentType: 'image/png' })
}

test('tela de entrada cabe no aparelho', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'entrada')
})

test('atleta: início, carteirinha e conferência', async ({ page }) => {
  await entrar(page, /^Ana Beatriz/)
  await semRolagemHorizontal(page)
  await alvosDeToque(page)
  await foto(page, 'inicio-atleta')
  await page.getByRole('button', { name: /Carteirinha digital/ }).tap()
  await expect(page.getByRole('img', { name: 'QR code de conferência' })).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'carteirinha')
  await page.getByRole('button', { name: 'Conferir', exact: true }).tap()
  await expect(page.getByText('Carteirinha autêntica')).toBeVisible()
})

test('atleta: registra o treino de hoje', async ({ page }) => {
  await entrar(page, /^Ana Beatriz/)
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Treinos' }).tap()
  await semRolagemHorizontal(page)
  await foto(page, 'treinos')
  await page.getByRole('button', { name: 'Registrar treino' }).first().tap()
  await page.getByRole('button', { name: '8', exact: true }).tap()
  await semRolagemHorizontal(page)
  await page.getByRole('button', { name: 'Enviar registro' }).tap()
  const confirmar = page.getByRole('dialog').getByRole('button', { name: /Enviar|Confirmar|Registrar/ }).last()
  if (await confirmar.isVisible().catch(() => false)) await confirmar.tap()
  await expect(page.getByText(/PSE|Planejado|esforço/i).first()).toBeVisible()
  await foto(page, 'registro-treino')
})

test('atleta: curso e aula', async ({ page }) => {
  await entrar(page, /^Ana Beatriz/)
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Cursos' }).tap()
  await page.getByRole('button', { name: /Continue de onde parou/i }).tap()
  await expect(page.getByRole('button', { name: /Marcar como concluída/ })).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'aula')
})

test('equipe interna: fila de demandas e nota interna', async ({ page }) => {
  await entrar(page, /^Marcos/)
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Demandas' }).tap()
  await semRolagemHorizontal(page)
  await foto(page, 'fila')
  await page.getByRole('button', { name: /^Todas/ }).first().tap()
  await page.getByRole('button', { name: /Declaração de vínculo/ }).first().tap()
  await page.getByRole('tab', { name: /Notas internas/ }).tap()
  await expect(page.getByText('Visível só para a equipe interna').first()).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'demanda-nota-interna')
})

test('responsável legal vê só quem representa', async ({ page }) => {
  await entrar(page, /^Cláudia/)
  await expect(page.getByText('Quem você representa')).toBeVisible()
  await expect(page.getByText('Pedro Henrique Lima').first()).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'responsavel')
})

test('gestão: indicadores e cadastros cabem na tela', async ({ page }) => {
  await entrar(page, /^Marcos/)
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Gestão' }).tap()
  await page.getByRole('button', { name: /Indicadores/ }).tap()
  await semRolagemHorizontal(page)
  await foto(page, 'indicadores')
})

/** Avança o cadastro de perfil usando os dados de exemplo da demonstração. */
async function criarConta(page: Page, perfil: RegExp, entidade: RegExp) {
  await page.goto('/')
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
  await page.reload()
  await page.getByRole('button', { name: 'Criar conta' }).tap()
  const exemplo = page.getByRole('button', { name: 'Dados de exemplo' })
  const seguir = page.getByRole('button', { name: 'Continuar' })
  await exemplo.tap(); await semRolagemHorizontal(page); await seguir.tap()
  await page.getByLabel('Código de verificação').fill('482913'); await seguir.tap()
  await page.getByRole('radio', { name: perfil }).tap()
  const opcao = await page.locator('#su-inst option').filter({ hasText: entidade }).first().getAttribute('value')
  await page.locator('#su-inst').selectOption(opcao!)
  await semRolagemHorizontal(page); await seguir.tap()
  for (const etapa of ['Dados pessoais', 'Dados do perfil', 'Documentos']) {
    await expect(page.getByRole('heading', { name: etapa === 'Dados do perfil' ? 'Dados do perfil' : etapa })).toBeVisible()
    await exemplo.tap(); await semRolagemHorizontal(page); await seguir.tap()
  }
  await expect(page.getByRole('heading', { name: 'Termos e privacidade' })).toBeVisible()
}

test('cadastro de atleta: sete etapas e aceites obrigatórios', async ({ page }) => {
  await criarConta(page, /Atleta/, /Força Carioca/)
  await semRolagemHorizontal(page)
  await page.getByRole('button', { name: 'Enviar cadastro' }).tap()
  await expect(page.getByRole('alert')).toContainText('Aviso de privacidade')
  await page.locator('label[for="ac-privacidade"]').tap()
  await page.locator('label[for="ac-uso"]').tap()
  await page.getByRole('button', { name: 'Enviar cadastro' }).tap()
  await expect(page.getByText('Cadastro pendente').first()).toBeVisible()
  await foto(page, 'cadastro-enviado')
})

test('secretaria: confere e aprova um cadastro em análise', async ({ page }) => {
  await entrar(page, /^Rafael/)
  await page.getByText(/\d+ cadastros? para analisar/).first().tap()
  await page.getByRole('button', { name: /Yuri/ }).first().tap()
  await expect(page.getByText('Análise do cadastro')).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'analise')
  const aprovar = page.getByRole('button', { name: 'Aprovar', exact: true })
  await expect(aprovar).toBeDisabled()
  for (const id of await page.locator('input[id^="ck-"]').evaluateAll((l) => l.filter((e) => !(e as HTMLInputElement).checked).map((e) => e.id))) await page.locator(`label[for="${id}"]`).tap()
  // Documentos ainda em análise: abre cada um e aprova.
  const pendentes = page.getByRole('button', { name: /Em análise/ })
  for (let n = await pendentes.count(); n > 0; n--) {
    await pendentes.first().tap()
    await page.getByRole('dialog').getByRole('button', { name: 'Aprovar' }).tap()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await expect(aprovar).toBeEnabled()
  await aprovar.tap()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).tap()
  await expect(page.getByText('Cadastro aprovado')).toBeVisible()
})

test('mensagem do treinador chega ao atleta', async ({ page }) => {
  const texto = 'Treino de amanhã começa às 7h30.'
  await entrar(page, /^Carlos/)
  await page.getByRole('button', { name: /Mensagens/ }).first().tap()
  await semRolagemHorizontal(page)
  await page.getByRole('button', { name: 'Nova mensagem' }).tap()
  await page.getByRole('dialog').getByRole('button', { name: /Ana Beatriz/ }).tap()
  await page.getByLabel('Mensagem', { exact: true }).fill(texto)
  await page.getByRole('button', { name: 'Enviar', exact: true }).tap()
  await expect(page.getByText(texto)).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'conversa')
})

test('competições: atleta vê o calendário e abre uma competição', async ({ page }) => {
  await entrar(page, /^Ana Beatriz/)
  await page.getByRole('button', { name: /Competições/ }).first().tap()
  await expect(page.getByText(/Inscrições até/).first()).toBeVisible()
  await semRolagemHorizontal(page)
  await page.getByRole('button', { name: /Inscrições até/ }).first().tap()
  await expect(page.getByText(/Inscritos ·|Resultados/).first()).toBeVisible()
  await semRolagemHorizontal(page)
  await foto(page, 'competicao')
})
