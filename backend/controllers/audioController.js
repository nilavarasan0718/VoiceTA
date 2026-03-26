const multer = require('multer');

const storage = multer.memoryStorage();
const upload = multer({ storage });

/**
 * POST /api/audio
 * Receives raw audio data, passes it to the AI service, returns audio response.
 */
const processAudio = [
    upload.single('audio'),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ error: 'No audio file provided.' });
            }

            console.log(`[AudioController] Received audio: ${req.file.originalname}, ${req.file.size} bytes`);

            // TODO: Replace with a real AI/TTS API call, e.g.:
            // const responseAudio = await audioService.process(req.file.buffer);
            // For now we echo the received audio back as a mock response
            res.set('Content-Type', req.file.mimetype);
            res.send(req.file.buffer);

        } catch (err) {
            console.error('[AudioController] Error:', err.message);
            res.status(500).json({ error: 'Audio processing failed.' });
        }
    }
];

module.exports = { processAudio };
