// Proxy de solo lectura hacia coin.space (para assets públicos, p. ej. el WASM oficial de Monero).
export default async function handler(req, res) {
  try {
    const rawUrl = String(req.url || '');
    const searchIndex = rawUrl.indexOf('?');
    const rawPathname = searchIndex >= 0 ? rawUrl.slice(0, searchIndex) : rawUrl;
    const path = decodeURIComponent(rawPathname.replace(/^\/api\/coin\/?/, ''));
    if (!/^[a-zA-Z0-9/_\-.]+$/.test(path)) {
      res.status(400).json({ error: 'invalid path' });
      return;
    }
    const search = searchIndex >= 0 ? rawUrl.slice(searchIndex) : '';
    const target = `https://coin.space/${path}${search}`;
    const upstream = await fetch(target, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        'Accept': req.headers.accept || '*/*',
      },
    });
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
  } catch (err) {
    res.status(502).json({ error: String(err?.message || err) });
  }
}
