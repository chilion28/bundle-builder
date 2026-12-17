// Shared by the order export, local queue and verifier. The independently
// deployed dashboard carries an identical copy. Never mix order and line cursors.
export function lineReader(fields) {
  const selection = `pageInfo { hasNextPage endCursor }
    edges { node { id quantity currentQuantity customAttributes { key value } ${fields} } }`;
  const query = `query MoreOrderLines($id: ID!, $after: String!) {
    order(id: $id) { id lineItems(first: 50, after: $after) { ${selection} } }
  }`;

  async function read(graphql, order) {
    const lines = new Map();
    const cursors = new Set();
    let page = order.lineItems;
    for (;;) {
      if (!order.id || !Array.isArray(page?.edges) || typeof page.pageInfo?.hasNextPage !== 'boolean') {
        throw new Error('Incomplete Shopify line page for ' + order.id);
      }
      for (const { node } of page.edges) {
        if (!node?.id || !Array.isArray(node.customAttributes) || !Number.isInteger(node.currentQuantity ?? node.quantity)) {
          throw new Error('Incomplete Shopify line in ' + order.id);
        }
        if (lines.has(node.id)) throw new Error('Repeated Shopify line in ' + order.id);
        lines.set(node.id, node);
      }
      if (!page.pageInfo.hasNextPage) return [...lines.values()];
      const after = page.pageInfo.endCursor;
      if (!after || cursors.has(after)) throw new Error('Invalid Shopify line cursor for ' + order.id);
      cursors.add(after);
      const next = await graphql(query, { id: order.id, after });
      if (next?.order?.id !== order.id) throw new Error('Cannot continue Shopify order ' + order.id);
      page = next.order.lineItems;
    }
  }
  return { first: `lineItems(first: 25) { ${selection} }`, read };
}
