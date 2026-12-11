import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { sql } from 'drizzle-orm'
import { mkdir, readFile } from 'node:fs/promises'

export interface DB {
  query<T = Record<string, unknown>>(query: string, params?: unknown[]): Promise<T[]>
  transaction<T>(run: (db: DB) => Promise<T>): Promise<T>
}
const dbUrlFromEnv = () => (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || '').trim()
export const demo = process.env.DEMO_MODE === 'true' || (process.env.NODE_ENV === 'development' && !dbUrlFromEnv() && process.env.DEMO_MODE !== 'false')
const normalizeParams = (params: unknown[] = []) => params.map(value => (value === undefined ? null : value))
const parameterized = (query: string, params: unknown[]) => {
  const safe = normalizeParams(params)
  return sql.join(query.split(/(\$\d+)/).map((part, i) => i % 2 ? sql.param(safe[Number(part.slice(1)) - 1]) : sql.raw(part)), sql.raw(''))
}
export async function localDb(memory = false): Promise<DB> {
  const { PGlite } = await import('@electric-sql/pglite')
  if (!memory) await mkdir('.data', {recursive:true})
  const engine = new PGlite(memory ? undefined : '.data/local')
  for (const file of ['schema','seed']) await engine.exec(await readFile('db/'+file+'.sql','utf8'))
  const adapter: DB = {
    query: async (query, params) => (await engine.query(query, normalizeParams(params))).rows as never,
    transaction: run => engine.transaction(tx => run({...adapter,query:async (query, params) => (await tx.query(query, normalizeParams(params))).rows as never}))
  }
  return adapter
}
async function connect(): Promise<DB> {
  if (demo) return localDb()
  const url = dbUrlFromEnv()
  if (!url) throw new Error('Set DATABASE_URL or start in demo mode')
  const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/i.test(url) && !/sslmode=require/i.test(url)
  const pg = drizzle(postgres(url, {prepare:false,max:4,...(isLocal?{}:{ssl:'require'})}))
  const adapter: DB = {
    query: async (query, params = []) => await pg.execute(parameterized(query, params)) as never,
    transaction: run => pg.transaction(tx=>run({...adapter,query:async(query,params=[])=>await tx.execute(parameterized(query,params)) as never}))
  }
  return adapter
}
const state = globalThis as typeof globalThis & {afterhours?: Promise<DB>}
export const database = () => (state.afterhours ??= connect().catch(err => { state.afterhours = undefined; throw err }))
export const one = async <T>(db:DB, query:string, ...params:unknown[]) => (await db.query<T>(query,params))[0]