// Keep location server-side. Never reuse one visitor's decision for another.
module.exports = function (req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ askFirst: req.headers['x-vercel-ip-country'] !== 'US' });
};
