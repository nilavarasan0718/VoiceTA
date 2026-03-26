const express = require('express');
const router = express.Router();
const { processAudio } = require('../controllers/audioController');

router.post('/', processAudio);

module.exports = router;
