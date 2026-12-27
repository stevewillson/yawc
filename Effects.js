// Short synthesized arcade effects. Frequencies are Hz and durations are seconds.
const sounds = {
  fire: [820, 140, 0.09, "square"],
  explosion: [125, 22, 0.38, "sawtooth"],
  pickup: [420, 1320, 0.16, "sine"],
  thrust: [65, 48, 0.12, "triangle"],
  portal: [90, 660, 0.46, "sine"],
  incoming: [1050, 460, 0.22, "triangle"],
};

export class Effects {
  active = 0;
  next = {};
  muted = false;
  volume = 0.35;
  reduced = false;
  alternate = false;

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem("yawc.effects"));
      if (typeof saved?.volume === "number") {
        this.volume = Math.max(0, Math.min(1, saved.volume));
      }
      this.muted = saved?.muted === true;
      this.reduced = saved?.reduced === true;
      this.alternate = saved?.alternate === true;
    } catch { /* Private browsing may disable storage. */ }
  }

  save() {
    const { volume, muted, reduced, alternate } = this;
    if (this.master) this.master.gain.value = muted ? 0 : volume;
    try {
      localStorage.setItem(
        "yawc.effects",
        JSON.stringify({ volume, muted, reduced, alternate }),
      );
    } catch { /* Keep preferences in memory. */ }
  }

  unlock() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.save();
      }
      this.ctx.resume().catch(() => {});
    } catch { /* Audio is optional. */ }
  }

  play(name) {
    const ctx = this.ctx;
    if (
      this.muted || !this.volume || !this.master || ctx.state !== "running" ||
      this.active >= 6
    ) return;
    const now = ctx.currentTime;
    if (now < this.next[name]) return;
    const [start, end, duration, wave] = sounds[name];
    this.next[name] = now + (name === "thrust" ? duration : 0.055);
    const voice = ctx.createOscillator();
    const gain = ctx.createGain();
    voice.type = wave;
    voice.frequency.setValueAtTime(start, now);
    voice.frequency.exponentialRampToValueAtTime(end, now + duration);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    voice.connect(gain).connect(this.master);
    this.active++;
    voice.onended = () => {
      voice.disconnect();
      gain.disconnect();
      this.active--;
    };
    voice.start();
    voice.stop(now + duration);
  }
}
