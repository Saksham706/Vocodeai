/**
 * Adaptive Voice Activity Detection (VAD) & Web Audio Noise-Cancellation utility.
 *
 * - createNoiseCancelledStream: Builds a zero-dependency Web Audio filter chain
 *   (110 Hz high-pass -> 4000 Hz low-pass -> DynamicsCompressor) to strip rumble,
 *   hiss, and volume spikes before VAD analysis and MediaRecorder capture.
 * - AdaptiveVadAnalyzer: Uses speech-band spectral energy (300 Hz - 3400 Hz),
 *   an adaptive EWMA ambient noise floor, onset frame confirmation, and silence
 *   hangover timing for end-of-utterance detection.
 */

export function createNoiseCancelledStream(audioContext, rawStream) {
  if (!audioContext || !rawStream) {
    return {
      cleanStream: rawStream,
      outputNode: null,
      cleanup: () => {},
    };
  }

  const source = audioContext.createMediaStreamSource(rawStream);

  // 1. Strip low-frequency rumble (AC hum, laptop fans, desk bumps)
  const highPass = audioContext.createBiquadFilter();
  highPass.type = "highpass";
  highPass.frequency.value = 110;
  highPass.Q.value = 0.7;

  // 2. Strip high-frequency mic hiss & static while preserving speech formants
  const lowPass = audioContext.createBiquadFilter();
  lowPass.type = "lowpass";
  lowPass.frequency.value = 4000;
  lowPass.Q.value = 0.7;

  // 3. Level voice dynamics and tame sudden transient spikes
  const compressor = audioContext.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.15;

  const destination = audioContext.createMediaStreamDestination();

  source.connect(highPass);
  highPass.connect(lowPass);
  lowPass.connect(compressor);
  compressor.connect(destination);

  const cleanup = () => {
    try {
      source.disconnect();
      highPass.disconnect();
      lowPass.disconnect();
      compressor.disconnect();
    } catch {}
  };

  return {
    cleanStream: destination.stream,
    outputNode: compressor,
    cleanup,
  };
}

export class AdaptiveVadAnalyzer {
  constructor({
    fftSize = 512,
    smoothingTimeConstant = 0.5,
    minSpeechThreshold = 13,
    startMargin = 7,
    continueMargin = 4,
    onsetFramesRequired = 2,
    initialNoiseFloor = 6,
    noiseAdaptRate = 0.04,
  } = {}) {
    this.fftSize = fftSize;
    this.smoothingTimeConstant = smoothingTimeConstant;
    this.minSpeechThreshold = minSpeechThreshold;
    this.startMargin = startMargin;
    this.continueMargin = continueMargin;
    this.onsetFramesRequired = onsetFramesRequired;
    this.noiseFloor = initialNoiseFloor;
    this.noiseAdaptRate = noiseAdaptRate;

    this.analyser = null;
    this.pcmBuffer = null;
    this.startBin = 1;
    this.endBin = 32;

    this.isSpeaking = false;
    this.consecutiveSpeechFrames = 0;
    this.lastSpeechAt = 0;
    this.speechStartedAt = 0;
  }

  attach(audioContext, mediaStream, sourceNode = null) {
    if (!audioContext || (!mediaStream && !sourceNode)) return null;
    const source = sourceNode || audioContext.createMediaStreamSource(mediaStream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = this.fftSize;
    analyser.smoothingTimeConstant = this.smoothingTimeConstant;
    source.connect(analyser);

    const binCount = analyser.frequencyBinCount;
    const binHz = (audioContext.sampleRate || 48000) / this.fftSize;
    this.startBin = Math.max(1, Math.floor(300 / binHz));
    this.endBin = Math.min(binCount - 1, Math.ceil(3400 / binHz));

    this.analyser = analyser;
    this.pcmBuffer = new Uint8Array(binCount);
    this.reset();
    return analyser;
  }

  reset() {
    this.isSpeaking = false;
    this.consecutiveSpeechFrames = 0;
    this.lastSpeechAt = 0;
    this.speechStartedAt = 0;
  }

  /**
   * Samples current frequency data and returns VAD metrics:
   * - speechEnergy: average energy in 300-3400 Hz speech band (0-255)
   * - level: normalized 0..1 audio level for UI visualizers
   * - noiseFloor: current adaptive ambient noise floor
   * - isSpeechFrame: whether this frame exceeds the dynamic speech threshold
   * - isSpeaking: debounced speaking state (with onset confirmation)
   */
  sample(now = Date.now()) {
    if (!this.analyser || !this.pcmBuffer) {
      return {
        speechEnergy: 0,
        level: 0,
        noiseFloor: this.noiseFloor,
        isSpeechFrame: false,
        isSpeaking: false,
      };
    }

    this.analyser.getByteFrequencyData(this.pcmBuffer);

    let speechSum = 0;
    const speechBins = Math.max(1, this.endBin - this.startBin + 1);
    for (let i = this.startBin; i <= this.endBin; i++) {
      speechSum += this.pcmBuffer[i];
    }
    const speechEnergy = speechSum / speechBins;

    const startThreshold = Math.max(
      this.minSpeechThreshold,
      this.noiseFloor + this.startMargin
    );
    const continueThreshold = Math.max(
      this.minSpeechThreshold * 0.78,
      this.noiseFloor + this.continueMargin
    );

    const threshold = this.isSpeaking ? continueThreshold : startThreshold;
    const isSpeechFrame = speechEnergy > threshold;

    if (isSpeechFrame) {
      this.consecutiveSpeechFrames += 1;
      this.lastSpeechAt = now;
      if (!this.isSpeaking && this.consecutiveSpeechFrames >= this.onsetFramesRequired) {
        this.isSpeaking = true;
        this.speechStartedAt = now;
      }
    } else {
      this.consecutiveSpeechFrames = 0;
      // Slowly adapt ambient noise floor during non-speech frames
      this.noiseFloor =
        this.noiseFloor * (1 - this.noiseAdaptRate) +
        Math.min(speechEnergy, 35) * this.noiseAdaptRate;
    }

    const level = Math.min(1, Math.max(0, (speechEnergy - this.noiseFloor * 0.6) / 65));

    return {
      speechEnergy,
      level,
      noiseFloor: this.noiseFloor,
      isSpeechFrame,
      isSpeaking: this.isSpeaking,
    };
  }
}

/**
 * Records audio from an existing MediaStream and automatically stops
 * via adaptive VAD silence detection (or maxDurationMs).
 */
export function recordWithVad({
  stream,
  vad,
  silenceTimeoutMs = 650,
  maxDurationMs = 8000,
  minAudioBytes = 1000,
  minSpeechDurationMs = 220,
  onSpeechStart,
  onLevel,
  onComplete,
  onError,
}) {
  if (!stream || typeof MediaRecorder === "undefined") {
    onError?.(new Error("MediaRecorder is not available."));
    return () => {};
  }

  const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : "audio/webm";

  let mr;
  try {
    mr = new MediaRecorder(stream, { mimeType });
  } catch (err) {
    onError?.(err);
    return () => {};
  }

  const chunks = [];
  let stopped = false;
  let rafId = null;
  let heardSpeech = false;
  let firstSpeechAt = 0;
  let lastSpeechAt = 0;
  const startedAt = Date.now();
  vad?.reset();

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (mr.state !== "inactive") {
      try {
        mr.stop();
      } catch {}
    }
  };

  mr.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  mr.onstop = () => {
    if (rafId) cancelAnimationFrame(rafId);
    const blob = new Blob(chunks, { type: mimeType });
    const speechDuration = firstSpeechAt ? Math.max(0, lastSpeechAt - firstSpeechAt) : 0;
    if (blob.size < minAudioBytes || !heardSpeech || speechDuration < minSpeechDurationMs) {
      onComplete?.(null);
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || "");
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
      onComplete?.(base64 ? { data: base64, mimeType } : null);
    };
    reader.onerror = () => onComplete?.(null);
    reader.readAsDataURL(blob);
  };

  mr.start(150);

  const tick = () => {
    if (stopped || mr.state === "inactive") return;
    const now = Date.now();
    if (vad) {
      const state = vad.sample(now);
      onLevel?.(state.level);
      if (state.isSpeaking) {
        if (!heardSpeech) {
          heardSpeech = true;
          firstSpeechAt = now;
          onSpeechStart?.();
        }
        lastSpeechAt = now;
      }
      if (heardSpeech && !state.isSpeechFrame && now - vad.lastSpeechAt >= silenceTimeoutMs) {
        stop();
        return;
      }
      // If user never spoke within 4s, stop cleanly
      if (!heardSpeech && now - startedAt > Math.min(4500, maxDurationMs)) {
        stop();
        return;
      }
    }
    if (now - startedAt >= maxDurationMs) {
      stop();
      return;
    }
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  return stop;
}
