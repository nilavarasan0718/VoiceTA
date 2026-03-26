/**
 * Agent Controller — VoiceTA Pro
 * 
 * Orchestrates the full pipeline for POST /api/agent:
 * 
 *   1. Receive audio file upload (multer)
 *   2. Transcribe audio → text (audioService)
 *   3. Run 5-step agentic tutoring loop (agentService)
 *   4. Synthesize response → audio (audioService)
 *   5. Return JSON with audio (base64 wav), conversation steps, and weak topics
 * 
 * The controller is the glue between the audio layer and the agent brain.
 */

const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { transcribeAudio, synthesizeSpeech } = require('../services/audioService');
const { runAgentLoop, getSessionData } = require('../services/agentService');

// --- Multer config: store uploaded audio in memory ---
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max audio file
});

/**
 * POST /api/agent
 * 
 * Expects:
 * - multipart/form-data with field "audio" (audio file)
 * - field "subject" (string: Math, Science, History, English, Tamil)
 * - field "sessionId" (string, optional — auto-generated if missing)
 * 
 * Returns JSON:
 * {
 *   success: boolean,
 *   transcription: string,
 *   steps: [{ step, name, icon, content }],
 *   topic: string,
 *   weakTopics: [{ topic, subject, reason, count }],
 *   sessionId: string,
 *   audio: string (base64) | null,
 *   audioMimeType: 'audio/wav',
 *   spokenResponse: string,
 * }
 */
const processAgentRequest = [
    upload.single('audio'),
    async (req, res) => {
        const startTime = Date.now();

        try {
            // --- Validate input ---
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'No audio file provided. Please record your question first.',
                });
            }

            // Extract fields from the multipart form
            const subject = req.body.subject || 'Science';
            const sessionId = req.body.sessionId || uuidv4();

            console.log(`\n🎤 [AgentController] New request received`);
            console.log(`   Audio: ${req.file.originalname}, ${req.file.size} bytes`);
            console.log(`   Subject: ${subject}`);
            console.log(`   Session: ${sessionId}`);

            // --- Step 1: Transcribe audio to text ---
            console.log('\n📝 Transcribing audio...');
            let transcription;
            try {
                transcription = await transcribeAudio(req.file.buffer);
            } catch (sttError) {
                console.error('STT Error:', sttError.message);
                return res.status(500).json({
                    success: false,
                    error: `Speech-to-text failed: ${sttError.message}. Please check your AWS credentials and try again.`,
                    sessionId,
                });
            }

            // --- Step 2: Run the agentic tutoring loop ---
            console.log('\n🧠 Running agentic tutoring loop...');
            const agentResult = await runAgentLoop(transcription, subject, sessionId);

            // --- Step 3: Synthesize the spoken response to audio ---
            console.log('\n🔊 Synthesizing speech...');
            let audioBase64 = null;
            try {
                // Call synthesizeSpeech with the full text response from the agent
                const audioBuffer = await synthesizeSpeech(agentResult.spokenResponse, subject);
                if (audioBuffer) {
                    audioBase64 = audioBuffer.toString('base64');
                }
            } catch (ttsError) {
                // TTS failure is non-fatal — we still return text
                console.error('TTS Error (non-fatal):', ttsError.message);
            }

            // --- Build response ---
            const elapsed = Date.now() - startTime;
            console.log(`\n✅ Request processed in ${elapsed}ms`);

            return res.json({
                success: agentResult.success,
                transcription,
                topic: agentResult.topic,
                steps: agentResult.steps,
                weakTopics: agentResult.weakTopics,
                sessionId,
                sessionStats: agentResult.sessionStats,
                audio: audioBase64,
                audioMimeType: 'audio/mpeg',
                spokenResponse: agentResult.spokenResponse,
                processingTimeMs: elapsed,
            });

        } catch (err) {
            console.error('[AgentController] ❌ Unhandled error:', err);
            return res.status(500).json({
                success: false,
                error: `Processing failed: ${err.message}`,
            });
        }
    },
];

/**
 * GET /api/agent/session/:sessionId
 * 
 * Returns session data (conversation history, weak topics) for a given session.
 */
const getSession = async (req, res) => {
    try {
        const { sessionId } = req.params;
        const session = getSessionData(sessionId);
        res.json({ success: true, session });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
};

module.exports = { processAgentRequest, getSession };
