// Proxy mínimo para los logos de CoinSpace (evita bloqueos/CORS desde el navegador).
// Uso: /api/logo?file=ethereum.svg  (opcional: &theme=dark)
const ALLOWED = /^[a-zA-Z0-9._-]+$/;

export default async function handler(req, res) {
  const file = String(req.query?.file || '');
  const theme = req.query?.theme === 'dark' ? 'logo-dark' : 'logo';
  if (!file || !ALLOWED.test(file)) {
    res.status(400).json({ error: 'file required' });
    return;
  }
  try {
    const upstream = await fetch(`https://price.coin.space/${theme}/${file}?ver=6.36.0`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        'Accept': 'image/svg+xml,image/png,image/*,*/*;q=0.8',
        'Referer': 'https://coin.space/',
      },
    });
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: `upstream ${upstream.status}` });
      return;
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
    res.status(200).send(buffer);
  } catch (err) {
    res.status(502).json({ error: String(err?.message || err) });
  }
}
