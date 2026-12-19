interface VercelReq {
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  setHeader: (name: string, value: string) => void;
  send: (body: string) => void;
}

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  if (!key) return undefined;
  const val = headers[key];
  return Array.isArray(val) ? val[0] : val;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  const configuredSiteUrl = process.env.SITE_URL?.trim().replace(/\/+$/, '');
  const host = getHeader(req.headers, 'x-forwarded-host') || getHeader(req.headers, 'host');
  const proto = getHeader(req.headers, 'x-forwarded-proto') || 'https';
  const baseUrl = configuredSiteUrl || (host ? `${proto}://${host}` : '');

  const loc = (p: string) => (baseUrl ? `${baseUrl}${p}` : p);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${loc('/')}</loc>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${loc('/report')}</loc>
    <changefreq>always</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;

  res.status(200);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.send(xml);
}
