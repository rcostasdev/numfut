// server.js
// Authoritative NumFut server: serves static client, runs Socket.io rooms,
// simulates online matches at a fixed tick, and keeps an in-memory leaderboard.
const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { v4: uuid } = require("uuid");

const C = require("./shared/constants.js");
const Physics = require("./shared/physics.js");
const Teams = require("./shared/teams.js");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname, "public")));
app.use("/shared", express.static(path.join(__dirname, "shared")));
// Deep link: /join/CODE loads the client which auto-joins via the hash.
app.get("/join/:code", (req, res) => res.redirect("/#join=" + encodeURIComponent(req.params.code)));

const rooms = new Map(); // code -> room
const leaderboard = new Map(); // name -> { wins, losses, goals, games }

function roomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = ""; for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(s) ? roomCode() : s;
}

function publicRoomList() {
  const list = [];
  for (const r of rooms.values()) {
    if (r.private) continue;
    list.push({
      code: r.code, host: r.host && r.host.name, hostTeam: r.host && r.host.teamId,
      guest: r.guest && r.guest.name, guestTeam: r.guest && r.guest.teamId,
      status: r.status, spectators: r.spectators.length
    });
  }
  return list;
}

function emitServerStats() {
  let players = 0, matches = 0;
  for (const r of rooms.values()) { if (r.host) players++; if (r.guest) players++; if (r.status === "playing") matches++; }
  io.emit("serverStats", { players, matches });
}

function emitRoomState(room) {
  const payload = {
    code: room.code, status: room.status, private: room.private, settings: room.settings,
    host: room.host && { name: room.host.name, teamId: room.host.teamId, formation: room.host.formation, ready: room.host.ready },
    guest: room.guest && { name: room.guest.name, teamId: room.guest.teamId, formation: room.guest.formation, ready: room.guest.ready },
    spectators: room.spectators.length
  };
  io.to(room.code).emit("roomState", payload);
}

function startMatch(room) {
  room.status = "playing";
  const homeTeam = Teams.byId(room.host.teamId);
  const awayTeam = Teams.byId(room.guest.teamId);
  room.world = Physics.createWorld({
    homeTeam, awayTeam,
    homeFormation: room.host.formation, awayFormation: room.guest.formation,
    halfLength: room.settings.half, weather: room.settings.weather
  });
  room.inputs = { home: {}, away: {} };
  io.to(room.code).emit("matchStart", {
    homeTeam: homeTeam.id, awayTeam: awayTeam.id,
    homeFormation: room.host.formation, awayFormation: room.guest.formation,
    settings: room.settings
  });
  let acc = 0, last = Date.now();
  room.loop = setInterval(() => {
    const now = Date.now(); acc += (now - last) / 1000; last = now;
    while (acc >= C.DT) {
      Physics.step(room.world, room.inputs, C.DT);
      acc -= C.DT;
      if (room.world.time >= room.world.halfLength) {
        if (room.world.half === 1) {
          room.world.half = 2; room.world.time = 0;
          Physics.resetPositions(room.world, "away");
          io.to(room.code).emit("halftime", { score: room.world.score });
        } else { return endMatch(room); }
      }
    }
  }, 1000 / C.TICK_RATE);
  room.snap = setInterval(() => {
    if (!room.world) return;
    io.to(room.code).emit("snapshot", serializeWorld(room.world));
  }, 1000 / C.SNAPSHOT_RATE);
  emitServerStats();
}

function serializeWorld(w) {
  function ser(arr) { return arr.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), a: +p.angle.toFixed(2), s: Math.round(p.stamina), n: p.number, c: p.isCaptain, t: p.tint })); }
  return {
    h: ser(w.home), a: ser(w.away),
    b: { x: Math.round(w.ball.x), y: Math.round(w.ball.y) },
    sc: w.score, t: Math.round(w.time), half: w.half,
    ctrl: w.controlled, poss: w.possession, shots: w.shots, shotsOn: w.shotsOn,
    ev: w.events
  };
}

function endMatch(room) {
  clearInterval(room.loop); clearInterval(room.snap);
  const s = room.world.score;
  const result = { score: s, homeTeam: room.host.teamId, awayTeam: room.guest.teamId };
  recordResult(room.host.name, s.home, s.away);
  recordResult(room.guest.name, s.away, s.home);
  room.status = "finished"; room.world = null;
  io.to(room.code).emit("fulltime", result);
  emitServerStats();
}

function recordResult(name, gf, ga) {
  if (!name) return;
  const e = leaderboard.get(name) || { wins: 0, losses: 0, goals: 0, games: 0 };
  e.games++; e.goals += gf;
  if (gf > ga) e.wins++; else if (gf < ga) e.losses++;
  leaderboard.set(name, e);
}

function leaderboardArray() {
  return Array.from(leaderboard.entries()).map(([name, e]) => ({
    name, wins: e.wins, losses: e.losses, goals: e.goals, games: e.games,
    perGame: e.games ? +(e.goals / e.games).toFixed(2) : 0,
    winrate: e.games ? Math.round((e.wins / e.games) * 100) : 0
  })).sort((a, b) => b.wins - a.wins || b.goals - a.goals).slice(0, 50);
}

io.on("connection", (socket) => {
  socket.data = {};
  socket.emit("hello", { teams: Teams.TEAMS.map(t => ({ id: t.id, name: t.name, flag: t.flag, stats: t.stats, primaryColor: t.primaryColor, kitPattern: t.kitPattern })) });
  socket.emit("publicRooms", publicRoomList());
  emitServerStats();

  socket.on("setName", (name) => { socket.data.name = String(name || "Jogador").slice(0, 16); });

  socket.on("createRoom", ({ name, teamId, formation, settings }) => {
    const code = roomCode();
    const room = {
      code, status: "waiting", private: !!(settings && settings.private),
      settings: { half: (settings && settings.half) || C.DEFAULT_HALF_SECONDS, weather: (settings && settings.weather) || C.WEATHER.CLEAR, private: !!(settings && settings.private) },
      host: { id: socket.id, name: name || socket.data.name || "Anfitriao", teamId: teamId || "portugal", formation: formation || "4-4-2", ready: false },
      guest: null, spectators: []
    };
    rooms.set(code, room);
    socket.join(code); socket.data.room = code; socket.data.role = "host";
    socket.emit("roomCreated", { code });
    emitRoomState(room); io.emit("publicRooms", publicRoomList()); emitServerStats();
  });

  socket.on("joinRoom", ({ name, teamId, formation, code }) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room) return socket.emit("joinError", "Sala nao encontrada.");
    if (room.guest && room.status !== "finished") {
      // Join as spectator.
      if (room.spectators.length >= C.MAX_SPECTATORS) return socket.emit("joinError", "Sala cheia.");
      room.spectators.push(socket.id);
      socket.join(code); socket.data.room = code; socket.data.role = "spectator";
      socket.emit("joinedAsSpectator", { code, status: room.status });
      emitRoomState(room); return;
    }
    room.guest = { id: socket.id, name: name || socket.data.name || "Adversario", teamId: teamId || "brasil", formation: formation || "4-3-3", ready: false };
    socket.join(code); socket.data.room = code; socket.data.role = "guest";
    emitRoomState(room); io.emit("publicRooms", publicRoomList()); emitServerStats();
  });

  socket.on("updateSelection", ({ teamId, formation }) => {
    const room = rooms.get(socket.data.room); if (!room) return;
    const me = socket.data.role === "host" ? room.host : room.guest;
    if (!me) return;
    if (teamId) me.teamId = teamId; if (formation) me.formation = formation;
    emitRoomState(room);
  });

  socket.on("chat", (msg) => {
    const room = rooms.get(socket.data.room); if (!room) return;
    io.to(room.code).emit("chat", { name: socket.data.name || "?", msg: String(msg).slice(0, 200) });
  });

  socket.on("roomSettings", (settings) => {
    const room = rooms.get(socket.data.room); if (!room || socket.data.role !== "host") return;
    room.settings = { half: settings.half || room.settings.half, weather: settings.weather || room.settings.weather, private: !!settings.private };
    room.private = !!settings.private;
    emitRoomState(room); io.emit("publicRooms", publicRoomList());
  });

  socket.on("ready", (isReady) => {
    const room = rooms.get(socket.data.room); if (!room) return;
    const me = socket.data.role === "host" ? room.host : room.guest;
    if (!me) return; me.ready = !!isReady;
    emitRoomState(room);
    if (room.host && room.guest && room.host.ready && room.guest.ready && room.status === "waiting") {
      room.status = "countdown";
      io.to(room.code).emit("countdown");
      io.emit("publicRooms", publicRoomList());
      setTimeout(() => { if (rooms.get(room.code) && room.status === "countdown") startMatch(room); }, 3200);
    }
  });

  socket.on("input", (inp) => {
    const room = rooms.get(socket.data.room); if (!room || !room.world) return;
    if (socket.data.role === "host") room.inputs.home = inp;
    else if (socket.data.role === "guest") room.inputs.away = inp;
  });

  socket.on("rematch", () => {
    const room = rooms.get(socket.data.room); if (!room) return;
    room.rematch = (room.rematch || 0) + 1;
    if (room.rematch >= 2) { room.rematch = 0; room.host.ready = room.guest.ready = false; room.status = "waiting"; emitRoomState(room); }
  });

  socket.on("getLeaderboard", () => socket.emit("leaderboard", leaderboardArray()));
  socket.on("getPublicRooms", () => socket.emit("publicRooms", publicRoomList()));

  socket.on("leaveRoom", () => cleanup(socket));
  socket.on("disconnect", () => cleanup(socket));
});

function cleanup(socket) {
  const code = socket.data.room; if (!code) return;
  const room = rooms.get(code); if (!room) return;
  if (socket.data.role === "spectator") {
    room.spectators = room.spectators.filter(id => id !== socket.id);
  } else {
    if (room.loop) clearInterval(room.loop);
    if (room.snap) clearInterval(room.snap);
    io.to(code).emit("opponentLeft");
    rooms.delete(code);
  }
  socket.leave(code); socket.data.room = null;
  io.emit("publicRooms", publicRoomList()); emitServerStats();
}

// Broadcast live counters every 5s as required by the menu ticker.
setInterval(emitServerStats, 5000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("NumFut a correr na porta " + PORT));
