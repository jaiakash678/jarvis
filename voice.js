/**
 * Voice I/O, Web Audio Synth Effects & Microphone Amplitude Monitor
 */
export class VoiceController {
  constructor({ onStateChange, onInterim, onFinal, onAudioLevel, onVoiceSupport }) {
    this.onStateChange = onStateChange;
    this.onInterim = onInterim;
    this.onFinal = onFinal;
    this.onAudioLevel = onAudioLevel;
    this.onVoiceSupport = onVoiceSupport;

    this.muted = false;
    this.wakeEnabled = false;
    this.isListening = false;
    this.selectedVoiceURI = '';

    this.audioCtx = null;
    this.analyser = null;
    this.micStream = null;
    this.micRaf = null;
    this.recognition = null;

    this._initSpeechRecognition();
  }

  _initSpeechRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      this.onVoiceSupport?.(false, 'Text Input Ready (Speech API unavailable)');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      this.isListening = true;
      this.onStateChange?.('listening');
    };

    rec.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += transcript;
        } else {
          interim += transcript;
        }
      }
      if (interim) {
        this.onInterim?.(interim.trim());
      }
      if (finalText) {
        const cleaned = finalText.trim();
        if (this.wakeEnabled) {
          const wakeMatch = cleaned.match(/(?:hey\s+)?jarvis[\s,:-]*(.*)/i);
          if (wakeMatch) {
            const cmd = wakeMatch[1].trim();
            if (cmd) {
              this.onFinal?.(cmd);
            } else {
              this.playChime('activate');
              this.onInterim?.('Yes? I am listening...');
            }
            return;
          }
        }
        this.onFinal?.(cleaned);
      }
    };

    rec.onerror = (event) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        this.onInterim?.(`Voice link notice: ${event.error}. You can also type commands below.`);
      }
      this.isListening = false;
      this._stopMicMeter();
      this.onStateChange?.('standby');
    };

    rec.onend = () => {
      this.isListening = false;
      this._stopMicMeter();
      if (this.wakeEnabled && !window.speechSynthesis?.speaking) {
        setTimeout(() => {
          if (this.wakeEnabled && !this.isListening) {
            this.startListening(true);
          }
        }, 350);
      } else {
        this.onStateChange?.('standby');
      }
    };

    this.recognition = rec;
    this.onVoiceSupport?.(true, 'READY // WEB SPEECH');
  }

  _ensureAudioContext() {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx?.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  playChime(type = 'activate') {
    if (this.muted) return;
    const ctx = this._ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'activate') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(940, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (type === 'hud') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'alert') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(660, now + 0.12);
      osc.frequency.setValueAtTime(990, now + 0.24);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.46);
    }
  }

  async _startMicMeter() {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const ctx = this._ensureAudioContext();
      if (!ctx) return;
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = ctx.createMediaStreamSource(this.micStream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 128;
      source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const sample = () => {
        if (!this.isListening || !this.analyser) return;
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const norm = Math.min(1, sum / (data.length * 110));
        this.onAudioLevel?.(norm);
        this.micRaf = requestAnimationFrame(sample);
      };
      this.micRaf = requestAnimationFrame(sample);
    } catch {
      // Microphone permission declined or unavailable; visual core still pulses gracefully.
    }
  }

  _stopMicMeter() {
    if (this.micRaf) {
      cancelAnimationFrame(this.micRaf);
      this.micRaf = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.analyser = null;
    this.onAudioLevel?.(0);
  }

  startListening(silent = false) {
    if (!this.recognition) {
      this.onInterim?.('Browser SpeechRecognition is unavailable. Type a command in the bar below.');
      return false;
    }
    if (this.isListening) return true;
    try {
      window.speechSynthesis?.cancel();
      if (!silent) this.playChime('activate');
      this.recognition.start();
      this._startMicMeter();
      return true;
    } catch {
      return false;
    }
  }

  stopListening() {
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
    }
    this._stopMicMeter();
    this.isListening = false;
    this.onStateChange?.('standby');
  }

  toggleListening() {
    if (this.isListening) {
      this.stopListening();
    } else {
      this.startListening(false);
    }
  }

  setWakeMode(enabled) {
    this.wakeEnabled = enabled;
    if (enabled && !this.isListening) {
      this.startListening(false);
    } else if (!enabled && this.isListening) {
      this.stopListening();
    }
  }

  getVoices() {
    if (!window.speechSynthesis) return [];
    return window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  }

  pickPreferredVoice() {
    const voices = this.getVoices();
    if (this.selectedVoiceURI) {
      const explicit = voices.find((v) => v.voiceURI === this.selectedVoiceURI);
      if (explicit) return explicit;
    }
    const priorities = [
      (v) => /uk english male/i.test(v.name),
      (v) => /george|daniel|arthur|oliver|ryan/i.test(v.name),
      (v) => /en-GB/i.test(v.lang),
      (v) => /natural|online/i.test(v.name) && /en/i.test(v.lang)
    ];
    for (const check of priorities) {
      const found = voices.find(check);
      if (found) return found;
    }
    return voices[0] || null;
  }

  speak(text, onDone) {
    if (this.muted || !window.speechSynthesis) {
      this.onStateChange?.('standby');
      onDone?.();
      return;
    }

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = this.pickPreferredVoice();
    if (voice) utter.voice = voice;
    utter.rate = 1.02;
    utter.pitch = 0.94;
    utter.volume = 0.95;

    utter.onstart = () => {
      this.onStateChange?.('speaking');
    };
    utter.onend = () => {
      this.onAudioLevel?.(0);
      this.onStateChange?.('standby');
      onDone?.();
      if (this.wakeEnabled && !this.isListening) {
        setTimeout(() => this.startListening(true), 300);
      }
    };
    utter.onerror = () => {
      this.onAudioLevel?.(0);
      this.onStateChange?.('standby');
      onDone?.();
    };

    window.speechSynthesis.speak(utter);
  }
}
