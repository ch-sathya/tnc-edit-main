import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { roomFixture, alice, bob, privateRoom, openRoom } from './room-fixture.mjs';

const db = new PGlite();
const signIn = user => db.query("select set_config('test.uid', $1, false)", [user]);
async function join(code, user) {
  return (await db.query('select public.join_room_with_invite_code($1,$2) as result', [code, user])).rows[0].result;
}
try {
  for (const statement of roomFixture()) await db.exec(statement);
  await db.exec('set role authenticated');
  await signIn(alice);
  const direct = (room, user, role) => db.query('insert into public.room_participants(room_id,user_id,role) values ($1,$2,$3)', [room,user,role]);
  await assert.rejects(direct(privateRoom, alice, 'member'), {code:'42501'});
  await assert.rejects(direct(openRoom, alice, 'owner'), {code:'42501'});
  await direct(openRoom, alice, 'member');
  assert.equal((await join('00000003',bob)).success, false);
  assert.match((await join('00000001',alice)).error, /expired/);
  assert.match((await join('00000002',alice)).error, /maximum uses/);
  assert.equal((await join('00000003',alice)).already_member,false);
  assert.equal((await join('00000003',alice)).already_member,true);
  assert.equal((await db.query('select id from collaboration_rooms where id=$1',[privateRoom])).rows.length,1);
  await signIn(bob);
  assert.match((await join('00000003',bob)).error, /maximum uses/);
  assert.match((await join('00000004',bob)).error, /capacity/);
  await assert.rejects(direct(openRoom,bob,'member'),{code:'23514'});
  await db.exec('reset role');
  assert.equal((await db.query('select sum(used_count)::int as uses from room_invitations')).rows[0].uses,1);
  console.log('Room identity, role, membership, expiration, capacity and single-use checks passed.');
} finally {
  await db.close();
}
