import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localDb} from '../lib/db'
import {reviewReference} from '../lib/review-reference'
import {assurance} from '../lib/age'

test('In-person review requires a separate admin, current account reference and adult match',async t=>{
  const db=await localDb(true)
  t.after(async()=>{await db.close?.()})
  const sql=await readFile('ops/review-age.sql','utf8')
  await db.query("INSERT INTO account_assurance(user_id,dob,phone_e164) VALUES ('demo-attendee','2000-01-01','+919876543210'),('demo-admin','2000-01-01','+919876543210'),('demo-host',current_date,'+919876543210')")
  await db.transaction(async tx=>{
    const [{ms}]=await tx.query<{ms:number}>('select floor(extract(epoch from now())*1000)::bigint ms')
    const apply=(actor='demo-admin',id='demo-attendee',ref=reviewReference(id,Number(ms)),match='IN_PERSON_MATCH_18_PLUS')=>tx.query(sql,[actor,id,ref,match])
    assert.equal((await apply('demo-admin','demo-admin')).length,0)
    assert.equal((await apply('demo-host')).length,0)
    assert.equal((await apply('demo-admin','demo-host')).length,0)
    assert.equal((await apply(undefined,undefined,reviewReference('demo-attendee',Number(ms)-300000))).length,0)
    assert.equal((await apply(undefined,undefined,undefined,'')).length,0)
    assert.equal((await apply()).length,1)
    assert.equal((await apply()).length,0)
    assert.equal((await assurance(tx,'demo-attendee'))?.band,18)
  })
})
