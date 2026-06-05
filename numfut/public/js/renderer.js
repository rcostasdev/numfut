// public/js/renderer.js
// All Canvas 2D drawing: pitch, stands, players, ball, HUD, minimap, weather.
(function (root) {
  "use strict";
  var C = root.Constants;
  var SKIN = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524"];
  var HAIR = ["#1a1a1a", "#4a2f1a", "#2b1d10", "#806020", "#555", "#0d0d0d"];

  function Renderer(canvas, particles) {
    this.canvas = canvas; this.ctx = canvas.getContext("2d");
    this.particles = particles; this.netRipple = 0; this.scale = 1;
    this.flagPhase = 0;
  }
  Renderer.prototype.resize = function () {
    var dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr; this.canvas.height = window.innerHeight * dpr;
    var sx = window.innerWidth / (C.FIELD_W + C.MARGIN * 2);
    var sy = window.innerHeight / (C.FIELD_H + C.MARGIN * 2);
    this.scale = Math.min(sx, sy) * dpr;
    this.ox = (this.canvas.width - C.FIELD_W * this.scale) / 2;
    this.oy = (this.canvas.height - C.FIELD_H * this.scale) / 2;
  };
  Renderer.prototype.toScreen = function (x, y) { return [this.ox + x * this.scale, this.oy + y * this.scale]; };

  Renderer.prototype.draw = function (world, opts, dt) {
    opts = opts || {};
    var ctx = this.ctx; this.flagPhase += dt;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#06301a"; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save(); ctx.translate(this.ox, this.oy); ctx.scale(this.scale, this.scale);

    this.drawStands(ctx, opts);
    this.drawPitch(ctx, world);
    this.drawGoals(ctx, world);
    if (world) {
      this.drawPlayers(ctx, world.home, opts.homeColor || "#1565c0", world, "home", opts);
      this.drawPlayers(ctx, world.away, opts.awayColor || "#c62828", world, "away", opts);
      this.drawBall(ctx, world.ball);
    }
    // Weather overlays inside pitch space.
    if (opts.weather === C.WEATHER.NIGHT) this.drawNight(ctx, world);
    this.particles.draw(ctx, this.scale);
    ctx.restore();

    if (world && opts.showHud) this.drawHud(world, opts);
  };

  Renderer.prototype.drawStands = function (ctx, opts) {
    var m = C.MARGIN;
    var home = opts.homeColor || "#1565c0", away = opts.awayColor || "#c62828";
    function crowd(x, y, w, h, color) {
      ctx.fillStyle = "#222"; ctx.fillRect(x, y, w, h);
      for (var ry = 0; ry < 6; ry++) for (var cx = 0; cx < w; cx += 10) {
        ctx.fillStyle = Math.random() < 0.5 ? color : "#bbb";
        ctx.fillRect(x + cx + 1, y + ry * (h / 6) + 1, 7, h / 6 - 2);
      }
    }
    crowd(-m, -m, C.FIELD_W + m * 2, m, home);
    crowd(-m, C.FIELD_H, C.FIELD_W + m * 2, m, away);
    crowd(-m, 0, m, C.FIELD_H, home);
    crowd(C.FIELD_W, 0, m, C.FIELD_H, away);
    // Advertising boards (scrolling text).
    ctx.fillStyle = "#0a0"; ctx.fillRect(0, -10, C.FIELD_W, 10);
    ctx.fillStyle = "#fff"; ctx.font = "8px monospace";
    var msgs = "NumFut * Railway * O Jogo dos Numeros * ";
    var off = (this.flagPhase * 40) % 200;
    for (var i = -1; i * 200 - off < C.FIELD_W; i++) ctx.fillText(msgs, i * 200 - off, -2);
  };

  Renderer.prototype.drawPitch = function (ctx, world) {
    var stripes = 16, sw = C.FIELD_W / stripes;
    for (var i = 0; i < stripes; i++) { ctx.fillStyle = i % 2 ? "#0b6e2e" : "#0a6429"; ctx.fillRect(i * sw, 0, sw, C.FIELD_H); }
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, C.FIELD_W - 4, C.FIELD_H - 4);
    ctx.beginPath(); ctx.moveTo(C.HALF_W, 0); ctx.lineTo(C.HALF_W, C.FIELD_H); ctx.stroke();
    ctx.beginPath(); ctx.arc(C.HALF_W, C.HALF_H, 70, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(C.HALF_W, C.HALF_H, 3, 0, 7); ctx.fillStyle = "#fff"; ctx.fill();
    // Penalty + goal areas both ends.
    [0, 1].forEach(function (side) {
      var x = side ? C.FIELD_W : 0, dir = side ? -1 : 1;
      ctx.strokeRect(side ? C.FIELD_W - 165 : 2, C.HALF_H - 200 / 2 - 40, 165, 280);
      ctx.strokeRect(side ? C.FIELD_W - 60 : 2, C.HALF_H - 60, 60, 120);
      ctx.beginPath(); ctx.arc(x + dir * 110, C.HALF_H, 3, 0, 7); ctx.fill();
    });
    // Corner arcs + swaying flags.
    var s = this;
    [[2, 2], [C.FIELD_W - 2, 2], [2, C.FIELD_H - 2], [C.FIELD_W - 2, C.FIELD_H - 2]].forEach(function (c) {
      ctx.beginPath(); ctx.arc(c[0], c[1], 8, 0, 7); ctx.stroke();
      var sway = Math.sin(s.flagPhase * Math.PI) * 4;
      ctx.fillStyle = "#d7261e"; ctx.fillRect(c[0], c[1] - 18, 10 + sway, 6);
    });
  };

  Renderer.prototype.drawGoals = function (ctx, world) {
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 4;
    var ripple = world && world._ripple ? world._ripple : 0;
    [0, 1].forEach(function (side) {
      var x = side ? C.FIELD_W : 0, dir = side ? 1 : -1;
      ctx.strokeRect(x, C.GOAL_TOP, dir * C.GOAL_DEPTH, C.GOAL_MOUTH);
      ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255,255,255,.5)";
      for (var gy = C.GOAL_TOP; gy <= C.GOAL_BOTTOM; gy += 8) {
        var rip = ripple > 0 ? Math.sin(gy * 0.3 + ripple) * 3 : 0;
        ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + dir * (C.GOAL_DEPTH - rip), gy); ctx.stroke();
      }
      for (var gx = 0; gx <= C.GOAL_DEPTH; gx += 8) {
        ctx.beginPath(); ctx.moveTo(x + dir * gx, C.GOAL_TOP); ctx.lineTo(x + dir * gx, C.GOAL_BOTTOM); ctx.stroke();
      }
      // Posts + crossbar.
      ctx.fillStyle = "#fff";
      ctx.fillRect(x - 2, C.GOAL_TOP - 3, 4, 6);
      ctx.fillRect(x - 2, C.GOAL_BOTTOM - 3, 4, 6);
    });
    if (world && world._ripple > 0) world._ripple -= 0.4;
  };

  Renderer.prototype.drawNight = function (ctx, world) {
    ctx.save();
    ctx.fillStyle = "rgba(5,10,30,.55)"; ctx.fillRect(0, 0, C.FIELD_W, C.FIELD_H);
    // Stadium light halos in the corners.
    [[20, 20], [C.FIELD_W - 20, 20], [20, C.FIELD_H - 20], [C.FIELD_W - 20, C.FIELD_H - 20]].forEach(function (c) {
      var hg = ctx.createRadialGradient(c[0], c[1], 2, c[0], c[1], 60);
      hg.addColorStop(0, "rgba(255,180,80,.5)"); hg.addColorStop(1, "rgba(255,180,80,0)");
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(c[0], c[1], 60, 0, 7); ctx.fill();
    });
    if (world && world.ball) {
      var g = ctx.createRadialGradient(world.ball.x, world.ball.y, 30, world.ball.x, world.ball.y, 200);
      g.addColorStop(0, "rgba(255,255,230,.4)"); g.addColorStop(1, "rgba(255,255,230,0)");
      ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(world.ball.x, world.ball.y, 200, 0, 7); ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype.drawPlayers = function (ctx, arr, color, world, side, opts) {
    var ctrl = world.controlled[side];
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i];
      // Shadow.
      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 10, 10, 5, 0, 0, 7); ctx.fill();
      // Selection / control ring.
      if (i === ctrl) {
        ctx.strokeStyle = opts.controlSide === side ? "#f2c200" : "#fff"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, C.PLAYER_R + 5 + Math.sin(this.flagPhase * 6) * 1.5, 0, 7); ctx.stroke();
      }
      // Legs (run animation based on velocity when available).
      var moving = Math.hypot(p.vx || 0, p.vy || 0) > 10;
      var frame = moving ? Math.floor(this.flagPhase * 10 + i) % 4 : 0;
      var legOff = [0, 3, 0, -3][frame];
      ctx.fillStyle = "#222";
      ctx.fillRect(p.x - 6, p.y + 6 + legOff, 4, 8);
      ctx.fillRect(p.x + 2, p.y + 6 - legOff, 4, 8);
      // Body (team color, red tint when exhausted).
      ctx.fillStyle = (p.tint || p.t) ? "#b04a3a" : color;
      ctx.fillRect(p.x - C.PLAYER_R + 2, p.y - C.PLAYER_R + 4, (C.PLAYER_R - 2) * 2, C.PLAYER_R * 1.6);
      // Shirt number.
      ctx.fillStyle = "#fff"; ctx.font = "bold 9px monospace"; ctx.textAlign = "center";
      ctx.fillText(p.n != null ? p.n : p.number, p.x, p.y + 5);
      // Head + hair.
      ctx.fillStyle = SKIN[(p.skinTone || 1) - 1] || SKIN[0];
      ctx.beginPath(); ctx.arc(p.x, p.y - C.PLAYER_R, 6, 0, 7); ctx.fill();
      ctx.fillStyle = HAIR[(p.hairStyle || 1) - 1] || HAIR[0];
      ctx.beginPath(); ctx.arc(p.x, p.y - C.PLAYER_R - 2, 6, Math.PI, 2 * Math.PI); ctx.fill();
      // Captain armband.
      if (p.c || p.isCaptain) { ctx.fillStyle = "#f2c200"; ctx.fillRect(p.x + 6, p.y - 4, 3, 6); }
      // Hover tooltip.
      if (opts.hover && Math.hypot(opts.hover.x - p.x, opts.hover.y - p.y) < C.PLAYER_R + 4 && p.name) {
        ctx.fillStyle = "rgba(0,0,0,.8)"; ctx.fillRect(p.x - 28, p.y - C.PLAYER_R - 24, 56, 14);
        ctx.fillStyle = "#fff"; ctx.font = "9px monospace"; ctx.fillText(p.name, p.x, p.y - C.PLAYER_R - 14);
      }
    }
  };

  Renderer.prototype.drawBall = function (ctx, ball) {
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath(); ctx.ellipse(ball.x + 2, ball.y + 6, 6, 3, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#111"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, C.BALL_R, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(ball.x, ball.y, 2.2, 0, 7); ctx.fill();
  };

  // HUD drawn directly in screen space (top bar, possession, minimap, player panel).
  Renderer.prototype.drawHud = function (world, opts) {
    var ctx = this.ctx, W = this.canvas.width, H = this.canvas.height, dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var barW = 460 * dpr, barH = 46 * dpr;
    ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillRect(W / 2 - barW / 2, 8 * dpr, barW, barH);
    var remain = world.halfLength - world.time;
    var mm = Math.max(0, Math.floor(remain / 60)), ss = Math.max(0, Math.floor(remain % 60));
    var clock = (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
    ctx.textAlign = "center"; ctx.fillStyle = "#14201a"; ctx.font = "bold " + (22 * dpr) + "px monospace";
    ctx.fillText(world.score.home + " - " + world.score.away, W / 2, 32 * dpr);
    ctx.fillStyle = remain < 300 ? "#d7261e" : "#14201a"; ctx.font = "bold " + (15 * dpr) + "px monospace";
    ctx.fillText(clock + "  (" + (world.half) + "\u00aa parte)", W / 2, 50 * dpr);
    ctx.fillStyle = "#14201a"; ctx.font = "bold " + (14 * dpr) + "px monospace";
    ctx.textAlign = "right"; ctx.fillText((opts.homeFlag || "") + " " + (opts.homeName || "Casa"), W / 2 - barW / 2 - 8 * dpr, 36 * dpr);
    ctx.textAlign = "left"; ctx.fillText((opts.awayName || "Fora") + " " + (opts.awayFlag || ""), W / 2 + barW / 2 + 8 * dpr, 36 * dpr);
    // Possession bar (top-left).
    var total = (world.possession.home + world.possession.away) || 1;
    var ph = world.possession.home / total;
    ctx.fillStyle = "#c62828"; ctx.fillRect(12 * dpr, 12 * dpr, 170 * dpr, 16 * dpr);
    ctx.fillStyle = "#1565c0"; ctx.fillRect(12 * dpr, 12 * dpr, 170 * dpr * ph, 16 * dpr);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold " + (10 * dpr) + "px monospace";
    ctx.fillText("Posse " + Math.round(ph * 100) + "% / " + Math.round((1 - ph) * 100) + "%", 97 * dpr, 24 * dpr);
    // Ping (online).
    if (opts.ping != null) {
      ctx.textAlign = "right"; var col = opts.ping < 80 ? "#1a9c46" : opts.ping < 160 ? "#f2c200" : "#d7261e";
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(W - 70 * dpr, 22 * dpr, 5 * dpr, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold " + (12 * dpr) + "px monospace"; ctx.fillText(opts.ping + "ms", W - 14 * dpr, 26 * dpr);
    }
    // Selected player panel (bottom-left).
    if (opts.controlSide) {
      var p = world[opts.controlSide][world.controlled[opts.controlSide]];
      if (p) {
        ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fillRect(12 * dpr, H - 78 * dpr, 210 * dpr, 66 * dpr);
        ctx.fillStyle = "#14201a"; ctx.textAlign = "left"; ctx.font = "bold " + (13 * dpr) + "px monospace";
        ctx.fillText((p.name || "-") + "  #" + (p.number || p.n || ""), 20 * dpr, H - 56 * dpr);
        var r = Math.max(1, Math.min(5, Math.round((p.rating || 6) / 2)));
        ctx.fillStyle = "#f2c200"; ctx.fillText("\u2605\u2605\u2605\u2605\u2605".slice(0, r), 20 * dpr, H - 38 * dpr);
        ctx.fillStyle = "#14201a"; ctx.fillText(p.pos || "", 80 * dpr, H - 38 * dpr);
        var st = (p.stamina != null ? p.stamina : p.s) || 0;
        ctx.fillStyle = "#ccc"; ctx.fillRect(20 * dpr, H - 28 * dpr, 190 * dpr, 9 * dpr);
        ctx.fillStyle = st > 50 ? "#1a9c46" : st > 20 ? "#f2c200" : "#d7261e";
        ctx.fillRect(20 * dpr, H - 28 * dpr, 190 * dpr * (st / 100), 9 * dpr);
      }
    }
    this.drawMinimap(world);
  };

  Renderer.prototype.drawMinimap = function (world) {
    var ctx = this.ctx, W = this.canvas.width, H = this.canvas.height, dpr = window.devicePixelRatio || 1;
    var mw = 120 * dpr, mh = 80 * dpr, mx = W - mw - 12 * dpr, my = H - mh - 12 * dpr;
    ctx.fillStyle = "rgba(0,40,20,.85)"; ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1; ctx.strokeRect(mx, my, mw, mh);
    ctx.beginPath(); ctx.moveTo(mx + mw / 2, my); ctx.lineTo(mx + mw / 2, my + mh); ctx.stroke();
    function plot(arr, color) { ctx.fillStyle = color; for (var i = 0; i < arr.length; i++) { var p = arr[i]; ctx.fillRect(mx + (p.x / C.FIELD_W) * mw - 1, my + (p.y / C.FIELD_H) * mh - 1, 3, 3); } }
    plot(world.home, "#4f9bff"); plot(world.away, "#ff6b6b");
    var b = world.ball, pulse = 2 + Math.sin(this.flagPhase * 6);
    ctx.fillStyle = "#f2c200"; ctx.beginPath(); ctx.arc(mx + (b.x / C.FIELD_W) * mw, my + (b.y / C.FIELD_H) * mh, pulse, 0, 7); ctx.fill();
  };

  root.Renderer = Renderer;
})(window);
