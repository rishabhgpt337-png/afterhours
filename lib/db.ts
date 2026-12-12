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

export let isDemoRuntime = demo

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

const LEGACY_DROP_SQL = `
  DROP TABLE IF EXISTS
    rate_limits, audit_logs, notifications, reports, ratings, interests,
    follows, payouts, payments, tickets, orders, platform_config,
    ticket_tiers, events, host_profiles, users
  CASCADE;
`

async function readSqlAsset(fileName: 'schema.sql' | 'seed.sql'): Promise<string> {
  return readFile(path.join(process.cwd(), 'db', fileName), 'utf8')
}

async function ensureSchemaAndSeed(
  exec: (sqlText: string) => Promise<unknown>,
  queryFn: <T>(q: string) => Promise<{ rows: T[] }>,
  opts: { allowSchemaDrop: boolean }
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
    if (row?.has_legacy_users && !row?.has_profiles) {
      await exec(LEGACY_DROP_SQL)
    } else if (opts.allowSchemaDrop && (row?.has_legacy_users || row?.has_profiles)) {
      await exec('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;')
    }
    const schemaSql = await readSqlAsset('schema.sql')
    await exec(schemaSql)
    const seedSql = await readSqlAsset('seed.sql')
    await exec(seedSql)
    return
  }

  const countCheck = await queryFn<{ count: number }>('SELECT count(*)::int AS count FROM events')
  if ((countCheck.rows[0]?.count ?? 0) === 0) {
    const seedSql = await readSqlAsset('seed.sql')
    await exec(seedSql)
  }
}

export async function localDb(memory = false): Promise<DB> {
  const { PGlite } = await import('@electric-sql/pglite')
  const isReadOnlyRuntime = Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY
  )

  let dataDir: string | undefined
  if (!memory) {
    const candidate = isReadOnlyRuntime
      ? path.join('/tmp', 'afterhours-pglite')
      : path.join(process.cwd(), '.data', 'local')
    try {
      await mkdir(path.dirname(candidate), { recursive: true })
      await mkdir(candidate, { recursive: true })
      dataDir = candidate
    } catch {
      dataDir = undefined
    }
  }

  let engine: InstanceType<typeof PGlite>
  try {
    engine = new PGlite(dataDir)
    await ensureSchemaAndSeed(
      (s) => engine.exec(s),
      (q) => engine.query(q),
      { allowSchemaDrop: true }
    )
  } catch (err) {
    if (!dataDir) throw err
    // Fallback cleanly to pure in-memory PGlite if /tmp or local data dir fails
    engine = new PGlite()
    await ensureSchemaAndSeed(
      (s) => engine.exec(s),
      (q) => engine.query(q),
      { allowSchemaDrop: true }
    )
  }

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
  const sqlClient = postgres(url, {
    prepare: false,
    max: 4,
    ...(isLocal ? {} : { ssl: 'require' }),
  })

  try {
    await ensureSchemaAndSeed(
      (s) => sqlClient.unsafe(s),
      async <T>(q: string) => ({ rows: (await sqlClient.unsafe(q)) as unknown as T[] }),
      { allowSchemaDrop: false }
    )
  } catch (err) {
    console.error('Database bootstrap error:', err)
    if (process.env.DEMO_MODE !== 'false') {
      isDemoRuntime = true
      return localDb(true)
    }
    throw err
  }

  const pg = drizzle(sqlClient)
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
