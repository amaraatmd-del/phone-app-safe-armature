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
  create table auth.sessions (id int, user_id uuid);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated; grant all on storage.objects to anon, authenticated;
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
    const id = await order(A, [item(2, 200)]);
    assert.equal((await as(B, 'select * from orders')).length, 0);
    await assert.rejects(as(A, 'select receive_order($1)', [id]), /боломжгүй/);
    await assert.rejects(as(A, 'select decide_order($1,true)', [id]), /менежер/);
    await as(ADMIN, 'select decide_order($1,true)', [id]);
    assert.equal(await qty(2), 0);
    await assert.rejects(as(B, 'select receive_order($1)', [id]), /боломжгүй/);
    await as(A, 'select receive_order($1)', [id]);
    assert.equal(await qty(2), 200);
    await assert.rejects(as(A, 'select receive_order($1)', [id]), /боломжгүй/);
    assert.equal(await qty(2), 200);
  },
  'захиалга зөвхөн бүтэн боодлоор: 6, 7 мм 200, 8, 10 мм 100, 12 мм 50 м': async () => {
    const count = async () => Number((await db.query('select count(*) n from orders')).rows[0].n);
    const before = await count();
    for (const [p, bad, len] of [[1, 100, 200], [2, 250, 200], [3, 30, 100], [4, 150.5, 100], [5, 20, 50]]) {
      await assert.rejects(order(A, [item(p, bad)]), new RegExp(`бүтэн боодлоор захиална: 1 боодол = ${len} м`));
      await assert.rejects(order(ADMIN, [item(p, len), item(p === 5 ? 1 : 5, p === 5 ? 100 : 20)]), /бүтэн боодлоор/);
    }
    assert.equal(await count(), before);
    const id = await order(A, [item(1, 400), item(3, 100), item(5, 150)]);
    await as(A, 'select cancel_order($1)', [id]);
    await db.query('delete from order_items where order_id=$1', [id]); await db.query('delete from orders where id=$1', [id]);
  },
  'татгалзсан, цуцалсан захиалгыг хүлээн авахгүй': async () => {
    const r = await order(A, [item(2, 200)]);
    await as(ADMIN, `select decide_order($1,false,'байхгүй')`, [r]);
    const c = await order(A, [item(2, 200)]);
    await assert.rejects(as(B, 'select cancel_order($1)', [c]), /боломжгүй/);
    await as(A, 'select cancel_order($1)', [c]);
    await assert.rejects(as(ADMIN, 'select decide_order($1,true)', [c]), /шийдэгдсэн/);
    for (const id of [r, c]) await assert.rejects(as(A, 'select receive_order($1)', [id]), /боломжгүй/);
    assert.equal(await qty(2), 200);
  },
  'эрхийг нь хассан ажилтан юу ч харахгүй': async () => {
    await as(ADMIN, 'select set_staff($1,$2,$3,$4)', [A, 'Бат', 'new', null]);
    for (const t of ['stock', 'sales', 'orders']) assert.equal((await as(A, `select * from ${t}`)).length, 0);
  },
  'бүртгүүлэхэд нэр цэгцлэгдэж, имэйл хадгалагдаж, эрхгүй эхэлнэ; нэрээр нэвтрэх функц байхгүй': async () => {
    const add = (n, email, pw) => db.query(
      `insert into auth.users values ($1,null,'{"full_name":" Дорж   Сараа ","phone":"99887766","role":"admin"}',$2,extensions.crypt($3,extensions.gen_salt('bf',4)))`,
      [`00000000-0000-0000-0000-0000000000${n}`, email, pw]);
    await add(11, 's1@x.mn', 'password-1'); await add(12, 's2@x.mn', 'password-2');
    const { rows } = await db.query(`select full_name, phone, email, role from profiles where email='s1@x.mn'`);
    assert.deepEqual(rows, [{ full_name: 'Дорж Сараа', phone: '99887766', email: 's1@x.mn', role: 'new' }]);
    await assert.rejects(as(null, `select login_email('Дорж Сараа','password-1')`, [], 'anon'), /does not exist/);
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
  'үнэ: 1 м-ийн үнэ, НӨАТ 10%, хуучин борлуулалтын дүн үнэ солиход хөдлөхгүй': async () => {
    const { rows } = await db.query('select diameter_mm d, price_per_m::float p from products order by d');
    assert.deepEqual(rows.map((r) => [r.d, r.p]), [[6, 600], [7, 900], [8, 1300], [10, 1800], [12, 2300]]);
    for (const p of [1, 3]) await as(ADMIN, 'select set_stock(2,$1,1000)', [p]);
    const sell = async (items, vat) => {
      const id = (await as(B, `select record_sale($1,2,$2::jsonb,'',$3) id`, [crypto.randomUUID(), JSON.stringify(items), vat]))[0].id;
      return (await db.query('select id, vat, amount::int a, vat_amount::int v from sales where id=$1', [id])).rows[0];
    };
    const one = await sell([item(1, 1)], true);
    assert.deepEqual([one.vat, one.a, one.v], [true, 600, 60]);
    const two = await sell([item(1, 200), item(3, 5.5)], false);
    assert.deepEqual([two.vat, two.a, two.v], [false, 127150, 0]);
    await assert.rejects(sell([item(1, 1)], null), /НӨАТ/);
    await db.query('update products set price_per_m = 700 where id = 1');
    assert.equal((await db.query('select amount::int a from sales where id=$1', [one.id])).rows[0].a, 600);
    await db.query('update products set price_per_m = 600 where id = 1');

    const report = async (uid, period) => (await as(uid, 'select sales_report($1) r', [period]))[0].r;
    const total = (r, key) => r.rows.reduce((n, x) => n + x[key], 0);
    const three = (await as(ADMIN, `select record_sale($1,2,$2::jsonb,'',false) id`, [crypto.randomUUID(), JSON.stringify([item(1, 10)])]))[0].id;
    // Борлуулагч зөвхөн өөрийнхөө, менежер бүгдийн дүнг харна.
    const own = await report(B, 'day');
    assert.deepEqual([own.rows.length, total(own, 'count'), total(own, 'amount'), total(own, 'vatAmount'), own.rows[0].sellerName], [1, 2, 127750, 60, 'Болд']);
    assert.deepEqual(own.items.map((i) => [i.diameter, i.quantity]).sort((x, y) => x[0] - y[0]), [[6, 201], [8, 5.5]]);
    const all = await report(ADMIN, 'day');
    assert.equal(all.rows.filter((r) => r.branchId === 2).reduce((n, r) => n + r.amount, 0), 133750);
    assert.ok(all.rows.some((r) => r.seller === 'x:Бат'));
    // Хугацааны зааг: Улаанбаатарын өдрөөр.
    const move = (d) => db.query(`update sales set created_at = ((now() at time zone 'Asia/Ulaanbaatar')::date - $2::int + time '00:30') at time zone 'Asia/Ulaanbaatar' where id=$1`, [one.id, d]);
    const amounts = async (period) => total(await report(B, period), 'amount');
    await move(0); assert.equal(await amounts('day'), 127750);
    await move(1); assert.equal(await amounts('day'), 127150);
    await move(6); assert.equal(await amounts('week'), 127750); assert.equal((await report(B, 'week')).rows.length, 2);
    await move(7); assert.equal(await amounts('week'), 127150);
    await move(400); assert.equal(await amounts('year'), 127150);
    assert.match((await report(B, 'year')).rows[0].bucket, /^\d{4}-\d{2}-01$/);
    // Бүх хугацаа: хуучин борлуулалт орно, салбараар ялгагдана, борлуулагч мөн л өөрийнхөө дүнг харна.
    assert.equal(await amounts('all'), 127750);
    assert.match((await report(B, 'all')).rows[0].bucket, /^\d{4}-\d{2}-01$/);
    const ever = await report(ADMIN, 'all');
    for (const b of new Set(ever.rows.map((r) => r.branchId))) {
      const want = (await db.query(`select (select sum(amount) from sales where branch_id=$1 and status='done')::float a,
        (select sum(i.quantity) from sale_items i join sales s on s.id=i.sale_id where s.branch_id=$1 and s.status='done')::float q`, [b])).rows[0];
      const of = (list, key) => list.filter((x) => x.branchId === b).reduce((n, x) => n + x[key], 0);
      assert.deepEqual([of(ever.rows, 'amount'), of(ever.items, 'quantity')], [want.a, want.q]);
    }
    // Салбарын дүн: борлуулагч зөвхөн өөрийн салбарын нийтийг, нэргүйгээр харна.
    const branchReport = async (uid) => (await as(uid, `select branch_report('all') r`))[0].r;
    const mineB = (await db.query('select branch_id b from profiles where id=$1', [B])).rows[0].b;
    const branchB = await branchReport(B), branchAll = await branchReport(ADMIN);
    const pick = (r) => r.rows.filter((x) => x.branchId === mineB).reduce((n, x) => n + x.amount, 0);
    assert.ok(branchB.rows.length && branchB.rows.every((x) => x.branchId === mineB && x.seller === '' && x.sellerName === ''));
    assert.ok(branchB.items.every((x) => x.branchId === mineB && x.seller === ''));
    assert.equal(pick(branchB), pick(branchAll));
    assert.ok(pick(branchB) > await amounts('all'));
    assert.deepEqual(branchAll, await report(ADMIN, 'all'));
    await assert.rejects(branchReport(NEW), /эрхгүй/);
    await assert.rejects(as(B, `select report_data('all', true)`), /permission denied/);
    await assert.rejects(as(null, `select branch_report('all')`, [], 'anon'), /permission denied/);
    await as(ADMIN, 'select void_sale($1)', [two.id]);
    assert.equal(await amounts('month'), 0);
    await as(ADMIN, 'select void_sale($1)', [three]);
    await assert.rejects(report(B, 'x'), /Хугацаа/);
    await assert.rejects(report(NEW, 'day'), /эрхгүй/);
  },
  'хувийн мэдээлэл: өөрөө болон менежер л харж, засна': async () => {
    const other = '00000000-0000-0000-0000-000000000009';
    await db.query(`insert into auth.users values ($1,null,'{"full_name":"Дорж Сараа"}','saraa@x.mn','')`, [other]);
    await as(ADMIN, 'select set_staff($1,$2,$3,$4)', [other, 'Дорж Сараа', 'seller', 1]);
    const set = (uid, id, date = '1998-05-12', gender = 'male') => as(uid, 'select set_staff_details($1,$2,$3,$4,$5,$6,$7)', [id, date, gender, ' БЗД ', 'married', 4, 'Ээж']);
    const seen = (uid) => as(uid, 'select user_id, address from staff_details');
    await set(B, B);
    assert.deepEqual(await seen(B), [{ user_id: B, address: 'БЗД' }]);
    assert.equal((await seen(other)).length, 0);
    await assert.rejects(set(other, B), /өөрийн/);
    await assert.rejects(set(NEW, NEW), /өөрийн/);
    await set(ADMIN, other, null);
    assert.equal((await seen(ADMIN)).length, 2);
    await assert.rejects(set(B, B, '2025-01-01'), /огноо/);
    await assert.rejects(set(B, B, '1998-05-12', 'x'), /check/);
    await assert.rejects(as(B, `update staff_details set address='x'`), /permission denied/);
    await assert.rejects(as(null, 'select * from staff_details', [], 'anon'), /permission denied/);
  },
  'нууц үгийг зөвхөн менежер шинэчилнэ, хуучин нэвтрэлт хүчингүй болно': async () => {
    const id = '00000000-0000-0000-0000-000000000009';
    const reset = (uid, target, pw) => as(uid, 'select reset_password($1,$2)', [target, pw]);
    const matches = async (pw) => (await db.query('select encrypted_password = extensions.crypt($2, encrypted_password) ok from auth.users where id=$1', [id, pw])).rows[0].ok;
    await db.query('insert into auth.sessions values (1,$1),(2,$2)', [id, B]);
    await assert.rejects(reset(B, id, 'shine-nuuts'), /менежер/);
    await assert.rejects(reset(null, id, 'shine-nuuts'), /менежер/);
    await assert.rejects(reset(ADMIN, id, '1234567'), /8-аас/);
    await assert.rejects(reset(ADMIN, ADMIN, 'shine-nuuts'), /Өөрийн/);
    await reset(ADMIN, id, 'shine-nuuts');
    assert.equal(await matches('shine-nuuts'), true);
    assert.equal(await matches('buruu-nuuts'), false);
    assert.deepEqual((await db.query('select id from auth.sessions')).rows, [{ id: 2 }]);
  },
  'чат: борлуулагч зөвхөн өөрийн яриаг, менежер бүгдийг; файл, уншаагүй тоо': async () => {
    const other = '00000000-0000-0000-0000-000000000009';
    const send = (uid, seller, body, path = null, type = null, key = crypto.randomUUID()) =>
      as(uid, 'select send_message($1,$2,$3,$4,$5)', [key, seller, body, path, type]);
    const seen = async (uid) => (await as(uid, 'select seller_id, sender_id, body, id from chat_messages order by id'));
    const unread = async (uid, seller) => Number((await as(uid, 'select * from chat_threads()')).find((t) => t.seller_id === seller).unread);
    const key = crypto.randomUUID();
    await send(B, B, ' Сайн уу ', null, null, key); await send(B, B, 'Сайн уу', null, null, key);
    await send(ADMIN, B, 'Сайн'); await send(other, other, 'Нууц');
    assert.deepEqual((await seen(B)).map((m) => m.body), ['Сайн уу', 'Сайн']);
    assert.deepEqual((await seen(other)).map((m) => m.body), ['Нууц']);
    assert.equal((await seen(ADMIN)).length, 3);
    assert.equal((await seen(NEW)).length, 0);
    assert.equal((await as(B, 'select * from chat_threads()')).length, 1);
    assert.equal((await as(NEW, 'select * from chat_threads()')).length, 0);
    assert.deepEqual([await unread(B, B), await unread(ADMIN, B), await unread(ADMIN, other)], [1, 1, 1]);
    await as(ADMIN, 'select mark_read($1,$2)', [B, (await seen(B)).at(-1).id]);
    assert.deepEqual([await unread(B, B), await unread(ADMIN, B), await unread(ADMIN, other)], [1, 0, 1]);
    await assert.rejects(send(B, other, 'x'), /эрхгүй/);
    await assert.rejects(send(NEW, NEW, 'x'), /эрхгүй/);
    await assert.rejects(as(B, 'select mark_read($1,1)', [other]), /эрхгүй/);
    await assert.rejects(send(B, B, '  '), /хоосон/);
    // Файл: зөвхөн өөрийн хавтсанд, байхгүй болон бусдын файлыг хавсаргахгүй.
    const upload = (uid, name, bucket = 'chat') => as(uid, 'insert into storage.objects values ($1,$2)', [bucket, name]);
    await upload(B, `${B}/a.jpg`); await upload(ADMIN, `${B}/b.mp4`); await upload(other, `${other}/c.jpg`);
    await assert.rejects(upload(B, `${other}/x.jpg`), /row-level security/);
    await assert.rejects(upload(B, `${B}/x.jpg`, 'busad'), /row-level security/);
    await assert.rejects(upload(NEW, `${NEW}/x.jpg`), /row-level security/);
    assert.deepEqual((await as(B, 'select name from storage.objects order by name')).map((o) => o.name), [`${B}/a.jpg`, `${B}/b.mp4`]);
    assert.equal((await as(ADMIN, 'select name from storage.objects')).length, 3);
    assert.equal((await as(null, 'select name from storage.objects', [], 'anon')).length, 0);
    await send(B, B, '', `${B}/a.jpg`, 'image');
    await assert.rejects(send(B, B, '', `${B}/baihgui.jpg`, 'image'), /Файл/);
    await assert.rejects(send(B, B, '', `${other}/c.jpg`, 'image'), /Файл/);
    await as(B, 'delete from storage.objects'); assert.equal((await as(ADMIN, 'select name from storage.objects')).length, 3);
    await assert.rejects(as(B, `insert into chat_messages (request_key,seller_id,sender_name,body) values (gen_random_uuid(),$1,'x','x')`, [B]), /permission denied/);
    await assert.rejects(as(B, 'select * from chat_reads'), /permission denied/);
    await assert.rejects(as(null, 'select * from chat_threads()', [], 'anon'), /permission denied/);
    // Бүртгэл хасахад яриа нь устана, менежер хасагдвал мессеж нь үлдэнэ.
    await as(ADMIN, 'select delete_staff($1)', [other]);
    assert.equal((await seen(ADMIN)).length, 3);
  },
};
let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { await fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n', e.message); }
}
process.exit(failed ? 1 : 0);
