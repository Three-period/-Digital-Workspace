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
  await expect(page.getByText('还没有需求')).toBeVisible()
  await page.reload()
  await page.goto('/#inbox=' + encodeURIComponent(raw))

  await button(page, '确认入库（2）').click()
  await button(page, '需求排期').click()
  await page.getByLabel('周期名称').fill('第一期')
  await page.getByLabel('周期总人天').fill('3')
  await button(page, '确认排入 1 项').click()
  await expect(page.getByRole('row').filter({ hasText: '整理字段' })).toContainText('第一期')
  await expect(page.getByRole('row').filter({ hasText: '汇总报告' })).toContainText('待排期')
  await button(page, '关系图谱').click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)
})

test('原布局、时间新增与编辑、双时间范围筛选、正反排序', async ({ page }) => {
  await page.goto('/')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: '需求池', exact: true })).toBeVisible()
  const stats = main.locator('.stats button')
  await expect(stats).toHaveText(['全部需求0', '实现中0', '已实现0', '待实现0', '待排期0'])
  await expect(stats.first()).toHaveAttribute('aria-pressed', 'true')
  const dialog = page.getByRole('dialog')
  const add = async (title: string, created: string, completed?: string) => {
    await button(page, '新建需求').click()
    await dialog.getByLabel('需求名称').fill(title)
    await dialog.getByLabel('添加时间').fill(created)
    await expect(dialog.getByLabel('实现时间')).toBeDisabled()
    if (completed) {
      await dialog.getByLabel('实现状态').selectOption('已实现')
      await dialog.getByLabel('实现时间').fill(completed)
    }
    await button(page, '创建需求').click()
    await expect(dialog).toHaveCount(0)
  }
  await add('需求甲', '2026-11-01T10:00', '2026-12-02T23:59')
  await add('需求乙', '2026-11-20T09:00', '2026-12-01T10:00')
  await add('需求丙', '2026-12-01T08:00')
  await page.reload()
  await expect(page.getByRole('columnheader', { name: '添加时间' })).toBeVisible()
  await expect(page.getByRole('columnheader', { name: '实现时间' })).toBeVisible()
  await entry(page, '需求甲').click()
  await expect(dialog.getByLabel('添加时间')).toHaveValue('2026-11-01T10:00')
  await expect(dialog.getByLabel('实现时间')).toHaveValue('2026-12-02T23:59')
  await dialog.getByLabel('添加时间').fill('2026-11-02T10:00')
  await button(page, '保存修改').click()
  await expect(dialog).toHaveCount(0)

  await button(page, '分组与排序').click()
  const sort = page.getByLabel('排序', { exact: true })
  const titles = page.locator('.pool-table .item-title')
  for (const [option, order] of [
    ['created-asc', ['需求甲', '需求乙', '需求丙']],
    ['created-desc', ['需求丙', '需求乙', '需求甲']],
    ['completed-asc', ['需求乙', '需求甲', '需求丙']],
    ['completed-desc', ['需求甲', '需求乙', '需求丙']],
  ] as const) {
    await sort.selectOption(option)
    await expect(titles).toHaveText([...order])
  }
  await button(page, '收起').click()
  await button(page, '筛选').click()
  await page.getByLabel('添加时间起始日期').fill('2026-11-02')
  await page.getByLabel('添加时间截止日期').fill('2026-11-30')
  await expect(titles).toHaveText(['需求甲', '需求乙'])
  await page.getByLabel('实现时间起始日期').fill('2026-12-02')
  await page.getByLabel('实现时间截止日期').fill('2026-12-02')
  await expect(titles).toHaveText(['需求甲'])
  await page.getByLabel('实现时间截止日期').fill('2026-12-01')
  await expect(page.getByRole('alert')).toHaveText('起始日期不能晚于截止日期')
  await expect(titles).toHaveCount(0)
  await page.getByLabel('实现时间截止日期').fill('2026-12-02')
  await button(page, '收起').click()
  await button(page, '关系图谱').click()
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await expect(page.getByRole('button', { name: '全览', exact: true })).toBeVisible()
  await button(page, '需求列表').click()
  await expect(titles).toHaveText(['需求甲'])
  await button(page, '清除筛选').click()
  await expect(titles).toHaveCount(3)

  await button(page, '从 GPT 导入').click()
  await dialog.getByPlaceholder(/粘贴 GPT 返回的 JSON/).fill(
    JSON.stringify({
      title: '历史导入',
      category: '自定义需求',
      status: '已实现',
      created: new Date('2026-10-01T09:00').toISOString(),
      completed: new Date('2026-12-03T15:30').toISOString(),
    }),
  )
  await button(page, '解析结果').click()
  await expect(dialog.getByLabel('添加时间')).toHaveValue('2026-10-01T09:00')
  await expect(dialog.getByLabel('实现时间')).toHaveValue('2026-12-03T15:30')
  await dialog.getByLabel('实现时间').fill('2026-12-04T16:30')
  await button(page, '确认入库（1）').click()
  await expect(dialog).toHaveCount(0)
  await entry(page, '历史导入').click()
  await expect(dialog.getByLabel('实现时间')).toHaveValue('2026-12-04T16:30')
  await expect(dialog.getByLabel('需求类型')).toHaveValue('自定义需求')
})

test('关系图谱左下全览支持原生全屏、Esc 退出及查看关系', async ({ page }) => {
  const raw = JSON.stringify({
    items: [
      { ref: 'A', title: '全屏前置需求' },
      { ref: 'B', title: '全屏后续需求' },
    ],
    links: [{ from: 'A', to: 'B', type: '递进', reason: '全屏关系说明' }],
  })
  await page.goto('/#inbox=' + encodeURIComponent(raw))
  await button(page, '确认入库（2）').click()
  await button(page, '关系图谱').click()
  const graph = page.getByRole('region', { name: '关系图谱画布' })
  const control = graph
    .locator('.react-flow__controls')
    .getByRole('button', { name: '全览', exact: true })
  const full = page.getByRole('region', { name: '全屏关系图谱' })
  await expect(control).toBeVisible()
  await control.click()
  await expect(full).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.classList.contains('demand-graph')))
    .toBe(true)
  await expect
    .poll(() =>
      full.evaluate((node) => {
        const rect = node.getBoundingClientRect()
        return (
          rect.x === 0 &&
          rect.y === 0 &&
          Math.abs(rect.width - innerWidth) < 2 &&
          Math.abs(rect.height - innerHeight) < 2
        )
      }),
    )
    .toBe(true)
  await expect(full.locator('.react-flow__node')).toHaveCount(2)
  await expect(full.locator('.react-flow__edge')).toHaveCount(1)
  await full.getByLabel('筛选关系类型').selectOption('递进')
  await expect(full).toContainText('全屏关系说明')
  await full.getByLabel('定位需求').selectOption('R-001')
  await full.getByRole('button', { name: '编辑需求与关系' }).click()
  await expect(page.getByRole('dialog').getByLabel('需求名称')).toHaveValue('全屏前置需求')
  await button(page, '关闭').click()
  await expect(full).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(full).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull()
  await expect(graph.getByLabel('筛选关系类型')).toHaveValue('递进')
  await expect(graph.getByLabel('定位需求')).toHaveValue('R-001')
  await control.click()
  await expect(full).toBeVisible()
  await full.getByRole('button', { name: '退出全屏' }).click()
  await expect(full).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull()
  await control.click()
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  await page.evaluate(() => document.exitFullscreen())
  await expect(full).toHaveCount(0)
  await expect(graph).toBeVisible()
  await button(page, '需求列表').click()
  await expect(page.locator('.pool-table .item-title')).toHaveCount(2)
})

test('浏览器不允许原生全屏时，全览仍铺满视口且 Esc 恢复', async ({ page }) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not allowed'))
  })
  await page.goto('/#inbox=' + encodeURIComponent(JSON.stringify({ title: '全屏兼容' })))
  await button(page, '确认入库（1）').click()
  await button(page, '关系图谱').click()
  await page.getByRole('button', { name: '全览', exact: true }).click()
  const full = page.getByRole('region', { name: '全屏关系图谱' })
  await expect(full).toBeVisible()
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull()
  await expect
    .poll(() =>
      full.evaluate((node) => {
        const rect = node.getBoundingClientRect()
        return (
          rect.x === 0 &&
          rect.y === 0 &&
          Math.abs(rect.width - innerWidth) < 2 &&
          Math.abs(rect.height - innerHeight) < 2
        )
      }),
    )
    .toBe(true)
  await page.keyboard.press('Escape')
  await expect(full).toHaveCount(0)
  await expect(page.getByRole('button', { name: '全览', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
})

test('筛选后图谱全屏保持筛选结果、画布尺寸与退出入口', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const items = Array.from({ length: 106 }, (_, i) => ({
    ref: 'N' + i,
    title: (i < 100 ? '筛选范围内' : '筛选范围外') + i,
    product: i < 100 ? '图谱筛选产品' : '其他产品',
    category: i < 100 ? '项目管控类' : '其他类别',
    status: i < 100 ? '待实现' : '已实现',
    created: i < 100 ? '2026-12-01T10:00:00Z' : '2026-11-01T10:00:00Z',
  }))
  const links = items.slice(1).map((item, i) => ({
    from: items[i].ref,
    to: item.ref,
    type: '递进',
    reason: '验收关系说明 ' + i,
  }))
  await page.goto('/#inbox=' + encodeURIComponent(JSON.stringify({ items, links })))
  await button(page, '确认入库（106）').click()
  await button(page, '筛选').click()
  await page
    .locator('.tooloptions label')
    .filter({ hasText: '需求类型' })
    .locator('select')
    .selectOption('项目管控类')
  await button(page, '关系图谱').click()
  await expect(button(page, '项目管控类')).toBeVisible()
  const graph = page.getByRole('region', { name: '关系图谱画布' })
  const full = page.getByRole('region', { name: '全屏关系图谱' })
  const open = () => graph.getByRole('button', { name: '全览', exact: true }).click()
  const check = async (count: number) => {
    await expect(full).toBeVisible()
    await expect(full.locator('.react-flow__node')).toHaveCount(count)
    const chart = full.locator('.graph-chart')
    await expect
      .poll(() =>
        chart.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const c = el.querySelector('.react-flow__controls')!.getBoundingClientRect()
          return (
            r.top >= 0 &&
            r.bottom <= innerHeight + 1 &&
            r.height > innerHeight / 2 &&
            c.bottom <= innerHeight
          )
        }),
      )
      .toBe(true)
    await expect(full.getByRole('button', { name: '退出全屏' })).toBeInViewport()
    await expect
      .poll(() =>
        chart.evaluate((el) => {
          const r = el.getBoundingClientRect()
          return [...el.querySelectorAll('.react-flow__node')].every((n) => {
            const b = n.getBoundingClientRect()
            return (
              b.width > 0 &&
              b.height > 0 &&
              b.left >= r.left - 1 &&
              b.right <= r.right + 1 &&
              b.top >= r.top - 1 &&
              b.bottom <= r.bottom + 1
            )
          })
        }),
      )
      .toBe(true)
  }
  await expect(graph.locator('.react-flow__node')).toHaveCount(100)
  await open()
  await check(100)
  await expect(full.locator('.react-flow__edge')).toHaveCount(99)
  await expect(full.getByText('筛选范围外100', { exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(graph).toBeVisible()
  await expect(button(page, '项目管控类')).toBeVisible()
  // Directly filter an already-mounted graph, including a range yielding one node.
  const canvas = graph.locator('.react-flow')
  await canvas.evaluate((el) => el.setAttribute('data-test-canvas', 'stable'))
  await page.getByRole('button', { name: '筛选1', exact: true }).click()
  await page.getByLabel('添加时间起始日期').fill('2026-12-01')
  await button(page, '收起').click()
  await page.getByPlaceholder('搜索需求名称、编号、标签').fill('筛选范围内99')
  await expect(canvas).toHaveAttribute('data-test-canvas', 'stable')
  await expect(graph.locator('.react-flow__node')).toHaveCount(1)
  await open()
  await check(1)
  await page.keyboard.press('Escape')
  await expect(graph).toBeVisible()
  await expect(page.getByPlaceholder('搜索需求名称、编号、标签')).toHaveValue('筛选范围内99')
  await expect(button(page, '项目管控类')).toBeVisible()
  await page.getByPlaceholder('搜索需求名称、编号、标签').fill('无匹配内容')
  await expect(page.getByText('没有匹配的需求')).toBeVisible()
  await page.getByPlaceholder('搜索需求名称、编号、标签').fill('筛选范围内99')
  await expect(graph.locator('.react-flow__node')).toHaveCount(1)
  await open()
  await check(1)
  await page.keyboard.press('Escape')
  await expect(graph).toBeVisible()
})

test('图谱直接筛选后，保持筛选面板打开也能全屏', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 })
  const items = Array.from({ length: 10 }, (_, i) => ({
    ref: 'N' + i,
    title: '产品筛选验收 ' + i,
    product: i < 5 ? '目标产品' : '其他产品',
  }))
  const links = items
    .slice(1)
    .map((item, i) => ({ from: items[i].ref, to: item.ref, type: '协同', reason: '关系验收' }))
  await page.goto('/#inbox=' + encodeURIComponent(JSON.stringify({ items, links })))
  await button(page, '确认入库（10）').click()
  await button(page, '关系图谱').click()
  await button(page, '筛选').click()
  await page.locator('.tooloptions select').first().selectOption('目标产品')
  const graph = page.getByRole('region', { name: '关系图谱画布' })
  const full = page.getByRole('region', { name: '全屏关系图谱' })
  await expect(graph.locator('.react-flow__node')).toHaveCount(5)
  await graph.getByRole('button', { name: '全览', exact: true }).click()
  await expect(full).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.classList.contains('demand-graph')))
    .toBe(true)
  await expect(full.getByRole('button', { name: '退出全屏' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(graph).toBeVisible()
  await expect(page.locator('.tooloptions select').first()).toHaveValue('目标产品')
  await page.evaluate(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('Not allowed'))
  })
  await graph.getByRole('button', { name: '全览', exact: true }).click()
  await expect(full).toBeVisible()
  await expect(full.locator('.react-flow__node')).toHaveCount(5)
  await expect(full.getByRole('button', { name: '退出全屏' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(graph).toBeVisible()
})

test('思维导图布局、节点拖拽、筛选及刷新保留位置，重置不改变关系', async ({ page }) => {
  const items = ['父项项目管控', '子项任务管理', '子项进度统计', '协同项工时统计'].map(
    (title, index) => ({
      ref: 'N' + index,
      title,
      category: '项目管控类',
    }),
  )
  const links = [
    { from: 'N0', to: 'N1', type: '父子', reason: '父子关系一' },
    { from: 'N0', to: 'N2', type: '父子', reason: '父子关系二' },
    { from: 'N1', to: 'N3', type: '协同', reason: '协同关系' },
  ]
  await page.goto('/#inbox=' + encodeURIComponent(JSON.stringify({ items, links })))
  await button(page, '确认入库（4）').click()
  await button(page, '关系图谱').click()
  const node = (id: string) => page.locator('.react-flow__node[data-id="' + id + '"]')
  const point = (id: string) =>
    node(id).evaluate((el) => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform)
      return { x: matrix.m41, y: matrix.m42 }
    })
  await expect(node('R-001')).toBeVisible()
  const parent = await point('R-001'),
    child = await point('R-002')
  const sibling = await point('R-003'),
    partner = await point('R-004')
  expect(parent.x).toBeLessThan(child.x)
  expect(child.x).toBe(sibling.x)
  expect(partner.x).toBe(child.x)
  expect(partner.y).toBeGreaterThan(child.y)
  await expect(page.locator('.react-flow__edge')).toHaveCount(3)
  await button(page, '全览').click()
  await expect(page.getByRole('region', { name: '全屏关系图谱' })).toBeVisible()
  await expect(node('R-002')).toBeInViewport()
  const rect = (await node('R-002').boundingBox())!
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width / 2 + 80, rect.y + rect.height / 2 + 85, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => point('R-002')).not.toEqual(child)
  const moved = await point('R-002')
  await expect(page.locator('.react-flow__edge')).toHaveCount(3)
  await expect(button(page, '恢复自动布局')).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: '关系图谱画布' })).toBeVisible()
  expect(await point('R-002')).toEqual(moved)
  await page.getByPlaceholder('搜索需求名称、编号、标签').fill('子项任务管理')
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  expect(await point('R-002')).toEqual(moved)
  await page.reload()
  await button(page, '关系图谱').click()
  await expect(node('R-002')).toBeVisible()
  expect(await point('R-002')).toEqual(moved)
  await expect(page.locator('.react-flow__edge')).toHaveCount(3)
  await button(page, '恢复自动布局').click()
  await expect.poll(() => point('R-002')).toEqual(child)
  await expect(button(page, '恢复自动布局')).toBeDisabled()
  await expect(page.locator('.react-flow__edge')).toHaveCount(3)
  await page.getByLabel('定位需求').selectOption('R-002')
  await expect(page.getByText('父子关系一', { exact: true })).toBeVisible()
  await expect(page.getByText('协同关系', { exact: true })).toBeVisible()
})

test('需求列表层级、多视图、多父关系与父子筛选', async ({ page }) => {
  const raw = JSON.stringify({
    items: [
      { ref: 'P1', title: '父需求甲', category: '业务需求' },
      { ref: 'P2', title: '父需求乙', category: '技术需求' },
      { ref: 'C1', title: '共享子需求', category: '产品需求' },
      { ref: 'I1', title: '独立需求', category: '业务需求' },
    ],
    links: [
      { from: 'P1', to: 'C1', type: '父子', reason: '父项甲拆解' },
      { from: 'P2', to: 'C1', type: '父子', reason: '父项乙复用' },
    ],
  })
  await page.goto('/#inbox=' + encodeURIComponent(raw))
  await button(page, '确认入库（4）').click()
  const rows = page.locator('.pool-table tbody tr[data-depth]')
  await expect(rows).toHaveCount(5)
  await expect(rows.filter({ hasText: '共享子需求' })).toHaveCount(2)
  await expect(rows.filter({ hasText: '共享子需求' }).nth(0)).toHaveAttribute('data-depth', '1')
  await button(page, '按需求类型').click()
  await expect(page.locator('.pool-table tbody tr').filter({ hasText: '业务需求' }).first()).toBeVisible()
  await expect(rows.filter({ hasText: '共享子需求' })).toHaveCount(1)
  await button(page, '按父子关系').click()
  await expect(page.getByRole('row', { name: /父子需求/ })).toBeVisible()
  await button(page, '全部需求').click()
  await button(page, '筛选').click()
  await page.getByLabel('父子关系').selectOption('子需求')
  await button(page, '收起').click()
  await expect(rows.filter({ hasText: '共享子需求' })).toHaveCount(2)
  await expect(rows.filter({ hasText: '父需求甲' }).first()).toHaveAttribute('data-context', 'true')
  await expect(rows.filter({ hasText: '父需求乙' }).first()).toHaveAttribute('data-context', 'true')
  await expect(rows.filter({ hasText: '父需求甲' }).first().locator('input[type=checkbox]')).toBeDisabled()
  await rows.filter({ hasText: '共享子需求' }).first().getByRole('button', { name: '共享子需求' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('需求名称')).toHaveValue('共享子需求')
  await button(page, '关闭').click()
})