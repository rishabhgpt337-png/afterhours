import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localDb } from '../lib/db'
import {
  consecutiveRewardMonths, eligibleRewardEvents, hostRewardSummary, pointsForEvent,
  redeemHostReward, refreshHostRewards, resolveRewardRedemption,
} from '../lib/host-rewards'

test('reward limits and month boundaries', () => {
  assert.equal(pointsForEvent(2, 9), 0)
  assert.equal(pointsForEvent(3, 90), 71)
  assert.equal(pointsForEvent(50_000, 80), 200)
  assert.equal(pointsForEvent(3, -1), 56)
  assert.deepEqual(consecutiveRewardMonths(['2024-12','2025-01','2025-01','2025-03','2025-04']), ['2025-01','2025-04'])
})

test('reward settlement, reversals, stock, idempotency and approval use only verified evidence', async t => {
  const db = await localDb(true)
  t.after(async () => { await db.close?.() })
  const host = 'r-host'
  const refresh = () => refreshHostRewards(db, host)
  const summary = () => hostRewardSummary(db, host)
  await db.query(`INSERT INTO profiles (id,role,display_name,is_verified)
    VALUES ('r-host','host','Organizer',true),('r-admin','admin','Reviewer',true),
           ('r-a','attendee','A',true),('r-b','attendee','B',true),('r-c','attendee','C',true),
           ('r-d','attendee','D',false),('r-e','attendee','E',true)`)
  await db.query(`INSERT INTO events (id,organizer_id,title,slug,description,cover,starts_at,ends_at,
      venue_name,venue_address,area,category,max_capacity,status)
    SELECT id,'r-host',id,id,'','',start_date,start_date + interval '4 hours','','','','nightclub',30,status
    FROM (VALUES ('r-dec','2022-12-12 13:00Z'::timestamptz,'completed'),
                 ('r-jan','2023-01-22 13:00Z','completed'),
                 ('r-unfinished','2023-01-05 13:00Z','published'),
                 ('r-recent',now() - interval '5 hours','completed')) v(id,start_date,status)`)
  await db.query(`INSERT INTO orders(id,event_id,user_id,status)
    SELECT e.id || p.id,e.id,p.id,'confirmed' FROM events e CROSS JOIN profiles p
    WHERE e.id IN ('r-dec','r-jan','r-unfinished','r-recent') AND p.id IN ('r-a','r-b','r-c','r-d','r-host')`)
  await db.query(`INSERT INTO tickets(id,order_id,event_id,attendee_name,qr_code,status,checked_in_at,checked_in_by)
    SELECT o.id || n,o.id,e.id,'Guest',o.id || n,'checked_in',e.starts_at,'r-host'
    FROM orders o JOIN events e ON e.id=o.event_id CROSS JOIN generate_series(1,2) n
    WHERE e.organizer_id='r-host'`)
  await db.query(`INSERT INTO reviews(id,event_id,user_id,rating)
    VALUES ('r1','r-dec','r-a',4),('r3','r-dec','r-b',3),
           ('r4','r-dec','r-e',5),('r5','r-dec','r-d',5)`)
  assert.deepEqual((await eligibleRewardEvents(db,host)).map(e => [e.id,e.attendee_count,e.verified_review_count]),
    [['r-dec',3,1],['r-jan',3,0]])
  await assert.rejects(refreshHostRewards(db,'r-a'), /active hosts/)
  assert.equal(await refresh(),142)
  assert.equal(await refresh(),0)
  assert.equal((await summary()).ledger.length,3)
  await db.query(`INSERT INTO host_reward_catalog(id,title,cost_points,stock_remaining,active)
    VALUES ('test-item','Fixture',100,2,true),('disabled','Disabled',1,1,false)`)
  const request = (key: string) => redeemHostReward(db,host,'test-item',key,100)
  await assert.rejects(redeemHostReward(db,host,'disabled','disabled',1), /unavailable/)
  await assert.rejects(redeemHostReward(db,host,'test-item','stale',90), /cost changed/)
  const first = await request('first')
  assert.equal((await request('first')).id,first.id)
  await assert.rejects(request('second'), /Not enough points/)
  await assert.rejects(resolveRewardRedemption(db,host,first.id,'cancelled'), /administrator/)
  assert.equal((await summary()).catalogue[0].stock_remaining,1)
  await db.query("UPDATE orders SET status='refunded' WHERE id='r-decr-c'")
  await assert.rejects(resolveRewardRedemption(db,'r-admin',first.id,'fulfilled'), /Eligibility changed/)
  assert.equal(await refresh(),-86)
  assert.equal(await refresh(),0)
  assert.equal((await summary()).balance,-44)
  for (let i=0;i<2;i++) await resolveRewardRedemption(db,'r-admin',first.id,'cancelled')
  const after = await summary()
  assert.equal(after.catalogue[0].stock_remaining,2)
  assert.equal(after.balance,56)
  assert.equal(after.earned,56)
  assert.equal(after.consistencyAwards,0)
  assert.equal(after.completedEvents,1)
  await db.query("UPDATE orders SET status='confirmed' WHERE id='r-decr-c'")
  assert.equal(await refresh(),86)
  await db.query("UPDATE events SET status='cancelled' WHERE id='r-jan'")
  await assert.rejects(request('third'), /Not enough points/)
  assert.equal(await refresh(),-81)
  assert.equal((await summary()).balance,61)
})
