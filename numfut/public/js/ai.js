// public/js/ai.js
// Full AI controller, used ONLY in training mode (never online).
// Produces the same input frame shape that a human would, so the shared physics
// treats AI-controlled players identically. Difficulty tunes reaction, accuracy,
// shot power, passing decisions and pressing intensity.
(function (root) {
  "use strict";
  var C = root.Constants, Physics = root.Physics;

  var DIFFS = {
    principiante: { react: 0.30, accuracy: 0.55, power: 0.55, decide: 0.40, press: 0.45, err: 0.35 },
    amador:       { react: 0.45, accuracy: 0.68, power: 0.68, decide: 0.58, press: 0.6,  err: 0.22 },
    profissional: { react: 0.65, accuracy: 0.80, power: 0.8,  decide: 0.75, press: 0.78, err: 0.12 },
    lenda:        { react: 0.85, accuracy: 0.92, power: 0.92, decide: 0.9,  press: 0.9,  err: 0.05 },
    divino:       { react: 1.0,  accuracy: 1.0,  power: 1.0,  decide: 1.0,  press: 1.0,  err: 0.0 }
  };

  function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

  function AI(side, difficulty) {
    this.side = side;
    this.cfg = DIFFS[difficulty] || DIFFS.profissional;
    this.cooldown = 0; this.lastDecision = { dx: 0, dy: 0 };
  }

  // Returns an input frame for the AI's controlled player.
  AI.prototype.think = function (world, dt) {
    this.cooldown -= dt;
    var cfg = this.cfg, side = this.side, opp = side === "home" ? "away" : "home";
    var ball = world.ball;
    // Pick the player nearest the ball to control (with reaction-based delay).
    var ci = Physics.nearestToBall(world, side, true);
    if (this.cooldown <= 0) { world.controlled[side] = ci; this.cooldown = (1 - cfg.react) * 0.4; }
    var p = world[side][world.controlled[side]];
    if (!p) return {};
    var goalX = side === "home" ? C.FIELD_W : 0;
    var ownGoalX = side === "home" ? 0 : C.FIELD_W;
    var dBall = dist(p.x, p.y, ball.x, ball.y);
    var possSide = dist(world[side][ci].x, world[side][ci].y, ball.x, ball.y) <
      dist(world[opp][Physics.nearestToBall(world, opp, false)].x, world[opp][Physics.nearestToBall(world, opp, false)].y, ball.x, ball.y) ? side : opp;

    var f = { dx: 0, dy: 0, sprint: false, pass: false, longPass: false, through: false, shoot: false, shootCharge: 0, switch: false, tackle: false };

    if (possSide === side && dBall < C.CONTROL_R + 4) {
      // We have the ball: attack the goal, shoot if close, pass if pressured.
      var distGoal = Math.abs(goalX - p.x);
      var pressured = dist(p.x, p.y, world[opp][Physics.nearestToBall(world, opp, true)].x, world[opp][Physics.nearestToBall(world, opp, true)].y) < 60;
      if (distGoal < 230 && Math.abs(p.y - C.HALF_H) < 160 && Math.random() < cfg.decide) {
        f.shoot = true; f.shootCharge = cfg.power * (0.7 + Math.random() * 0.3);
      } else if (pressured && Math.random() < cfg.decide) {
        f.pass = Math.random() > 0.4; f.through = !f.pass;
      } else {
        // Dribble toward goal.
        var ang = Math.atan2(C.HALF_H - p.y, goalX - p.x);
        var noise = (Math.random() - 0.5) * cfg.err;
        f.dx = Math.cos(ang + noise); f.dy = Math.sin(ang + noise);
        f.sprint = distGoal > 250 && p.stamina > 25;
      }
    } else if (possSide === side) {
      // Teammate has the ball: make a supporting run forward.
      var tx = (p.fx + goalX) / 2, ty = p.fy + (ball.y - p.fy) * 0.3;
      var a = Math.atan2(ty - p.y, tx - p.x);
      f.dx = Math.cos(a); f.dy = Math.sin(a);
    } else {
      // Defend: chase the ball / press.
      var ang2 = Math.atan2(ball.y - p.y, ball.x - p.x);
      f.dx = Math.cos(ang2); f.dy = Math.sin(ang2);
      f.sprint = dBall > 40 && p.stamina > 20 && Math.random() < cfg.press;
      if (dBall < C.CONTROL_R + 8) f.tackle = Math.random() < cfg.press;
    }
    // Difficulty error: occasionally jitter movement.
    if (Math.random() < cfg.err * 0.3) { f.dx += (Math.random() - 0.5); f.dy += (Math.random() - 0.5); }
    return f;
  };

  // Simple goalkeeper AI for shooting/penalty drills: returns a dive target.
  AI.gkDive = function (ballY, bias) {
    bias = bias || 0;
    var side = Math.random() < 0.5 + bias ? -1 : 1;
    return { dir: side, reach: 0.5 + Math.random() * 0.5 };
  };

  root.AI = AI; root.AI_DIFFS = DIFFS;
})(window);
