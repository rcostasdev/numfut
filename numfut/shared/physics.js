// shared/physics.js
// Deterministic match simulation shared by the authoritative server and the
// offline training client. The same step() produces the same result given the
// same inputs, which is what keeps online play consistent.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./constants.js"));
  else root.Physics = factory(root.Constants);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function len(x, y) { return Math.sqrt(x * x + y * y); }

  // Normalized formation templates (team defending the left goal, x:0..1 y:0..1).
  var FORMATIONS = {
    "4-4-2":   [[0.05,0.50],[0.20,0.16],[0.16,0.39],[0.16,0.61],[0.20,0.84],[0.42,0.20],[0.40,0.42],[0.40,0.58],[0.42,0.80],[0.68,0.42],[0.68,0.58]],
    "4-3-3":   [[0.05,0.50],[0.20,0.16],[0.16,0.39],[0.16,0.61],[0.20,0.84],[0.40,0.30],[0.38,0.50],[0.40,0.70],[0.68,0.20],[0.72,0.50],[0.68,0.80]],
    "3-5-2":   [[0.05,0.50],[0.17,0.30],[0.15,0.50],[0.17,0.70],[0.40,0.12],[0.42,0.34],[0.40,0.50],[0.42,0.66],[0.40,0.88],[0.70,0.42],[0.70,0.58]],
    "5-3-2":   [[0.05,0.50],[0.18,0.12],[0.16,0.32],[0.15,0.50],[0.16,0.68],[0.18,0.88],[0.42,0.34],[0.40,0.50],[0.42,0.66],[0.70,0.42],[0.70,0.58]],
    "4-2-3-1": [[0.05,0.50],[0.20,0.16],[0.16,0.39],[0.16,0.61],[0.20,0.84],[0.36,0.42],[0.36,0.58],[0.56,0.24],[0.58,0.50],[0.56,0.76],[0.75,0.50]]
  };

  function formationFor(name, side) {
    var base = FORMATIONS[name] || FORMATIONS["4-4-2"];
    return base.map(function (p) {
      var x = p[0], y = p[1];
      if (side === "away") { x = 1 - x; y = 1 - y; }
      return { x: x * C.FIELD_W, y: y * C.FIELD_H };
    });
  }

  function makeTeam(side, teamData, formationName) {
    var spots = formationFor(formationName, side);
    var starters = teamData.players.filter(function (p) { return p.isStarter; }).slice(0, 11);
    return starters.map(function (pl, i) {
      var spot = spots[i] || spots[0];
      return {
        id: pl.id, name: pl.name, number: pl.number, pos: pl.position,
        isCaptain: pl.isCaptain, stats: pl.stats, rating: pl.rating,
        skinTone: pl.skinTone, hairStyle: pl.hairStyle,
        team: side, idx: i,
        x: spot.x, y: spot.y, vx: 0, vy: 0, angle: side === "home" ? 0 : Math.PI,
        fx: spot.x, fy: spot.y, // formation anchor
        stamina: 100, tint: false
      };
    });
  }

  function createWorld(opts) {
    var w = {
      home: makeTeam("home", opts.homeTeam, opts.homeFormation || "4-4-2"),
      away: makeTeam("away", opts.awayTeam, opts.awayFormation || "4-3-3"),
      homeTeamId: opts.homeTeam.id, awayTeamId: opts.awayTeam.id,
      ball: { x: C.HALF_W, y: C.HALF_H, vx: 0, vy: 0 },
      score: { home: 0, away: 0 },
      controlled: { home: 10, away: 10 },
      possession: { home: 0, away: 0 }, // accumulated ticks
      shots: { home: 0, away: 0 }, shotsOn: { home: 0, away: 0 },
      time: 0, // seconds elapsed in current half
      half: 1,
      halfLength: opts.halfLength || C.DEFAULT_HALF_SECONDS,
      weather: opts.weather || C.WEATHER.CLEAR,
      lastTouch: null,
      kickoffFor: "home",
      events: [] // transient events for renderer/audio (goal, save...)
    };
    resetPositions(w, "home");
    return w;
  }

  function resetPositions(w, kickoffSide) {
    ["home", "away"].forEach(function (side) {
      w[side].forEach(function (p) { p.x = p.fx; p.y = p.fy; p.vx = 0; p.vy = 0; });
    });
    w.ball.x = C.HALF_W; w.ball.y = C.HALF_H; w.ball.vx = 0; w.ball.vy = 0;
    w.kickoffFor = kickoffSide;
  }

  function nearestToBall(w, side, excludeGk) {
    var arr = w[side], best = -1, bd = Infinity;
    for (var i = 0; i < arr.length; i++) {
      if (excludeGk && arr[i].pos === "GK") continue;
      var d = dist(arr[i].x, arr[i].y, w.ball.x, w.ball.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function maxSpeed(p) {
    var paceFactor = 0.7 + (p.stats.pace / 10) * 0.6;
    var stamFactor = p.stamina <= 0 ? 0.6 : 0.85 + (p.stamina / 100) * 0.15;
    return C.BASE_SPEED * paceFactor * stamFactor;
  }

  // input = { dx, dy, sprint, pass, longPass, through, shoot, shootCharge(0..1), switch, tackle }
  function step(w, inputs, dt) {
    dt = dt || C.DT;
    w.events.length = 0;
    inputs = inputs || {};
    var sides = ["home", "away"];

    // Handle player switching.
    sides.forEach(function (side) {
      var inp = inputs[side];
      if (inp && inp.switch) {
        var n = nearestToBall(w, side, true);
        if (n >= 0) w.controlled[side] = n;
      }
    });

    // Possession: who is closest overall.
    var nh = nearestToBall(w, "home", false), na = nearestToBall(w, "away", false);
    var dh = dist(w.home[nh].x, w.home[nh].y, w.ball.x, w.ball.y);
    var da = dist(w.away[na].x, w.away[na].y, w.ball.x, w.ball.y);
    var possSide = dh < da ? "home" : "away";
    var possIdx = possSide === "home" ? nh : na;
    var possPlayer = w[possSide][possIdx];
    var possDist = Math.min(dh, da);
    if (possDist < C.CONTROL_R) { w.possession[possSide]++; w.lastTouch = possSide; }

    // Move players.
    sides.forEach(function (side) {
      var inp = inputs[side] || {};
      var ci = w.controlled[side];
      w[side].forEach(function (p, i) {
        if (i === ci && p.pos !== "GK") {
          // Human/AI controlled outfield player.
          var mag = len(inp.dx || 0, inp.dy || 0);
          if (mag > 0.05) {
            var sprint = inp.sprint && p.stamina > 0;
            var spd = maxSpeed(p) * (sprint ? C.SPRINT_MULT : 1);
            var nx = (inp.dx / mag) * spd, ny = (inp.dy / mag) * spd;
            p.vx = nx; p.vy = ny;
            var target = Math.atan2(ny, nx);
            p.angle += (target - p.angle) * C.TURN_LERP;
            if (sprint) p.stamina = clamp(p.stamina - C.SPRINT_COST * dt, 0, 100);
            else p.stamina = clamp(p.stamina + C.STAMINA_RECOVER * dt, 0, 100);
          } else {
            p.vx *= 0.6; p.vy *= 0.6;
            p.stamina = clamp(p.stamina + C.STAMINA_RECOVER * dt, 0, 100);
          }
        } else {
          // Formation holding + light ball gravitation for the nearest teammate.
          var tx = p.fx, ty = p.fy;
          var nearOwn = side === "home" ? nh : na;
          if (i === nearOwn && p.pos !== "GK") { tx = w.ball.x; ty = w.ball.y; }
          else if (p.pos === "GK") {
            // Goalkeeper tracks the ball laterally near its line.
            var lineX = side === "home" ? C.PLAYER_R + 6 : C.FIELD_W - C.PLAYER_R - 6;
            tx = lineX; ty = clamp(w.ball.y, C.GOAL_TOP - 10, C.GOAL_BOTTOM + 10);
          } else {
            // Shift formation toward the ball a little to keep shape compact.
            tx = p.fx + (w.ball.x - C.HALF_W) * 0.12;
            ty = p.fy + (w.ball.y - p.fy) * 0.18;
          }
          var ddx = tx - p.x, ddy = ty - p.y, dd = len(ddx, ddy);
          if (dd > 2) {
            var s2 = Math.min(maxSpeed(p) * 0.9, dd / dt);
            p.vx = (ddx / dd) * s2; p.vy = (ddy / dd) * s2;
            p.angle += (Math.atan2(ddy, ddx) - p.angle) * C.TURN_LERP;
          } else { p.vx *= 0.5; p.vy *= 0.5; }
          p.stamina = clamp(p.stamina + C.STAMINA_RECOVER * dt, 0, 100);
        }
        p.x = clamp(p.x + p.vx * dt, C.PLAYER_R, C.FIELD_W - C.PLAYER_R);
        p.y = clamp(p.y + p.vy * dt, C.PLAYER_R, C.FIELD_H - C.PLAYER_R);
        p.tint = p.stamina <= 5;
      });
    });

    // Dribble: if the controlled possessor is on the ball, keep it ahead of them.
    var ctrlPossessor = (possSide && w.controlled[possSide] === possIdx && possPlayer.pos !== "GK");
    if (possDist < C.CONTROL_R && ctrlPossessor) {
      var ang = possPlayer.angle;
      var targetX = possPlayer.x + Math.cos(ang) * C.DRIBBLE_OFFSET;
      var targetY = possPlayer.y + Math.sin(ang) * C.DRIBBLE_OFFSET;
      w.ball.x += (targetX - w.ball.x) * 0.5;
      w.ball.y += (targetY - w.ball.y) * 0.5;
      w.ball.vx = possPlayer.vx * 0.6; w.ball.vy = possPlayer.vy * 0.6;

      // Kicks (only the controlling possessor may shoot/pass).
      var inp = inputs[possSide] || {};
      if (inp.shoot) {
        var power = C.SHOOT_MIN + (C.SHOOT_MAX - C.SHOOT_MIN) * clamp(inp.shootCharge || 0.5, 0, 1);
        power *= 0.8 + (possPlayer.stats.shooting / 10) * 0.4;
        var goalX = possSide === "home" ? C.FIELD_W : 0;
        var aim = Math.atan2(C.HALF_H - possPlayer.y, goalX - possPlayer.x);
        aim += (Math.random() - 0.5) * (0.25 - possPlayer.stats.shooting * 0.018);
        w.ball.vx = Math.cos(aim) * power; w.ball.vy = Math.sin(aim) * power;
        w.shots[possSide]++;
        w.events.push({ type: "kick", power: power });
      } else if (inp.pass || inp.longPass || inp.through) {
        var tgt = bestPassTarget(w, possSide, possPlayer, inp.through);
        var pwr = inp.longPass ? C.LONG_PASS_POWER : inp.through ? C.THROUGH_POWER : C.PASS_POWER;
        if (tgt) {
          var ax = tgt.x, ay = tgt.y;
          if (inp.through) { ax += possSide === "home" ? 90 : -90; }
          var pa = Math.atan2(ay - possPlayer.y, ax - possPlayer.x);
          w.ball.vx = Math.cos(pa) * pwr; w.ball.vy = Math.sin(pa) * pwr;
          w.events.push({ type: "pass" });
        }
      }
    } else {
      // Free ball physics.
      var fr = w.weather === C.WEATHER.RAIN ? C.BALL_FRICTION_RAIN : C.BALL_FRICTION;
      w.ball.vx *= fr; w.ball.vy *= fr;
      w.ball.x += w.ball.vx * dt; w.ball.y += w.ball.vy * dt;

      // Tackles: controlled defender near opponent carrier can win the ball.
      sides.forEach(function (side) {
        var inp = inputs[side] || {};
        if (!inp.tackle) return;
        var ci = w.controlled[side]; var d = w[side][ci];
        if (dist(d.x, d.y, w.ball.x, w.ball.y) < C.CONTROL_R + 6 && possSide !== side) {
          var chance = 0.4 + (d.stats.defending - possPlayer.stats.dribbling) * 0.05;
          if (Math.random() < clamp(chance, 0.1, 0.85)) {
            var dir = Math.random() * Math.PI * 2, kp = 60 + Math.random() * 30;
            w.ball.vx = Math.cos(dir) * kp; w.ball.vy = Math.sin(dir) * kp;
            w.events.push({ type: "tackle" });
          }
        }
      });
    }

    // Wall + goal handling.
    handleBounds(w);

    // Match clock.
    w.time += dt;
    return w;
  }

  function bestPassTarget(w, side, from, forward) {
    var arr = w[side], best = null, bestScore = -Infinity;
    var attackDir = side === "home" ? 1 : -1;
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i];
      if (p === from || p.pos === "GK") continue;
      var d = dist(from.x, from.y, p.x, p.y);
      if (d < 30) continue;
      var ahead = (p.x - from.x) * attackDir;
      var score = ahead * (forward ? 2 : 1) - d * 0.3;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }

  function handleBounds(w) {
    var b = w.ball;
    // Goals: ball fully past goal line within the mouth.
    if (b.x < 0) {
      if (b.y > C.GOAL_TOP && b.y < C.GOAL_BOTTOM) { goal(w, "away"); return; }
      b.x = C.BALL_R; b.vx = -b.vx * C.WALL_RESTITUTION;
    } else if (b.x > C.FIELD_W) {
      if (b.y > C.GOAL_TOP && b.y < C.GOAL_BOTTOM) { goal(w, "home"); return; }
      b.x = C.FIELD_W - C.BALL_R; b.vx = -b.vx * C.WALL_RESTITUTION;
    }
    if (b.y < 0) { b.y = C.BALL_R; b.vy = -b.vy * C.WALL_RESTITUTION; }
    else if (b.y > C.FIELD_H) { b.y = C.FIELD_H - C.BALL_R; b.vy = -b.vy * C.WALL_RESTITUTION; }
  }

  function goal(w, scorer) {
    w.score[scorer]++;
    if ((scorer === "home" && w.ball.x > C.HALF_W) || (scorer === "away" && w.ball.x < C.HALF_W)) w.shotsOn[scorer]++;
    w.events.push({ type: "goal", side: scorer });
    resetPositions(w, scorer === "home" ? "away" : "home");
  }

  return {
    createWorld: createWorld, step: step, resetPositions: resetPositions,
    formationFor: formationFor, nearestToBall: nearestToBall, FORMATIONS: FORMATIONS
  };
});
