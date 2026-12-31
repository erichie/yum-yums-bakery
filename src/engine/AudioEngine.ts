export type MusicMood = 'bakery' | 'abduction' | 'horror' | 'combat' | 'boss' | 'victory' | 'silent';

/**
 * Full Procedural Web Audio Engine
 * Synthesizes:
 * - Dynamic adaptive soundtrack (cozy French bakery -> abduction -> Prey/Dead Space horror -> boss synth)
 * - Destiny-grade weapon SFX, hitmarkers, precision crit chimes, footsteps, glide thrusters, slides
 * - Comedic formant-modulated alien gibberish barks
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private mood: MusicMood = 'silent';
  private musicTimer = 0;
  private musicStep = 0;
  private groanTimer = 4;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private volume = 0.72;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.38;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.masterGain);

      this.createNoiseBuffer();
      this.setupHorrorDrone();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private setupHorrorDrone(): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 46;
    filter.type = 'lowpass';
    filter.frequency.value = 115;
    g.gain.value = 0.0001;
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start();
    this.droneOsc = osc;
    this.droneGain = g;
  }

  public setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.musicStep = 0;
    this.musicTimer = 0;
    if (this.droneGain && this.droneOsc && this.ctx) {
      const t = this.ctx.currentTime;
      if (mood === 'horror') {
        this.droneOsc.frequency.setTargetAtTime(44, t, 0.5);
        this.droneGain.gain.setTargetAtTime(0.28, t, 0.8);
      } else if (mood === 'combat') {
        this.droneOsc.frequency.setTargetAtTime(55, t, 0.25);
        this.droneGain.gain.setTargetAtTime(0.32, t, 0.4);
      } else if (mood === 'boss') {
        this.droneOsc.frequency.setTargetAtTime(49, t, 0.2);
        this.droneGain.gain.setTargetAtTime(0.38, t, 0.3);
      } else if (mood === 'abduction') {
        this.droneOsc.frequency.setTargetAtTime(68, t, 0.15);
        this.droneGain.gain.setTargetAtTime(0.42, t, 0.2);
      } else {
        this.droneGain.gain.setTargetAtTime(0.0001, t, 0.6);
      }
    }
  }

  public update(dt: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;

    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      this.playMusicBeat();
    }

    if (this.mood === 'horror' || this.mood === 'combat') {
      this.groanTimer -= dt;
      if (this.groanTimer <= 0) {
        this.groanTimer = 7 + Math.random() * 9;
        this.playHullGroan();
      }
    }
  }

  private playMusicBeat(): void {
    if (!this.ctx || !this.musicGain) return;
    const t = this.ctx.currentTime;

    if (this.mood === 'bakery') {
      // Cozy Parisian accordion/waltz progression (C - Am - F - G7)
      this.musicTimer = 0.42;
      const melody = [523.25, 659.25, 783.99, 659.25, 440.0, 523.25, 659.25, 523.25, 349.23, 440.0, 523.25, 440.0, 392.0, 493.88, 587.33, 493.88];
      const bass = [130.81, 196.0, 196.0, 130.81, 110.0, 164.81, 164.81, 110.0, 87.31, 130.81, 130.81, 87.31, 98.0, 146.83, 146.83, 98.0];
      const idx = this.musicStep % melody.length;

      this.tone(melody[idx], t, 0.32, 'triangle', 0.13, this.musicGain, 1200);
      if (idx % 2 === 0) {
        this.tone(bass[idx], t, 0.36, 'sine', 0.16, this.musicGain);
      }
      this.musicStep++;
    } else if (this.mood === 'horror') {
      // Sparse eerie Prey/Dead Space sci-fi dissonant chimes
      this.musicTimer = 1.65;
      if (this.musicStep % 3 === 0) {
        const notes = [233.08, 246.94, 311.13, 185.0, 293.66];
        const f = notes[Math.floor(Math.random() * notes.length)];
        this.tone(f, t, 1.4, 'sine', 0.08, this.musicGain);
        this.tone(f * 1.498, t + 0.08, 1.2, 'triangle', 0.04, this.musicGain, 600);
      }
      this.musicStep++;
    } else if (this.mood === 'combat' || this.mood === 'boss') {
      // Punchy Spider-Verse / Destiny pulsing synth bassline
      this.musicTimer = this.mood === 'boss' ? 0.16 : 0.2;
      const pattern =
        this.mood === 'boss'
          ? [65.41, 65.41, 77.78, 65.41, 98.0, 87.31, 77.78, 61.74]
          : [55.0, 55.0, 65.41, 55.0, 73.42, 55.0, 82.41, 65.41];
      const step = this.musicStep % pattern.length;
      this.tone(pattern[step], t, 0.14, 'sawtooth', 0.2, this.musicGain, 420);
      if (step % 2 === 0) {
        this.playKick(t, 0.28, this.musicGain);
      }
      if (step === 2 || step === 6) {
        this.noiseBurst(t, 0.07, 1800, 'highpass', 0.12, this.musicGain);
      }
      if (this.mood === 'boss' && step % 4 === 0) {
        const lead = [261.63, 311.13, 392.0, 369.99][(this.musicStep / 4) % 4];
        this.tone(lead, t, 0.26, 'square', 0.08, this.musicGain, 900);
      }
      this.musicStep++;
    } else if (this.mood === 'abduction') {
      this.musicTimer = 0.28;
      const f = 180 + Math.sin(this.musicStep * 0.7) * 90;
      this.tone(f, t, 0.26, 'sawtooth', 0.15, this.musicGain, 700);
      this.musicStep++;
    } else {
      this.musicTimer = 0.5;
    }
  }

  private playHullGroan(): void {
    if (!this.ctx || !this.musicGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(72 + Math.random() * 24, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 2.4);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, t);
    filter.Q.value = 6;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 2.7);
  }

  // --- Weapons & Destiny Gunplay SFX ---

  public playKnifeSlash(heavy = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Metallic shimmer + whoosh
    this.noiseBurst(t, heavy ? 0.22 : 0.14, heavy ? 1200 : 1800, 'bandpass', heavy ? 0.42 : 0.3);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 1400 : 1900, t);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 320 : 540, t + (heavy ? 0.24 : 0.14));
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.25 : 0.15));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playFrostingShot(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Pneumatic THWUMP + wet pop
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.11);
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.14);
    this.noiseBurst(t, 0.08, 950, 'bandpass', 0.26);
  }

  public playTorchBurst(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.13, 620, 'bandpass', 0.34);
    this.tone(420 + Math.random() * 90, t, 0.09, 'sawtooth', 0.16, this.sfxGain, 1100);
  }

  public playShotgunBlast(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Massive kinetic boom + flour poof + rack click
    this.playKick(t, 0.72, this.sfxGain);
    this.noiseBurst(t, 0.24, 750, 'lowpass', 0.58);
    this.noiseBurst(t + 0.02, 0.18, 2200, 'highpass', 0.22);
    // Crisp pump-rack sound 0.28s later
    this.noiseBurst(t + 0.28, 0.05, 1900, 'bandpass', 0.2);
    this.tone(620, t + 0.34, 0.04, 'square', 0.11, this.sfxGain, 1400);
  }

  public playReload(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.tone(360, t, 0.06, 'square', 0.14, this.sfxGain, 900);
    this.noiseBurst(t + 0.15, 0.09, 1400, 'bandpass', 0.18);
    this.tone(680, t + 0.32, 0.07, 'triangle', 0.18, this.sfxGain);
  }

  public playWaffleBash(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Heavy cast-iron thud + heated sear hiss
    this.playKick(t, 0.65, this.sfxGain);
    this.tone(185, t, 0.18, 'triangle', 0.28, this.sfxGain, 640);
    this.tone(420, t, 0.14, 'sine', 0.16, this.sfxGain);
    this.noiseBurst(t + 0.02, 0.16, 1600, 'bandpass', 0.24);
  }

  public playWaffleBlock(parried = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Resonant cast-iron clang; timed parry adds bright reflect harmonic ring
    this.tone(parried ? 1240 : 620, t, parried ? 0.34 : 0.18, 'triangle', parried ? 0.34 : 0.24, this.sfxGain);
    this.tone(parried ? 1860 : 880, t + 0.01, parried ? 0.3 : 0.14, 'sine', parried ? 0.28 : 0.18, this.sfxGain);
    this.noiseBurst(t, parried ? 0.18 : 0.1, parried ? 2600 : 1400, 'bandpass', parried ? 0.32 : 0.2);
  }

  public playSteamHiss(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Pressurized café steam jet hiss + subtle brass valve whistle
    this.noiseBurst(t, 0.11, 2400 + Math.random() * 450, 'bandpass', 0.26);
    this.tone(1680 + Math.random() * 180, t, 0.08, 'sine', 0.06, this.sfxGain);
  }

  public playSteamPurge(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Concussive valve pop + wide scalding steam blast
    this.playKick(t, 0.55, this.sfxGain);
    this.noiseBurst(t, 0.36, 1900, 'highpass', 0.48);
    this.tone(720, t, 0.22, 'sawtooth', 0.16, this.sfxGain, 1500);
  }

  public playBoomerangThrow(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Aerodynamic gyro-whoosh + metallic ring shimmer
    this.noiseBurst(t, 0.19, 1350, 'bandpass', 0.32);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.16);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playBoomerangCatch(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Crisp leather palm slap + stainless steel chime ring
    this.noiseBurst(t, 0.06, 950, 'lowpass', 0.28);
    this.tone(1320, t, 0.22, 'triangle', 0.22, this.sfxGain);
    this.tone(1980, t + 0.015, 0.18, 'sine', 0.16, this.sfxGain);
  }

  public playMixerZap(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Whirring twin-beater motor hum + snappy plasma arc zap
    const f = 310 + Math.random() * 90;
    this.tone(f, t, 0.07, 'sawtooth', 0.14, this.sfxGain, 1200);
    this.tone(1420 + Math.random() * 240, t, 0.05, 'square', 0.1, this.sfxGain, 2200);
    this.noiseBurst(t, 0.05, 2200, 'bandpass', 0.16);
  }

  public playCookieRailSnap(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Mechanical ratchet click + crisp high-tech magnetic railgun crack
    this.playKick(t, 0.45, this.sfxGain);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1950, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.18);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.21);
    this.noiseBurst(t, 0.12, 2800, 'highpass', 0.28);
  }

  public playSiphonPop(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Pneumatic café N2O cartridge pop + bubbly launch
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.13);
    g.gain.setValueAtTime(0.38, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.16);
    this.noiseBurst(t, 0.1, 1450, 'bandpass', 0.26);
  }

  public playSiphonDetonate(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Frothy cryo-foam burst + sparkling ice crystal chime
    this.playKick(t, 0.72, this.sfxGain);
    this.noiseBurst(t, 0.34, 900, 'bandpass', 0.52);
    this.tone(1180, t + 0.02, 0.22, 'triangle', 0.22, this.sfxGain);
    this.tone(1760, t + 0.05, 0.24, 'sine', 0.18, this.sfxGain);
  }

  public playRollingPinSwing(heavy = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Deep wooden whoosh + gravity-collar hum
    this.noiseBurst(t, heavy ? 0.28 : 0.18, heavy ? 620 : 880, 'bandpass', heavy ? 0.44 : 0.32);
    this.tone(heavy ? 140 : 195, t, heavy ? 0.24 : 0.14, 'triangle', 0.26, this.sfxGain, 520);
  }

  public playRollingPinSlam(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Massive sub-bass gravity-collar thud + metallic fin chime
    this.playKick(t, 0.88, this.sfxGain);
    this.noiseBurst(t, 0.36, 420, 'lowpass', 0.58);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.38);
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.42);
    this.tone(680, t + 0.02, 0.26, 'sine', 0.18, this.sfxGain);
  }

  public playGrenadeThrow(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.12, 1100, 'bandpass', 0.22);
    this.tone(320, t, 0.1, 'sine', 0.16, this.sfxGain);
  }

  public playSourdoughExplosion(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.playKick(t, 0.85, this.sfxGain);
    this.noiseBurst(t, 0.45, 520, 'lowpass', 0.65);
    // Wet doughy sub-boom
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.42);
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  public playOvenTimerSuper(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Iconic kitchen timer DING!! + heroic power chord
    const bellFreqs = [1318.5, 2637.0, 3955.5];
    for (const f of bellFreqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 1.4);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.45);
    }
    this.playKick(t, 0.65, this.sfxGain);
    this.tone(220, t + 0.04, 0.7, 'sawtooth', 0.22, this.sfxGain, 900);
    this.tone(330, t + 0.04, 0.7, 'sawtooth', 0.18, this.sfxGain, 1100);
    this.tone(440, t + 0.04, 0.7, 'triangle', 0.2, this.sfxGain);
  }

  public playHitmarker(crit = false, kill = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (crit) {
      // Crisp Destiny precision headshot chime
      this.tone(1760, t, 0.075, 'triangle', 0.26, this.sfxGain);
      this.tone(2349, t + 0.025, 0.09, 'sine', 0.22, this.sfxGain);
    } else {
      this.tone(1120, t, 0.045, 'square', 0.14, this.sfxGain, 1800);
    }
    if (kill) {
      this.tone(587.33, t + 0.04, 0.12, 'triangle', 0.24, this.sfxGain);
      this.tone(880, t + 0.08, 0.18, 'sine', 0.22, this.sfxGain);
    }
  }

  public playShatterCombo(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Caramelized frost shatter!
    this.noiseBurst(t, 0.22, 3200, 'highpass', 0.4);
    this.tone(1480, t, 0.18, 'triangle', 0.28, this.sfxGain);
    this.tone(2217, t + 0.04, 0.22, 'sine', 0.24, this.sfxGain);
  }

  public playFootstep(isMetal = true): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (isMetal) {
      this.noiseBurst(t, 0.045, 920 + Math.random() * 240, 'bandpass', 0.12);
      this.tone(120 + Math.random() * 30, t, 0.04, 'triangle', 0.1, this.sfxGain);
    } else {
      this.noiseBurst(t, 0.04, 480 + Math.random() * 140, 'lowpass', 0.1);
    }
  }

  public playJump(isDoubleJump = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isDoubleJump ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isDoubleJump ? 220 : 150, t);
    osc.frequency.exponentialRampToValueAtTime(isDoubleJump ? 520 : 280, t + 0.16);
    g.gain.setValueAtTime(isDoubleJump ? 0.18 : 0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.19);
    if (isDoubleJump) {
      this.noiseBurst(t, 0.16, 1400, 'bandpass', 0.2);
    }
  }

  public playSlide(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.34, 850, 'bandpass', 0.24);
  }

  public playPickup(isPage = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = isPage ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((f, i) => {
      this.tone(f, t + i * 0.075, 0.22, 'triangle', 0.22, this.sfxGain!);
    });
  }

  public playBakingChime(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.tone(1046.5, t, 0.55, 'sine', 0.26, this.sfxGain);
    this.tone(1567.98, t + 0.05, 0.55, 'triangle', 0.2, this.sfxGain);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.playKick(t, 0.5, this.sfxGain);
    this.tone(110, t, 0.18, 'sawtooth', 0.28, this.sfxGain, 350);
  }

  public playAlienBark(pitch = 1.0): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const syllables = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < syllables; i++) {
      const start = t + i * 0.085;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const base = (240 + Math.random() * 210) * pitch;
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.8), start + 0.075);
      filter.type = 'bandpass';
      filter.frequency.value = (700 + Math.random() * 900) * pitch;
      filter.Q.value = 5;
      g.gain.setValueAtTime(0.14, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.08);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.085);
    }
  }

  public playDoorOpen(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(t, 0.35, 650, 'bandpass', 0.22);
    this.tone(180, t, 0.32, 'sawtooth', 0.14, this.sfxGain, 320);
  }

  public playAbductionBeam(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 3.2);
    lfo.frequency.value = 9;
    lfoGain.gain.value = 35;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    g.gain.setValueAtTime(0.02, t);
    g.gain.linearRampToValueAtTime(0.32, t + 1.5);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 3.6);
    lfo.stop(t + 3.6);
  }

  private playKick(time: number, gain: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(36, time + 0.14);
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  public playBossTauntSting(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Deep ominous sci-fi brass growl + metallic resonance for Gordon-X9's Holding Cell arrival!
    this.playKick(t, 0.72, this.sfxGain);
    this.tone(72, t, 0.75, 'sawtooth', 0.24, this.sfxGain, 340);
    this.tone(108, t + 0.04, 0.65, 'sawtooth', 0.16, this.sfxGain, 480);
    this.tone(146, t + 0.12, 0.45, 'triangle', 0.14, this.sfxGain, 700);
    this.noiseBurst(t + 0.02, 0.22, 900, 'bandpass', 0.22);
  }

  public playMetalClang(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Crisp metallic blade / steel vent grate clang!
    this.noiseBurst(t, 0.14, 2400, 'bandpass', 0.36);
    this.tone(920, t, 0.28, 'triangle', 0.22, this.sfxGain);
    this.tone(1480, t + 0.01, 0.24, 'sine', 0.16, this.sfxGain);
    this.tone(410, t + 0.02, 0.18, 'square', 0.10, this.sfxGain, 900);
  }

  public playKnifeForge(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Iconic mechanical snap + plasma capacitor charge + razor-steel SHING!
    this.noiseBurst(t, 0.09, 1800, 'bandpass', 0.34);
    this.tone(360, t, 0.16, 'sawtooth', 0.18, this.sfxGain, 1200);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(2480, t + 0.36);
    g.gain.setValueAtTime(0.24, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t + 0.08);
    osc.stop(t + 0.5);
    this.tone(1760, t + 0.14, 0.36, 'triangle', 0.16, this.sfxGain);
  }

  public playPlasmaCut(isFinal = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Plasma-edge sizzle + titanium weld snap (or big electrical short-circuit explosion on final hit!)
    this.noiseBurst(t, isFinal ? 0.42 : 0.18, isFinal ? 1600 : 2800, 'bandpass', isFinal ? 0.56 : 0.36);
    this.tone(isFinal ? 140 : 620, t, isFinal ? 0.45 : 0.16, 'sawtooth', isFinal ? 0.34 : 0.20, this.sfxGain, 1800);
    if (isFinal) {
      this.playKick(t, 0.85, this.sfxGain);
      this.tone(880, t + 0.03, 0.32, 'square', 0.16, this.sfxGain, 2100);
      this.tone(1320, t + 0.08, 0.28, 'triangle', 0.18, this.sfxGain);
    }
  }

  public playRelicPickup(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.tone(330, t, 0.14, 'triangle', 0.22, this.sfxGain);
    this.tone(495, t + 0.07, 0.18, 'triangle', 0.22, this.sfxGain);
    this.tone(660, t + 0.14, 0.26, 'sine', 0.24, this.sfxGain);
  }

  public playRelicDunk(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Iconic Destiny slam-dunk sub-bass drop + resonant metallic lock chime!
    this.playKick(t, 1.0, this.sfxGain);
    this.noiseBurst(t, 0.28, 920, 'bandpass', 0.52);
    this.tone(110, t, 0.42, 'sawtooth', 0.30, this.sfxGain, 680);
    this.tone(523.25, t + 0.08, 0.22, 'triangle', 0.24, this.sfxGain);
    this.tone(783.99, t + 0.16, 0.36, 'triangle', 0.26, this.sfxGain);
    this.tone(1046.5, t + 0.24, 0.44, 'sine', 0.22, this.sfxGain);
  }

  public playRelicThrow(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.22);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.26);
    this.noiseBurst(t, 0.16, 1400, 'highpass', 0.24);
  }

  public playShieldShatter(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Crystalline Destiny immunity-dome shatter + bass impact!
    this.playKick(t, 0.95, this.sfxGain);
    this.noiseBurst(t, 0.48, 2200, 'bandpass', 0.62);
    this.tone(1480, t, 0.24, 'triangle', 0.24, this.sfxGain);
    this.tone(1108, t + 0.06, 0.30, 'triangle', 0.22, this.sfxGain);
    this.tone(880, t + 0.12, 0.38, 'sawtooth', 0.18, this.sfxGain, 2400);
  }

  public playEngramDrop(rarityTier: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Iconic crystalline Destiny engram pop — richer & more shimmering for Legendary/Exotic!
    const base = rarityTier >= 4 ? 740 : rarityTier >= 3 ? 622 : 523;
    this.tone(base, t, 0.16, 'triangle', 0.22, this.sfxGain);
    this.tone(base * 1.5, t + 0.06, 0.24, 'sine', 0.24, this.sfxGain);
    if (rarityTier >= 3) {
      this.tone(base * 2.0, t + 0.12, 0.34, 'sine', 0.26, this.sfxGain);
    }
    if (rarityTier >= 4) {
      // Exotic harmonic golden fanfare!
      this.tone(base * 2.5, t + 0.18, 0.55, 'triangle', 0.28, this.sfxGain);
    }
  }

  public playEngramPickup(rarityTier: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes =
      rarityTier >= 4
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rarityTier >= 3
          ? [440, 554.37, 659.25, 880]
          : [392, 523.25, 659.25];
    notes.forEach((f, idx) => {
      this.tone(f, t + idx * 0.055, 0.26 + idx * 0.04, idx === notes.length - 1 ? 'sine' : 'triangle', 0.22, this.sfxGain!);
    });
  }

  private tone(
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    gainVal: number,
    dest: AudioNode,
    cutoff?: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    if (cutoff) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private noiseBurst(
    time: number,
    dur: number,
    freq: number,
    filterType: BiquadFilterType,
    gainVal: number,
    dest?: AudioNode
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.sfxGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest ?? this.sfxGain);
    src.start(time);
    src.stop(time + dur + 0.02);
  }
}
