/** Confetti, sounds and the "+25 XP" bubble. All of it is decoration: nothing here changes data. */

const COLORS = ['#ff7a59', '#ffc93c', '#35b36b', '#3a86d6', '#7a5cf0', '#ff6b9a'];
const MUTED = 'sound-off';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const soundIsOn = () => localStorage.getItem(MUTED) === null;
export function setSound(on: boolean) {
  if (on) localStorage.removeItem(MUTED);
  else localStorage.setItem(MUTED, '1');
}

let audio: AudioContext | undefined;
const TUNES = {
  task: [659, 880],
  goal: [523, 659, 784, 1047],
  focus: [392, 523, 659, 523, 784],
  level: [523, 659, 784, 1047, 784, 1047, 1319],
};
export function play(tune: keyof typeof TUNES) {
  if (!soundIsOn()) return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    TUNES[tune].forEach((frequency, i) => {
      const at = audio!.currentTime + i * 0.11;
      const tone = audio!.createOscillator();
      const volume = audio!.createGain();
      tone.type = 'triangle';
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(0.16, at + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
      tone.connect(volume).connect(audio!.destination);
      tone.start(at);
      tone.stop(at + 0.34);
    });
  } catch { /* no sound on this device */ }
}

/** Throws confetti from a point on the screen. */
export function confetti(x: number, y: number, pieces: number, power = 9) {
  if (calm()) return;
  const canvas = document.createElement('canvas');
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.className = 'confetti';
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.popover = 'manual';
  document.body.append(canvas);
  canvas.showPopover?.(); // above open dialogs too
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  const bits = Array.from({ length: pieces }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
    const speed = power * (0.4 + Math.random() * 0.8);
    return {
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      turn: Math.random() * 6, spin: (Math.random() - 0.5) * 0.35, color: COLORS[i % COLORS.length],
    };
  });
  const LIFE = 1900;
  const start = performance.now();
  let last = start;
  const frame = (now: number) => {
    const age = now - start;
    const step = Math.min((now - last) / 16.7, 3);
    last = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalAlpha = Math.min(1, Math.max(0, (LIFE - age) / 500));
    for (const b of bits) {
      b.vy += 0.24 * step;
      b.vx *= 0.985 ** step;
      b.x += b.vx * step;
      b.y += b.vy * step;
      b.turn += b.spin * step;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.turn);
      ctx.fillStyle = b.color;
      ctx.fillRect(-6, -4, 12, 8);
      ctx.restore();
    }
    if (age < LIFE) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** The small celebration for one finished task, at the card itself. */
export function celebrateTask(id: string, xp: number) {
  play('task');
  // Wait until the card is drawn in its new place.
  setTimeout(() => {
    const place = document.querySelector('dialog[open]') ?? document.querySelector(`[data-task="${id}"]`);
    const box = place?.getBoundingClientRect();
    const x = Math.min(innerWidth - 60, Math.max(60, box ? box.left + box.width / 2 : innerWidth / 2));
    const y = Math.min(innerHeight - 60, Math.max(90, box ? box.top + 20 : innerHeight / 2));
    confetti(x, y, 36);
    const bubble = document.createElement('div');
    bubble.className = 'xp-bubble';
    bubble.textContent = xp ? `+${xp} XP` : 'Done!'; // no XP while it is blocked
    bubble.style.left = `${x}px`;
    bubble.style.top = `${y}px`;
    bubble.popover = 'manual';
    document.body.append(bubble);
    bubble.showPopover?.(); // above open dialogs too
    setTimeout(() => bubble.remove(), 1500);
  }, 60);
}

export function celebrateBig(tune: 'goal' | 'level') {
  play(tune);
  const pieces = tune === 'level' ? 110 : 60;
  confetti(innerWidth * 0.2, innerHeight * 0.6, pieces, 15);
  confetti(innerWidth * 0.8, innerHeight * 0.6, pieces, 15);
}
