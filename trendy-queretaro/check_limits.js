const fetch = globalThis.fetch;

const token = process.env.BUFFER_TOKEN_TRENDY || process.env.BUFFER_TOKEN || '';
const orgId = '6b0383d618b54ed075a84dcb';

const channels = [
  { id: '6b03849f8541f09ecb6d6127', name: 'FACEBOOK' },
  { id: '6b0384198541f09ecb6d4e29', name: 'INSTAGRAM' },
  { id: '6b0384778541f09ecb6d5b2c', name: 'TIKTOK' }
];

async function checkChannelLimits() {
  for (const ch of channels) {
    let cursor = null;
    let all = [];
    while (true) {
      const args = { organizationId: orgId, channelId: ch.id, status: ['scheduled'] };
      if (cursor) args.cursor = cursor;

      const res = await fetch('https://mcp.buffer.com/mcp', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: { name: 'list_posts', arguments: args }
        })
      });
      const data = await res.json();
      const parsed = JSON.parse(data.result.content[0].text);
      all.push(...parsed.edges);
      if (parsed.pageInfo && parsed.pageInfo.hasNextPage && parsed.pageInfo.endCursor) {
        cursor = parsed.pageInfo.endCursor;
      } else {
        break;
      }
    }
    
    // Filter by this channelId
    const channelPosts = all.filter(e => e.node.channelId === ch.id);
    console.log(`\nCanal: ${ch.name} (Total posts en cola del canal: ${channelPosts.length})`);
    channelPosts.forEach((e, idx) => {
      const d = new Date(e.node.dueAt);
      const cst = d.toLocaleString('es-MX', { timeZone: 'America/Mexico_City' });
      console.log(`  ${idx + 1}. [${cst} CST] ID: ${e.node.id} | "${e.node.text.slice(0, 45)}..."`);
    });
  }
}

checkChannelLimits();
