function pickIp(req) {
  var xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length) return xff.split(',')[0].trim();
  return req.headers['x-real-ip'] || 'unknown';
}

function redisUrl() {
  return process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
}

function redisToken() {
  return process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
}

async function redis(command) {
  var url = redisUrl();
  var token = redisToken();
  if (!url || !token) return null;
  var r = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command)
  });
  return r.json();
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false });
    return;
  }

  var ip = pickIp(req);

  var ignore = (process.env.IGNORE_IPS || '')
    .split(',')
    .map(function (s) { return s.trim(); })
    .filter(Boolean);
  if (ignore.indexOf(ip) !== -1) {
    res.status(204).end();
    return;
  }

  var body = req.body && typeof req.body === 'object' ? req.body : {};

  var record = {
    ip: ip,
    country: req.headers['x-vercel-ip-country'] || null,
    region: req.headers['x-vercel-ip-country-region'] || null,
    city: req.headers['x-vercel-ip-city']
      ? decodeURIComponent(req.headers['x-vercel-ip-city'])
      : null,
    lat: req.headers['x-vercel-ip-latitude'] || null,
    lon: req.headers['x-vercel-ip-longitude'] || null,
    tz: req.headers['x-vercel-ip-timezone'] || null,
    ua: req.headers['user-agent'] || null,
    path: typeof body.path === 'string' ? body.path.slice(0, 200) : null,
    ref: typeof body.ref === 'string' ? body.ref.slice(0, 300) : null,
    ts: new Date().toISOString()
  };

  try {
    var pushed = await redis(['LPUSH', 'visits', JSON.stringify(record)]);
    if (pushed) {
      await redis(['LTRIM', 'visits', '0', '4999']);
    } else {
      console.log('[mp-track]', JSON.stringify(record));
    }
  } catch (e) {
    console.log('[mp-track]', JSON.stringify(record));
  }

  res.status(204).end();
};
