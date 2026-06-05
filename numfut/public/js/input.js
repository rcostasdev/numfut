// public/js/input.js
// Keyboard + mouse + touch input manager. Produces a normalized input frame.
(function (root) {
  "use strict";
  function InputManager() {
    this.keys = {};
    this.shootCharge = 0; this.charging = false;
    this.edge = {}; // one-shot edges (tab, pass, etc.)
    this.touch = { dx: 0, dy: 0, sprint: false };
    this.mouse = { x: 0, y: 0, down: false };
    this._bind();
  }
  InputManager.prototype._bind = function () {
    var self = this;
    window.addEventListener("keydown", function (e) {
      if (self.keys[e.code]) { e.preventDefault(); return; }
      self.keys[e.code] = true; self.edge[e.code] = true;
      if (["Tab", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(e.code) >= 0) e.preventDefault();
      if (e.code === "KeyC") self.charging = true;
    });
    window.addEventListener("keyup", function (e) {
      self.keys[e.code] = false;
      if (e.code === "KeyC") { self.charging = false; self.releaseShoot = true; }
    });
    window.addEventListener("mousemove", function (e) { self.mouse.x = e.clientX; self.mouse.y = e.clientY; });
    window.addEventListener("mousedown", function () { self.mouse.down = true; });
    window.addEventListener("mouseup", function () { self.mouse.down = false; });
    this._bindTouch();
  };
  InputManager.prototype._bindTouch = function () {
    var self = this;
    var wrap = document.createElement("div"); wrap.id = "touch";
    wrap.innerHTML = '<div class="tstick"><div class="nub"></div></div>' +
      '<div class="tbtns"><button class="tbtn" data-k="Space">P</button>' +
      '<button class="tbtn" data-k="KeyC">R</button>' +
      '<button class="tbtn" data-k="Tab">T</button>' +
      '<button class="tbtn" data-k="ShiftLeft">S</button></div>';
    document.getElementById("app").appendChild(wrap);
    this.touchEl = wrap;
    if ("ontouchstart" in window) wrap.classList.add("on");
    var stick = wrap.querySelector(".tstick"), nub = wrap.querySelector(".nub"), origin = null;
    function setNub(dx, dy) { nub.style.left = (37 + dx * 30) + "px"; nub.style.top = (37 + dy * 30) + "px"; }
    stick.addEventListener("touchstart", function (e) { var r = stick.getBoundingClientRect(); origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    stick.addEventListener("touchmove", function (e) {
      e.preventDefault(); var t = e.touches[0]; if (!origin) return;
      var dx = (t.clientX - origin.x) / 60, dy = (t.clientY - origin.y) / 60;
      var m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
      self.touch.dx = dx; self.touch.dy = dy; setNub(dx, dy);
    }, { passive: false });
    stick.addEventListener("touchend", function () { self.touch.dx = 0; self.touch.dy = 0; setNub(0, 0); origin = null; });
    wrap.querySelectorAll(".tbtn").forEach(function (b) {
      b.addEventListener("touchstart", function (e) { e.preventDefault(); var k = b.dataset.k; self.keys[k] = true; self.edge[k] = true; if (k === "KeyC") self.charging = true; });
      b.addEventListener("touchend", function () { var k = b.dataset.k; self.keys[k] = false; if (k === "KeyC") { self.charging = false; self.releaseShoot = true; } });
    });
  };
  // Build a normalized input frame for the simulation.
  InputManager.prototype.frame = function (dt) {
    var k = this.keys;
    var dx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + this.touch.dx;
    var dy = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0) + this.touch.dy;
    if (this.charging) this.shootCharge = Math.min(1, this.shootCharge + dt * 1.2);
    var shoot = false, charge = 0;
    if (this.releaseShoot) { shoot = true; charge = this.shootCharge; this.shootCharge = 0; this.releaseShoot = false; }
    var f = {
      dx: dx, dy: dy,
      sprint: !!(k.ShiftLeft || k.ShiftRight),
      pass: !!this.edge.Space,
      longPass: !!this.edge.KeyZ,
      through: !!this.edge.KeyX,
      shoot: shoot, shootCharge: charge,
      switch: !!this.edge.Tab,
      tackle: !!this.edge.KeyE
    };
    this.edge = {};
    return f;
  };
  InputManager.prototype.consume = function (code) { var v = this.edge[code]; this.edge[code] = false; return v; };
  root.InputManager = InputManager;
})(window);
