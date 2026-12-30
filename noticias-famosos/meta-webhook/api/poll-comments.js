const webhook = require('./webhook');

const GRAPH_VERSION = 'v21.0';
const MAX_BOT_REPLIES_PER_THREAD = 6;

function buildIgUserHistory(mediaItems, commentsByMediaId, brandIgUser) {
  const map = new Map();
  const pushItem = (username, entry) => {
    const key = (username || '').toLowerCase();
    if (!key || key === brandIgUser) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  };

  for (const media of mediaItems) {
    const caption = media.caption ? media.caption.trim().slice(0, 60) : '';
    const comments = commentsByMediaId.get(media.id) || [];
    for (const c of comments) {
      if (c.text) {
        pushItem(c.username, {
          id: String(c.id),
          text: c.text.trim(),
          caption,
          ts: c.timestamp ? new Date(c.timestamp).getTime() : 0
        });
      }
      for (const r of c.replies?.data || []) {
        if (r.text) {
          pushItem(r.username, {
            id: String(r.id),
            text: r.text.trim(),
            caption,
            ts: r.timestamp ? new Date(r.timestamp).getTime() : 0
          });
        }
      }
    }
  }
  return map;
}

function buildFbUserHistory(posts, brandFbPageId) {
  const map = new Map();
  const pushItem = (fromId, entry) => {
    const key = String(fromId || '');
    if (!key || key === String(brandFbPageId)) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  };

  for (const post of posts) {
    const postPreview = post.message ? post.message.trim().slice(0, 60) : '';
    for (const c of post.comments?.data || []) {
      if (c.message) {
        pushItem(c.from?.id, {
          id: String(c.id),
          text: c.message.trim(),
          postPreview,
          ts: c.created_time ? new Date(c.created_time).getTime() : 0
        });
      }
      for (const r of c.comments?.data || []) {
        if (r.message) {
          pushItem(r.from?.id, {
            id: String(r.id),
            text: r.message.trim(),
            postPreview,
            ts: r.created_time ? new Date(r.created_time).getTime() : 0
          });
        }
      }
    }
  }
  return map;
}

function formatUserMemoryNote(userEntries, excludedIds) {
  if (!Array.isArray(userEntries) || userEntries.length === 0) return '';
  const items = userEntries
    .filter(e => !excludedIds.has(String(e.id)))
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 3)
    .map(e => `- "${e.text.slice(0, 140)}"`);
  return items.join('\n');
}

async function processBrand(brand, cutoffMs, isDebug, platformFilter = '') {
  const replied = [];
  const errors = [];
  const brandStats = { brand: brand.name, igMedia: 0, igComments: 0, fbPosts: 0, fbComments: 0, tiktokComments: 0 };

  if (platformFilter !== 'tiktok' && !brand.token) {
    if (brand.fbPageId || brand.igAccountId) {
      errors.push({ brand: brand.name, error: 'Missing META_TOKEN' });
    }
    if (!brand.tiktokChannelId) {
      return { replied, errors, brandStats };
    }
  }

  const igTask = async () => {
    if (!brand.igAccountId) return;
    try {
      const mRes = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${brand.igAccountId}/media?fields=id,caption&limit=5&access_token=${encodeURIComponent(brand.token)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      const mData = await mRes.json();
      if (mData.error) {
        errors.push({ brand: brand.name, platform: 'instagram', stage: 'media', code: mData.error.code, error: mData.error.message });
        return;
      }
      const mediaList = mData.data || [];
      brandStats.igMedia = mediaList.length;

      const commentsByMediaId = new Map();
      await Promise.all(mediaList.map(async (media) => {
        const cRes = await fetch(
          `https://graph.facebook.com/${GRAPH_VERSION}/${media.id}/comments?fields=id,text,username,timestamp,replies.limit(10){id,text,username,timestamp}&limit=15&access_token=${encodeURIComponent(brand.token)}`,
          { signal: AbortSignal.timeout(5000) }
        );
        const cData = await cRes.json();
        if (cData.error) {
          errors.push({ brand: brand.name, platform: 'instagram', stage: 'comments', mediaId: media.id, error: cData.error.message });
          return;
        }
        const comments = cData.data || [];
        brandStats.igComments += comments.length;
        commentsByMediaId.set(media.id, comments);
      }));

      const igUserHistory = buildIgUserHistory(mediaList, commentsByMediaId, brand.igUsername);

      const tasks = [];
      for (const media of mediaList) {
        const comments = commentsByMediaId.get(media.id) || [];
        for (const c of comments) {
          tasks.push((async () => {
            const replies = [...(c.replies?.data || [])].sort(
              (a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0)
            );
            const brandRepliesInThread = replies.filter(
              r => (r.username || '').toLowerCase() === brand.igUsername
            ).length;

            if (brandRepliesInThread >= MAX_BOT_REPLIES_PER_THREAD) return;

            const latest = replies.length > 0 ? replies[replies.length - 1] : c;
            const latestAuthor = (latest.username || '').toLowerCase();
            if (!latest.text) return;
            if (latestAuthor && latestAuthor === brand.igUsername) return;

            const ts = latest.timestamp ? new Date(latest.timestamp).getTime() : Date.now();
            if (ts < cutoffMs) return;
            if (webhook.isUnsafeOrSpam(latest.text)) return;

            const priorItems = replies.length > 0 ? [c, ...replies.slice(0, -1)] : [];
            const history = priorItems
              .filter(item => item && item.text)
              .map(item => {
                const u = (item.username || '').toLowerCase();
                return {
                  role: u === brand.igUsername ? 'assistant' : 'user',
                  author: item.username ? `@${item.username}` : '',
                  text: item.text
                };
              });

            const excludedIds = new Set([String(c.id), ...replies.map(r => String(r.id))]);
            const userMemoryNote = formatUserMemoryNote(igUserHistory.get(latestAuthor), excludedIds);
            const authorHandle = latest.username ? `@${latest.username}` : '';

            const replyText = await webhook.generateAIReply({
              brand,
              mode: 'comment',
              platform: 'instagram',
              incomingText: latest.text,
              authorName: authorHandle,
              contextText: media.caption || '',
              history: history.slice(-10),
              userMemoryNote,
              timeoutMs: 4500
            });

            const postRes = await fetch(
              `https://graph.facebook.com/${GRAPH_VERSION}/${c.id}/replies?access_token=${encodeURIComponent(brand.token)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: replyText }),
                signal: AbortSignal.timeout(5000)
              }
            );
            const postData = await postRes.json();
            if (postRes.ok) {
              replied.push({
                brand: brand.name,
                platform: 'instagram',
                commentId: c.id,
                repliedToId: latest.id,
                author: authorHandle,
                threadTurns: history.length,
                replyText,
                id: postData.id
              });
            } else {
              errors.push({ brand: brand.name, platform: 'instagram', commentId: c.id, error: postData.error?.message || postRes.status });
            }
          })());
        }
      }
      await Promise.all(tasks);
    } catch (err) {
      errors.push({ brand: brand.name, platform: 'instagram', error: err.message });
    }
  };

  const fbTask = async () => {
    if (!brand.fbPageId) return;
    try {
      const fRes = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${brand.fbPageId}/feed?fields=id,message,comments.limit(15){id,message,from,created_time,comments.limit(10){id,message,from,created_time}}&limit=5&access_token=${encodeURIComponent(brand.token)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      const fData = await fRes.json();
      if (fData.error) {
        errors.push({ brand: brand.name, platform: 'facebook', stage: 'feed', code: fData.error.code, error: fData.error.message });
        return;
      }
      const posts = fData.data || [];
      brandStats.fbPosts = posts.length;

      const fbUserHistory = buildFbUserHistory(posts, brand.fbPageId);
      const tasks = [];

      for (const post of posts) {
        const comments = post.comments?.data || [];
        brandStats.fbComments += comments.length;
        for (const c of comments) {
          tasks.push((async () => {
            const replies = [...(c.comments?.data || [])].sort(
              (a, b) => new Date(a.created_time || 0) - new Date(b.created_time || 0)
            );
            const brandRepliesInThread = replies.filter(
              r => String(r.from?.id || '') === String(brand.fbPageId)
            ).length;

            if (brandRepliesInThread >= MAX_BOT_REPLIES_PER_THREAD) return;

            const latest = replies.length > 0 ? replies[replies.length - 1] : c;
            const latestFromId = String(latest.from?.id || '');
            if (!latest.message) return;
            if (latestFromId && latestFromId === String(brand.fbPageId)) return;

            const ts = latest.created_time ? new Date(latest.created_time).getTime() : Date.now();
            if (ts < cutoffMs) return;
            if (webhook.isUnsafeOrSpam(latest.message)) return;

            const priorItems = replies.length > 0 ? [c, ...replies.slice(0, -1)] : [];
            const history = priorItems
              .filter(item => item && item.message)
              .map(item => {
                const isOwn = String(item.from?.id || '') === String(brand.fbPageId);
                return {
                  role: isOwn ? 'assistant' : 'user',
                  author: item.from?.name || '',
                  text: item.message
                };
              });

            const excludedIds = new Set([String(c.id), ...replies.map(r => String(r.id))]);
            const userMemoryNote = formatUserMemoryNote(fbUserHistory.get(latestFromId), excludedIds);
            const authorName = latest.from?.name || '';

            const replyText = await webhook.generateAIReply({
              brand,
              mode: 'comment',
              platform: 'facebook',
              incomingText: latest.message,
              authorName,
              contextText: post.message || '',
              history: history.slice(-10),
              userMemoryNote,
              timeoutMs: 4500
            });

            const postRes = await fetch(
              `https://graph.facebook.com/${GRAPH_VERSION}/${c.id}/comments?access_token=${encodeURIComponent(brand.token)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: replyText }),
                signal: AbortSignal.timeout(5000)
              }
            );
            const postData = await postRes.json();
            if (postRes.ok) {
              replied.push({
                brand: brand.name,
                platform: 'facebook',
                commentId: c.id,
                repliedToId: latest.id,
                author: authorName,
                threadTurns: history.length,
                replyText,
                id: postData.id
              });
            } else {
              errors.push({ brand: brand.name, platform: 'facebook', commentId: c.id, error: postData.error?.message || postRes.status });
            }
          })());
        }
      }
      await Promise.all(tasks);
    } catch (err) {
      errors.push({ brand: brand.name, platform: 'facebook', error: err.message });
    }
  };

  const tiktokTask = async () => {
    const bufferToken = (brand.bufferToken || process.env.BUFFER_TOKEN || '').trim();
    if (!bufferToken || !brand.tiktokChannelId || !brand.bufferOrgId) return;
    try {
      const q = `query {
        engagementInboxByChannelIds(input: {
          organizationId: "${brand.bufferOrgId}",
          channelIds: ["${brand.tiktokChannelId}"],
          engagementType: comment,
          filters: { status: unreplied }
        }) {
          edges {
            node { id text status repliedAt isOwnEngagement publishedAt }
          }
        }
      }`;
      const bRes = await fetch('https://api.buffer.com/graphql', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${bufferToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
        signal: AbortSignal.timeout(7000)
      });
      const bData = await bRes.json();
      if (bData.errors?.length) {
        errors.push({ brand: brand.name, platform: 'tiktok', stage: 'inbox', error: bData.errors[0].message });
        return;
      }
      const edges = bData.data?.engagementInboxByChannelIds?.edges || [];
      const tiktokCutoff = Date.now() - 48 * 60 * 60 * 1000;
      const seenPrefixes = new Set();
      const candidates = [];

      for (const edge of edges) {
        const c = edge.node;
        if (!c || c.isOwnEngagement || c.repliedAt || c.status !== 'unreplied') continue;
        const ts = c.publishedAt ? new Date(c.publishedAt).getTime() : Date.now();
        if (ts < tiktokCutoff) continue;
        if (!c.text || webhook.isUnsafeOrSpam(c.text)) continue;
        const prefix = c.text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
        if (prefix.length >= 12 && seenPrefixes.has(prefix)) continue;
        if (prefix.length >= 12) seenPrefixes.add(prefix);
        candidates.push(c);
        if (candidates.length >= 6) break;
      }
      brandStats.tiktokComments = candidates.length;

      await Promise.all(candidates.map(async (c) => {
        const replyText = await webhook.generateAIReply({
          brand,
          mode: 'comment',
          platform: 'tiktok',
          incomingText: c.text,
          timeoutMs: 4500
        });
        const m = `mutation($id: EngagementId!, $text: String!) {
          replyToEngagement(input: { engagementId: $id, engagementType: comment, text: $text }) {
            ... on ReplyToEngagementSuccess { engagement { id repliedAt } }
          }
        }`;
        const rRes = await fetch('https://api.buffer.com/graphql', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${bufferToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: m, variables: { id: c.id, text: replyText } }),
          signal: AbortSignal.timeout(7000)
        });
        const rData = await rRes.json();
        if (rData.errors?.length) {
          errors.push({ brand: brand.name, platform: 'tiktok', commentId: c.id, error: rData.errors[0].message });
        } else {
          replied.push({ brand: brand.name, platform: 'tiktok', commentId: c.id, replyText });
        }
      }));
    } catch (err) {
      errors.push({ brand: brand.name, platform: 'tiktok', error: err.message });
    }
  };

  if (platformFilter === 'tiktok') {
    await tiktokTask();
  } else {
    await Promise.all([igTask(), fbTask(), tiktokTask()]);
  }
  return { replied, errors, brandStats: isDebug ? brandStats : null };
}

module.exports = async function handler(req, res) {
  let brands = webhook.buildBrandRegistry();
  const brandFilter = req.query?.brand;
  if (brandFilter) {
    brands = brands.filter(b => b.key === brandFilter);
  }
  const platformFilter = (req.query?.platform || req.query?.only || '').toLowerCase();
  if (platformFilter === 'tiktok') {
    brands = brands.filter(b => Boolean(b.tiktokChannelId));
  }
  const isDebug = req.query?.debug === '1' || req.url?.includes('debug=1');
  const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;

  const results = await Promise.all(brands.map(b => processBrand(b, cutoffMs, isDebug, platformFilter)));
  const replied = results.flatMap(r => r.replied);
  const errors = results.flatMap(r => r.errors);
  const debug = results.map(r => r.brandStats).filter(Boolean);

  const payload = { ok: true, repliedCount: replied.length, replied, errors };
  if (isDebug) payload.debug = debug;
  return res.status(200).json(payload);
};
