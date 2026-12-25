import { test } from 'node:test'
import assert from 'node:assert/strict'
import { POST as clubPost } from '../app/api/club/route'
import { POST as promoterPost } from '../app/api/promoter/route'
import { POST as hostPost } from '../app/api/host/route'
import { GET as clubsGet } from '../app/api/clubs/route'
import { database } from '../lib/db'

test('Club and promoter mutations require Origin header and block cross-tenant promoter IDOR', async () => {
  const noOriginClub = new Request('http://127.0.0.1:3100/api/club', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'update-promoter' }),
  })
  assert.equal((await clubPost(noOriginClub)).status, 403)

  const noOriginPromoter = new Request('http://127.0.0.1:3100/api/promoter', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'request-payout' }),
  })
  assert.equal((await promoterPost(noOriginPromoter)).status, 403)

  const db = await database()
  const club = (await db.query<{ id: string }>('SELECT id FROM clubs LIMIT 1'))[0]
  const promoter = (await db.query<{ id: string }>('SELECT id FROM promoters LIMIT 1'))[0]
  assert.ok(club && promoter)

  // Default test actor in NODE_TEST_CONTEXT is demo-attendee (non-admin)
  const crossTenantReq = new Request('http://127.0.0.1:3100/api/club', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://127.0.0.1:3100',
    },
    body: JSON.stringify({
      action: 'update-promoter',
      clubId: club.id,
      promoterId: promoter.id,
      status: 'suspended',
      commission_bps: 5000,
      tier: 'platinum',
    }),
  })
  assert.equal((await clubPost(crossTenantReq)).status, 403)
})

test('Host cover upload rejects attendee role before parsing multipart upload', async () => {
  const form = new FormData()
  form.set('cover', new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'cover.png', { type: 'image/png' }))
  const req = new Request('http://127.0.0.1:3100/api/host', {
    method: 'POST',
    headers: { origin: 'http://127.0.0.1:3100' },
    body: form,
  })
  assert.equal((await hostPost(req)).status, 403)
})

test('Public clubs endpoint never exposes unverified clubs even with verifiedOnly=false', async () => {
  const db = await database()
  await db.query(
    `INSERT INTO clubs (id, owner_id, name, slug, description, address, area, city, cover, verification_status)
     VALUES ('club-unverified-test', 'demo-attendee', 'Unverified Test Club', 'unverified-test-club', 'Test', 'Test St', 'Bandra', 'Mumbai', '/launch.webp', 'pending')
     ON CONFLICT (id) DO NOTHING`
  )
  const res = await clubsGet(new Request('http://127.0.0.1:3100/api/clubs?verifiedOnly=false'))
  assert.equal(res.status, 200)
  const body = (await res.json()) as { clubs: Array<{ id: string }> }
  assert.equal(body.clubs.some((c) => c.id === 'club-unverified-test'), false)
})
