import Dexie, { type Table } from 'dexie'
import { initial, type Data } from './model'
import { validate, collect, migrateLegacyStatuses } from './core'
const db = new Dexie('xuji-workspace-v1') as Dexie & { space: Table<Data, string> }
db.version(1).stores({ space: '' })
export async function load() {
  const data = (await db.space.get('local')) ?? initial()
  const migrated = migrateLegacyStatuses(data)
  return migrated === data ? data : commit(migrated)
}
export async function commit(data: Data) {
  validate(data)
  const next = collect(data)
  return db.transaction('rw', db.space, async () => {
    if (((await db.space.get('local')) ?? initial()).revision !== data.revision)
      throw new Error('其他标签页已更新，请先复制未保存内容，再刷新页面。')
    next.revision++
    await db.space.put(next, 'local')
    return next
  })
}
export function download(data: Data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = '序集备份-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
