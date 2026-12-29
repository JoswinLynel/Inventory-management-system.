// Storage. Postgres when DATABASE_URL is set (Neon, Supabase, any Postgres), otherwise an embedded one in ./data for local use.
const SCHEMA = `
create table if not exists docs (
  coll text not null, id text not null, data jsonb not null, at bigint not null default 0,
  primary key (coll, id));
create index if not exists docs_recent on docs (coll, at desc);
create table if not exists blobs (id text primary key, mime text not null, bytes bytea not null);
alter table docs enable row level security;
alter table blobs enable row level security;`;
// Row level security has no policies on purpose: on Supabase it keeps the public API away from these tables.
// The app connects as the owner of the tables, which is not affected.

const ops = q => ({
  list: async coll => (await q('select data from docs where coll=$1 order by at, id', [coll])).rows.map(r => r.data),
  recent: async (coll, n) => (await q('select data from docs where coll=$1 order by at desc limit $2', [coll, n])).rows.map(r => r.data),
  get: async (coll, id) => (await q('select data from docs where coll=$1 and id=$2', [coll, String(id ?? '')])).rows[0]?.data ?? null,
  put: async (coll, x) => { await q(`insert into docs (coll,id,data,at) values ($1,$2,$3::jsonb,$4)
    on conflict (coll,id) do update set data=excluded.data`, [coll, x.id, JSON.stringify(x), x.createdAt ?? x.at ?? 0]); },
  del: async (coll, id) => { await q('delete from docs where coll=$1 and id=$2', [coll, id]); },
  putBlob: async (id, mime, bytes) => { await q(`insert into blobs (id,mime,bytes) values ($1,$2,$3)
    on conflict (id) do update set mime=excluded.mime, bytes=excluded.bytes`, [id, mime, bytes]); },
  getBlob: async id => { const r = (await q('select mime,bytes from blobs where id=$1', [String(id)])).rows[0]; return r ? { mime: r.mime, bytes: Buffer.from(r.bytes) } : null; },
  delBlob: async id => { await q('delete from blobs where id=$1', [id]); },
});
// Writers take turns, so two people changing the same count can never overwrite each other.
const LOCK = 'select pg_advisory_xact_lock(740021)';

export async function openStore({ url, dir } = {}) {
  if (url) {
    const { default: pg } = await import('pg');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) || /sslmode=disable/.test(url);
    const pool = new pg.Pool({ connectionString: url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''),
      ssl: local ? false : { rejectUnauthorized: process.env.DB_SSL_NO_VERIFY !== '1' }, max: 3, idleTimeoutMillis: 10000 });
    await pool.query(`${LOCK};${SCHEMA}`); // two copies of the app starting at once would block each other
    return { async tx(fn, light) {
      const c = await pool.connect();
      try {
        await c.query('begin'); if (!light) await c.query(LOCK);
        const r = await fn(ops((t, p) => c.query(t, p))); await c.query('commit'); return r;
      } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
    }, close: () => pool.end() };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(dir); await db.exec(SCHEMA);
  return { tx: fn => db.transaction(t => fn(ops((q, p) => t.query(q, p)))), close: () => db.close() };
}
