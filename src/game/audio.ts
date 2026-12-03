import { AudioSettings } from './types';

export class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  // Continuous engine & drift nodes
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private driftSource: AudioBufferSourceNode | null = null;
  private driftGain: GainNode | null = null;

  private settings: AudioSettings;
  private engineRunning = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'menu' | 'race' | 'off' = 'off';

  constructor(initialSettings: AudioSettings) {
    this.settings = { ...initialSettings };
  }

  private ensureContext(): boolean {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.04);
  }

  public startEngine(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain || this.engineRunning) return;
    this.engineRunning = true;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineGain = this.ctx.createGain();

    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineOsc1.frequency.value = 58;
    this.engineOsc2.frequency.value = 116;

    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 2.2;

    this.engineGain.gain.value = 0.0001;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Drift tire screech noise loop
    const bufferSize = this.ctx.sampleRate * 1.5;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.driftSource = this.ctx.createBufferSource();
    this.driftSource.buffer = noiseBuffer;
    this.driftSource.loop = true;

    const driftFilter = this.ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1350;
    driftFilter.Q.value = 4.5;

    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;

    this.driftSource.connect(driftFilter);
    driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.sfxGain);
    this.driftSource.start();
  }

  public updateEngine(speedRatio: number, isAccelerating: boolean, isBoosting: boolean, isDrifting: boolean): void {
    if (!this.engineRunning || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const baseFreq = 52 + speedRatio * 128 + (isBoosting ? 42 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.05);

    const filterFreq = 220 + speedRatio * 750 + (isAccelerating ? 240 : 0) + (isBoosting ? 500 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.06);

    const targetVol = 0.045 + speedRatio * 0.055 + (isAccelerating ? 0.025 : 0) + (isBoosting ? 0.035 : 0);
    this.engineGain.gain.setTargetAtTime(targetVol, now, 0.06);

    if (this.driftGain) {
      const driftVol = isDrifting && speedRatio > 0.25 ? 0.075 : 0;
      this.driftGain.gain.setTargetAtTime(driftVol, now, 0.05);
    }
  }

  public stopEngine(): void {
    if (!this.engineRunning) return;
    this.engineRunning = false;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.driftSource?.stop();
    } catch {
      // Ignore already stopped
    }
    this.engineOsc1?.disconnect();
    this.engineOsc2?.disconnect();
    this.engineFilter?.disconnect();
    this.engineGain?.disconnect();
    this.driftSource?.disconnect();
    this.driftGain?.disconnect();
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.driftSource = null;
    this.driftGain = null;
  }

  private musicNoiseBuffer: AudioBuffer | null = null;

  private getMusicNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.musicNoiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.08);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.musicNoiseBuffer = buf;
    }
    return this.musicNoiseBuffer;
  }

  public startMusic(mode: 'menu' | 'race'): void {
    if (this.musicMode === mode && this.musicTimer !== null) return;
    this.stopMusic();
    this.musicMode = mode;
    this.musicStep = 0;

    // Energetic Am -> F -> C -> G arcade synthwave soundtrack
    const tempoMs = mode === 'race' ? 132 : 190;

    // 32-step catchy racing melody (0 = rest)
    const raceLead = [
      880.0, 0, 1046.5, 880.0, 783.99, 0, 659.25, 783.99,
      698.46, 0, 880.0, 783.99, 698.46, 659.25, 587.33, 0,
      523.25, 659.25, 783.99, 0, 1046.5, 987.77, 880.0, 783.99,
      783.99, 880.0, 987.77, 0, 1174.66, 1046.5, 987.77, 783.99,
    ];

    // Smooth chill menu groove melody (16 steps)
    const menuLead = [
      440.0, 0, 523.25, 659.25, 0, 587.33, 523.25, 0,
      349.23, 0, 440.0, 523.25, 0, 493.88, 392.0, 0,
    ];

    // Driving octave bass pattern per chord bar (8 steps per chord: Am, F, C, G)
    const chordRoots = [110.0, 87.31, 130.81, 98.0];
    const chordPads = [
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [261.63, 329.63, 392.0], // C
      [196.0, 246.94, 293.66], // G
    ];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.musicGain || this.settings.muted) return;
      const now = this.ctx.currentTime;
      const step = this.musicStep % 32;
      const chordIdx = Math.floor(step / 8);

      // 1. Warm filtered synth pad on start of each 8-step bar
      if (step % 8 === 0) {
        const padFilter = this.ctx.createBiquadFilter();
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(mode === 'race' ? 1150 : 850, now);
        padFilter.connect(this.musicGain);

        const dur = (tempoMs * 7.5) / 1000;
        for (const freq of chordPads[chordIdx]) {
          const padOsc = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          padOsc.type = 'sawtooth';
          padOsc.frequency.setValueAtTime(freq, now);
          pg.gain.setValueAtTime(0.001, now);
          pg.gain.linearRampToValueAtTime(mode === 'race' ? 0.022 : 0.028, now + 0.08);
          pg.gain.exponentialRampToValueAtTime(0.001, now + dur);
          padOsc.connect(pg);
          pg.connect(padFilter);
          padOsc.start(now);
          padOsc.stop(now + dur + 0.03);
        }
      }

      // 2. Melodic synth lead
      const leadNotes = mode === 'race' ? raceLead : menuLead;
      const leadFreq = leadNotes[this.musicStep % leadNotes.length];
      if (leadFreq > 0) {
        const osc = this.ctx.createOscillator();
        const leadFilter = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = mode === 'race' ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(leadFreq, now);
        leadFilter.type = 'lowpass';
        leadFilter.frequency.setValueAtTime(mode === 'race' ? 2400 : 1600, now);
        g.gain.setValueAtTime(mode === 'race' ? 0.052 : 0.065, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + (mode === 'race' ? 0.16 : 0.24));
        osc.connect(leadFilter);
        leadFilter.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + (mode === 'race' ? 0.18 : 0.26));
      }

      // 3. Punchy synthwave octave bassline
      const rootFreq = chordRoots[chordIdx];
      const playBass = mode === 'race' || step % 2 === 0;
      if (playBass) {
        const bass = this.ctx.createOscillator();
        const bassFilter = this.ctx.createBiquadFilter();
        const bg = this.ctx.createGain();
        const octave = mode === 'race' && step % 2 === 1 ? 2 : 1;
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(rootFreq * octave, now);
        bassFilter.type = 'lowpass';
        bassFilter.frequency.setValueAtTime(mode === 'race' ? 460 : 340, now);
        bg.gain.setValueAtTime(mode === 'race' ? 0.085 : 0.075, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + (mode === 'race' ? 0.12 : 0.21));
        bass.connect(bassFilter);
        bassFilter.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + (mode === 'race' ? 0.13 : 0.22));
      }

      // 4. Driving arcade kick & crisp hi-hat (especially energetic in race mode)
      if (step % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(125, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.09);
        kg.gain.setValueAtTime(mode === 'race' ? 0.14 : 0.08, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        kick.connect(kg);
        kg.connect(this.musicGain);
        kick.start(now);
        kick.stop(now + 0.12);
      }

      if ((mode === 'race' && step % 2 === 1) || (mode === 'menu' && step % 4 === 2)) {
        const noiseBuf = this.getMusicNoiseBuffer();
        if (noiseBuf) {
          const hat = this.ctx.createBufferSource();
          hat.buffer = noiseBuf;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(5500, now);
          const hg = this.ctx.createGain();
          hg.gain.setValueAtTime(mode === 'race' ? 0.035 : 0.018, now);
          hg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
          hat.connect(hp);
          hp.connect(hg);
          hg.connect(this.musicGain);
          hat.start(now);
          hat.stop(now + 0.05);
        }
      }

      this.musicStep++;
    }, tempoMs);
  }

  public stopMusic(): void {
    this.musicMode = 'off';
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playClick(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.06);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playCoin(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [987.77, 1318.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.2, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.19);
    });
  }

  public playBoost(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.35);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public playBrake(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.14);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCollision(intensity = 0.7): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.16);
    g.gain.setValueAtTime(Math.min(0.28, 0.12 + intensity * 0.15), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playCountdown(isGo: boolean): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) {
      osc.frequency.setValueAtTime(1174.66, now + 0.08);
    }
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.36 : 0.22));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.38 : 0.24));
  }

  public playLapComplete(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      g.gain.setValueAtTime(0.18, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.26);
    });
  }

  public playVictoryFanfare(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [
      { f: 523.25, t: 0, d: 0.14 },
      { f: 659.25, t: 0.13, d: 0.14 },
      { f: 783.99, t: 0.26, d: 0.14 },
      { f: 1046.5, t: 0.4, d: 0.45 },
      { f: 783.99, t: 0.56, d: 0.14 },
      { f: 1046.5, t: 0.72, d: 0.6 },
    ];
    notes.forEach((n) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      g.gain.setValueAtTime(0.22, now + n.t);
      g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  public dispose(): void {
    this.stopEngine();
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
