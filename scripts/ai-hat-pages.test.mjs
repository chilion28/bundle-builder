import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectJobs } from './ai-hat-orders.mjs';
import { collectPrints } from './ai-hat-verify.mjs';
import { getJobs } from './ai-hat-core.mjs';

const page = (nodes, cursor = null) => ({
  edges: nodes.map(node => ({ node })),
  pageInfo: { hasNextPage: cursor !== null, endCursor: cursor },
});

for (const count of [1, 25, 26, 37, 75, 127, 301]) {
  test('mixed order of ' + count + ' lines across exporter, server and verifier', async t => {
    const art = [1, 26, 37, 76, 127, 301].filter(i => i <= count);
    const rows = Array.from({ length: count }, (_, index) => {
      const i = index + 1;
      const key = art.includes(i) || i === 25 ? (i === 26 ? '_Artwork URL' : '_Artwork Print') : 'Custom Text';
      return { id: String(i), title: 'Hat', quantity: 4, currentQuantity: i === 25 ? 0 : 2,
        customAttributes: [{ key, value: 'https://example.invalid/' + i }] };
    });
    const id = 'gid://shopify/Order/1';
    let requests = 0;
    async function gql(query, { id: target, after }) {
      requests++;
      assert.match(query, /currentQuantity/);
      assert.match(query, /hasNextPage endCursor/);
      if (!target) {
        return { orders: page([{ id, createdAt: new Date().toISOString(),
          lineItems: page(rows.slice(0,25), count > 25 ? '25' : null) }]) };
      }
      assert.equal(target, id);
      const start = Number(after);
      return { order: { id, lineItems: page(rows.slice(start,start+50), count > start+50 ? String(start+50) : null) } };
    }
    process.env.SHOPIFY_STORE = 'test.invalid';
    process.env.SHOPIFY_ADMIN_ACCESS_TOKEN = 'fixture';
    t.mock.method(globalThis, 'fetch', async (_, init) => {
      const {query,variables} = JSON.parse(init.body);
      return Response.json({data:await gql(query,variables)});
    });
    const exported = await collectJobs(gql,{days:1,scanLimit:1});
    const verified = await collectPrints(gql,1);
    const {jobs} = await getJobs({days:1,scanLimit:1});
    for (const output of [exported, verified, jobs]) {
      assert.deepEqual(output.map(j=>j.print),art.map(i=>'https://example.invalid/'+i));
    }
    assert.ok([...exported,...jobs].every(j=>j.qty===2));
    assert.equal(requests,3*(1+Math.ceil((count-25)/50)));
  });
}
