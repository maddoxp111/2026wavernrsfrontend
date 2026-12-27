module.exports = function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(410).end();
};
