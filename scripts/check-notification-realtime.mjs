import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  const sql = readFileSync(new URL('../supabase/migrations/20261214100000_notification_realtime.sql', import.meta.url), 'utf8');
  await db.exec(`
    CREATE TABLE public.notifications (id uuid PRIMARY KEY, user_id uuid NOT NULL);
    ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
    CREATE PUBLICATION supabase_realtime;
  `);
  for (let run = 0; run < 2; run++) {
    await db.exec(sql);
    const { rows } = await db.query(`
      SELECT tablename, rowsecurity FROM pg_publication_tables
      JOIN pg_tables USING (schemaname, tablename)
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public'
    `);
    assert.deepEqual(rows, [{ tablename: 'notifications', rowsecurity: true }]);
  }
  console.log('Notification publication and repeat migration passed');
} finally {
  await db.close();
}
