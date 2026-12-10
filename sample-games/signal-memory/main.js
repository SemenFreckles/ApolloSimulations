// Signal Memory - watch the sequence, play it back. Touch or mouse; uses WebAudio for tones.
const pads = [...document.querySelectorAll("#pads button")];
const status = document.getElementById("status"), start = document.getElementById("start");
const tones = [261.6, 329.6, 392.0, 523.3];
let audio, seq = [], pos = 0, listening = false, best = 0;

function beep(i, ms) {
  audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.frequency.value = tones[i]; osc.type = "triangle";
  gain.gain.setValueAtTime(0.18, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + ms / 1000);
  osc.connect(gain).connect(audio.destination); osc.start(); osc.stop(audio.currentTime + ms / 1000);
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function flash(i, ms = 380) { pads[i].classList.add("on"); beep(i, ms); await wait(ms); pads[i].classList.remove("on"); await wait(110); }
async function round() {
  listening = false;
  seq.push(Math.floor(Math.random() * 4));
  status.textContent = "Round " + seq.length + " - watch";
  await wait(500);
  for (const i of seq) await flash(i, Math.max(180, 400 - seq.length * 14));
  pos = 0; listening = true; status.textContent = "Your turn";
}
pads.forEach(p => p.addEventListener("pointerdown", async () => {
  if (!listening) return;
  const i = +p.dataset.i;
  flash(i, 200);
  if (i !== seq[pos]) {
    listening = false; best = Math.max(best, seq.length - 1);
    status.textContent = "Signal lost at round " + seq.length + ". Best: " + best;
    seq = []; start.hidden = false; return;
  }
  if (++pos === seq.length) { listening = false; await wait(600); round(); }
}));
start.addEventListener("click", () => { start.hidden = true; seq = []; round(); });
