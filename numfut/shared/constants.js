// shared/constants.js
// All numeric constants shared between server and client.
// UMD wrapper so the same file works under Node (require) and the browser (global).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Constants = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var C = {
    // Logical pitch dimensions (the canvas scales to fit).
    FIELD_W: 1050,
    FIELD_H: 680,
    MARGIN: 60, // visual margin around the pitch for stands

    // Goals
    GOAL_MOUTH: 150, // vertical opening size
    GOAL_DEPTH: 34,

    // Simulation
    TICK_RATE: 60, // server/local physics ticks per second
    SNAPSHOT_RATE: 20, // server snapshots per second
    DT: 1 / 60,

    // Entities
    PLAYER_R: 13,
    BALL_R: 8,
    CONTROL_R: 26, // distance to control/possess the ball

    // Movement
    BASE_SPEED: 240, // px/sec base
    SPRINT_MULT: 1.6,
    SPRINT_COST: 26, // stamina/sec while sprinting
    STAMINA_RECOVER: 9, // stamina/sec when not sprinting
    TURN_LERP: 0.2,

    // Ball
    BALL_FRICTION: 0.985,
    BALL_FRICTION_RAIN: 0.992,
    WALL_RESTITUTION: 0.55,
    PASS_POWER: 360,
    LONG_PASS_POWER: 560,
    THROUGH_POWER: 430,
    SHOOT_MIN: 360,
    SHOOT_MAX: 820,
    DRIBBLE_OFFSET: 20,

    // Match
    DEFAULT_HALF_SECONDS: 300, // 5 min per half default
    MAX_SUBS: 3,
    MAX_SPECTATORS: 8,

    // Networking
    INTERP_DELAY: 0.08, // seconds of interpolation buffer

    // Weather identifiers
    WEATHER: { CLEAR: "limpo", RAIN: "chuva", SNOW: "neve", NIGHT: "noite" }
  };
  C.HALF_W = C.FIELD_W / 2;
  C.HALF_H = C.FIELD_H / 2;
  C.GOAL_TOP = C.HALF_H - C.GOAL_MOUTH / 2;
  C.GOAL_BOTTOM = C.HALF_H + C.GOAL_MOUTH / 2;
  return C;
});
