// Proxy same-origin hacia el nodo light de Monero de CoinSpace (https://xmr.coin.space).
// Reenvía la petición firmada (X-Release, X-Date, Signature) tal cual, sin custodiar claves.
export default async function handler(req, res) {
  try {
    const rawUrl = String(req.url || '');
    const searchIndex = rawUrl.indexOf('?');
    const rawPathname = searchIndex >= 0 ? rawUrl.slice(0, searchIndex) : rawUrl;
    const path = decodeURIComponent(rawPathname.replace(/^\/api\/xmr\/?/, ''));
    if (!path || !/^[a-zA-Z0-9/_\-.]+$/.test(path)) {
      res.status(400).json({ error: 'invalid path' });
      return;
    }
    const search = searchIndex >= 0 ? rawUrl.slice(searchIndex) : '';
    const target = `https://xmr.coin.space/api/v1/${path}${search}`;
    const headers = {
      'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    };
    for (const name of ['x-release', 'x-date', 'signature', 'x-crypto', 'content-type', 'accept']) {
      if (req.headers[name]) headers[name] = req.headers[name];
    }
    let body;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
        body = req.body;
      } else if (req.body !== undefined && req.body !== null) {
        body = JSON.stringify(req.body);
      }
      if (!headers['content-type']) headers['content-type'] = 'application/json';
    }
    const upstream = await fetch(target, { method: req.method, headers, body });
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  } catch (err) {
    res.status(502).json({ error: String(err?.message || err) });
  }
}
