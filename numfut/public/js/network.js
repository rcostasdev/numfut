// public/js/network.js
// Socket.io client for ONLINE mode: room create/join, input send, snapshot
// interpolation and light client-side prediction/reconciliation for the player
// the user currently controls. No AI is ever used here.
(function (root) {
  "use strict";
  var C = root.Constants;

  function Network() {
    this.socket = null; this.role = null; this.room = null;
    this.buffer = []; // snapshot buffer for interpolation
    this.ping = 0; this.lastPingSent = 0;
    this.handlers = {};
    this.world = null; // interpolated view world
  }
  Network.prototype.on = function (ev, fn) { this.handlers[ev] = fn; };
  Network.prototype.emit = function (ev, data) { if (this.handlers[ev]) this.handlers[ev](data); };

  Network.prototype.connect = function () {
    if (this.socket) return;
    var self = this;
    this.socket = io();
    this.socket.on("connect", function () { self.emit("connected"); });
    this.socket.on("hello", function (d) { self.teams = d.teams; self.emit("hello", d); });
    this.socket.on("serverStats", function (d) { self.emit("serverStats", d); });
    this.socket.on("publicRooms", function (d) { self.emit("publicRooms", d); });
    this.socket.on("roomCreated", function (d) { self.room = d.code; self.role = "host"; self.emit("roomCreated", d); });
    this.socket.on("roomState", function (d) { self.roomState = d; self.emit("roomState", d); });
    this.socket.on("joinError", function (d) { self.emit("joinError", d); });
    this.socket.on("joinedAsSpectator", function (d) { self.room = d.code; self.role = "spectator"; self.emit("joinedAsSpectator", d); });
    this.socket.on("chat", function (d) { self.emit("chat", d); });
    this.socket.on("countdown", function () { self.emit("countdown"); });
    this.socket.on("matchStart", function (d) { self._initWorld(d); self.emit("matchStart", d); });
    this.socket.on("snapshot", function (d) { self._onSnapshot(d); });
    this.socket.on("halftime", function (d) { self.emit("halftime", d); });
    this.socket.on("fulltime", function (d) { self.emit("fulltime", d); });
    this.socket.on("opponentLeft", function () { self.emit("opponentLeft"); });
    this.socket.on("leaderboard", function (d) { self.emit("leaderboard", d); });
    // Ping measurement using socket.io volatile round-trip.
    setInterval(function () {
      if (!self.socket) return; var t = Date.now();
      self.socket.emit("getPublicRooms");
      self.socket.once("publicRooms", function () { self.ping = Date.now() - t; });
    }, 2000);
  };

  Network.prototype.setName = function (n) { this.socket.emit("setName", n); };
  Network.prototype.createRoom = function (o) { this.socket.emit("createRoom", o); };
  Network.prototype.joinRoom = function (o) { this.socket.emit("joinRoom", o); };
  Network.prototype.updateSelection = function (o) { this.socket.emit("updateSelection", o); };
  Network.prototype.chat = function (m) { this.socket.emit("chat", m); };
  Network.prototype.roomSettings = function (s) { this.socket.emit("roomSettings", s); };
  Network.prototype.ready = function (r) { this.socket.emit("ready", r); };
  Network.prototype.rematch = function () { this.socket.emit("rematch"); };
  Network.prototype.getLeaderboard = function () { this.socket.emit("getLeaderboard"); };
  Network.prototype.getPublicRooms = function () { this.socket.emit("getPublicRooms"); };
  Network.prototype.leaveRoom = function () { if (this.socket) this.socket.emit("leaveRoom"); this.world = null; this.buffer = []; };

  Network.prototype._initWorld = function (d) {
    // Build a local view-world skeleton from team data so the renderer has names/stats.
    var Teams = root.Teams, Physics = root.Physics;
    this.world = Physics.createWorld({
      homeTeam: Teams.byId(d.homeTeam), awayTeam: Teams.byId(d.awayTeam),
      homeFormation: d.homeFormation, awayFormation: d.awayFormation,
      halfLength: d.settings.half, weather: d.settings.weather
    });
    this.controlSide = this.role === "host" ? "home" : this.role === "guest" ? "away" : null;
    this.pending = []; // inputs awaiting server confirmation (for prediction)
  };

  Network.prototype.sendInput = function (frame) {
    if (!this.socket || this.role === "spectator") return;
    this.socket.emit("input", frame);
    // Client-side prediction: apply our own input to the controlled player locally
    // for instant feedback; the next snapshot reconciles authoritative state.
    if (this.world && this.controlSide) {
      var inputs = {}; inputs[this.controlSide] = frame;
      // Predict only the controlled player to avoid diverging the whole sim.
      var side = this.controlSide, ci = this.world.controlled[side], p = this.world[side][ci];
      if (p) {
        var mag = Math.hypot(frame.dx || 0, frame.dy || 0);
        if (mag > 0.05) { p.x += (frame.dx / mag) * C.BASE_SPEED * C.DT; p.y += (frame.dy / mag) * C.BASE_SPEED * C.DT; }
      }
    }
  };

  Network.prototype._onSnapshot = function (snap) {
    this.buffer.push({ t: performance.now(), snap: snap });
    if (this.buffer.length > 12) this.buffer.shift();
    this.latest = snap;
    // Fire events present in the snapshot (goals etc.) for audio/particles.
    if (snap.ev && snap.ev.length) this.emit("events", snap.ev);
  };

  // Produce an interpolated world for rendering, INTERP_DELAY behind real time.
  Network.prototype.view = function () {
    if (!this.world || !this.latest) return this.world;
    var renderTime = performance.now() - C.INTERP_DELAY * 1000;
    var a = null, b = null;
    for (var i = 0; i < this.buffer.length - 1; i++) {
      if (this.buffer[i].t <= renderTime && this.buffer[i + 1].t >= renderTime) { a = this.buffer[i]; b = this.buffer[i + 1]; break; }
    }
    var w = this.world;
    function applyExact(snap) {
      apply(w.home, snap.h); apply(w.away, snap.a);
      w.ball.x = snap.b.x; w.ball.y = snap.b.y;
      w.score = snap.sc; w.time = snap.t; w.half = snap.half;
      w.controlled = snap.ctrl; w.possession = snap.poss; w.shots = snap.shots; w.shotsOn = snap.shotsOn;
    }
    function apply(arr, ser) { for (var j = 0; j < arr.length && j < ser.length; j++) { arr[j].x = ser[j].x; arr[j].y = ser[j].y; arr[j].angle = ser[j].a; arr[j].stamina = ser[j].s; arr[j].tint = ser[j].t; } }
    if (a && b) {
      var span = b.t - a.t || 1, f = (renderTime - a.t) / span;
      lerpApply(w.home, a.snap.h, b.snap.h, f); lerpApply(w.away, a.snap.a, b.snap.a, f);
      w.ball.x = a.snap.b.x + (b.snap.b.x - a.snap.b.x) * f;
      w.ball.y = a.snap.b.y + (b.snap.b.y - a.snap.b.y) * f;
      w.score = b.snap.sc; w.time = b.snap.t; w.half = b.snap.half;
      w.controlled = b.snap.ctrl; w.possession = b.snap.poss; w.shots = b.snap.shots; w.shotsOn = b.snap.shotsOn;
    } else { applyExact(this.latest); }
    return w;
    function lerpApply(arr, sa, sb, f) {
      for (var j = 0; j < arr.length && j < sb.length; j++) {
        var pa = sa[j] || sb[j], pb = sb[j];
        arr[j].x = pa.x + (pb.x - pa.x) * f; arr[j].y = pa.y + (pb.y - pa.y) * f;
        arr[j].angle = pb.a; arr[j].stamina = pb.s; arr[j].tint = pb.t;
      }
    }
  };

  root.Network = Network;
})(window);
