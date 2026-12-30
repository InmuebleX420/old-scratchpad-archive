module.exports = async function handler(req, res) {
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Política de Privacidad — Radar Chismecito Bot</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; line-height: 1.65; color: #1f2937; }
    h1 { color: #db2777; }
    h2 { margin-top: 28px; color: #111827; }
    code { background: #f3f4f6; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <h1>Política de Privacidad — Radar Chismecito Bot</h1>
  <p><strong>Última actualización:</strong> 27 de noviembre de 2026</p>
  <p>Esta aplicación automatizada atiende mensajes directos y comentarios públicos en las páginas oficiales de Facebook e Instagram de <strong>Radar Chismecito</strong>, <strong>Cami Ferrari</strong>, <strong>Mi Zodiaco Hoy</strong>, <strong>Trendy Querétaro</strong> y <strong>Daily Jesus</strong>.</p>

  <h2>1. Datos que procesamos</h2>
  <p>Únicamente procesamos en tiempo real el texto de los mensajes o comentarios que envías voluntariamente a nuestras páginas y el identificador de conversación provisto por Meta Platforms, con el fin exclusivo de generar una respuesta automatizada.</p>

  <h2>2. Uso y almacenamiento</h2>
  <p>No vendemos, alquilamos ni compartimos tu información personal con terceros con fines comerciales. Los mensajes no se almacenan en bases de datos permanentes fuera de las propias bandejas oficiales de Meta.</p>

  <h2>3. Eliminación de datos</h2>
  <p>Puedes solicitar la eliminación o aclaración sobre cualquier interacción escribiendo a <a href="mailto:atencion@inmueblex.com.mx">atencion@inmueblex.com.mx</a> o directamente por mensaje privado en cualquiera de nuestras páginas.</p>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
};
