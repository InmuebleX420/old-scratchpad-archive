const fetch = globalThis.fetch;

const token = process.env.BUFFER_TOKEN_TRENDY || process.env.BUFFER_TOKEN || '';
const orgId = '6b0383d618b54ed075a84dcb';

async function listAll() {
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
          status: ['scheduled']
        } 
      }
    })
  });
  const data = await res.json();
  const parsed = JSON.parse(data.result.content[0].text);
  
  const map = new Map();
  parsed.edges.forEach(e => {
    map.set(e.node.id, e.node);
  });

  const uniquePosts = Array.from(map.values()).sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));

  console.log(`Total posts únicos programados: ${uniquePosts.length}`);

  const counts = {};
  uniquePosts.forEach(p => {
    const s = p.channelService || 'unknown';
    counts[s] = (counts[s] || 0) + 1;
  });
  console.log('Distribución por canal:', counts);

  uniquePosts.forEach((p, idx) => {
    const d = new Date(p.dueAt);
    const dateStr = d.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' });
    const cst = d.toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' });
    const svc = (p.channelService || 'unknown').toUpperCase().padEnd(10);
    const id = p.id;
    const txt = (p.text || '').replace(/\n/g, ' ').slice(0, 50);
    console.log(`${(idx + 1).toString().padStart(2, ' ')}. [${dateStr} ${cst} CST] [${svc}] ID: ${id} | "${txt}..."`);
  });
}

listAll();
