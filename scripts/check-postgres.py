"""Concurrent room joins and backup recovery in a disposable local PostgreSQL cluster."""
import json
import os
import re
from pathlib import Path
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / 'supabase/migrations'


def migration(prefix):
    source, = MIGRATIONS.glob(prefix + '_*.sql')
    return source.read_text()


ALICE, BOB, ROOM, OPEN, PROJECT = [
    f'00000000-0000-4000-8000-{n:012}' for n in range(2, 7)
]


def exercise(env, temporary):
    # Never accept a host, login or database URL from a developer's shell.
    client = ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1']

    def sql(statement, db='postgres'):
        return subprocess.run(client + ['-d', db], env=env, input=statement, text=True,
                              check=True, stdout=subprocess.PIPE,
                              timeout=15).stdout.strip()

    def actor(user):
        return f"set role authenticated; set test.uid='{user}';"

    def join(user, code):
        return actor(user) + f"select join_room_with_invite_code('{code}', '{user}');"

    schema, room_join, wrapper = json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {roomFixture} from './scripts/room-fixture.mjs'; console.log(JSON.stringify(roomFixture()))",
    ], cwd=ROOT, text=True))
    sql(schema)
    credits = migration('20260301155259')
    sql(credits[credits.index('CREATE TABLE public.user_credits'):credits.index('ALTER TABLE public.plan_tiers')])
    sql(migration('20251220071759').split('CREATE POLICY "Users can update')[0])
    sql(f"""create table projects(id uuid primary key, user_id uuid);
        grant select on projects, notifications to authenticated;
        insert into projects values ('{PROJECT}', '{ALICE}');
        create table public.user_subscriptions(user_id uuid primary key);
        grant insert, update on user_credits, ai_chat_history, user_subscriptions to authenticated;
        insert into user_credits(user_id,credits_remaining) values ('{ALICE}', 1);
        insert into notifications(user_id,type,title) values ('{ALICE}', 'test', 'Synthetic notice');
        create publication supabase_realtime;""")
    for statement in [migration('20261213150000'), migration('20261213160000'),
                      room_join, migration('20261214100000')]:
        sql(statement)
    sql(wrapper)
    print('Four pending migrations applied to the isolated baseline')
    sql(actor(ALICE) + f"""insert into project_files(project_id,name,path,language,content)
        values ('{PROJECT}','test.js','/test.js','javascript','saved before restore');""")

    def race(first, second, finish='commit'):
        # Keep session one uncommitted until PostgreSQL confirms session two is blocked.
        with subprocess.Popen(client, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                              text=True) as leader:
            try:
                leader.stdin.write('begin; ' + first + '\n')
                leader.stdin.flush()
                assert json.loads(leader.stdout.readline())['success']
                with subprocess.Popen(client + ['-c', second], env=dict(env, PGAPPNAME='second-transaction'),
                                      stdout=subprocess.PIPE, text=True) as follower:
                    try:
                        deadline = time.monotonic() + 5
                        while sql("""select count(*) from pg_stat_activity
                                   where application_name='second-transaction'
                                   and cardinality(pg_blocking_pids(pid)) > 0""") != '1':
                            if follower.poll() is not None or time.monotonic() >= deadline:
                                raise AssertionError('Competing statement did not wait for the first transaction')
                            time.sleep(0.05)
                        leader.communicate(finish + ';\n', timeout=5)
                        assert leader.returncode == 0
                        result = follower.communicate(timeout=5)[0]
                        assert follower.returncode == 0
                        return json.loads(result)
                    finally:
                        if follower.poll() is None:
                            follower.kill()
            finally:
                if leader.poll() is None:
                    leader.kill()

    def reset(capacity=1):
        sql(f"""delete from room_participants;
            update room_invitations set used_count=0;
            update collaboration_rooms set max_participants={capacity} where id='{ROOM}';""")

    def outcome(member, code):
        assert sql('select user_id from room_participants') == member
        assert sql('select invite_code from room_invitations where used_count <> 0') == code
        assert sql('select sum(used_count) from room_invitations') == '1'

    # Direct public joins must serialize with the invitation RPC as well.
    sql(f"""insert into room_invitations(room_id, created_by, invite_code, max_uses)
            select id, created_by, '00000005', 1 from collaboration_rooms where id='{OPEN}'""")
    direct = actor(ALICE) + f"""insert into room_participants(room_id,user_id,role)
              values ('{OPEN}', '{ALICE}', 'member') returning json_build_object('success',true);"""
    result = race(direct, join(BOB, '00000005'))
    assert not result['success'] and 'capacity' in result['error']
    assert sql('select user_id from room_participants') == ALICE
    assert sql('select sum(used_count) from room_invitations') == '0'
    reset()
    first = join(ALICE, '00000003')
    result = race(first, join(BOB, '00000004'))
    assert not result['success'] and 'capacity' in result['error']
    outcome(ALICE, '00000003')
    reset(2)
    result = race(first, join(BOB, '00000003'))
    assert not result['success'] and 'maximum uses' in result['error']
    outcome(ALICE, '00000003')
    reset()
    assert race(first, first)['already_member']
    outcome(ALICE, '00000003')
    reset()
    assert race(first, join(BOB, '00000003'), 'rollback')['success']
    outcome(BOB, '00000003')
    print('Concurrent last seat, last use, duplicate join and rollback passed')

    def reserve(request):
        return f"""set role service_role;
            select json_build_object('success', begin_ai_request('{ALICE}', '{request}') = 'ready');"""

    assert race(reserve(ROOM), reserve(OPEN)) == {'success': False}
    assert sql(f"select ai_request from user_credits where user_id='{ALICE}'") == ROOM
    assert sql(f"""set role service_role;
        select finish_ai_request('{ALICE}', '{ROOM}', '{PROJECT}', 'test', 'reply', 'fixture', 1)""") == '0'
    print('Overlapping AI reservations settled exactly one credit')

    # Exercise the same version predicate as saveRoomSnapshot. This tests
    # PostgreSQL write isolation independently of the hosted room policies.
    initial = migration('20250826022212')
    files = migration('20251220071759')
    sql(re.search(r'CREATE OR REPLACE FUNCTION public\.update_updated_at_column.*?LANGUAGE plpgsql;',
                  initial, re.S)[0])
    sql(re.search(r'CREATE TABLE public\.collaboration_files .*?\);', files, re.S)[0])
    sql(re.search(r'CREATE TRIGGER update_collaboration_files_updated_at.*?;', files, re.S)[0])
    version = sql(f"""insert into collaboration_files(room_id,name,path,content,created_by)
                   values ('{ROOM}','room.js','/room.js','base','{BOB}') returning updated_at::text""")

    def save(content):
        return f"""with written as (
            update collaboration_files set content='{content}'
            where room_id='{ROOM}' and updated_at='{version}' returning id
        ) select json_build_object('success', exists(select 1 from written));"""

    assert race(save('first'), save('stale')) == {'success': False}
    print('Concurrent snapshot rejected the stale writer')

    def check_grants(db):
        assert sql("select has_table_privilege('authenticated','user_credits','update')", db) == 'f'
        assert sql("select has_function_privilege('anon','begin_ai_request(uuid,uuid)','execute')", db) == 'f'
        assert sql("select has_function_privilege('service_role','begin_ai_request(uuid,uuid)','execute')", db) == 't'
        assert sql("select tablename from pg_publication_tables where pubname='supabase_realtime'", db) == 'notifications'
        assert sql(actor(ALICE) + 'select title from notifications', db) == 'Synthetic notice'
        assert sql(actor(BOB) + 'select count(*) from notifications', db) == '0'
        assert sql('select credits_remaining from user_credits', db) == '0'
        assert sql('select count(*) from ai_chat_history', db) == '2'
        assert sql('select content from collaboration_files', db) == 'first'

    check_grants('postgres')
    dump = str(temporary / 'backup.dump')
    subprocess.run(['pg_dump', '-Fc', '-f', dump, 'postgres'], env=env, check=True, timeout=30)
    sql('create database restored')
    subprocess.run(['pg_restore', '--exit-on-error', '-d', 'restored', dump],
                   env=env, check=True, timeout=30)
    check_grants('restored')
    assert sql(actor(ALICE) + 'select content from project_files', 'restored') == 'saved before restore'
    assert sql(actor(BOB) + "update project_files set content='wrong'; select count(*) from project_files",
               'restored') == '0'
    assert sql(actor(ALICE) + 'select content from project_files', 'restored') == 'saved before restore'
    assert sql(actor(BOB) + f"select id from collaboration_rooms where id='{ROOM}'", 'restored') == ROOM
    assert sql(actor(ALICE) + f"select count(*) from collaboration_rooms where id='{ROOM}'", 'restored') == '0'
    assert json.loads(sql(first, 'restored'))['success'] is False
    assert sql('select sum(used_count) from room_invitations', 'restored') == '1'
    print('Fresh database restore, owner-only writes, private membership and invite state passed')


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('PostgreSQL checks need Python assertions enabled')
    with tempfile.TemporaryDirectory(prefix='tnc-pg-') as path:
        folder = Path(path)
        local = dict(PATH=os.environ['PATH'], LC_ALL='C', PGHOST=path, PGUSER='postgres',
                     PGDATA=str(folder / 'cluster'), PGCONNECT_TIMEOUT='4',
                     PGOPTIONS='-c statement_timeout=10000 -c idle_in_transaction_session_timeout=15000')
        subprocess.run(['initdb', '-U', 'postgres', '-E', 'UTF8', '--auth-local=trust',
                        '--auth-host=reject'], env=local, stdout=subprocess.DEVNULL, check=True)
        subprocess.run(['pg_ctl', '-l', str(folder / 'server.log'), '-o',
                        f"-c listen_addresses='' -k '{path}' -c jit=off -c wal_level=logical", '-w', 'start'],
                       env=local, check=True)
        try:
            exercise(local, folder)
        finally:
            subprocess.run(['pg_ctl', '-m', 'fast', '-w', 'stop'], env=local, check=True)
