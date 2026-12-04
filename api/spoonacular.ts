// Vercel serverless function: forwards allow-listed Spoonacular requests so the API key
// stays on the server (set SPOONACULAR_API_KEY in the Vercel project, not EXPO_PUBLIC_*).
const ALLOWED = [/^\/complexSearch$/, /^\/autocomplete$/, /^\/\d+\/information$/];

export default async function handler(req: any, res: any) {
  const key = process.env.SPOONACULAR_API_KEY;
  if (!key) {
    res.status(503).json({ error: 'SPOONACULAR_API_KEY is not configured' });
    return;
  }

  const { path, ...rest } = req.query ?? {};
  if (typeof path !== 'string' || !ALLOWED.some((re) => re.test(path))) {
    res.status(400).json({ error: 'Unsupported path' });
    return;
  }

  const params = new URLSearchParams();
  Object.entries(rest).forEach(([k, v]) => {
    if (k !== 'apiKey' && typeof v === 'string') params.set(k, v);
  });
  params.set('apiKey', key);

  try {
    const upstream = await fetch(`https://api.spoonacular.com/recipes${path}?${params.toString()}`);
    const body = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json').send(body);
  } catch {
    res.status(502).json({ error: 'Upstream request failed' });
  }
}
