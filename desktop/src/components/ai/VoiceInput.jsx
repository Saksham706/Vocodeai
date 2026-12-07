import { useState, useRef, useEffect } from "react";
import { FaMicrophone, FaStop } from "react-icons/fa";
import { AdaptiveVadAnalyzer, createNoiseCancelledStream, recordWithVad } from "../../utils/voiceVad";
import { askVoiceAI } from "../../services/aiApi";

export default function VoiceInput({ onCommand, onInterim }) {
  const [listening, setListening] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [errorNotice, setErrorNotice] = useState("");
  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const latestTranscriptRef = useRef("");
  const committedRef = useRef(false);
  const vadStopRef = useRef(null);
  const vadStreamRef = useRef(null);
  const vadCtxRef = useRef(null);
  const noiseCleanupRef = useRef(null);
  const fallbackActiveRef = useRef(false);
  const manualStopRef = useRef(false);

  const clearTimers = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const cleanupVadAudio = () => {
    fallbackActiveRef.current = false;
    if (vadStopRef.current) {
      try {
        vadStopRef.current();
      } catch {}
      vadStopRef.current = null;
    }
    if (noiseCleanupRef.current) {
      noiseCleanupRef.current();
      noiseCleanupRef.current = null;
    }
    if (vadStreamRef.current) {
      vadStreamRef.current.getTracks().forEach((t) => t.stop());
      vadStreamRef.current = null;
    }
    if (vadCtxRef.current && vadCtxRef.current.state !== "closed") {
      vadCtxRef.current.close().catch(() => {});
      vadCtxRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimers();
      cleanupVadAudio();
      try {
        recognitionRef.current?.abort();
      } catch {}
    };
  }, []);

  const commitAndStop = (text) => {
    const clean = (text || "").trim();
    if (!clean || committedRef.current) return;
    committedRef.current = true;
    clearTimers();
    cleanupVadAudio();
    setLiveText("");
    latestTranscriptRef.current = "";
    try {
      recognitionRef.current?.stop();
    } catch {}
    setListening(false);
    if (onCommand) onCommand(clean);
  };

  const startDirectVadFallback = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorNotice("Microphone access is not supported in this browser.");
      setTimeout(() => setErrorNotice(""), 3000);
      return;
    }

    try {
      cleanupVadAudio();
      fallbackActiveRef.current = true;
      committedRef.current = false;
      manualStopRef.current = false;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      vadStreamRef.current = stream;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") await ctx.resume();
      vadCtxRef.current = ctx;

      const { cleanStream, outputNode, cleanup } = createNoiseCancelledStream(ctx, stream);
      noiseCleanupRef.current = cleanup;

      const vad = new AdaptiveVadAnalyzer({
        fftSize: 512,
        minSpeechThreshold: 13,
        startMargin: 7,
        continueMargin: 4,
        onsetFramesRequired: 2,
      });
      vad.attach(ctx, cleanStream, outputNode);

      setListening(true);
      setLiveText("Listening (VAD)...");

      vadStopRef.current = recordWithVad({
        stream: cleanStream,
        vad,
        silenceTimeoutMs: 650,
        maxDurationMs: 12000,
        minAudioBytes: 1000,
        onSpeechStart: () => setLiveText("Speaking..."),
        onComplete: async (audioPayload) => {
          cleanupVadAudio();
          if (!audioPayload) {
            setListening(false);
            setLiveText("");
            return;
          }
          setLiveText("Transcribing...");
          try {
            const res = await askVoiceAI(null, "", null, null, [], audioPayload, true);
            const text = (res?.transcript || res?.reply || "").trim();
            if (text) {
              commitAndStop(text);
            } else {
              setListening(false);
              setLiveText("");
            }
          } catch (err) {
            console.warn("VAD transcription error:", err);
            setErrorNotice("Voice transcription failed.");
            setTimeout(() => setErrorNotice(""), 3000);
            setListening(false);
            setLiveText("");
          }
        },
        onError: () => {
          cleanupVadAudio();
          setListening(false);
          setLiveText("");
        },
      });
    } catch (err) {
      cleanupVadAudio();
      setErrorNotice("Microphone permission denied.");
      setTimeout(() => setErrorNotice(""), 3000);
      setListening(false);
      setLiveText("");
    }
  };

  const startListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      startDirectVadFallback();
      return;
    }

    try {
      clearTimers();
      committedRef.current = false;
      manualStopRef.current = false;
      fallbackActiveRef.current = false;
      latestTranscriptRef.current = "";
      setLiveText("");

      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalChunk += res[0].transcript;
          } else {
            interimChunk += res[0].transcript;
          }
        }

        const combined = (finalChunk || interimChunk).trim();
        if (combined) {
          latestTranscriptRef.current = combined;
          setLiveText(combined);
          if (onInterim) onInterim(combined);
        }

        if (finalChunk.trim()) {
          commitAndStop(finalChunk);
          return;
        }

        // Fast 400ms silence auto-commit so user doesn't wait for slow browser isFinal
        if (interimChunk.trim()) {
          clearTimers();
          silenceTimerRef.current = setTimeout(() => {
            if (latestTranscriptRef.current && !committedRef.current) {
              commitAndStop(latestTranscriptRef.current);
            }
          }, 400);
        }
      };

      recognition.onerror = (err) => {
        clearTimers();
        if (
          !manualStopRef.current &&
          (err.error === "network" ||
            err.error === "service-not-allowed" ||
            err.error === "audio-capture" ||
            err.error === "aborted")
        ) {
          fallbackActiveRef.current = true;
          try {
            recognitionRef.current?.abort();
          } catch {}
          startDirectVadFallback();
          return;
        }
        if (err.error === "not-allowed" || err.error === "permission-denied") {
          setErrorNotice("Microphone permission denied.");
          setTimeout(() => setErrorNotice(""), 3000);
        } else if (err.error !== "no-speech" && err.error !== "aborted") {
          console.warn("Speech recognition error:", err.error);
        }
        setListening(false);
        setLiveText("");
      };

      recognition.onend = () => {
        clearTimers();
        if (fallbackActiveRef.current) return;
        if (latestTranscriptRef.current && !committedRef.current) {
          commitAndStop(latestTranscriptRef.current);
        } else {
          setListening(false);
          setLiveText("");
        }
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch (e) {
      console.error("Speech initialization error:", e);
      startDirectVadFallback();
    }
  };

  const stopListening = () => {
    manualStopRef.current = true;
    clearTimers();
    if (vadStopRef.current) {
      vadStopRef.current();
      return;
    }
    if (latestTranscriptRef.current && !committedRef.current) {
      commitAndStop(latestTranscriptRef.current);
      return;
    }
    try {
      recognitionRef.current?.stop();
    } catch {}
    setListening(false);
    setLiveText("");
  };

  return (
    <div className="voice-wrapper" style={{ position: "relative" }}>
      <button
        type="button"
        className={`voice-btn ${listening ? "active" : ""}`}
        onClick={listening ? stopListening : startListening}
        title={listening ? "Click to stop listening" : "Click to speak voice command"}
      >
        {listening ? <FaStop /> : <FaMicrophone />}
      </button>

      {(errorNotice || liveText) && (
        <div className="voice-tooltip">
          {errorNotice || liveText}
        </div>
      )}
    </div>
  );
}
