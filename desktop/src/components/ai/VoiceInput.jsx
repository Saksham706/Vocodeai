import { useState, useRef, useEffect } from "react";
import { FaMicrophone, FaStop } from "react-icons/fa";

export default function VoiceInput({ onCommand, onInterim }) {
  const [listening, setListening] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [errorNotice, setErrorNotice] = useState("");
  const recognitionRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const latestTranscriptRef = useRef("");
  const committedRef = useRef(false);

  const clearTimers = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimers();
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
    setLiveText("");
    latestTranscriptRef.current = "";
    try {
      recognitionRef.current?.stop();
    } catch {}
    setListening(false);
    if (onCommand) onCommand(clean);
  };

  const startListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setErrorNotice("Speech recognition is not supported in this browser.");
      setTimeout(() => setErrorNotice(""), 3000);
      return;
    }

    try {
      clearTimers();
      committedRef.current = false;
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
        if (err.error !== "no-speech" && err.error !== "aborted") {
          console.warn("Speech recognition error:", err.error);
        }
        setListening(false);
        setLiveText("");
      };

      recognition.onend = () => {
        clearTimers();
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
      setListening(false);
    }
  };

  const stopListening = () => {
    clearTimers();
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
          {errorNotice || `🎙️ "${liveText}"`}
        </div>
      )}
    </div>
  );
}
