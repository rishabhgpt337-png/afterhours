import postgres from 'postgres'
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

// Fixtures are exclusive to isolated Node test workers. Never infer a website
// login, identity or payment mode from missing hosted credentials.
export const demo = process.env.NODE_ENV !== 'production' && !process.env.VERCEL &&
  Boolean(process.env.NODE_TEST_CONTEXT) && !dbUrlFromEnv() && process.env.DEMO_MODE !== 'false'
export const databaseConfigured = () => Boolean(dbUrlFromEnv()) && process.env.DEMO_MODE !== 'true'

export const isDemoRuntime = demo

const normalizeParams = (params: unknown[] = []) =>
  params.map((value) => (value === undefined ? null : value))

async function readSqlAsset(fileName: string) {
  return readFile(path.join(process.cwd(), 'db', fileName), 'utf8')
}

export async function localDb(memory = false): Promise<DB> {
  if(!demo)throw new Error('Fixtures require an isolated test worker')
  const { PGlite } = await import('@electric-sql/pglite')
  const dataDir = memory ? undefined : path.join(process.cwd(), '.data', 'local')
  if (dataDir) await mkdir(dataDir, { recursive: true })
  const engine = new PGlite(dataDir)
  try {
    await engine.transaction(async tx => {
      const { rows } = await tx.query<{ fresh: boolean }>(
        `SELECT NOT EXISTS (SELECT FROM pg_tables WHERE schemaname='public') AS fresh`
      )
      if (rows[0]?.fresh) {
        await tx.exec(await readSqlAsset('schema.sql'))
        await tx.exec(await readSqlAsset('seed.sql'))
      }
      for (const name of ['reels.sql', 'host-rewards.sql', 'host-analytics.sql','age.sql','age-demo.sql','payments.sql','host-safety.sql','identity.sql','host-safety-demo.sql']) {
        await tx.exec(await readSqlAsset(name))
      }
    })
  } catch (error) {
    await engine.close()
    throw error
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
  if (demo) return localDb(true)
  if (process.env.DEMO_MODE === 'true') throw new Error('Demo mode requires development and no external database URL')
  const url = dbUrlFromEnv()
  if (!url) throw new Error('Database connection is required')
  const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/i.test(url) && !/sslmode=require/i.test(url)
  const poolMax = process.env.VERCEL ? 3 : 4
  const sqlClient = postgres(url, {
    prepare: false,
    fetch_types: false,
    max: poolMax,
    idle_timeout: 20,
    connect_timeout: 10,
    ...(isLocal ? {} : { ssl: 'require' }),
  })

  // Prevent postgres-js from pipelining multiple queries onto the same socket,
  // which stalls on Supabase's Supavisor pooler when Promise.all exceeds poolMax.
  let active = 0
  const waiters: Array<() => void> = []
  const withSlot = async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= poolMax) {
      await new Promise<void>((resolve) => waiters.push(resolve))
    }
    active += 1
    try {
      return await fn()
    } finally {
      active -= 1
      const next = waiters.shift()
      if (next) next()
    }
  }

  const adapter: DB = {
    query: <T = Record<string, unknown>>(query: string, params: unknown[] = []) =>
      withSlot(() => sqlClient.unsafe(query, normalizeParams(params) as never[]) as Promise<unknown>) as Promise<T[]>,
    transaction: <T>(run: (db: DB) => Promise<T>) =>
      withSlot(() =>
        sqlClient.begin((tx) =>
          run({
            ...adapter,
            query: async <R = Record<string, unknown>>(query: string, params: unknown[] = []) =>
              (await tx.unsafe(query, normalizeParams(params) as never[])) as unknown as R[],
          })
        ) as unknown as Promise<T>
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
