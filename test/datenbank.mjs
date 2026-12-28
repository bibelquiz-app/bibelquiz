// Lokale Postgres-Datenbank mit dem Nötigsten von Supabase (Rollen, auth.users, auth.uid()).
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const sql = (name) => fs.readFileSync(new URL(`../supabase/${name}.sql`, import.meta.url), 'utf8');

export async function openDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role supabase_auth_admin; create role chef createrole;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.sub', true), '')::uuid $$;
    grant usage on schema auth to public; grant all on auth.users to supabase_auth_admin, chef;
    grant create on database postgres to chef; grant all on schema public to chef; grant usage on schema public to anon, authenticated;
    alter default privileges for role chef in schema public grant execute on functions to anon, authenticated;
    set role chef;`);
  // Wie bei Supabase ohne Superuser-Rechte ausführen.
  await db.exec(sql('datenbank'));
  await db.exec('reset role');
  return {
    db,
    samples: () => db.exec(sql('beispielfragen')),
    query: async (text, params) => (await db.query(text, params)).rows,
    addUser: (email, name) => db.transaction(async (tx) => {
      await tx.exec('set local role supabase_auth_admin');
      return (await tx.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [email, { name }])).rows[0].id;
    }),
    rpc: (sub, name, args = {}) => db.transaction(async (tx) => {
      if (!/^\w+$/.test(name) || !Object.keys(args).every((k) => /^\w+$/.test(k))) throw new Error('Ungültiger Name');
      await tx.query(`select set_config('request.sub', $1, true)`, [sub ?? '']);
      await tx.exec(`set local role ${sub ? 'authenticated' : 'anon'}`);
      const list = Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join(', ');
      return (await tx.query(`select public.${name}(${list}) as r`, Object.values(args))).rows[0].r;
    }),
  };
}
