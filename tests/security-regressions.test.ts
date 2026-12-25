import { test } from 'node:test'
import assert from 'node:assert/strict'
import { POST as clubPost } from '../app/api/club/route'
import { POST as promoterPost } from '../app/api/promoter/route'
import { POST as hostPost } from '../app/api/host/route'
import { GET as clubsGet } from '../app/api/clubs/route'
import { database } from '../lib/db'
import { safeImageUrl } from '../lib/utils'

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

test('VIP table and event covers reject unsafe image URL schemes', async () => {
  const unsafe = [
    'javascript:alert(1)',
    '//evil.invalid/cover.png',
    'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+',
  ]
  for (const image of unsafe) {
    const res = await clubPost(new Request('http://127.0.0.1:3100/api/club', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://127.0.0.1:3100',
      },
      body: JSON.stringify({
        action: 'save-vip-table',
        clubId: 'club-kitty-su',
        name: 'Unsafe Image Table',
        min_spend_paise: 0,
        max_guests: 4,
        slots: 1,
        deposit_paise: 0,
        perks: [],
        image,
      }),
    }))
    assert.equal(res.status, 400, `VIP table image should be rejected: ${image}`)
  }

  const db = await database()
  await db.query("UPDATE profiles SET role='host' WHERE id='demo-attendee'")
  let hostCoverRes: Response
  try {
    hostCoverRes = await hostPost(new Request('http://127.0.0.1:3100/api/host', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://127.0.0.1:3100',
      },
      body: JSON.stringify({
        action: 'save-event',
        title: 'Unsafe Cover Check',
        category: 'nightclub',
        music_genres: ['House'],
        description: 'A test event used to verify cover URL validation.',
        starts_at: new Date(Date.now() + 86_400_000).toISOString(),
        venue_name: 'Test Venue',
        venue_address: '123 Test Street, Bandra',
        area: 'Bandra',
        max_capacity: 50,
        age_restriction: 21,
        permit_acknowledged: true,
        is_private: false,
        approval_required: false,
        refund_policy_bps: 0,
        refund_deadline_hours: 24,
        cover: 'javascript:alert(1)',
        tiers: [{ name: 'Entry', price_paise: 0, quantity: 10, max_per_order: 2, is_vip: false, perks: [] }],
      }),
    }))
  } finally {
    await db.query("UPDATE profiles SET role='attendee' WHERE id='demo-attendee'")
  }
  assert.equal(hostCoverRes.status, 400)

  assert.equal(safeImageUrl('https://images.example.com/cover.png'), true)
  assert.equal(safeImageUrl('/launch.webp'), true)
  assert.equal(safeImageUrl('data:image/png;base64,iVBORw0KGgo=', true), true)
  assert.equal(safeImageUrl('data:image/svg+xml;base64,PHN2Zz4=', true), false)
})
