const fetch = globalThis.fetch;

const token = process.env.BUFFER_TOKEN_TRENDY || process.env.BUFFER_TOKEN || '';
const orgId = '6b0383d618b54ed075a84dcb';

const channels = [
  { id: '6b03849f8541f09ecb6d6127', name: 'FACEBOOK' },
  { id: '6b0384198541f09ecb6d4e29', name: 'INSTAGRAM' },
  { id: '6b0384778541f09ecb6d5b2c', name: 'TIKTOK' }
];

async function listAllChannels() {
  for (const ch of channels) {
    const res = await fetch('https://mcp.buffer.com/mcp', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: { 
          name: 'list_posts', 
          arguments: { 
            organizationId: orgId, 
            channelIds: [ch.id],
            status: ['scheduled'],
            first: 50
          } 
        }
      })
    });
    const data = await res.json();
    const parsed = JSON.parse(data.result.content[0].text);
    console.log(`\n========================================================`);
    console.log(`CANAL: ${ch.name} (ID: ${ch.id}) | Total posts en cola: ${parsed.totalCount}`);
    console.log(`========================================================`);
    parsed.edges.forEach((e, idx) => {
      const d = new Date(e.node.dueAt);
      const cst = d.toLocaleString('es-MX', { timeZone: 'America/Mexico_City' });
      console.log(`  ${(idx + 1).toString().padStart(2, ' ')}. [${cst} CST] ID: ${e.node.id} | "${(e.node.text || '').replace(/\n/g, ' ').slice(0, 50)}..."`);
    });
  }
}

listAllChannels();
