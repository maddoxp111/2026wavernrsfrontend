module.exports = function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).end('<!doctype html><html><head><title></title></head><body></body></html>');
};
