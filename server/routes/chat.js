const express = require('express');
const { AVAILABLE_MODELS } = require('../services/cometapi');

const router = express.Router();

router.get('/models', (req, res) => {
  res.json({ models: AVAILABLE_MODELS });
});

module.exports = router;
