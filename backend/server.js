/**
 * VoiceTA Pro — Main Server Entry Point
 * 
 * Loads environment variables, configures Express middleware,
 * and mounts both the legacy /api/audio and new /api/agent routes.
 */

// Step 0: Load environment variables from .env BEFORE anything else
require('dotenv').config();

const express = require('express');
const cors = require('cors');

// Import route modules
const audioRoutes = require('./routes/audio');
const agentRoutes = require('./routes/agent');

const app = express();
const port = process.env.PORT || 5000;

// --- Middleware ---
app.use(cors());
// Increase payload limit for base64-encoded audio in JSON responses
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// --- Routes ---
// Legacy audio echo route (kept for backward compatibility)
app.use('/api/audio', audioRoutes);

// New agentic tutoring route (VoiceTA Pro)
app.use('/api/agent', agentRoutes);

// --- Health check ---
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', version: '2.0.0', name: 'VoiceTA Pro' });
});

// --- Start server ---
app.listen(port, () => {
    console.log(`\n🎓 VoiceTA Pro backend listening on http://localhost:${port}`);
    console.log(`   AWS Region: ${process.env.AWS_REGION || '(not set)'}`);
    console.log(`   Agent endpoint: POST /api/agent\n`);
});
