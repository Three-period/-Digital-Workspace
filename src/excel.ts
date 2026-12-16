import type { SheetData } from 'read-excel-file/browser'
import type { Row } from 'write-excel-file/browser'
import { keys, labels, type Item, type Rule } from './model'
import { priority, score } from './core'

const fields = {
  id: '编号',
  title: '需求名称',
  product: '产品',
  module: '模块',
  category: '类型',
  department: '部门',
  role: '角色',
  tags: '标签',
  level: '层级',
  verdict: '判断',
  status: '状态',
  cycle: '周期',
  original: '原话',
  description: '需求描述',
  reason: '判断依据',
  questions: '待验证问题',
  benefit: '收益验证',
  created: '添加时间',
  completed: '实现时间',
} as const
const columns = Object.keys(fields) as (keyof typeof fields)[]
const ratings = labels.map((label) => label + '评分')
const heading = [...Object.values(fields), ...ratings, '综合分', '优先级', '预计人天']

export function excelRows(items: Item[], rule: Rule): Row[] {
  const header: Row = heading.map((value) => ({
    value,
    fontWeight: 'bold',
    backgroundColor: '#245CD6',
    textColor: '#FFFFFF',
    height: 24,
  }))
  return [
    header,
    ...items.map((i) => [
      ...columns.map((key) => (key === 'tags' ? i.tags.join('，') : String(i[key]))),
      ...keys.map((key) => i.ratings[key] || null),
      score(i, rule),
      priority(i, rule),
      i.effort || null,
    ]),
  ]
}

export async function exportExcel(items: Item[], rule: Rule) {
  const { default: write } = await import('write-excel-file/browser')
  await write(excelRows(items, rule), {
    sheet: '需求池',
    stickyRowsCount: 1,
    stickyColumnsCount: 2,
    columns: heading.map((value) => ({
      width: /需求名称|描述|原话|依据|问题|验证|时间/.test(value) ? 32 : 16,
    })),
  }).toFile(items.length ? '需求池.xlsx' : '需求导入模板.xlsx')
}

export function toJson([headers = [], ...rows]: SheetData) {
  const names = headers.map((h) =>
    String(h ?? '')
      .trim()
      .replace(/^标题$/, '需求名称')
      .replace(/^创建时间$/, '添加时间')
      .replace(/^完成时间$/, '实现时间'),
  )
  if (!names.includes('需求名称')) throw Error('首行缺少「需求名称」，请使用导入模板')
  if (names.some((n, i) => n && names.indexOf(n) !== i)) throw Error('请移除重复表头')
  const items = rows.flatMap((row, index) => {
    if (!row.some((v) => v != null && String(v).trim())) return []
    const value = (name: string) => String(row[names.indexOf(name)] ?? '').trim()
    if (!value('需求名称')) throw Error('第 ' + (index + 2) + ' 行缺少需求名称')
    const item: Record<string, unknown> = {}
    for (const key of columns) {
      const v = value(fields[key])
      if (v && ['created', 'completed'].includes(key) && !Number.isFinite(Date.parse(v)))
        throw Error('第 ' + (index + 2) + ' 行日期无效，请填写 ISO 日期时间')
      if (v) item[key] = key === 'tags' ? v.split(/[,，、;；]/) : v
    }
    if (value('预计人天')) item.effort = Number(value('预计人天'))
    const scores: Record<string, number> = {}
    keys.forEach((key, i) => {
      const v = value(ratings[i])
      if (v) scores[key] = Number(v)
    })
    return [{ ...item, ratings: scores }]
  })
  return JSON.stringify({ items }, null, 2)
}

export async function importExcel(file: File) {
  const { readSheet } = await import('read-excel-file/browser')
  const sheet = await readSheet(file).catch(() => {
    throw Error('请检查文件是否为未加密的 .xlsx 工作簿')
  })
  return toJson(sheet)
}
