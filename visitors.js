function redisUrl() {
  return process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
}

function redisToken() {
  return process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
}

module.exports = async function handler(req, res) {
  var key = req.headers['x-admin-key'];
  if (!process.env.ADMIN_KEY || key !== process.env.ADMIN_KEY) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  var url = redisUrl();
  var token = redisToken();
  if (!url || !token) {
    res.status(500).json({ error: 'storage not configured' });
    return;
  }

  var limit = Math.min(Number(req.query.limit) || 100, 500);

  try {
    var r = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(['LRANGE', 'visits', '0', String(limit - 1)])
    });
    var data = await r.json();
    var rows = Array.isArray(data.result) ? data.result : [];
    var visits = rows
      .map(function (s) {
        try { return typeof s === 'string' ? JSON.parse(s) : s; }
        catch (e) { return null; }
      })
      .filter(Boolean);

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ count: visits.length, visits: visits });
  } catch (e) {
    res.status(500).json({ error: 'read failed' });
  }
};
