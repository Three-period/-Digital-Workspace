export const statuses = ['未排期', '待实现', '实现中', '已实现', '已搁置'] as const
export const verdicts = ['待验证', '有效', '无效'] as const
export const levels = ['L1', 'L2', 'L3'] as const
export const relations = ['父子', '依赖', '递进', '协同', '重复', '冲突'] as const
export const keys = ['value', 'leverage', 'difficulty', 'time', 'urgency'] as const
export const labels = ['实际收益', '前后联动', '技术难度', '实现耗时', '紧急程度']
export type Priority = 'P0' | 'P1' | 'P2' | 'P3'
export type Relation = { from: string; to: string; type: (typeof relations)[number]; reason: string } // from 是父项/先做
export type Ratings = Record<(typeof keys)[number], number> // 0 未评估
export type Rule = { weights: Ratings; thresholds: number[] }
export type Item = {
  id: string
  title: string
  product: string
  module: string
  category: string
  department: string
  role: string
  tags: string[]
  level: (typeof levels)[number]
  status: (typeof statuses)[number]
  verdict: (typeof verdicts)[number]
  original: string
  description: string
  reason: string
  questions: string
  benefit: string
  ratings: Ratings
  override: Priority | ''
  overrideReason: string
  cycle: string
  effort: number
  sensitive: boolean
  created: string
  updated: string
  completed: string // ISO timestamp or ''
}
export type Data = {
  version: 1
  revision: number
  items: Item[]
  links: Relation[]
  rule: Rule
  products: { name: string; modules: string[] }[]
  categories: string[]
  departments: string[]
  roles: string[]
  tags: string[]
  instructions: string
  backupAt: string
}
export type Props = {
  data: Data
  save: (next: Data, message: string) => Promise<boolean>
  edit: (id?: string) => void
}
export const defaultRule: Rule = {
  weights: { value: 35, leverage: 25, difficulty: 15, time: 15, urgency: 10 },
  thresholds: [85, 70, 50],
}
export function initial(): Data {
  return {
    version: 1,
    revision: 0,
    items: [],
    links: [],
    rule: structuredClone(defaultRule),
    products: [],
    categories: ['业务需求', '产品需求', '技术需求', '安全需求'],
    departments: [],
    roles: [],
    tags: [],
    instructions: '',
    backupAt: '',
  }
}
export function blank(): Item {
  return {
    id: '',
    title: '',
    product: '',
    module: '',
    category: '',
    department: '',
    role: '',
    tags: [],
    level: 'L3',
    status: '未排期',
    verdict: '待验证',
    original: '',
    description: '',
    reason: '',
    questions: '',
    benefit: '',
    ratings: { value: 0, leverage: 0, difficulty: 0, time: 0, urgency: 0 },
    override: '',
    overrideReason: '',
    cycle: '',
    effort: 0,
    sensitive: false,
    created: '',
    updated: '',
    completed: '',
  }
}
