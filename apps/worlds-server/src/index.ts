import { createServer } from "node:http";
import { Server } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { RomaMeaRoom } from "./room";
import { RomaAeternaRoom } from "./public";
import { AMBIENT_MODEL, DIALOGUE_MODEL } from "./agent/mind";

const port = Number(process.env.WORLDS_PORT || 2567);
const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  }
});

const server = new Server({ transport: new WebSocketTransport({ server: httpServer }) });
server.define("roma_mea", RomaMeaRoom);
server.define("roma_aeterna", RomaAeternaRoom);

await server.listen(port);
console.log(`APOLLO WORLDS server listening on ws://localhost:${port}`);
console.log(`NPC minds: dialogue=${DIALOGUE_MODEL}, background=${AMBIENT_MODEL}; scripted lines are used if the Claude API is unavailable.`);
