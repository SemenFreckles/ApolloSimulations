// Lunar Drift - land softly on the pad. Arrow keys / WASD: left & right rotate, up fires the engine.
const cv = document.getElementById("view"), g = cv.getContext("2d");
const fuelEl = document.getElementById("fuel"), speedEl = document.getElementById("speed"), msg = document.getElementById("msg");
let W, H, ship, terrain, pad, keys = {}, state, wins = 0;

function build() {
  W = cv.width = innerWidth; H = cv.height = innerHeight;
  const n = 24, padAt = 4 + Math.floor(Math.random() * (n - 8));
  terrain = [];
  let y = H * 0.75;
  for (let i = 0; i <= n; i++) {
    if (i === padAt + 1 || i === padAt + 2) { terrain.push([i * W / n, terrain[i - 1][1]]); continue; }
    y = Math.max(H * 0.55, Math.min(H * 0.92, y + (Math.random() - 0.5) * H * 0.14));
    terrain.push([i * W / n, y]);
  }
  pad = { x1: terrain[padAt][0], x2: terrain[padAt + 2][0], y: terrain[padAt][1] };
  ship = { x: W * (0.15 + Math.random() * 0.7), y: 70, vx: (Math.random() - 0.5) * 1.6, vy: 0, a: 0, fuel: 100 };
  state = "fly"; msg.textContent = "";
}
function groundAt(x) {
  for (let i = 1; i < terrain.length; i++) if (x <= terrain[i][0]) {
    const [x1, y1] = terrain[i - 1], [x2, y2] = terrain[i];
    return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
  }
  return H;
}
addEventListener("keydown", e => { keys[e.key.toLowerCase()] = true; if (state !== "fly" && (e.key === " " || e.key === "Enter")) build(); });
addEventListener("keyup", e => keys[e.key.toLowerCase()] = false);
addEventListener("pointerdown", () => { if (state !== "fly") build(); });
addEventListener("resize", build);

function step() {
  const thrust = (keys.arrowup || keys.w) && ship.fuel > 0 && state === "fly";
  if (state === "fly") {
    if (keys.arrowleft || keys.a) ship.a -= 0.045;
    if (keys.arrowright || keys.d) ship.a += 0.045;
    ship.vy += 0.022;
    if (thrust) { ship.vx += Math.sin(ship.a) * 0.06; ship.vy -= Math.cos(ship.a) * 0.06; ship.fuel -= 0.22; }
    ship.x += ship.vx; ship.y += ship.vy;
    if (ship.x < 0) ship.x = W; if (ship.x > W) ship.x = 0;
    if (ship.y + 12 >= groundAt(ship.x)) {
      const onPad = ship.x > pad.x1 + 6 && ship.x < pad.x2 - 6, speed = Math.hypot(ship.vx, ship.vy);
      if (onPad && speed < 1.3 && Math.abs(ship.a) < 0.3) { state = "won"; wins++; msg.textContent = "Touchdown! Landings: " + wins + "\nPress space for a new site"; }
      else { state = "lost"; msg.textContent = (onPad ? "Too fast" : "Missed the pad") + "\nPress space to retry"; }
    }
  }
  g.fillStyle = "#04050a"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#14172a"; g.beginPath(); g.moveTo(0, H);
  for (const [x, y] of terrain) g.lineTo(x, y);
  g.lineTo(W, H); g.fill();
  g.strokeStyle = "#f5b942"; g.lineWidth = 4; g.beginPath(); g.moveTo(pad.x1, pad.y); g.lineTo(pad.x2, pad.y); g.stroke();
  if (state !== "lost") {
    g.save(); g.translate(ship.x, ship.y); g.rotate(ship.a);
    g.fillStyle = "#e8e6f5"; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 10); g.lineTo(-10, 10); g.closePath(); g.fill();
    if (thrust) { g.fillStyle = "#f5b942"; g.beginPath(); g.moveTo(-5, 10); g.lineTo(0, 22 + Math.random() * 8); g.lineTo(5, 10); g.fill(); }
    g.restore();
  }
  fuelEl.textContent = "Fuel " + Math.max(0, ship.fuel).toFixed(0);
  speedEl.textContent = "Speed " + Math.hypot(ship.vx, ship.vy).toFixed(1);
  requestAnimationFrame(step);
}
build(); step();
