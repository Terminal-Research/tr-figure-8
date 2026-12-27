// Short ice, spray and contact sounds. Silence if audio is unavailable.
let audio, noise, output;
let muted = false, underwater = false, nextCut = 0;

export function wake() {
  if (muted || !window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    output = audio.createGain();
    output.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

export function sleep() {
  if (audio?.state === 'running') audio.suspend().catch(() => {});
}

export function setMuted(value) {
  muted = value;
  if (output) output.gain.value = muted ? 0 : 1;
  if (!muted && audio) wake();
}

export function world(below) {
  underwater = below;
}

function burst(duration, cutoff, level) {
  if (!audio || muted || audio.state !== 'running') return;
  const now = audio.currentTime;
  const source = audio.createBufferSource();
  source.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = underwater ? cutoff * 0.32 : cutoff;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(level, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(filter).connect(gain).connect(output);
  source.start(now, Math.random() * (0.5 - duration), duration);
}

export function skate(turn, speed, side, active) {
  if (!active || !audio || side || !speed || turn < 0.15 || audio.currentTime < nextCut) return;
  nextCut = audio.currentTime + 0.095;
  burst(0.15, 2600, Math.min(0.025, turn * 0.012));
}

const tap = () => burst(0.07, 4100, 0.08);
const crack = () => burst(0.16, 1900, 0.24);
const spray = () => burst(0.38, 1000, 0.22);
const bump = () => burst(0.23, 480, 0.22);

export const sfx = {
  cross: tap, below: tap, flower: tap, lantern: tap, worn: tap, ui: tap, news: tap,
  crack, big: crack, sealed: crack, hole: crack, eight: crack,
  dive: spray, surface: spray, plop: spray, push: spray,
  struck: bump, warn: bump, over: bump,
};
