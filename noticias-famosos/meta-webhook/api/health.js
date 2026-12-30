const GRAPH_VERSION = 'v21.0';

function getDiagBrands() {
  return [
    {
      key: 'radar',
      name: 'Radar Chismecito',
      fbPageId: process.env.FB_PAGE_ID_RADAR || process.env.FB_PAGE_ID || '1434419113091716',
      igAccountId: process.env.IG_ID_RADAR || process.env.IG_ACCOUNT_ID || '17841411894245434',
      token: process.env.META_TOKEN_RADAR || process.env.META_PAGE_ACCESS_TOKEN || ''
    },
    {
      key: 'cami',
      name: 'Cami Ferrari',
      fbPageId: process.env.FB_PAGE_ID_CAMI || '1406062189265742',
      igAccountId: process.env.IG_ID_CAMI || '17841464909361753',
      token: process.env.META_TOKEN_CAMI || process.env.META_PAGE_ACCESS_TOKEN || ''
    },
    {
      key: 'zodiaco',
      name: 'Mi Zodiaco Hoy',
      fbPageId: process.env.FB_PAGE_ID_ZODIACO || '1437852232750798',
      igAccountId: process.env.IG_ID_ZODIACO || '17841460903109911',
      token: process.env.META_TOKEN_ZODIACO || process.env.META_PAGE_ACCESS_TOKEN || ''
    },
    {
      key: 'trendy',
      name: 'Trendy Querétaro',
      fbPageId: process.env.FB_PAGE_ID_TRENDY || '1506473765877674',
      igAccountId: process.env.IG_ID_TRENDY || '17841451864430365',
      token: process.env.META_TOKEN_TRENDY || process.env.META_PAGE_ACCESS_TOKEN || ''
    },
    {
      key: 'daily_jesus',
      name: 'Daily Jesus',
      fbPageId: process.env.FB_PAGE_ID_DAILY_JESUS || '1465045240015127',
      igAccountId: process.env.IG_ID_DAILY_JESUS || '17841415485004683',
      token: process.env.META_TOKEN_DAILY_JESUS || process.env.META_PAGE_ACCESS_TOKEN || ''
    },
    {
      key: 'inmueblex',
      name: 'InmuebleX',
      fbPageId: (process.env.FB_PAGE_ID_INMUEBLEX || '').trim() || '412014511998101',
      igAccountId: (process.env.IG_ID_INMUEBLEX || '').trim() || '17841468835234539',
      token: (process.env.META_TOKEN_INMUEBLEX || '').trim()
    }
  ];
}

async function graphGet(path, token) {
  if (!token) return { status: 0, data: { error: { message: 'Missing token' } } };
  const sep = path.includes('?') ? '&' : '?';
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${path}${sep}access_token=${encodeURIComponent(token)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const data = await res.json().catch(() => ({ error: { message: `Invalid JSON (${res.status})` } }));
    return { status: res.status, data };
  } catch (err) {
    return { status: 0, data: { error: { message: err.message } } };
  }
}

module.exports = async function handler(req, res) {
  const base = {
    ok: true,
    service: 'radar-chismecito-meta-webhook',
    multiBrand: true,
    timestamp: new Date().toISOString(),
    env: {
      hasVerifyToken: Boolean(process.env.META_VERIFY_TOKEN),
      hasAppSecret: Boolean(process.env.META_APP_SECRET),
      hasGroqKey: Boolean(process.env.GROQ_API_KEY),
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      tokens: {
        radar: Boolean(process.env.META_TOKEN_RADAR || process.env.META_PAGE_ACCESS_TOKEN),
        cami: Boolean(process.env.META_TOKEN_CAMI || process.env.META_PAGE_ACCESS_TOKEN),
        zodiaco: Boolean(process.env.META_TOKEN_ZODIACO || process.env.META_PAGE_ACCESS_TOKEN),
        trendy: Boolean(process.env.META_TOKEN_TRENDY || process.env.META_PAGE_ACCESS_TOKEN),
        daily_jesus: Boolean(process.env.META_TOKEN_DAILY_JESUS || process.env.META_PAGE_ACCESS_TOKEN),
        inmueblex: Boolean(process.env.META_TOKEN_INMUEBLEX)
      }
    }
  };

  if (req.query?.diag !== '1') {
    return res.status(200).json(base);
  }

  const brandFilter = req.query?.brand ? String(req.query.brand).toLowerCase() : null;
  const targets = getDiagBrands().filter(b => !brandFilter || b.key === brandFilter);
  const diag = {};

  for (const b of targets) {
    const [meRes, subRes, igConvRes, fbConvRes] = await Promise.all([
      graphGet('me?fields=id,name,instagram_business_account{id,username}', b.token),
      graphGet(`${b.fbPageId}/subscribed_apps`, b.token),
      graphGet(`${b.fbPageId}/conversations?platform=instagram&fields=id,updated_time,messages.limit(2){id,created_time,from}&limit=3`, b.token),
      graphGet(`${b.fbPageId}/conversations?fields=id,updated_time&limit=1`, b.token)
    ]);

    const me = meRes.data || {};
    const sub = subRes.data || {};
    const igConv = igConvRes.data || {};
    const fbConv = fbConvRes.data || {};

    diag[b.key] = {
      name: b.name,
      configuredFbPageId: b.fbPageId,
      configuredIgAccountId: b.igAccountId,
      me: {
        ok: Boolean(!me.error && me.id),
        id: me.id || null,
        name: me.name || null,
        igId: me.instagram_business_account?.id || null,
        igUsername: me.instagram_business_account?.username || null,
        error: me.error?.message || null
      },
      subscribedApps: {
        ok: Boolean(!sub.error && Array.isArray(sub.data)),
        apps: (sub.data || []).map(a => ({ id: a.id, name: a.name, fields: a.subscribed_fields })),
        error: sub.error?.message || null
      },
      igConversations: {
        ok: Boolean(!igConv.error && Array.isArray(igConv.data)),
        igDmReadOk: Boolean(!igConv.error && Array.isArray(igConv.data)),
        errorCode: igConv.error?.code || null,
        errorSubcode: igConv.error?.error_subcode || null,
        errorMessage: igConv.error?.message || null,
        threadsCount: (igConv.data || []).length,
        latestThreads: (igConv.data || []).map(t => {
          const latestMsg = t.messages?.data?.[0] || null;
          const latestFromId = latestMsg?.from?.id ? String(latestMsg.from.id) : null;
          return {
            updated_time: t.updated_time || null,
            latestMsgTime: latestMsg?.created_time || null,
            latestFromId,
            latestFromIsBrand: [b.fbPageId, b.igAccountId].includes(latestFromId || '')
          };
        })
      },
      fbConversations: {
        ok: Boolean(!fbConv.error && Array.isArray(fbConv.data)),
        threadsCount: (fbConv.data || []).length,
        errorMessage: fbConv.error?.message || null
      }
    };
  }

  return res.status(200).json({ ...base, diag });
};
