module.exports = function health(_req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    status: 'ok',
    gemini: Boolean(process.env.GOOGLE_API_KEY),
    firecrawl: Boolean(process.env.FIRECRAWL_API_KEY),
  });
};
