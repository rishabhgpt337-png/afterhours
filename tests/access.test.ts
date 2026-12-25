import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validPhone,verifiedEmail,yearsOld,todayIST} from '../lib/age'
import {safeNext} from '../lib/login'
import {NextRequest} from 'next/server'
import {proxy} from '../proxy'

test('Age changes on the exact civil birthday in India, invalid dates fail closed',()=>{
  assert.equal(yearsOld('2008-12-25','2026-12-24'),17)
  assert.equal(yearsOld('2008-12-25','2026-12-25'),18)
  assert.equal(todayIST(new Date('2026-12-24T18:30:00Z')),'2026-12-25')
  assert.equal(yearsOld('2008-02-29','2026-02-28'),17)
  assert.equal(yearsOld('2008-02-29','2026-03-01'),18)
  for(const raw of ['2021-02-29','2000-04-31','2050-01-01','01/01/1990',null,{},'']) assert.equal(yearsOld(raw,'2026-12-25'),-1)
})
test('Only validated international numbers and provider-confirmed email pass',()=>{
  for(const phone of ['+919876543210','+14155552671'])assert.equal(validPhone(phone),phone)
  for(const phone of ['+910000000000','+123','+910123456789','9876543210','',null])assert.equal(validPhone(phone),null)
  assert.equal(verifiedEmail({email:'me@example.org'}),false)
  assert.equal(verifiedEmail({email_confirmed_at:'2020-01-01'}),false)
  assert.equal(verifiedEmail({email:'me@example.org',email_confirmed_at:'2020-01-01'}),true)
})
test('Anonymous and incomplete accounts cannot bypass product routes or APIs', async t=>{
  assert.equal(safeNext('/events/test?source=reels'),'/events/test?source=reels')
  for(const path of ['https://outside.invalid','//outside.invalid','/\\outside.invalid','/auth','/api/account','/..//outside.invalid'])assert.equal(safeNext(path),'/')
  const req=(path:string)=>new NextRequest('http://127.0.0.1:3100'+path,{headers:{cookie:'ah_demo_user=demo-admin'}})
  for(const state of ['signed-out','profile','pending']){
    const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({state}))
    for(const path of ['/events','/host','/admin','/account/tickets','/reels'])assert.equal((await proxy(req(path))).status,303)
    for(const path of ['/api/admin','/api/reels','/api/checkout','/api/tickets','/api/events'])assert.equal((await proxy(req(path))).status,401)
    mock.mock.restore()
  }
})

test('Preview email allowlist denies by default and uses an exact match',async t=>{
  const {permittedEmail}=await import('../lib/auth')
  const saved={...process.env}
  t.after(()=>{process.env=saved})
  process.env.VERCEL_ENV='preview'
  delete process.env.PREVIEW_ALLOWED_EMAILS
  assert.equal(permittedEmail('owner@example.org'),false)
  process.env.PREVIEW_ALLOWED_EMAILS='owner@example.org, cofounder@example.org'
  assert.equal(permittedEmail('OWNER@example.org'),true)
  assert.equal(permittedEmail('cofounder@example.org'),true)
  assert.equal(permittedEmail('owner@example.org.invalid'),false)
})
