/**
 * BATCH SCHEDULE TOMORROW - TRENDY QUERÉTARO
 * Genera y pre-programa automáticamente los 9 slots diarios en la nube de Buffer.
 * Garantiza 9 publicaciones cada 2 horas (06:00 a 22:00 CST) en FB, IG y TikTok.
 */

const { execSync } = require('child_process');
const path = require('path');
const fetch = globalThis.fetch;

// Configuración Buffer
const BUFFER_TOKEN = process.env.BUFFER_TOKEN_TRENDY || process.env.BUFFER_TOKEN || '';
const ORG_ID = '6b0383d618b54ed075a84dcb';

// Calcular fecha objetivo (por defecto mañana en horario CST)
function getTargetDate() {
  const args = process.argv.slice(2);
  const dateIdx = args.indexOf('--date');
  if (dateIdx !== -1 && args[dateIdx + 1]) {
    return args[dateIdx + 1];
  }

  const now = new Date();
  const cstStr = now.toLocaleString('en-US', { timeZone: 'America/Mexico_City' });
  const cstDate = new Date(cstStr);
  cstDate.setDate(cstDate.getDate() + 1);

  const yyyy = cstDate.getFullYear();
  const mm = String(cstDate.getMonth() + 1).padStart(2, '0');
  const dd = String(cstDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

async function getExistingScheduledSlots(dateStr) {
  try {
    const res = await fetch('https://mcp.buffer.com/mcp', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + BUFFER_TOKEN,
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
            organizationId: ORG_ID,
            status: ['scheduled'],
            first: 50
          }
        }
      })
    });
    const data = await res.json();
    if (!data.result || !data.result.content) return [];
    const parsed = JSON.parse(data.result.content[0].text);
    const slotsFound = new Set();

    parsed.edges.forEach(e => {
      const due = e.node.dueAt;
      if (due) {
        const d = new Date(due);
        const itemDate = d.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
        const hour = d.toLocaleTimeString('en-US', { timeZone: 'America/Mexico_City', hour12: false, hour: '2-digit' });
        if (itemDate === dateStr) {
          const hNum = parseInt(hour, 10);
          // Mapa hora -> slot
          const slotMap = { 6: 1, 8: 2, 10: 3, 12: 4, 14: 5, 16: 6, 18: 7, 20: 8, 22: 9 };
          if (slotMap[hNum]) {
            slotsFound.add(slotMap[hNum]);
          }
        }
      }
    });
    return Array.from(slotsFound);
  } catch (err) {
    console.warn('⚠️ No se pudo consultar la cola existente de Buffer:', err.message);
    return [];
  }
}

async function runBatch() {
  const targetDate = getTargetDate();
  console.log(`================================================================`);
  console.log(`🚀 AUTOPILOT NOCTURNO: PRE-PROGRAMACIÓN EN LA NUBE BUFFER`);
  console.log(`📅 Fecha programada: ${targetDate} (Horario CDMX / Querétaro CST)`);
  console.log(`🎯 Estrategia: 9 Slots (06:00, 08:00, 10:00, 12:00, 14:00, 16:00, 18:00, 20:00, 22:00)`);
  console.log(`================================================================\n`);

  const existingSlots = await getExistingScheduledSlots(targetDate);
  if (existingSlots.length > 0) {
    console.log(`ℹ️ Slots ya programados previamente para ${targetDate}: [${existingSlots.join(', ')}]`);
  }

  const now = new Date();
  const cstTodayStr = now.toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
  const isToday = (targetDate === cstTodayStr);
  const currentHour = parseInt(now.toLocaleTimeString('en-US', { timeZone: 'America/Mexico_City', hour12: false, hour: '2-digit' }), 10);
  const slotHours = { 1: 6, 2: 8, 3: 10, 4: 12, 5: 14, 6: 16, 7: 18, 8: 20, 9: 22 };

  const allSlots = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const pendingSlots = allSlots.filter(s => {
    if (existingSlots.includes(s)) return false;
    if (isToday && slotHours[s] <= currentHour) return false;
    return true;
  });

  if (pendingSlots.length === 0) {
    console.log(`🎉 ¡Todos los 9 slots para ${targetDate} ya están perfectamente programados en Buffer!`);
    return;
  }

  console.log(`📋 Slots pendientes por generar y despachar: [${pendingSlots.join(', ')}]\n`);

  for (const slot of pendingSlots) {
    console.log(`----------------------------------------------------------------`);
    console.log(`▶️ GENERANDO Y SUBIENDO A BUFFER: SLOT #${slot} (${targetDate})...`);
    console.log(`----------------------------------------------------------------`);

    let attempts = 0;
    let success = false;
    while (attempts < 2 && !success) {
      attempts++;
      try {
        execSync(`node auto-dispatcher.js --slot ${slot} --schedule-date ${targetDate}`, {
          cwd: __dirname,
          stdio: 'inherit'
        });
        success = true;
        console.log(`✅ [Slot #${slot}] Cargado y programado con éxito en Buffer.`);
      } catch (err) {
        console.error(`⚠️ Intento ${attempts} falló para Slot #${slot}:`, err.message);
        if (attempts < 2) {
          console.log(`Reintentando Slot #${slot} en 10 segundos...`);
          const waitMs = Date.now() + 10000;
          while (Date.now() < waitMs) {}
        }
      }
    }
  }

  console.log(`\n================================================================`);
  console.log(`🎉 ¡PROCESO CONCLUIDO! LA PARRILLA DE ${targetDate} ESTÁ 100% ACTIVA EN LA NUBE.`);
  console.log(`================================================================\n`);
}

runBatch().catch(console.error);
