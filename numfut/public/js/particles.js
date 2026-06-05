// public/js/particles.js
// Lightweight particle system used for goals (confetti), rain, snow and bursts.
(function (root) {
  "use strict";
  function ParticleSystem() { this.parts = []; }
  ParticleSystem.prototype.spawn = function (p) { this.parts.push(p); };
  ParticleSystem.prototype.burst = function (x, y, n, colors) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 240;
      this.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
        life: 1 + Math.random(), max: 2, g: 320, size: 3 + Math.random() * 4,
        color: colors[(Math.random() * colors.length) | 0], kind: "confetti", rot: Math.random() * 6 });
    }
  };
  ParticleSystem.prototype.weather = function (kind, W, H) {
    this.weatherKind = kind; this.W = W; this.H = H;
    this.drops = [];
    var n = kind === "chuva" ? 400 : kind === "neve" ? 300 : 0;
    for (var i = 0; i < n; i++) {
      this.drops.push({ x: Math.random() * W, y: Math.random() * H,
        v: kind === "chuva" ? 600 + Math.random() * 300 : 60 + Math.random() * 60,
        drift: kind === "chuva" ? 180 : (Math.random() - 0.5) * 60, sway: Math.random() * 6 });
    }
  };
  ParticleSystem.prototype.update = function (dt) {
    for (var i = this.parts.length - 1; i >= 0; i--) {
      var p = this.parts[i];
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.rot += dt * 4;
      if (p.life <= 0) this.parts.splice(i, 1);
    }
    if (this.drops) {
      for (var j = 0; j < this.drops.length; j++) {
        var d = this.drops[j]; d.y += d.v * dt; d.x += d.drift * dt;
        if (this.weatherKind === "neve") d.x += Math.sin((d.y + d.sway) * 0.05) * 20 * dt;
        if (d.y > this.H) { d.y = -10; d.x = Math.random() * this.W; }
        if (d.x > this.W) d.x = 0; if (d.x < 0) d.x = this.W;
      }
    }
  };
  ParticleSystem.prototype.draw = function (ctx, scale) {
    if (this.drops) {
      ctx.save();
      if (this.weatherKind === "chuva") {
        ctx.strokeStyle = "rgba(180,200,255,.5)"; ctx.lineWidth = 1.5;
        for (var j = 0; j < this.drops.length; j++) { var d = this.drops[j];
          ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4, d.y + 12); ctx.stroke(); }
      } else if (this.weatherKind === "neve") {
        ctx.fillStyle = "rgba(255,255,255,.85)";
        for (var k = 0; k < this.drops.length; k++) { var s = this.drops[k];
          ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, 7); ctx.fill(); }
      }
      ctx.restore();
    }
    for (var i = 0; i < this.parts.length; i++) {
      var p = this.parts[i]; ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    }
  };
  root.ParticleSystem = ParticleSystem;
})(window);
