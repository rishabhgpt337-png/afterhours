import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { sql } from 'drizzle-orm'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

export interface DB {
  query<T = Record<string, unknown>>(query: string, params?: unknown[]): Promise<T[]>
  transaction<T>(run: (db: DB) => Promise<T>): Promise<T>
  close?: () => Promise<void>
}

const dbUrlFromEnv = () =>
  (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ''
  ).trim()

export const demo =
  process.env.DEMO_MODE === 'true' ||
  (!dbUrlFromEnv() && process.env.DEMO_MODE !== 'false')

const normalizeParams = (params: unknown[] = []) =>
  params.map((value) => (value === undefined ? null : value))

const parameterized = (query: string, params: unknown[]) => {
  const safe = normalizeParams(params)
  return sql.join(
    query
      .split(/(\$\d+)/)
      .map((part, i) => (i % 2 ? sql.param(safe[Number(part.slice(1)) - 1]) : sql.raw(part))),
    sql.raw('')
  )
}

async function initLocalSchemaAndSeed(
  exec: (sqlText: string) => Promise<unknown>,
  queryFn: <T>(q: string) => Promise<{ rows: T[] }>
): Promise<void> {
  const check = await queryFn<{
    has_profiles: string | null
    has_vip: string | null
    has_legacy_users: string | null
  }>(
    `SELECT
      to_regclass('public.profiles')::text AS has_profiles,
      to_regclass('public.vip_tables')::text AS has_vip,
      to_regclass('public.users')::text AS has_legacy_users`
  )
  const row = check.rows[0]
  const needsReset = !row?.has_profiles || !row?.has_vip || Boolean(row?.has_legacy_users)

  if (needsReset) {
    if (row?.has_legacy_users || row?.has_profiles) {
      await exec('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;')
    }
    const schemaSql = await readFile(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8')
    await exec(schemaSql)
    const seedSql = await readFile(path.join(process.cwd(), 'db', 'seed.sql'), 'utf8')
    await exec(seedSql)
    return
  }

  const countCheck = await queryFn<{ count: number }>('SELECT count(*)::int AS count FROM events')
  if ((countCheck.rows[0]?.count ?? 0) === 0) {
    const seedSql = await readFile(path.join(process.cwd(), 'db', 'seed.sql'), 'utf8')
    await exec(seedSql)
  }
}

export async function localDb(memory = false): Promise<DB> {
  const { PGlite } = await import('@electric-sql/pglite')
  if (!memory) await mkdir(path.join(process.cwd(), '.data'), { recursive: true })
  const engine = new PGlite(memory ? undefined : path.join(process.cwd(), '.data', 'local'))
  await initLocalSchemaAndSeed(
    (s) => engine.exec(s),
    (q) => engine.query(q)
  )

  const adapter: DB = {
    query: async <T = Record<string, unknown>>(query: string, params?: unknown[]) =>
      (await engine.query(query, normalizeParams(params))).rows as T[],
    transaction: (run) =>
      engine.transaction((tx) =>
        run({
          ...adapter,
          query: async <T = Record<string, unknown>>(query: string, params?: unknown[]) =>
            (await tx.query(query, normalizeParams(params))).rows as T[],
        })
      ),
    close: () => engine.close(),
  }
  return adapter
}

async function connect(): Promise<DB> {
  if (demo) return localDb()
  const url = dbUrlFromEnv()
  if (!url) throw new Error('Set DATABASE_URL or start in demo mode (DEMO_MODE=true)')
  const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/i.test(url) && !/sslmode=require/i.test(url)
  const pg = drizzle(postgres(url, { prepare: false, max: 4, ...(isLocal ? {} : { ssl: 'require' }) }))
  const adapter: DB = {
    query: async <T = Record<string, unknown>>(query: string, params: unknown[] = []) =>
      (await pg.execute(parameterized(query, params))) as unknown as T[],
    transaction: (run) =>
      pg.transaction((tx) =>
        run({
          ...adapter,
          query: async <T = Record<string, unknown>>(query: string, params: unknown[] = []) =>
            (await tx.execute(parameterized(query, params))) as unknown as T[],
        })
      ),
  }
  return adapter
}

const state = globalThis as typeof globalThis & { afterhours?: Promise<DB> }

export const database = (): Promise<DB> =>
  (state.afterhours ??= connect().catch((err) => {
    state.afterhours = undefined
    throw err
  }))

export async function one<T>(db: DB, query: string, ...params: unknown[]): Promise<T | undefined> {
  const rows = await db.query<T>(query, params)
  return rows[0]
}
