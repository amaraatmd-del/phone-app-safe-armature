// Migration-ийг жинхэнэ Postgres (PGlite) дээр ажиллуулж эрх, захиалгын урсгалыг шалгана.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const db = new PGlite({ extensions: { pgcrypto } });
// Supabase-ийн auth орчныг дуурайна.
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema extensions; create extension pgcrypto schema extensions;
  create table auth.users (id uuid primary key, phone text, raw_user_meta_data jsonb, email text, encrypted_password text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const migrations = new URL('../migrations/', import.meta.url);
for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(new URL(file, migrations), 'utf8'));

const [A, B, ADMIN, NEW] = [1, 2, 3, 4].map((n) => `00000000-0000-0000-0000-00000000000${n}`);
await db.query(
  `insert into auth.users values ($1,'97699112233','{}'),($2,null,'{"full_name":"Bold","role":"admin"}'),($3,null,null),($4,null,null)`,
  [A, B, ADMIN, NEW],
);
await db.query(`update profiles set role='admin' where id=$1`, [ADMIN]);

async function as(uid, sql, params = [], role = 'authenticated') {
  await db.exec(`set request.uid='${uid ?? ''}'; set role ${role}`);
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec(`reset role; set request.uid=''`);
  }
}
const call = (fn) => (uid, items, branch = 1, key = crypto.randomUUID()) =>
  as(uid, `select ${fn}($1,$2,$3::jsonb,'') id`, [key, branch, JSON.stringify(items)]).then((r) => r[0].id);
const sale = call('record_sale');
const order = call('create_order');
const item = (product_id, quantity) => ({ product_id, quantity });
const qty = async (p, b = 1) =>
  Number((await db.query(`select quantity q from stock where branch_id=$2 and product_id=$1`, [p, b])).rows[0].q);
const status = async (id, t = 'orders') => (await db.query(`select status from ${t} where id=$1`, [id])).rows[0].status;

const tests = {
  'боодлын урт: 6, 7 мм 200 м; 8, 10 мм 100 м; 12 мм 50 м': async () => {
    const { rows } = await db.query('select diameter_mm d, length_m::float l from products order by d');
    assert.deepEqual(rows.map((r) => [r.d, r.l]), [[6, 200], [7, 200], [8, 100], [10, 100], [12, 50]]);
  },
  'шинэ хүн эрх авах хүртэл юу ч харахгүй, metadata-гаар менежер болохгүй': async () => {
    for (const t of ['branches', 'products', 'stock']) assert.equal((await as(B, `select * from ${t}`)).length, 0);
    const own = await as(B, 'select role from profiles');
    assert.deepEqual(own, [{ role: 'new' }]);
    await assert.rejects(sale(B, [item(1, 1)]), /өөрийн салбарт/);
  },
  'зөвхөн менежер эрх өгнө, өөрийнхөө эрхийг солихгүй': async () => {
    const q = 'select set_staff($1,$2,$3,$4)';
    await assert.rejects(as(A, q, [A, 'Бат', 'admin', null]), /менежер/);
    await assert.rejects(as(ADMIN, q, [ADMIN, '', 'new', null]), /Өөрийн/);
    await assert.rejects(as(ADMIN, q, [A, 'Бат', 'seller', null]), /Салбар/);
    await as(ADMIN, q, [A, 'Бат', 'seller', 1]);
    await as(ADMIN, q, [B, 'Болд', 'seller', 2]);
    assert.equal((await as(A, 'select * from branches')).length, 8);
    assert.equal((await as(A, 'select * from profiles')).length, 1);
  },
  'салбарын мэдээллийг зөвхөн менежер засна, борлуулагчийн нэр ажилтнуудад харагдана': async () => {
    const q = 'select set_branch($1,$2,$3,$4,$5)';
    await assert.rejects(as(A, q, [1, 'X', '', '', '']), /менежер/);
    await assert.rejects(as(ADMIN, q, [1, ' ', '', '', '']), /нэр/);
    await assert.rejects(as(ADMIN, q, [99, 'X', '', '', '']), /олдсонгүй/);
    await as(ADMIN, q, [1, ' Төв ', 'Хаяг', '99112233', '09:00-18:00']);
    assert.deepEqual(await as(A, 'select name, address, phone, hours from branches where id=1'),
      [{ name: 'Төв', address: 'Хаяг', phone: '99112233', hours: '09:00-18:00' }]);
    assert.deepEqual(await as(B, 'select * from branch_sellers()'),
      [{ branch_id: 1, seller_name: 'Бат' }, { branch_id: 2, seller_name: 'Болд' }]);
    assert.equal((await as(NEW, 'select * from branch_sellers()')).length, 0);
    await assert.rejects(as(null, 'select * from branch_sellers()', [], 'anon'), /permission denied/);
  },
  'салбарын зураг: менежер бүгдийг, борлуулагч зөвхөн өөрийнхийг солино, ажилтан бүр харна': async () => {
    const q = 'select set_branch_photo($1,$2)', img = 'data:image/jpeg;base64,AAAA';
    await as(A, q, [1, img]);
    await assert.rejects(as(A, q, [2, img]), /өөрийн салбарын/);
    await as(ADMIN, q, [2, img]);
    for (const bad of ['https://x.mn/a.jpg', 'data:image/svg+xml;base64,AAAA', img + 'A'.repeat(500000)]) await assert.rejects(as(A, q, [1, bad]), /check/);
    assert.equal((await as(B, 'select * from branch_photos')).length, 2);
    assert.equal((await as(NEW, 'select * from branch_photos')).length, 0);
    await assert.rejects(as(null, 'select * from branch_photos', [], 'anon'), /permission denied/);
    const at = async () => (await db.query('select photo_at t from branches where id=1')).rows[0].t.getTime();
    const before = await at(); await new Promise((r) => setTimeout(r, 5)); await as(A, q, [1, img + 'AAAA']);
    assert.ok(await at() > before);
  },
  'нэвтрээгүй хүн юу ч уншихгүй': async () => {
    for (const t of ['branches', 'stock', 'orders', 'sales', 'profiles'])
      await assert.rejects(as(null, `select * from ${t}`, [], 'anon'), /permission denied/);
  },
  'хүснэгт болон дотоод функцийг шууд ашиглаж чадахгүй': async () => {
    for (const q of [`update profiles set role='admin'`, `update stock set quantity=99`, `delete from sales`, `insert into orders(branch_id) values(1)`, `select add_stock(1,1,100)`])
      await assert.rejects(as(A, q), /permission denied/);
    await assert.rejects(as(A, 'select set_stock(1,1,5)'), /менежер/);
  },
  'борлуулалт үлдэгдлээс хасна, давхар илгээвэл нэг л удаа': async () => {
    await as(ADMIN, 'select set_stock(1,1,120)');
    const key = crypto.randomUUID();
    const id = await sale(A, [item(1, 24), item(1, 5.5)], 1, key);
    assert.equal(await qty(1), 90.5);
    assert.equal(await sale(A, [item(1, 24), item(1, 5.5)], 1, key), id);
    assert.equal(await qty(1), 90.5);
  },
  'өөр салбараас зарж чадахгүй, өөр салбарын борлуулалт харагдахгүй': async () => {
    await assert.rejects(sale(A, [item(1, 1)], 2), /өөрийн салбарт/);
    assert.equal((await as(B, 'select * from sales')).length, 0);
    assert.equal((await as(B, 'select * from sale_items')).length, 0);
    assert.equal((await as(A, 'select * from sale_items')).length, 1);
  },
  'үлдэгдэл хүрэхгүй бол бүхэлдээ буцна': async () => {
    await assert.rejects(sale(A, [item(1, 1), item(2, 1)]), /Ø7 /);
    assert.equal(await qty(1), 90.5);
    assert.equal((await as(A, 'select * from sales')).length, 1);
  },
  'буруу тоо хүлээж авахгүй': async () => {
    for (const fn of [sale, order]) {
      for (const q of [0, -1, 0.001, null, 'NaN', 1000001]) await assert.rejects(fn(A, [item(1, q)]), /Тоо хэмжээ/);
      await assert.rejects(fn(A, []), /сонгоно/);
    }
    await assert.rejects(sale(A, [item(999, 1)]), /олдсонгүй/);
    await assert.rejects(order(A, [item(999, 1)]), /foreign key/);
  },
  'менежер борлуулалт буцаахад үлдэгдэл нэг удаа сэргэнэ': async () => {
    const id = await sale(A, [item(1, 10)]);
    await assert.rejects(as(A, 'select void_sale($1)', [id]), /менежер/);
    await as(ADMIN, 'select void_sale($1)', [id]);
    await assert.rejects(as(ADMIN, 'select void_sale($1)', [id]), /боломжгүй/);
    assert.equal(await qty(1), 90.5);
    assert.equal(await status(id, 'sales'), 'voided');
  },
  'захиалга: батлахад биш, хүлээн авахад үлдэгдэл нэг удаа нэмэгдэнэ': async () => {
    const id = await order(A, [item(2, 36)]);
    assert.equal((await as(B, 'select * from orders')).length, 0);
    await assert.rejects(as(A, 'select receive_order($1)', [id]), /боломжгүй/);
    await assert.rejects(as(A, 'select decide_order($1,true)', [id]), /менежер/);
    await as(ADMIN, 'select decide_order($1,true)', [id]);
    assert.equal(await qty(2), 0);
    await assert.rejects(as(B, 'select receive_order($1)', [id]), /боломжгүй/);
    await as(A, 'select receive_order($1)', [id]);
    assert.equal(await qty(2), 36);
    await assert.rejects(as(A, 'select receive_order($1)', [id]), /боломжгүй/);
    assert.equal(await qty(2), 36);
  },
  'татгалзсан, цуцалсан захиалгыг хүлээн авахгүй': async () => {
    const r = await order(A, [item(2, 1)]);
    await as(ADMIN, `select decide_order($1,false,'байхгүй')`, [r]);
    const c = await order(A, [item(2, 1)]);
    await assert.rejects(as(B, 'select cancel_order($1)', [c]), /боломжгүй/);
    await as(A, 'select cancel_order($1)', [c]);
    await assert.rejects(as(ADMIN, 'select decide_order($1,true)', [c]), /шийдэгдсэн/);
    for (const id of [r, c]) await assert.rejects(as(A, 'select receive_order($1)', [id]), /боломжгүй/);
    assert.equal(await qty(2), 36);
  },
  'эрхийг нь хассан ажилтан юу ч харахгүй': async () => {
    await as(ADMIN, 'select set_staff($1,$2,$3,$4)', [A, 'Бат', 'new', null]);
    for (const t of ['stock', 'sales', 'orders']) assert.equal((await as(A, `select * from ${t}`)).length, 0);
  },
  'нэр, нууц үг зөв үед л имэйл буцаана, ижил нэртэй хүмүүс андуурагдахгүй': async () => {
    const add = (n, email, pw) => db.query(
      `insert into auth.users values ($1,null,'{"full_name":" Дорж   Сараа ","phone":"99887766","role":"admin"}',$2,extensions.crypt($3,extensions.gen_salt('bf',4)))`,
      [`00000000-0000-0000-0000-0000000000${n}`, email, pw]);
    await add(11, 's1@x.mn', 'password-1'); await add(12, 's2@x.mn', 'password-2');
    const login = async (name, pw) => (await as(null, 'select login_email($1,$2) e', [name, pw], 'anon'))[0].e;
    assert.equal(await login('дорж сараа', 'password-1'), 's1@x.mn');
    assert.equal(await login(' Дорж  Сараа', 'password-2'), 's2@x.mn');
    for (const [n, p] of [['Дорж Сараа', 'буруу'], ['Байхгүй Хүн', 'password-1'], ['', 'x'], [null, null], ['Bold', '']]) assert.equal(await login(n, p), null);
    const { rows } = await db.query(`select full_name, phone, email, role from profiles where email='s1@x.mn'`);
    assert.deepEqual(rows, [{ full_name: 'Дорж Сараа', phone: '99887766', email: 's1@x.mn', role: 'new' }]);
  },
  '10 удаа буруу оролдвол 15 минут түгжигдэнэ': async () => {
    const login = async (pw) => (await as(null, 'select login_email($1,$2) e', ['Дорж Сараа', pw], 'anon'))[0].e;
    assert.equal(await login('password-1'), 's1@x.mn');
    for (let i = 0; i < 10; i++) assert.equal(await login('буруу'), null);
    assert.equal(await login('password-1'), null);
    await db.query(`update login_attempts set since = now() - interval '16 minutes'`);
    assert.equal(await login('password-1'), 's1@x.mn');
    await assert.rejects(as(A, 'select * from login_attempts'), /permission denied/);
  },
  'профайл зураг: өөрийнхөө болон админд харагдана': async () => {
    const ok = 'data:image/jpeg;base64,AAAA';
    await as(A, 'select set_photo($1)', [ok]);
    for (const bad of ['https://x.mn/a.jpg', 'data:image/svg+xml;base64,AAAA', ok + 'A'.repeat(80000)]) await assert.rejects(as(A, 'select set_photo($1)', [bad]), /check/);
    assert.equal((await as(A, 'select * from profile_photos')).length, 1);
    assert.equal((await as(B, 'select * from profile_photos')).length, 0);
    assert.equal((await as(ADMIN, 'select * from profile_photos')).length, 1);
  },
  'бүртгэлийг зөвхөн админ хасна, борлуулалтын түүх үлдэнэ': async () => {
    const q = 'select delete_staff($1)';
    await assert.rejects(as(B, q, [A]), /менежер/);
    await assert.rejects(as(ADMIN, q, [ADMIN]), /Өөрийн/);
    const before = (await db.query('select count(*)::int n from sales')).rows[0].n;
    await as(ADMIN, q, [A]);
    await assert.rejects(as(ADMIN, q, [A]), /олдсонгүй/);
    assert.equal((await db.query('select * from profiles where id=$1', [A])).rows.length, 0);
    assert.equal((await db.query('select * from profile_photos')).rows.length, 0);
    const { rows } = await db.query('select count(*)::int n, count(user_id)::int u, min(user_name) name from sales');
    assert.deepEqual(rows, [{ n: before, u: 0, name: 'Бат' }]);
    assert.equal((await as(A, 'select * from stock')).length, 0);
  },
};
let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { await fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n', e.message); }
}
process.exit(failed ? 1 : 0);
