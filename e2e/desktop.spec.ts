import { test, expect, type Page } from '@playwright/test'

// Versão de PC: menu lateral, tabelas, busca geral, janelas centralizadas e abertura animada.

async function entrar(page: Page, id: string) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByRole('button', { name: new RegExp(`^${id}`) }).first().click()
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
}
const menu = (page: Page, nome: string) => page.locator(`nav[aria-label="Navegação principal"] button[title="${nome}"]`)
const titulo = (page: Page, nome: string | RegExp) => expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible()

async function nadaEstoura(page: Page, onde: string) {
  const ruim = await page.evaluate(() => {
    const d = document.documentElement
    const out = d.scrollWidth > d.clientWidth + 1 ? ['página'] : []
    document.querySelectorAll('.scroll-area').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) out.push((e.textContent ?? '').slice(0, 40)) })
    return out
  })
  expect(ruim, `rolagem para os lados em ${onde}`).toEqual([])
}

test('abre como sistema de PC: menu lateral, sem barra de abas do telefone', async ({ page }) => {
  await entrar(page, 'Marcos')
  await expect(page.locator('aside').first()).toBeVisible()
  await expect(menu(page, 'Cadastros')).toBeVisible()
  await expect(page.getByRole('columnheader', { name: 'Prazo' })).toBeVisible()
  await nadaEstoura(page, 'Início')
})

test('gestão: todas as telas do menu abrem e cabem na janela', async ({ page }) => {
  await entrar(page, 'Marcos')
  const itens = await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button').evaluateAll((l) => l.map((b) => b.getAttribute('title')!))
  expect(itens.length).toBeGreaterThan(12)
  for (const nome of itens) {
    await menu(page, nome).click()
    await expect(menu(page, nome)).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('main h1').first()).toBeVisible()
    await nadaEstoura(page, nome)
  }
})

test('cadastros: tabela abre a ficha, e o voltar do navegador retorna à tabela', async ({ page }) => {
  await entrar(page, 'Rafael')
  await menu(page, 'Cadastros').click()
  await page.getByRole('row', { name: /Yuri Campos/ }).click()
  await titulo(page, 'Yuri Campos')
  await page.goBack()
  await titulo(page, 'Cadastros')
  await expect(page.getByRole('row', { name: /Yuri Campos/ })).toBeVisible()
})

test('busca geral com Ctrl+K leva à pessoa', async ({ page }) => {
  await entrar(page, 'Marcos')
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: 'Buscar no sistema' }).fill('ana')
  await expect(page.getByRole('option').first()).toContainText('Ana Beatriz Costa')
  await page.keyboard.press('Enter')
  await titulo(page, 'Ana Beatriz Costa')
})

test('janelas abrem no centro e fecham com Esc', async ({ page }) => {
  await entrar(page, 'Marcos')
  await menu(page, 'Cadastros').click()
  await page.getByRole('button', { name: 'Convidar pessoa' }).click()
  const janela = page.getByRole('dialog', { name: 'Convidar pessoa' })
  await expect(janela).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(janela).toBeHidden()
})

test('mensagens: lista e conversa lado a lado', async ({ page }) => {
  await entrar(page, 'Ana Beatriz')
  await menu(page, 'Mensagens').click()
  await page.getByRole('button', { name: /Carlos Menezes/ }).click()
  await expect(page.getByRole('button', { name: /Técnico/ })).toBeVisible()
  await page.getByRole('textbox', { name: /mensagem/i }).fill('Teste no computador')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Teste no computador').last()).toBeVisible()
})

test('atleta abre uma solicitação', async ({ page }) => {
  await entrar(page, 'Ana Beatriz')
  await page.getByRole('button', { name: 'Nova solicitação' }).click()
  await page.getByRole('button', { name: /Dúvida ou orientação/ }).click()
  await page.locator('#nd-subject').fill('Dúvida pelo computador')
  await page.locator('#nd-desc').fill('Como faço para pagar a anuidade pelo sistema?')
  await page.getByRole('button', { name: 'Enviar solicitação' }).click()
  await titulo(page, 'Dúvida pelo computador')
  await nadaEstoura(page, 'demanda')
})

test('outras demandas: aparece também para quem já tinha a demonstração salva', async ({ page }) => {
  await entrar(page, 'Ana Beatriz')
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('cblp-app-v2')!)
    s.state.db.demandTypes = s.state.db.demandTypes.filter((t: { id: string }) => t.id !== 't_outros')
    localStorage.setItem('cblp-app-v2', JSON.stringify(s))
  })
  await page.reload()
  await page.getByRole('button', { name: 'Nova solicitação' }).click()
  await page.getByRole('button', { name: /Outras demandas/ }).click()
  await page.locator('#nd-subject').fill('Assunto fora da lista')
  await page.locator('#nd-desc').fill('Preciso falar sobre um tema que não aparece na lista.')
  await page.getByRole('button', { name: 'Enviar solicitação' }).click()
  await titulo(page, 'Assunto fora da lista')
  await expect(page.getByText('Outras demandas').first()).toBeVisible()
})

test('abertura animada aparece uma vez por sessão e some sozinha', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await entrar(page, 'Ana Beatriz')
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await expect(page.getByTestId('abertura')).toBeVisible()
  await expect(page.getByTestId('abertura')).toHaveCount(0, { timeout: 8000 })
  await page.reload()
  await expect(menu(page, 'Início')).toBeVisible()
  await expect(page.getByTestId('abertura')).toHaveCount(0)
})
