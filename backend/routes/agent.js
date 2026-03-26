/**
 * Agent Routes — VoiceTA Pro
 * 
 * POST /api/agent          — Process voice question through the agentic tutoring loop
 * GET  /api/agent/session/:sessionId — Retrieve session data (history, weak topics)
 */

const express = require('express');
const router = express.Router();
const { processAgentRequest, getSession } = require('../controllers/agentController');

const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage() });

// Main agent endpoint: receive audio → transcribe → tutor → respond
router.post('/', processAgentRequest);

// Session data endpoint: retrieve conversation history and weak topics
router.get('/session/:sessionId', getSession);

router.post('/quiz-answer',
    express.json(),
    async (req, res) => {
        try {
            const { sessionId, topic, quizText, subject, transcript, extractedAnswer } = req.body;

            const { processQuizAnswerDirect } = require('../services/agentService');
            const result = processQuizAnswerDirect(
                sessionId, topic, quizText, subject, extractedAnswer
            );

            res.json(result);
        } catch (error) {
            console.error('[Route] Quiz answer error:', error);
            res.status(500).json({ error: error.message });
        }
    });

module.exports = router;
