import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first()
const entry = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name }).first()
const baseTitle = '统一字段口径'
const followTitle = '汇总统计数据'
const payload = JSON.stringify({
  items: [{ ref: 'N1', title: followTitle, product: '验收', verdict: '有效', status: '待实现' }],
  links: [{ from: 'R-001', to: 'N1', type: '递进', reason: '先统一字段可降低后续汇总成本' }],
})

test('录入、导入、交付、汇报与跨浏览器备份恢复', async ({ page, browser, baseURL }, info) => {
  await page.goto('/')
  await button(page, '需求列表').click()
  const dialog = page.getByRole('dialog')
  await test.step('手动新建，刷新后更新交付状态', async () => {
    await button(page, '新建需求').click()
    await dialog.getByLabel('需求名称').fill(baseTitle)
    await dialog.getByLabel('所属产品').fill('验收')
    await dialog.getByLabel('真实性').selectOption('有效')
    await dialog.getByText('评分与排期').click()
    for (const dim of ['实际收益', '前后联动', '技术难度', '实现耗时', '紧急程度']) {
      await dialog.getByLabel(dim).selectOption('3')
    }
    await expect(dialog).toContainText('60 分')
    await button(page, '创建需求').click()
    await expect(dialog).toHaveCount(0)
    await page.reload()
    await entry(page, baseTitle).click()
    await expect(dialog.getByLabel('所属产品')).toHaveValue('验收')
    await dialog.getByLabel('实现状态').selectOption('已实现')
    await button(page, '保存修改').click()
    await expect(dialog).toHaveCount(0)
  })

  await test.step('驳回错误 JSON，预览并确认关联', async () => {
    await button(page, '从 GPT 导入').click()
    const input = dialog.getByPlaceholder(/粘贴 GPT 返回的 JSON/)
    await input.fill('{')
    await button(page, '解析结果').click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await input.fill(payload)
    await button(page, '解析结果').click()
    await expect(dialog).toContainText('先统一字段可降低后续汇总成本')
    await dialog.getByLabel('从历史摘要和汇报中隐藏').check()
    await button(page, '确认入库（1）').click()
    await expect(dialog).toHaveCount(0)
    await expect(entry(page, followTitle)).toBeVisible()
  })

  await test.step('看板统计两条有效需求，汇报时过滤敏感项', async () => {
    await button(page, '运营看板').click()
    await expect(page.getByText('完成率 50.0%')).toBeVisible()
    await button(page, '汇报模式').click()
    await expect(dialog).toContainText(baseTitle)
    await expect(dialog).not.toContainText(followTitle)
    await expect(dialog).toContainText('完成率 100.0%')
    await button(page, '退出汇报').click()
  })

  const path = info.outputPath('backup.json')
  await test.step('核对下载的完整备份', async () => {
    await button(page, '资产中心').click()
    await page.getByRole('main').getByRole('button', { name: '数据备份' }).click()
    const pending = page.waitForEvent('download')
    await button(page, '下载备份').click()
    await (await pending).saveAs(path)
    const backup = JSON.parse(await readFile(path, 'utf8'))
    expect(backup.items).toHaveLength(2)
    expect(backup.links).toMatchObject([{ from: 'R-001', to: 'R-002', type: '递进' }])
  })

  await test.step('在空白浏览器上下文恢复，核查状态与关系', async () => {
    const fresh = await browser.newPage({ baseURL, viewport: { width: 1440, height: 960 } })
    try {
      await fresh.goto('/')
      await button(fresh, '需求列表').click()
      await button(fresh, '资产中心').click()
      await fresh.getByRole('main').getByRole('button', { name: '数据备份' }).click()
      const pending = fresh.waitForEvent('filechooser')
      await button(fresh, '恢复备份').click()
      await (await pending).setFiles(path)
      await expect(fresh.getByRole('dialog')).toContainText('2 条需求、1 条关联')
      await button(fresh, '确认替换').click()
      await expect(entry(fresh, followTitle)).toBeVisible()
      await fresh.reload()
      await entry(fresh, baseTitle).click()
      await expect(fresh.getByRole('dialog').getByLabel('实现状态')).toHaveValue('已实现')
      await expect(fresh.getByRole('dialog')).toContainText('1 条关联')
    } finally {
      await fresh.close()
    }
  })
})

test('规则校验并持久化', async ({ page }) => {
  await page.goto('/')
  await button(page, '需求列表').click()
  await button(page, '资产中心').click()
  await button(page, '权重规则').click()
  await page.getByLabel('实际收益 (%)').fill('40')
  await expect(button(page, '应用规则')).toBeDisabled()
  await page.getByLabel('前后联动 (%)').fill('20')
  await button(page, '应用规则').click()
  await expect(button(page, '应用规则')).toBeDisabled()
  await page.reload()
  await button(page, '资产中心').click()
  await button(page, '权重规则').click()
  await expect(page.getByLabel('实际收益 (%)')).toHaveValue('40')
})

test('回传链接需人工确认，核对后可按人天排期并查看关系图', async ({ page }) => {
  const ratings = { value: 5, leverage: 5, difficulty: 3, time: 3, urgency: 4 }
  const items = ['整理字段', '汇总报告'].map((title, i) => ({
    ref: 'N' + (i + 1),
    title,
    verdict: '有效',
    ratings,
    effort: 2,
  }))
  const raw = JSON.stringify({
    items,
    links: [{ from: 'N1', to: 'N2', type: '递进', reason: '复用字段' }],
  })
  await page.goto('/#inbox=' + encodeURIComponent(raw))
  await expect(page.getByRole('dialog')).toContainText('核对需求')
  expect(page.url()).not.toContain('inbox')
  await button(page, '关闭').click()
  await expect(page.getByRole('heading', { name: '需求池仪表盘', exact: true })).toBeVisible()
  await page.reload()
  await page.goto('/#inbox=' + encodeURIComponent(raw))

  await button(page, '确认入库（2）').click()
  await button(page, '需求排期').click()
  await page.getByLabel('周期名称').fill('第一期')
  await page.getByLabel('周期总人天').fill('3')
  await button(page, '确认排入 1 项').click()
  await expect(page.getByRole('row').filter({ hasText: '整理字段' })).toContainText('第一期')
  await expect(page.getByRole('row').filter({ hasText: '汇总报告' })).toContainText('未排期')
  await button(page, '关系图谱').click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
})

test('四页导航、时间字段和图谱全屏', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '需求池仪表盘', exact: true })).toBeVisible()
  await expect(
    page.getByRole('main').getByRole('button', { name: '全部需求 0', exact: true }),
  ).toBeVisible()
  await button(page, '新建需求').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('需求名称').fill('时间与图谱验收')
  await dialog.getByLabel('添加时间').fill('2026-11-01T10:00')
  await dialog.getByLabel('实现状态').selectOption('已实现')
  await dialog.getByLabel('实现时间').fill('2026-12-01T15:30')
  await button(page, '创建需求').click()
  await button(page, '需求列表').click()
  await expect(page.getByRole('columnheader', { name: '添加时间' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '实现时间' })).toBeVisible()
  await entry(page, '时间与图谱验收').click()
  await expect(dialog.getByLabel('添加时间')).toHaveValue('2026-11-01T10:00')
  await expect(dialog.getByLabel('实现时间')).toHaveValue('2026-12-01T15:30')
  await button(page, '关闭').click()
  await button(page, '关系图谱').click()
  await button(page, '全屏展示').click()
  const graph = page.getByRole('region', { name: '全屏关系图谱' })
  await expect(graph).toHaveClass(/graph-fullscreen/)
  await expect(page.locator('.graph-chart')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.graph-fullscreen')).toHaveCount(0)
  await button(page, '全屏展示').click()
  await button(page, '退出全屏').click()
  await expect(page.locator('.graph-fullscreen')).toHaveCount(0)
})
