import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { JOURNAL_RETIRED } from '@/lib/journal-status'
import * as schema from './schema'

function createDb() {
  if (JOURNAL_RETIRED) throw new Error('The journal database is retired; see src/lib/journal-status.ts')
  const sql = neon(process.env.DATABASE_URL!)
  return drizzle(sql, { schema })
}

let _db: ReturnType<typeof createDb> | null = null

export function getDb() {
  if (!_db) _db = createDb()
  return _db
}
