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

test('development web process never falls back to a sample account or seeded database',()=>{
  const env:NodeJS.ProcessEnv={...process.env,NODE_ENV:'development',DEMO_MODE:'true',DATABASE_URL:'',POSTGRES_URL:'',POSTGRES_URL_NON_POOLING:''}
  Reflect.deleteProperty(env,'NODE_TEST_CONTEXT')
  const result=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',`
    import assert from 'node:assert/strict'
    import {demo,database,localDb} from './lib/db.ts'
    import {loginState} from './lib/login.ts'
    import {POST} from './app/api/login/route.ts'
    assert.equal(demo,false)
    assert.equal(await loginState(),'signed-out')
    await assert.rejects(database())
    await assert.rejects(localDb(true))
    const res=await POST(new Request('http://127.0.0.1:3100/api/login',{method:'POST',body:JSON.stringify({action:'demo'})}))
    assert.equal(res.status,503)
  `],{env,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
})
