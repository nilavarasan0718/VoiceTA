import { useState, useRef, useEffect } from 'react';
import './App.css';

// ======================================================================
// VoiceTA Pro — Agentic AI Tutoring Assistant
// 
// Features:
// - Voice recording with MediaRecorder API
// - Subject selector (Math, Science, History, English, Tamil)
// - Conversation history panel showing all agent steps
// - Weak Topics tracker panel on the sidebar
// - Audio playback of AI responses
// - Glassmorphism UI theme
// ======================================================================

// Available subjects for the tutor
const SUBJECTS = [
  { id: 'Math', label: 'Math', icon: '📐' },
  { id: 'Science', label: 'Science', icon: '🔬' },
  { id: 'History', label: 'History', icon: '📜' },
  { id: 'English', label: 'English', icon: '📝' },
  { id: 'Tamil', label: 'Tamil', icon: '🏛️' },
];

// Step icons and colors for the conversation history
const STEP_COLORS = {
  'Analyze': '#a78bfa',  // purple
  'Explain': '#34d399',  // green
  'Example': '#fbbf24',  // amber
  'Quiz': '#f472b6',     // pink
  'Track': '#60a5fa',    // blue
  'Error': '#f87171',    // red
};

// ======================================================================
// HELPER — Convert base64 string to Blob
// ======================================================================

/**
 * Reliably convert a base64 string to a Blob.
 * Uses ArrayBuffer + Uint8Array instead of atob() for large buffers.
 * 
 * @param {string} base64  - Base64 encoded data
 * @param {string} mimeType - MIME type for the blob (e.g. 'audio/mpeg')
 * @returns {Blob}
 */
function base64ToBlob(base64, mimeType = 'audio/mpeg') {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes.buffer], { type: mimeType });
}
function App() {
  // --- State ---
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [subject, setSubject] = useState('Science');
  const [sessionId] = useState(() => crypto.randomUUID());

  // Conversation: array of { type: 'student'|'agent', text, steps?, topic? }
  const [conversation, setConversation] = useState([]);
  const [weakTopics, setWeakTopics] = useState(() => {
    try {
      const saved = localStorage.getItem('voiceta_weakTopics');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [masteredTopics, setMasteredTopics] = useState(() => {
    try {
      const saved = localStorage.getItem('voiceta_masteredTopics');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [sessionStats, setSessionStats] = useState(() => {
    try {
      const saved = localStorage.getItem('voiceta_stats');
      return saved ? JSON.parse(saved) : { totalQuestions: 0, totalTopics: 0 };
    } catch { return { totalQuestions: 0, totalTopics: 0 }; }
  });
  const [currentStep, setCurrentStep] = useState('');
  const [countdown, setCountdown] = useState(null);

  // Quiz answer mode
  const [quizAnswerMode, setQuizAnswerMode] = useState(false);
  const [lastQuizData, setLastQuizData] = useState(null);
  const [quizResult, setQuizResult] = useState(null);
  const [isQuizRecording, setIsQuizRecording] = useState(false);

  // Refs
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const conversationEndRef = useRef(null);
  const currentAudioRef = useRef(null);

  // Auto-scroll to bottom of conversation
  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [conversation]);

  // Persist session data to localStorage
  useEffect(() => {
    localStorage.setItem('voiceta_weakTopics', JSON.stringify(weakTopics));
  }, [weakTopics]);
  useEffect(() => {
    localStorage.setItem('voiceta_masteredTopics', JSON.stringify(masteredTopics));
  }, [masteredTopics]);
  useEffect(() => {
    localStorage.setItem('voiceta_stats', JSON.stringify(sessionStats));
  }, [sessionStats]);

  // ==================================================================
  // RECORDING — Start/Stop mic capture
  // ==================================================================

  const startRecording = async () => {
    try {
      setErrorMsg('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await sendToAgent(audioBlob);
      };

      // Countdown 3 → 2 → 1 → Speak!
      setCountdown(3);
      await new Promise(r => setTimeout(r, 700));
      setCountdown(2);
      await new Promise(r => setTimeout(r, 700));
      setCountdown(1);
      await new Promise(r => setTimeout(r, 700));
      setCountdown('🎤 Speak!');
      await new Promise(r => setTimeout(r, 300));
      setCountdown(null);

      // Start recording after countdown
      mediaRecorderRef.current.start();
      setIsRecording(true);

      // Auto-stop after 30 seconds
      setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          stopRecording();
        }
      }, 30000);

    } catch (err) {
      setCountdown(null);
      console.error('Microphone error:', err);
      setErrorMsg('Could not access microphone. Please grant permission and try again.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
    }
  };

  // ==================================================================
  // AUDIO PLAYBACK — Play Agent Response manually
  // ==================================================================

  const playResponseAudio = async () => {
    if (!audioUrl) return;
    try {
      console.log('[Audio] Playing audio...');
      const audio = new Audio(audioUrl);
      currentAudioRef.current = audio;
      setIsPlaying(true);
      audio.onended = () => {
        setIsPlaying(false);
        currentAudioRef.current = null;
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      };
      audio.onerror = (e) => {
        setIsPlaying(false);
        currentAudioRef.current = null;
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      };
      await audio.play();
    } catch (playErr) {
      console.error('[Audio] Audio play failed:', playErr);
      setIsPlaying(false);
      setAudioUrl(null);
    }
  };

  // ==================================================================
  // AGENT COMMUNICATION — Send audio to /api/agent
  // ==================================================================

  const sendToAgent = async (audioBlob) => {
    setIsProcessing(true);
    setCurrentStep('Uploading audio...');

    const formData = new FormData();
    formData.append('audio', audioBlob, 'recording.webm');
    formData.append('subject', subject);
    formData.append('sessionId', sessionId);

    try {
      const response = await fetch('/api/agent', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server error: ${response.status}`);
      }

      const data = await response.json();

      // Add student message to conversation
      setConversation(prev => [
        ...prev,
        {
          type: 'student',
          text: data.transcription || '(audio)',
          timestamp: new Date().toISOString(),
        },
        {
          type: 'agent',
          topic: data.topic,
          steps: data.steps || [],
          spokenResponse: data.spokenResponse,
          timestamp: new Date().toISOString(),
        },
      ]);

      // Update weak topics and stats
      if (data.weakTopics) setWeakTopics(data.weakTopics);
      if (data.sessionStats) setSessionStats(data.sessionStats);

      // Extract quiz step and enable quiz answer mode
      const quizStep = data.steps?.find(s => s.step === 4);
      if (quizStep) {
        setLastQuizData({
          sessionId,
          topic: data.topic,
          quizText: quizStep.content,
          subject,
        });
        setQuizResult(null);
        setQuizAnswerMode(true);
      }

      // Play audio response if available using Web Audio API via object URL
      if (data.audio) {
        const mimeType = data.audioMimeType || 'audio/mpeg';
        const blob = base64ToBlob(data.audio, mimeType);
        const url = URL.createObjectURL(blob);
        if (currentAudioRef.current) {
          currentAudioRef.current.pause();
          currentAudioRef.current = null;
        }
        setAudioUrl(url);
      }

    } catch (err) {
      console.error('Agent error:', err);
      setErrorMsg(err.message || 'Failed to process your question. Is the backend running?');
    } finally {
      setIsProcessing(false);
      setCurrentStep('');
    }
  };

  // ==================================================================
  // QUIZ VOICE ANSWER — Web Speech API (browser built-in, no upload)
  // ==================================================================

  const handleQuizVoiceAnswer = async () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Speech recognition not supported in this browser. Try Chrome.');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setIsQuizRecording(true);

    recognition.onresult = async (event) => {
      const transcript = event.results[0][0].transcript;
      console.log('Quiz answer heard:', transcript);
      setIsQuizRecording(false);
      setQuizAnswerMode(false);

      // Extract A/B/C/D from transcript
      const text = transcript.toUpperCase();
      let extractedAnswer = null;
      const match = text.match(
        /(?:ANSWER\s+IS\s+|THINK\s+(?:IT'?S?\s+)?|IS\s+|OPTION\s+)?([ABCD])\b/
      );
      if (match) extractedAnswer = match[1];

      try {
        const res = await fetch('/api/agent/quiz-answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            topic: lastQuizData.topic,
            quizText: lastQuizData.quizText,
            subject: lastQuizData.subject,
            transcript,
            extractedAnswer,
          }),
        });
        const result = await res.json();

        setQuizResult({
          isCorrect: result.isCorrect,
          transcript,
          extractedAnswer,
        });

        if (result.weakTopics) setWeakTopics(result.weakTopics);
      } catch (err) {
        console.error('Quiz answer error:', err);
      }
    };

    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      setIsQuizRecording(false);
      setQuizAnswerMode(false);
    };

    recognition.onend = () => {
      setIsQuizRecording(false);
    };

    recognition.start();
  };

  // ==================================================================
  // RENDER
  // ==================================================================

  return (
    <div className="app-root">
      {/* Background Star Particles & Aurora */}
      <div className="space-particles"></div>
      <div className="aurora-bg"></div>

      {/* ============================================================ */}
      {/* HEADER */}
      {/* ============================================================ */}
      <header className="app-header">
        <h1 className="app-title">
          Voice<span className="accent">TA</span>
        </h1>
        <p className="app-subtitle typewriter-text">Agentic AI Tutoring Assistant</p>
      </header>

      <div className="app-layout">
        {/* ============================================================ */}
        {/* MAIN PANEL */}
        {/* ============================================================ */}
        <main className="main-panel">
          {/* --- Subject Selector --- */}
          <div className="glass-card subject-selector">
            <p className="card-label">Select Subject</p>
            <div className="subject-pills">
              {SUBJECTS.map(s => (
                <button
                  key={s.id}
                  className={`subject-pill pill-theme-${s.id.toLowerCase()} ${subject === s.id ? 'active' : ''}`}
                  onClick={() => setSubject(s.id)}
                >
                  <span className="pill-icon">{s.icon}</span>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* --- Conversation History --- */}
          <div className="glass-card conversation-panel">
            <p className="card-label">Conversation</p>
            <div className="conversation-scroll">
              {conversation.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">🎓</div>
                  <p>Ready to Learn! 🎓</p>
                  <p className="empty-hint">Select a subject and ask your question</p>
                </div>
              ) : (
                conversation.map((msg, i) => (
                  <div key={i} className={`msg msg-${msg.type}`}>
                    {msg.type === 'student' ? (
                      /* Student message bubble */
                      <div className="msg-bubble student-bubble">
                        <span className="msg-role">You</span>
                        <p>{msg.text}</p>
                      </div>
                    ) : (
                      /* Agent response with steps */
                      <div className="msg-bubble agent-bubble">
                        <span className="msg-role">VoiceTA Pro</span>
                        {msg.topic && (
                          <div className="agent-topic">
                            📌 <strong>{msg.topic}</strong>
                          </div>
                        )}
                        <div className="agent-steps">
                          {msg.steps?.map((step, j) => (
                            <div
                              key={j}
                              className="step-card"
                              style={{ '--step-color': STEP_COLORS[step.name] || '#64748b' }}
                            >
                              <div className="step-header">
                                <span className="step-icon">{step.icon}</span>
                                <span className="step-name">Step {step.step}: {step.name}</span>
                              </div>
                              <p className="step-content" style={{ whiteSpace: 'pre-wrap' }}>
                                {step.content}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={conversationEndRef} />
            </div>
          </div>

          {/* --- Quiz Answer Banner --- */}
          {quizAnswerMode && lastQuizData && (
            <div className="quiz-answer-banner">
              {isQuizRecording ? (
                <span className="quiz-banner-text">
                  🔴 <strong>Recording... say your answer clearly (5s)</strong>
                </span>
              ) : (
                <span className="quiz-banner-text">
                  🎤 Say your answer: <strong>"I think the answer is A"</strong>
                </span>
              )}
              {!isQuizRecording && (
                <button
                  className="quiz-voice-btn"
                  onClick={handleQuizVoiceAnswer}
                >
                  🎙️ Answer with Voice
                </button>
              )}
              {!isQuizRecording && (
                <button
                  className="quiz-skip-btn"
                  onClick={() => setQuizAnswerMode(false)}
                >
                  Skip
                </button>
              )}
            </div>
          )}

          {/* --- Quiz Result Banner --- */}
          {quizResult && (
            <div className={`quiz-result-banner ${quizResult.isCorrect ? 'correct' : 'wrong'}`}>
              {quizResult.isCorrect
                ? '✅ Correct! Well done!'
                : `❌ Wrong. You said: ${quizResult.correctAnswer || '(unclear)'}`}
            </div>
          )}

          {/* --- Error Message --- */}
          {errorMsg && (
            <div className="glass-card error-card">
              <span>⚠️</span> {errorMsg}
              <button className="error-dismiss" onClick={() => setErrorMsg('')}>✕</button>
            </div>
          )}

          {/* --- Recording Controls --- */}
          <div className="controls-bar">
            {/* Status indicator */}
            <div className="status-indicator">
              {countdown ? (
                <span className="status countdown">
                  <span className="countdown-text">{countdown}</span>
                </span>
              ) : isRecording ? (
                <span className="status recording">
                  <span className="pulse-dot" /> Recording...
                </span>
              ) : isProcessing ? (
                <span className="status processing">
                  <span className="spinner" /> {currentStep || 'Processing...'}
                </span>
              ) : isPlaying ? (
                <span className="status playing">
                  <span className="pulse-dot" /> 🔊 Playing response...
                </span>
              ) : (
                <span className="status ready">Ready</span>
              )}
            </div>

            {audioUrl && !isPlaying && !isRecording && !isProcessing && (
              <button
                className="play-response-btn"
                onClick={playResponseAudio}
              >
                🔊 Play Response
              </button>
            )}

            {/* Mic button */}
            <button
              className={`mic-btn ${isRecording ? 'recording' : 'idle'}`}
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isProcessing}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
            >
              {/* Expanding Rings Animation */}
              <div className="mic-ring ring-1" />
              <div className="mic-ring ring-2" />
              <div className="mic-ring ring-3" />

              {isRecording ? (
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="5" y="5" width="14" height="14" rx="3" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
                </svg>
              )}
            </button>
          </div>
        </main>

        {/* ============================================================ */}
        {/* SIDEBAR — Weak Topics Tracker */}
        {/* ============================================================ */}
        <aside className="sidebar">
          <div className="glass-card weak-topics-card">
            <p className="card-label">📊 Weak Topics Tracker</p>
            {weakTopics.length === 0 ? (
              <div className="empty-state small">
                <p>No weak topics yet.</p>
                <p className="empty-hint">Topics you struggle with will appear here as you ask questions.</p>
              </div>
            ) : (
              <div className="weak-topics-list">
                {weakTopics.map((wt, i) => (
                  <div key={i} className="weak-topic-item">
                    <div className="wt-header">
                      <span className="wt-subject-badge">{wt.subject}</span>
                      <span className="wt-count">×{wt.count}</span>
                    </div>
                    <p className="wt-name">{wt.topic}</p>
                    <p className="wt-reason">{wt.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Session Stats */}
          <div className="glass-card stats-card">
            <p className="card-label">📈 Session Stats</p>
            <div className="stats-grid">
              <div className="stat-item">
                <span className="stat-value">{sessionStats.totalQuestions}</span>
                <span className="stat-label">Questions</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{sessionStats.totalTopics}</span>
                <span className="stat-label">Topics</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{weakTopics.length}</span>
                <span className="stat-label">Weak</span>
              </div>
            </div>
          </div>

          {/* Reset Session Button */}
          <button className="reset-btn" onClick={() => {
            localStorage.removeItem('voiceta_weakTopics');
            localStorage.removeItem('voiceta_masteredTopics');
            localStorage.removeItem('voiceta_stats');
            setWeakTopics([]);
            setMasteredTopics([]);
            setSessionStats({ totalQuestions: 0, totalTopics: 0 });
            setConversation([]);
          }}>
            🔄 Reset Session
          </button>

          {/* Current Subject Info */}
          <div className="glass-card subject-info-card">
            <p className="card-label">🎯 Current Focus</p>
            <div className="current-subject">
              <span className="cs-icon">{SUBJECTS.find(s => s.id === subject)?.icon}</span>
              <span className="cs-name">{subject}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default App;
