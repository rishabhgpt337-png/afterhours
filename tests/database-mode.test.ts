import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

test('production rejects missing configuration and forced demo, without any network access', () => {
  for (const mode of ['', 'true', 'false']) {
    const result = spawnSync(process.execPath, [
      '--import', 'tsx', '--input-type=module', '-e',
      `import { database, demo } from './lib/db.ts'
       import assert from 'node:assert/strict'
       assert.equal(demo, false)
       await assert.rejects(database(), /Database connection is required|Demo mode requires/)`
    ], { encoding: 'utf8', env: {
      ...process.env, NODE_ENV: 'production', DEMO_MODE: mode,
      DATABASE_URL: '', POSTGRES_URL: '', POSTGRES_URL_NON_POOLING: ''
    } })
    assert.equal(result.status, 0, result.stderr)
  }
})
