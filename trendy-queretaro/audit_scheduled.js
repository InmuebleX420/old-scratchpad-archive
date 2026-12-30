const fetch = globalThis.fetch;

const token = process.env.BUFFER_TOKEN_TRENDY || process.env.BUFFER_TOKEN || '';
const orgId = '6b0383d618b54ed075a84dcb';

const channels = [
  { id: '6b03849f8541f09ecb6d6127', name: 'FACEBOOK' },
  { id: '6b0384198541f09ecb6d4e29', name: 'INSTAGRAM' },
  { id: '6b0384778541f09ecb6d5b2c', name: 'TIKTOK' }
];

async function audit() {
  let allEdges = [];

  for (const ch of channels) {
    const res = await fetch('https://mcp.buffer.com/mcp', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream'
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: { 
          name: 'list_posts', 
          arguments: { 
            organizationId: orgId, 
            channelId: ch.id, 
            status: ['scheduled']
          } 
        }
      })
    });
    const data = await res.json();
    const parsed = JSON.parse(data.result.content[0].text);
    console.log(`Canal: ${ch.name} -> Total programados en cola: ${parsed.totalCount || parsed.edges.length}`);
    parsed.edges.forEach(e => {
      e.node.channelService = ch.name;
      allEdges.push(e);
    });
  }

  const sorted = allEdges.sort((a, b) => new Date(a.node.dueAt) - new Date(b.node.dueAt));
  
  console.log(`\n========================================================================================`);
  console.log(`📋 BITÁCORA MAESTRA DE TODAS LAS PUBLICACIONES PROGRAMADAS (FILTRADAS POR CANAL)`);
  console.log(`Total publicaciones: ${sorted.length}`);
  console.log(`========================================================================================\n`);

  sorted.forEach((e, idx) => {
    const d = new Date(e.node.dueAt);
    const dateStr = d.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' });
    const cst = d.toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' });
    const svc = (e.node.channelService || 'unknown').toUpperCase().padEnd(9);
    const id = e.node.id;
    const txt = (e.node.text || '').replace(/\n/g, ' ').slice(0, 50);
    console.log(`${(idx + 1).toString().padStart(2, ' ')}. [${dateStr} ${cst} CST] [${svc}] ID: ${id} | "${txt}..."`);
  });
}

audit();
