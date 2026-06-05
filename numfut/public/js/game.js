// public/js/game.js
// Local (offline) training engine. Runs the shared physics client-side and
// drives all 7 training sub-modes. No socket connection is used here.
(function (root) {
  "use strict";
  var C = root.Constants, Physics = root.Physics, Teams = root.Teams;

  function LocalGame(opts) {
    this.mode = opts.mode;            // 'vsAI' | 'livre' | 'remate' | 'penaltis' | 'dribles' | 'guarda' | 'passe'
    this.team = Teams.byId(opts.teamId || "portugal");
    this.oppTeam = Teams.byId(opts.oppTeamId || "brasil");
    this.difficulty = opts.difficulty || "profissional";
    this.input = opts.input;          // InputManager
    this.onFinish = opts.onFinish || function () {};
    this.weather = opts.weather || C.WEATHER.CLEAR;
    this.stats = {};
    this.acc = 0;
    this._init();
  }

  LocalGame.prototype._init = function () {
    var w = Physics.createWorld({
      homeTeam: this.team, awayTeam: this.oppTeam,
      homeFormation: "4-3-3", awayFormation: "4-4-2",
      halfLength: 180, weather: this.weather
    });
    this.world = w;
    this.controlSide = "home";
    if (this.mode === "vsAI") { this.ai = new root.AI("away", this.difficulty); }
    if (this.mode === "livre") { this.world.away = []; this.world.halfLength = 1e9; }
    if (this.mode === "remate") this._initRemate();
    if (this.mode === "penaltis") this._initPenaltis();
    if (this.mode === "dribles") this._initDribles();
    if (this.mode === "guarda") this._initGuarda();
    if (this.mode === "passe") this._initPasse();
  };

  // ---- C) TREINO DE REMATE ----
  LocalGame.prototype._initRemate = function () {
    this.spots = [
      { x: C.FIELD_W - 230, y: C.HALF_H }, { x: C.FIELD_W - 200, y: C.HALF_H - 120 },
      { x: C.FIELD_W - 200, y: C.HALF_H + 120 }, { x: C.FIELD_W - 300, y: C.HALF_H - 60 },
      { x: C.FIELD_W - 300, y: C.HALF_H + 60 }, { x: C.FIELD_W - 150, y: C.HALF_H }
    ];
    this.spotIdx = 0; this.world.away = [this.world.away[0]]; // keep only GK
    this.stats = { total: 0, onTarget: 0, goals: 0 };
    this._placeRemate();
  };
  LocalGame.prototype._placeRemate = function () {
    var s = this.spots[this.spotIdx];
    var p = this.world.home[0];
    p.x = s.x; p.y = s.y; this.world.controlled.home = 0;
    this.world.ball.x = s.x + 18; this.world.ball.y = s.y; this.world.ball.vx = 0; this.world.ball.vy = 0;
  };

  // ---- D) TREINO DE PENALTIS ----
  LocalGame.prototype._initPenaltis = function () {
    this.pen = { round: 0, humanKicks: [], aiKicks: [], humanIsKicker: true, suddenDeath: false };
    this.world.away = [this.world.away[0]];
    this._setupPenalty();
  };
  LocalGame.prototype._setupPenalty = function () {
    this.world.ball.x = C.FIELD_W - 110; this.world.ball.y = C.HALF_H;
    this.world.ball.vx = this.world.ball.vy = 0;
    var p = this.world.home[0]; p.x = C.FIELD_W - 140; p.y = C.HALF_H; this.world.controlled.home = 0;
    var gk = this.world.away[0]; gk.x = C.FIELD_W - 8; gk.y = C.HALF_H;
    this.penaltyResolved = false;
  };

  // ---- E) DESAFIO DE DRIBLES ----
  LocalGame.prototype._initDribles = function () {
    this.world.away = []; this.world.home = [this.world.home[0]];
    var p = this.world.home[0]; p.x = 80; p.y = C.HALF_H; this.world.controlled.home = 0;
    this.world.ball.x = 100; this.world.ball.y = C.HALF_H;
    this.gates = []; this.timer = 60; this.score = 0; this.nextGate = 0;
    for (var i = 0; i < 8; i++) {
      var gx = 200 + i * 95, gy = C.HALF_H + Math.sin(i) * 140, gap = 70;
      this.gates.push({ x: gx, y: gy, gap: gap, passed: false });
    }
  };

  // ---- F) TREINO DE GUARDA-REDES ----
  LocalGame.prototype._initGuarda = function () {
    this.world.away = [this.world.away[0], this.world.away[1]];
    var gk = this.world.home[0]; gk.x = 16; gk.y = C.HALF_H; this.world.controlled.home = 0;
    this.world.home = [gk];
    this.stats = { shots: 0, saves: 0 }; this.shotTimer = 1.5; this.shotLive = false;
  };

  // ---- G) PASSE E CONTROLO ----
  LocalGame.prototype._initPasse = function () {
    var h = this.world.home;
    this.passers = [h[1], h[2]]; this.interceptor = h[6];
    this.passers[0].x = 250; this.passers[0].y = 200; this.passers[0].fx = 250; this.passers[0].fy = 200;
    this.passers[1].x = 250; this.passers[1].y = C.FIELD_H - 200; this.passers[1].fx = 250; this.passers[1].fy = C.FIELD_H - 200;
    this.interceptor.x = 250; this.interceptor.y = C.HALF_H;
    this.world.controlled.home = h.indexOf(this.interceptor);
    this.world.away = []; this.passDir = 1; this.passTimer = 0; this.stats = { intercepts: 0 };
  };

  // Main fixed-timestep update.
  LocalGame.prototype.update = function (dt) {
    this.acc += dt;
    while (this.acc >= C.DT) { this._tick(C.DT); this.acc -= C.DT; }
  };

  LocalGame.prototype._tick = function (dt) {
    var hf = this.input.frame(dt);
    var inputs = { home: {}, away: {} };
    inputs[this.controlSide] = hf;

    if (this.mode === "vsAI") {
      inputs.away = this.ai.think(this.world, dt);
      Physics.step(this.world, inputs, dt);
      this._emitEvents();
      if (this.world.time >= this.world.halfLength) {
        if (this.world.half === 1) { this.world.half = 2; this.world.time = 0; Physics.resetPositions(this.world, "away"); }
        else { this.onFinish({ type: "vsAI", score: this.world.score }); this.done = true; }
      }
      return;
    }
    if (this.mode === "livre") { Physics.step(this.world, inputs, dt); if (this.input.consume("KeyR")) Physics.resetPositions(this.world, "home"); this._emitEvents(); return; }
    if (this.mode === "remate") return this._tickRemate(hf, inputs, dt);
    if (this.mode === "penaltis") return this._tickPenaltis(hf, inputs, dt);
    if (this.mode === "dribles") return this._tickDribles(hf, inputs, dt);
    if (this.mode === "guarda") return this._tickGuarda(hf, inputs, dt);
    if (this.mode === "passe") return this._tickPasse(hf, inputs, dt);
  };

  LocalGame.prototype._tickRemate = function (hf, inputs, dt) {
    if (this.input.consume("Tab")) { this.spotIdx = (this.spotIdx + 1) % this.spots.length; this._placeRemate(); }
    var preScore = this.world.score.home;
    var ballMoving = Math.hypot(this.world.ball.vx, this.world.ball.vy) > 30;
    Physics.step(this.world, inputs, dt); this._emitEvents();
    if (hf.shoot) { this.stats.total++; this.shotInFlight = true; this.targetChecked = false; }
    // Detect on-target (ball heading into goal mouth area).
    if (this.shotInFlight && this.world.ball.x > C.FIELD_W - 40 && !this.targetChecked) {
      this.targetChecked = true;
      if (this.world.ball.y > C.GOAL_TOP && this.world.ball.y < C.GOAL_BOTTOM) this.stats.onTarget++;
    }
    if (this.world.score.home > preScore) this.stats.goals++;
    if (this.shotInFlight && !ballMoving && Math.hypot(this.world.ball.vx, this.world.ball.vy) < 20 && this.targetChecked) {
      this.shotInFlight = false;
      if (this.stats.total >= 10) { this.onFinish({ type: "remate", stats: this.stats }); this.done = true; }
      else this._placeRemate();
    }
  };

  LocalGame.prototype._tickPenaltis = function (hf, inputs, dt) {
    var gk = this.world.away[0];
    if (this.pen.humanIsKicker) {
      Physics.step(this.world, inputs, dt);
      if (hf.shoot && !this.penaltyResolved) { this.penaltyResolved = true; this.dive = root.AI.gkDive(this.world.ball.y, 0); }
      if (this.penaltyResolved) {
        gk.y += this.dive.dir * 260 * dt * this.dive.reach;
        gk.y = Math.max(C.GOAL_TOP, Math.min(C.GOAL_BOTTOM, gk.y));
      }
      if (this.penaltyResolved && this.world.ball.x > C.FIELD_W - 20) {
        var scored = this.world.ball.y > C.GOAL_TOP && this.world.ball.y < C.GOAL_BOTTOM && Math.abs(this.world.ball.y - gk.y) > 30;
        this.pen.humanKicks.push(scored); this._nextPenalty();
      }
    } else {
      // Human is GK; AI takes the kick automatically.
      if (!this.penaltyResolved) {
        this.penaltyResolved = true;
        var target = C.GOAL_TOP + 20 + Math.random() * (C.GOAL_MOUTH - 40);
        var sp = this.world.ball;
        var a = Math.atan2(target - sp.y, (C.FIELD_W) - sp.x);
        sp.vx = Math.cos(a) * 600; sp.vy = Math.sin(a) * 600;
      }
      Physics.step(this.world, inputs, dt);
      if (this.world.ball.x > C.FIELD_W - 20) {
        var hgk = this.world.home[0];
        var saved = Math.abs(this.world.ball.y - hgk.y) < 40;
        this.pen.aiKicks.push(!saved); this._nextPenalty();
      }
    }
  };
  LocalGame.prototype._nextPenalty = function () {
    this.pen.round++;
    var h = this.pen.humanKicks, a = this.pen.aiKicks;
    var hScore = h.filter(Boolean).length, aScore = a.filter(Boolean).length;
    // Alternate kicker/keeper each round; 5 each then sudden death.
    this.pen.humanIsKicker = !this.pen.humanIsKicker;
    if (h.length >= 5 && a.length >= 5) {
      if (hScore !== aScore) { this.onFinish({ type: "penaltis", human: h, ai: a, hScore: hScore, aScore: aScore }); this.done = true; return; }
    }
    this._setupPenalty();
  };

  LocalGame.prototype._tickDribles = function (hf, inputs, dt) {
    this.timer -= dt;
    Physics.step(this.world, inputs, dt); this._emitEvents();
    var b = this.world.ball;
    for (var i = 0; i < this.gates.length; i++) {
      var g = this.gates[i];
      if (!g.passed && Math.abs(b.x - g.x) < 8 && Math.abs(b.y - g.y) < g.gap / 2) { g.passed = true; this.score++; if (root.audio) root.audio.pass(); }
    }
    if (this.timer <= 0 || this.gates.every(function (g) { return g.passed; })) {
      this.onFinish({ type: "dribles", score: this.score, time: Math.max(0, 60 - this.timer) }); this.done = true;
    }
  };

  LocalGame.prototype._tickGuarda = function (hf, inputs, dt) {
    this.shotTimer -= dt;
    var b = this.world.ball;
    if (!this.shotLive && this.shotTimer <= 0) {
      var shooter = this.world.away[Math.random() < 0.5 ? 0 : 1];
      shooter.x = 300 + Math.random() * 400; shooter.y = 80 + Math.random() * (C.FIELD_H - 160);
      b.x = shooter.x; b.y = shooter.y;
      var ty = C.GOAL_TOP + Math.random() * C.GOAL_MOUTH;
      var a = Math.atan2(ty - b.y, 0 - b.x);
      b.vx = Math.cos(a) * 560; b.vy = Math.sin(a) * 560;
      this.shotLive = true; this.stats.shots++;
    }
    Physics.step(this.world, inputs, dt); this._emitEvents();
    if (this.shotLive && b.x < 30) {
      var gk = this.world.home[0];
      if (Math.abs(b.y - gk.y) < 40) { this.stats.saves++; if (root.audio) root.audio.tackle(); }
      this.shotLive = false; this.shotTimer = 4;
      if (this.stats.shots >= 20) { this.onFinish({ type: "guarda", stats: this.stats }); this.done = true; }
    }
  };

  LocalGame.prototype._tickPasse = function (hf, inputs, dt) {
    this.passTimer -= dt;
    var b = this.world.ball;
    if (this.passTimer <= 0) {
      var from = this.passers[this.passDir > 0 ? 0 : 1], to = this.passers[this.passDir > 0 ? 1 : 0];
      b.x = from.x; b.y = from.y;
      var a = Math.atan2(to.y - from.y, to.x - from.x);
      b.vx = Math.cos(a) * 300; b.vy = Math.sin(a) * 300;
      this.passDir *= -1; this.passTimer = 2.4; this.passActive = true;
    }
    var preInt = this.interceptor;
    Physics.step(this.world, inputs, dt); this._emitEvents();
    if (this.passActive && Math.hypot(b.x - preInt.x, b.y - preInt.y) < C.CONTROL_R) {
      this.stats.intercepts++; this.passActive = false; if (root.audio) root.audio.tackle();
    }
  };

  LocalGame.prototype._emitEvents = function () {
    var ev = this.world.events;
    for (var i = 0; i < ev.length; i++) {
      if (!root.audio) break;
      if (ev[i].type === "goal") { root.audio.goal(); this.world._ripple = 10; }
      else if (ev[i].type === "kick") root.audio.kick();
      else if (ev[i].type === "pass") root.audio.pass();
      else if (ev[i].type === "tackle") root.audio.tackle();
    }
  };

  root.LocalGame = LocalGame;
})(window);
