// public/js/main.js
// Application entry point + state machine. Wires together UI (DOM screens),
// Renderer (canvas), InputManager, audio, ParticleSystem, the offline LocalGame
// engine and the online Network client. The same render loop drives both modes;
// online uses interpolated snapshots, offline runs the shared physics locally.
(function (root) {
  "use strict";
  var C = root.Constants;

  var STATES = {
    LOADING: "LOADING", MENU: "MENU", HOWTO: "HOWTO", SETTINGS: "SETTINGS",
    TEAM_SELECT: "TEAM_SELECT", FORMATION: "FORMATION", DIFFICULTY: "DIFFICULTY",
    ONLINE_HUB: "ONLINE_HUB", PUBLIC: "PUBLIC", LOBBY: "LOBBY", ROOM_SETTINGS: "ROOM_SETTINGS",
    COUNTDOWN: "COUNTDOWN", PLAYING: "PLAYING", PAUSED: "PAUSED", SUBS: "SUBS",
    HALFTIME: "HALFTIME", FULLTIME: "FULLTIME", TRAINING: "TRAINING", RESULTS: "RESULTS",
    LEADERBOARD: "LEADERBOARD"
  };

  function Game() {
    this.state = STATES.LOADING;
    this.ctx = {};            // transient flow context (selected team, mode, etc.)
    this.settings = JSON.parse(localStorage.getItem("numfut_cfg") || '{"music":true,"sfx":true,"haptics":true}');
    this.online = false;
    this.local = null;        // LocalGame instance (training/offline)
    this.lastT = 0;
  }

  Game.prototype.boot = function () {
    var app = document.getElementById("app");
    this.canvas = document.getElementById("game");
    this.uiRoot = document.getElementById("ui");
    root.UI.init(this.uiRoot);
    this.input = new root.InputManager();
    this.particles = new root.ParticleSystem();
    this.renderer = new root.Renderer(this.canvas, this.particles);
    this.renderer.resize();
    window.addEventListener("resize", this.renderer.resize.bind(this.renderer));
    if (root.audio) root.audio.setEnabled(this.settings.music, this.settings.sfx);

    this._wireUI();
    this._loadAssets();
    requestAnimationFrame(this._loop.bind(this));
  };

  // Fake-progress loader (assets here are code + procedural audio, so it's quick).
  Game.prototype._loadAssets = function () {
    var self = this, pct = 0;
    var iv = setInterval(function () {
      pct += 8 + Math.random() * 20; if (pct >= 100) { pct = 100; clearInterval(iv); setTimeout(function () { self._toMenu(); }, 250); }
      if (self.state === STATES.LOADING) root.UI.loading(pct);
    }, 120);
  };

  Game.prototype._toMenu = function () {
    this.online = false; this.local = null; root.UI.clearOverlay();
    this.state = STATES.MENU; root.UI.mainMenu();
    if (root.audio && this.settings.music) root.audio.startMusic();
  };

  // Central UI action handler (called by every button in ui.js).
  Game.prototype._wireUI = function () {
    var self = this;
    root.UI.onAction = function (name, data) { self._action(name, data || {}); };
  };

  Game.prototype._action = function (name, data) {
    switch (name) {
      // --- Menu navigation ---
      case "online": this.online = true; this._ensureNet(); this.state = STATES.ONLINE_HUB; root.UI.onlineHub(); break;
      case "training": this.online = false; this.state = STATES.TRAINING; root.UI.trainingMenu(); break;
      case "howto": this.state = STATES.HOWTO; root.UI.howto(); break;
      case "settings": this.state = STATES.SETTINGS; root.UI.settings(this.settings); break;
      case "leaderboard": this._ensureNet(); this.net.getLeaderboard(); this.state = STATES.LEADERBOARD; root.UI.leaderboard([]); break;
      case "back": this._back(); break;

      // --- Settings ---
      case "toggleSetting":
        this.settings[data.key] = data.value; localStorage.setItem("numfut_cfg", JSON.stringify(this.settings));
        if (root.audio) root.audio.setEnabled(this.settings.music, this.settings.sfx);
        root.UI.settings(this.settings); break;

      // --- Online flow ---
      case "setName": if (this.net) this.net.setName(data.name); break;
      case "createRoom": this.ctx.creating = true; this.state = STATES.TEAM_SELECT; root.UI.teamSelect({ title: "Escolhe a tua equipa" }); break;
      case "joinRoom": this.ctx.joinCode = data.code; this.ctx.joining = true; this.state = STATES.TEAM_SELECT; root.UI.teamSelect({ title: "Escolhe a tua equipa" }); break;
      case "publicRooms": this.net.getPublicRooms(); this.state = STATES.PUBLIC; root.UI.publicRooms([]); break;
      case "roomSettings": this.state = STATES.ROOM_SETTINGS; root.UI.roomSettings(this.ctx.roomSettings || {}); break;

      // --- Team / formation selection ---
      case "selectTeam": this.ctx.teamId = data.teamId; break;
      case "confirmTeam":
        if (!this.ctx.teamId) { root.UI.toast("Escolhe uma equipa primeiro"); break; }
        this.state = STATES.FORMATION; root.UI.formationSelect(); break;
      case "selectFormation":
        this.ctx.formation = data.formation;
        if (this.online) this._enterOnlineRoom();
        else if (this.ctx.mode === "vsAI") { this.state = STATES.DIFFICULTY; root.UI.difficultySelect(); }
        else this._startTraining();
        break;
      case "selectDifficulty": this.ctx.difficulty = data.difficulty; this._startTraining(); break;
      case "changeTeam": this.state = STATES.TEAM_SELECT; root.UI.teamSelect({ title: "Muda de equipa" }); break;

      // --- Training ---
      case "selectTraining":
        this.ctx.mode = data.mode; this.state = STATES.TEAM_SELECT;
        if (data.mode === "livre" || data.mode === "dribles" || data.mode === "guarda" || data.mode === "passe" || data.mode === "remate" || data.mode === "penaltis" || data.mode === "vsAI") {
          root.UI.teamSelect({ title: "Escolhe a tua equipa" });
        }
        break;
      case "retryTraining": root.UI.clearOverlay(); this._startTraining(); break;

      // --- Lobby actions ---
      case "ready": if (this.net) this.net.ready(data.ready); break;
      case "chat": if (this.net) this.net.chat(data.text); break;
      case "copyCode": root.UI.toast("C\u00f3digo copiado!"); break;
      case "leaveRoom": if (this.net) this.net.leaveRoom(); this._toMenu(); break;

      // --- In-match overlays ---
      case "resume": this.state = STATES.PLAYING; root.UI.clearOverlay(); break;
      case "quitMatch": if (this.net) this.net.leaveRoom(); this._toMenu(); break;
      case "rematch": if (this.net) this.net.rematch(); root.UI.toast("Revanche pedida..."); break;
      case "openSubs": this.state = STATES.SUBS; root.UI.subs(this._subState()); break;

      default: break;
    }
  };

  Game.prototype._back = function () {
    switch (this.state) {
      case STATES.HOWTO: case STATES.SETTINGS: case STATES.TRAINING:
      case STATES.ONLINE_HUB: case STATES.LEADERBOARD: this._toMenu(); break;
      case STATES.PUBLIC: this.state = STATES.ONLINE_HUB; root.UI.onlineHub(); break;
      case STATES.ROOM_SETTINGS: this.state = STATES.LOBBY; this._renderLobby(); break;
      case STATES.TEAM_SELECT:
        if (this.online) { this.state = STATES.ONLINE_HUB; root.UI.onlineHub(); }
        else { this.state = STATES.TRAINING; root.UI.trainingMenu(); }
        break;
      case STATES.FORMATION: this.state = STATES.TEAM_SELECT; root.UI.teamSelect({}); break;
      case STATES.DIFFICULTY: this.state = STATES.FORMATION; root.UI.formationSelect(); break;
      default: this._toMenu();
    }
  };

  // ---- ONLINE ----
  Game.prototype._ensureNet = function () {
    if (this.net) return; var self = this;
    this.net = new root.Network(); this.net.connect();
    if (root.UI.nickname) this.net.on("connected", function () { self.net.setName(root.UI.nickname); });
    this.net.on("hello", function (d) { self.teams = d.teams; });
    this.net.on("roomCreated", function (d) { self.ctx.code = d.code; self.ctx.isHost = true; self._toLobby(); });
    this.net.on("roomState", function (d) { self.ctx.roomState = d; self.ctx.roomSettings = d.settings; if (self.state === STATES.LOBBY) self._renderLobby(); });
    this.net.on("joinError", function (d) { root.UI.toast(d.message || "N\u00e3o foi poss\u00edvel entrar"); self.state = STATES.ONLINE_HUB; root.UI.onlineHub(); });
    this.net.on("joinedAsSpectator", function (d) { self.ctx.code = d.code; self.ctx.spectator = true; self._toLobby(); });
    this.net.on("publicRooms", function (d) { if (self.state === STATES.PUBLIC) root.UI.publicRooms(d.rooms || d); });
    this.net.on("chat", function () { if (self.state === STATES.LOBBY) self._renderLobby(); });
    this.net.on("countdown", function () { self.state = STATES.COUNTDOWN; });
    this.net.on("matchStart", function () { self._beginOnlineMatch(); });
    this.net.on("events", function (ev) { self._playEvents(ev); });
    this.net.on("halftime", function (d) { self.state = STATES.HALFTIME; root.UI.halftime(self._matchState(d)); });
    this.net.on("fulltime", function (d) { self.state = STATES.FULLTIME; root.UI.fulltime(self._matchState(d, true)); });
    this.net.on("opponentLeft", function () { root.UI.toast("O advers\u00e1rio saiu"); self._toMenu(); });
    this.net.on("leaderboard", function (d) { if (self.state === STATES.LEADERBOARD) root.UI.leaderboard(d.rows || d); });
  };

  Game.prototype._enterOnlineRoom = function () {
    var sel = { teamId: this.ctx.teamId, formation: this.ctx.formation, name: root.UI.nickname };
    if (this.ctx.creating) this.net.createRoom(sel);
    else if (this.ctx.joining) this.net.joinRoom({ code: this.ctx.joinCode, teamId: this.ctx.teamId, formation: this.ctx.formation, name: root.UI.nickname });
  };
  Game.prototype._toLobby = function () { this.state = STATES.LOBBY; this._renderLobby(); };
  Game.prototype._renderLobby = function () {
    var rs = this.ctx.roomState || {};
    root.UI.lobby({
      code: this.ctx.code, isHost: this.ctx.isHost, spectator: this.ctx.spectator,
      players: rs.players || [], spectators: rs.spectators, chat: rs.chat || [],
      you: rs.you
    });
  };

  Game.prototype._beginOnlineMatch = function () {
    this.state = STATES.PLAYING; root.UI.clearOverlay();
    this.matchOpts = this._matchRenderOpts(this.net.world, this.net.controlSide);
  };

  // ---- TRAINING ----
  Game.prototype._startTraining = function () {
    var self = this;
    this.local = new root.LocalGame({
      mode: this.ctx.mode, teamId: this.ctx.teamId, oppTeamId: this.ctx.oppTeamId || "brasil",
      difficulty: this.ctx.difficulty, input: this.input, weather: C.WEATHER.CLEAR,
      onFinish: function (res) { self.state = STATES.RESULTS; root.UI.trainingResults(res); }
    });
    this.matchOpts = this._matchRenderOpts(this.local.world, "home");
    this._doCountdown(function () { self.state = STATES.PLAYING; });
  };

  Game.prototype._doCountdown = function (done) {
    var self = this, n = 3; this.state = STATES.COUNTDOWN; root.UI.countdown(n);
    if (root.audio) root.audio.whistle();
    var iv = setInterval(function () {
      n--; root.UI.countdown(n);
      if (n < 0) { clearInterval(iv); root.UI.clearOverlay(); done(); }
    }, 800);
  };

  Game.prototype._matchRenderOpts = function (world, controlSide) {
    var h = root.Teams.byId(world.homeTeamId) || {}, a = root.Teams.byId(world.awayTeamId) || {};
    return {
      showHud: true, controlSide: controlSide,
      homeColor: h.primaryColor || "#1565c0", awayColor: a.primaryColor || "#c62828",
      homeName: h.name || "Casa", awayName: a.name || "Fora",
      homeFlag: h.flag || "", awayFlag: a.flag || "", weather: world.weather
    };
  };

  Game.prototype._playEvents = function (ev) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === "goal") { if (root.audio) root.audio.goal(); this.particles.confetti(e.x || C.HALF_W, e.y || C.HALF_H); if (this.net && this.net.world) this.net.world._ripple = 10; }
      else if (e.type === "kick" && root.audio) root.audio.kick();
      else if (e.type === "tackle" && root.audio) root.audio.tackle();
    }
  };

  Game.prototype._matchState = function (d, full) {
    var w = this.online ? (this.net.world || {}) : (this.local && this.local.world) || {};
    var side = this.online ? this.net.controlSide : "home";
    var score = (d && d.score) || w.score || { home: 0, away: 0 };
    var youWon = side === "home" ? score.home > score.away : score.away > score.home;
    return {
      score: score, possession: w.possession, shots: w.shots, shotsOn: w.shotsOn,
      online: this.online, youWon: youWon
    };
  };
  Game.prototype._subState = function () {
    var w = (this.local && this.local.world) || this.net.world; var side = this.online ? this.net.controlSide : "home";
    var team = root.Teams.byId(side === "home" ? w.homeTeamId : w.awayTeamId) || {};
    var roster = team.players || [];
    return { used: w.subsUsed ? w.subsUsed[side] : 0, onField: roster.slice(0, 11), bench: roster.slice(11), selOut: this.ctx.selOut, selIn: this.ctx.selIn };
  };

  // ---- MAIN LOOP ----
  Game.prototype._loop = function (ts) {
    var dt = Math.min(0.05, (ts - this.lastT) / 1000 || 0); this.lastT = ts;
    // Global hotkeys during play.
    if (this.state === STATES.PLAYING) {
      if (this.input.consume("Escape")) { this.state = STATES.PAUSED; root.UI.pause(); }
      else if (this.input.consume("KeyQ")) { this.state = STATES.SUBS; root.UI.subs(this._subState()); }
    } else if ((this.state === STATES.PAUSED || this.state === STATES.SUBS) && this.input.consume("Escape")) {
      this.state = STATES.PLAYING; root.UI.clearOverlay();
    }

    if (this.state === STATES.PLAYING) {
      if (this.online) {
        if (this.net.controlSide) this.net.sendInput(this.input.frame(dt));
        else this.input.frame(dt); // spectator: consume input, send nothing
        var vw = this.net.view();
        if (vw) { this.matchOpts.ping = this.net.ping; this.renderer.draw(vw, this.matchOpts, dt); }
      } else if (this.local) {
        this.local.update(dt);
        this.renderer.draw(this.local.world, this.matchOpts, dt);
        if (this.local.done && this.state === STATES.PLAYING) { /* onFinish handles screen switch */ }
      }
    } else if (this.state === STATES.COUNTDOWN) {
      var w = this.online ? this.net.view() : (this.local && this.local.world);
      if (w) this.renderer.draw(w, this.matchOpts || {}, dt);
    } else if (this.state === STATES.PAUSED || this.state === STATES.SUBS || this.state === STATES.HALFTIME) {
      var w2 = this.online ? this.net.view() : (this.local && this.local.world);
      if (w2) this.renderer.draw(w2, this.matchOpts || {}, dt);
    }
    this.particles.update(dt);
    requestAnimationFrame(this._loop.bind(this));
  };

  // Bootstrap once the DOM and all scripts are ready.
  window.addEventListener("load", function () {
    root.numfut = new Game();
    root.numfut.boot();
  });
})(window);
