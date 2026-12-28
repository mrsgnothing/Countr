import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(
  "create schema auth; create role authenticated; create role anon; grant usage on schema auth to authenticated; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$; insert into auth.users values(gen_random_uuid()),(gen_random_uuid());",
);
await db.exec(readFileSync("database/countr.sql", "utf8"));
const [a, b] = (await db.query("select id from auth.users")).rows;
for (const name of ["countr_groups", "countr_bills"]) {
  await db.exec(
    "set role authenticated; set test.uid='" +
      a.id +
      "'; insert into " +
      name +
      '(title,payload) values(\'Dinner\',\'{"people":["A"],"items":[]}\');',
  );
  assert.equal((await db.query("select * from " + name)).rows.length, 1);
  await db.exec("set test.uid='" + b.id + "'");
  assert.equal((await db.query("select * from " + name)).rows.length, 0);
  for (const statement of [
    "update " + name + " set title='Changed'",
    "delete from " + name,
  ]) {
    assert.equal((await db.query(statement + " returning id")).rows.length, 0);
  }
  await db.exec("set test.uid='" + a.id + "'");
  assert.equal(
    (await db.query("update " + name + " set title='Lunch' returning title"))
      .rows[0].title,
    "Lunch",
  );
  assert.equal(
    (await db.query("delete from " + name + " returning id")).rows.length,
    1,
  );
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select * from " + name), { code: "42501" });
  await db.exec("reset role");
  console.log(name, "passed");
}
await db.close();
