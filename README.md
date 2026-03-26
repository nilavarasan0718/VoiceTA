# VoiceTA

A React.js application that captures microphone audio, sends it to a Node.js backend API, and plays back the audio response.

## Project Structure

```
VoiceTA/
├── frontend/          # React app (Vite + TailwindCSS)
│   └── src/
│       ├── App.jsx    # Main component with recording/playback logic
│       └── index.css  # Tailwind directives + global styles
│
└── backend/           # Node.js + Express API
    ├── server.js      # Entry point
    ├── routes/
    │   └── audio.js   # Audio endpoint router
    ├── controllers/
    │   └── audioController.js  # Request handler
    └── services/
        └── audioService.js     # STT/TTS service stubs
```

## Getting Started

### Prerequisites
- Node.js 18+

### Frontend

```bash
cd frontend
npm install
npm run dev       # Starts at http://localhost:3000
```

### Backend

```bash
cd backend
cp .env.example .env  # Configure your API keys
npm install
node server.js        # Starts at http://localhost:5000
```

> The Vite dev server proxies all `/api` requests to the backend, so no CORS issues during development.

## How it Works

1. User clicks the microphone button → browser captures audio via `MediaRecorder` API
2. On stop, the audio `Blob` is `POST`ed to `http://localhost:5000/api/audio` as `multipart/form-data`
3. The backend receives it, processes it (currently echoes back as a stub), and returns an audio response
4. The frontend creates an object URL from the response and plays it back via an `<audio>` element

## Connecting a Real AI Service

Edit `backend/services/audioService.js` and follow the TODO comments to integrate:
- **STT**: OpenAI Whisper, Google Speech-to-Text, Deepgram, AssemblyAI
- **TTS**: OpenAI TTS, ElevenLabs, Google Cloud TTS
