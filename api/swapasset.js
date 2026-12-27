// Proxy de solo lectura para assets públicos de swap.coin.space (logos de proveedores).
// Uso: /api/swapasset?path=logo/changelly.svg
export default async function handler(req, res) {
  try {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    const path = String(req.query?.path || '').replace(/^\/+/, '');
    if (!path || !/^(logo|logo-dark)\/[a-zA-Z0-9_.-]+$/.test(path)) {
      res.status(400).json({ error: 'invalid path' });
      return;
    }
    const upstream = await fetch(`https://swap.coin.space/${path}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        'Accept': req.headers.accept || '*/*',
      },
    });
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch (err) {
    res.status(502).json({ error: String(err?.message || err) });
  }
}
