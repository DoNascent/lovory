/**
 * Lovory · 黑胶唱片机音乐引擎
 *
 * 1) 三首内置氛围曲：完全由 Web Audio 实时合成（无版权素材、无外部文件），
 *    每首都是一段会循环呼吸的 lo-fi 小曲：暖和弦垫 + 拨弦琶音 + 零星风铃 + 唱片沙沙底噪。
 * 2) 用户自己的歌：由播放组件用 HTMLAudioElement 播放（见 VinylPanel / App）。
 */

export interface BuiltinTrack {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  mood: 'day' | 'night';
  accent: string;
}

export const BUILTIN_TRACKS: BuiltinTrack[] = [
  {
    id: 'warm',
    title: '午后翻书',
    subtitle: '暖阳与原声拨弦',
    emoji: '☀️',
    mood: 'day',
    accent: '#E0A46C',
  },
  {
    id: 'starlight',
    title: '星夜慢摇',
    subtitle: '夜灯下慢慢转的慢拍',
    emoji: '🌙',
    mood: 'night',
    accent: '#8E8FD8',
  },
  {
    id: 'rain',
    title: '雨夜留声',
    subtitle: '窗外小雨，唱片沙沙',
    emoji: '🌧️',
    mood: 'night',
    accent: '#7CA6C4',
  },
];

export const CUSTOM_TRACK_ID = 'custom';

export function getBuiltinTrack(id: string): BuiltinTrack | undefined {
  return BUILTIN_TRACKS.find((t) => t.id === id);
}

/** 内置曲目 id → 音符时值等合成参数 */
interface TrackSpec {
  bpm: number;
  chords: number[][]; // 每小节一个和弦（MIDI 音高数组）
  arp: number[]; // 16 个十六分音符步进，-1 休止，其余是和弦音索引
  bells: number[]; // 16 步进，-1 休止，其余是 MIDI 音高
  padLevel: number;
  bassLevel: number;
  pluckLevel: number;
  bellLevel: number;
  crackle: number;
  rain: number;
  cutoff: number;
  reverb: number;
  highOctave: number; // 琶音整体移调
}

const SPECS: Record<string, TrackSpec> = {
  // C 大调 · Fmaj7 → Am7 → Dm7 → G7，像午后翻书时窗外照进来的光
  warm: {
    bpm: 74,
    chords: [
      [53, 57, 60, 64],
      [57, 60, 64, 67],
      [50, 53, 57, 60],
      [55, 59, 62, 65],
    ],
    arp: [0, -1, 2, 1, -1, 3, -1, 2, 1, -1, 0, 3, -1, 2, -1, 1],
    bells: [-1, -1, -1, -1, 72, -1, -1, -1, -1, -1, 76, -1, -1, -1, -1, -1],
    padLevel: 0.075,
    bassLevel: 0.16,
    pluckLevel: 0.12,
    bellLevel: 0.075,
    crackle: 0.5,
    rain: 0,
    cutoff: 1900,
    reverb: 0.26,
    highOctave: 12,
  },
  // F 小调 · Fm7 → Dbmaj7 → Abmaj7 → Eb7，低一点、慢一点、带夜里的星光感
  starlight: {
    bpm: 62,
    chords: [
      [53, 56, 60, 63],
      [49, 53, 56, 60],
      [56, 60, 63, 67],
      [51, 55, 58, 62],
    ],
    arp: [0, -1, -1, 2, -1, 1, -1, -1, 3, -1, -1, 2, -1, 0, -1, -1],
    bells: [-1, -1, -1, 77, -1, -1, -1, -1, -1, -1, 80, -1, -1, 75, -1, -1],
    padLevel: 0.085,
    bassLevel: 0.15,
    pluckLevel: 0.085,
    bellLevel: 0.07,
    crackle: 0.55,
    rain: 0,
    cutoff: 1500,
    reverb: 0.36,
    highOctave: 12,
  },
  // D 小调 · Dm7 → Bbmaj7 → Fmaj7 → Cadd9，配一点雨声
  rain: {
    bpm: 58,
    chords: [
      [50, 53, 57, 60],
      [46, 50, 53, 57],
      [53, 57, 60, 64],
      [48, 55, 62, 64],
    ],
    arp: [0, -1, -1, -1, 2, -1, 1, -1, -1, -1, 3, -1, -1, 2, -1, -1],
    bells: [-1, -1, 74, -1, -1, -1, -1, -1, 69, -1, -1, -1, -1, -1, 72, -1],
    padLevel: 0.085,
    bassLevel: 0.14,
    pluckLevel: 0.075,
    bellLevel: 0.06,
    crackle: 0.45,
    rain: 1,
    cutoff: 1350,
    reverb: 0.4,
    highOctave: 12,
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeReverbImpulse(ctx: AudioContext, seconds = 2.6, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // 轻微低通，让混响更暖，不刺耳
      last = last * 0.62 + white * 0.38;
      data[i] = last * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

/** 老唱片底噪：很低的白噪声 + 随机爆豆声 */
function makeCrackleBuffer(ctx: AudioContext, seconds = 5): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(1, length, rate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.035;
  }
  const pops = Math.floor(seconds * 14);
  for (let p = 0; p < pops; p++) {
    const at = Math.floor(Math.random() * (length - 400));
    const amp = 0.25 + Math.random() * 0.5;
    const len = 30 + Math.floor(Math.random() * 120);
    for (let i = 0; i < len && at + i < length; i++) {
      data[at + i] += amp * Math.exp(-i / (len * 0.22)) * (Math.random() * 2 - 1);
    }
  }
  return buf;
}

/** 雨的底噪：偏粉噪的柔和沙沙声（循环 4 秒） */
function makeRainBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    }
  }
  return buf;
}

interface Session {
  ctx: AudioContext;
  master: GainNode;
  bus: GainNode;
  timer: number;
  closed: boolean;
}

/**
 * 生成式黑胶曲目引擎：start(trackId) 从头开始，stop() 淡出并关闭。
 * 每次 start 都新建 AudioContext（必须在用户点击等手势之后调用）。
 */
export class VinylSynthEngine {
  private session: Session | null = null;
  private currentTrackId: string | null = null;

  get playing(): boolean {
    return Boolean(this.session && !this.session.closed);
  }

  get trackId(): string | null {
    return this.currentTrackId;
  }

  start(trackId: string): boolean {
    const spec = SPECS[trackId];
    if (!spec) return false;
    this.stop();

    const Ctor: typeof AudioContext | undefined =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;

    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      return false;
    }
    void ctx.resume().catch(() => undefined);

    const now = ctx.currentTime;

    // 主音量（淡入）
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.58, now + 0.9);
    master.connect(ctx.destination);

    // 混响
    const reverb = ctx.createConvolver();
    reverb.buffer = makeReverbImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = spec.reverb;
    reverb.connect(wet);
    wet.connect(master);

    // 音色总线 → 温暖低通 → 干声 + 混响
    const bus = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = spec.cutoff;
    tone.Q.value = 0.35;
    const dry = ctx.createGain();
    dry.gain.value = 0.92;
    bus.connect(tone);
    tone.connect(dry);
    dry.connect(master);
    tone.connect(reverb);

    // 唱片沙沙声
    if (spec.crackle > 0) {
      const crackleSrc = ctx.createBufferSource();
      crackleSrc.buffer = makeCrackleBuffer(ctx);
      crackleSrc.loop = true;
      const crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = 'bandpass';
      crackleFilter.frequency.value = 2600;
      crackleFilter.Q.value = 0.5;
      const crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.11 * spec.crackle;
      crackleSrc.connect(crackleFilter);
      crackleFilter.connect(crackleGain);
      crackleGain.connect(master);
      crackleSrc.start(now);
    }

    // 雨声（仅雨夜曲）
    if (spec.rain > 0) {
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = makeRainBuffer(ctx);
      rainSrc.loop = true;
      const rainHp = ctx.createBiquadFilter();
      rainHp.type = 'highpass';
      rainHp.frequency.value = 420;
      const rainLp = ctx.createBiquadFilter();
      rainLp.type = 'lowpass';
      rainLp.frequency.value = 5200;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.16 * spec.rain;
      // 雨势缓慢起伏
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.045 * spec.rain;
      lfo.connect(lfoGain);
      lfoGain.connect(rainGain.gain);
      rainSrc.connect(rainHp);
      rainHp.connect(rainLp);
      rainLp.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start(now);
      lfo.start(now);
    }

    const session: Session = { ctx, master, bus, timer: 0, closed: false };

    const beat = 60 / spec.bpm;
    const barDur = beat * 4;
    const stepDur = barDur / 16;

    const playPad = (freq: number, t: number, dur: number, idx: number) => {
      for (const [wave, detune, level] of [
        ['triangle', -4, 1],
        ['sine', 5, 0.8],
      ] as [OscillatorType, number, number][]) {
        const osc = ctx.createOscillator();
        osc.type = wave;
        osc.frequency.value = freq * (idx % 2 === 0 ? 1 : 1.002);
        osc.detune.value = detune + (Math.random() * 4 - 2);
        const g = ctx.createGain();
        const base = spec.padLevel * level * 0.5;
        const t0 = t + idx * 0.02;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(base, t0 + 0.9);
        g.gain.setValueAtTime(base, t0 + dur * 0.72);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 1.3);
        osc.connect(g);
        g.connect(bus);
        osc.start(t0);
        osc.stop(t0 + dur + 1.4);
      }
    };

    const playBass = (freq: number, t: number, dur: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(spec.bassLevel, t + 0.12);
      g.gain.setValueAtTime(spec.bassLevel, t + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    };

    const playPluck = (freq: number, t: number, level: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const peak = spec.pluckLevel * level;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 1.15);
    };

    const playBell = (freq: number, t: number, level: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = freq * 2.004;
      const g = ctx.createGain();
      const peak = spec.bellLevel * level;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      const g2 = ctx.createGain();
      g2.gain.value = 0.28;
      osc.connect(g);
      osc2.connect(g2);
      g2.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 2.45);
      osc2.start(t);
      osc2.stop(t + 2.45);
    };

    let barIndex = 0;
    let nextBarAt = now + 0.12;

    const scheduleBar = (barStart: number, bar: number) => {
      const chord = spec.chords[bar % spec.chords.length];
      // 和弦垫
      chord.forEach((m, i) => playPad(midiToFreq(m), barStart, barDur, i));
      // 低音
      playBass(midiToFreq(chord[0] - 12), barStart, barDur * 0.96);

      // 拨弦琶音（每 4 小节换一次八度位置，避免完全重复）
      const octaveShift = Math.floor(bar / 4) % 2 === 1 ? 12 : 0;
      for (let step = 0; step < 16; step++) {
        const idx = spec.arp[step];
        if (idx < 0) continue;
        const midi = chord[Math.max(0, Math.min(chord.length - 1, idx))] + spec.highOctave + octaveShift;
        const humanize = (Math.random() - 0.5) * 0.018;
        const level = 0.62 + Math.random() * 0.3;
        playPluck(midiToFreq(midi), barStart + step * stepDur + humanize, level);
      }

      // 稀疏风铃
      for (let step = 0; step < 16; step++) {
        const m = spec.bells[step];
        if (m < 0) continue;
        // 不是每小节都响，偶尔留白更有呼吸感
        if ((bar + step) % 3 === 2) continue;
        const humanize = (Math.random() - 0.5) * 0.03;
        playBell(midiToFreq(m + octaveShift), barStart + step * stepDur + humanize, 0.7 + Math.random() * 0.3);
      }
    };

    const tick = () => {
      if (session.closed) return;
      const horizon = ctx.currentTime + 0.45;
      let guard = 0;
      while (nextBarAt < horizon && guard < 8) {
        scheduleBar(nextBarAt, barIndex);
        barIndex += 1;
        nextBarAt += barDur;
        guard += 1;
      }
    };

    tick();
    session.timer = window.setInterval(tick, 120);
    this.session = session;
    this.currentTrackId = trackId;
    if (import.meta.env.DEV) console.debug('[Lovory Vinyl] generative track started:', trackId);
    return true;
  }

  stop(): void {
    const s = this.session;
    this.session = null;
    this.currentTrackId = null;
    if (!s || s.closed) return;
    window.clearInterval(s.timer);
    try {
      const now = s.ctx.currentTime;
      s.master.gain.cancelScheduledValues(now);
      s.master.gain.setValueAtTime(Math.max(0.0001, s.master.gain.value), now);
      s.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      s.closed = true;
      try {
        void s.ctx.close();
      } catch {
        // ignore
      }
    }, 420);
  }
}

/** 用户自选歌曲：大小上限与格式归一（与后端 validateUploadRequest 的 10MB 限制一致） */
export const MAX_SONG_BYTES = 10 * 1024 * 1024;
export const SONG_ACCEPT = 'audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.webm';

const SONG_MIME_BY_EXT: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  aac: 'audio/aac',
  flac: 'audio/flac',
  webm: 'audio/webm',
};

const SONG_MIME_ALIASES: Record<string, string> = {
  'audio/mpeg': 'audio/mpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/mp4': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/wav': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/ogg': 'audio/ogg',
  'audio/aac': 'audio/aac',
  'audio/flac': 'audio/flac',
  'audio/webm': 'audio/webm',
};

/** 返回可上传/可播放的规范 MIME；不支持时返回 null */
export function resolveSongMime(file: File): string | null {
  const rawType = (file.type || '').split(';')[0].trim().toLowerCase();
  if (rawType && SONG_MIME_ALIASES[rawType]) return SONG_MIME_ALIASES[rawType];
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  return SONG_MIME_BY_EXT[ext] || null;
}
