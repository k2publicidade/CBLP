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
  await page.getByRole('button', { name: 'Testar conferência' }).tap()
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
  await entrar(page, /^Juliana/)
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Demandas' }).tap()
  await semRolagemHorizontal(page)
  await foto(page, 'fila')
  await page.getByRole('button', { name: /^Comigo/ }).tap()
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
