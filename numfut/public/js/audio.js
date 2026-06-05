// public/js/audio.js
// Procedural Web Audio sound engine - no asset files needed.
(function (root) {
  "use strict";
  function AudioEngine() { this.ctx = null; this.muted = false; }
  AudioEngine.prototype.ensure = function () {
    if (!this.ctx) { var AC = root.AudioContext || root.webkitAudioContext; this.ctx = new AC(); }
    if (this.ctx.state === "suspended") this.ctx.resume();
  };
  AudioEngine.prototype.tone = function (freq, dur, type, vol) {
    if (this.muted) return; this.ensure();
    var c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type || "square"; o.frequency.value = freq;
    g.gain.value = vol || 0.12;
    o.connect(g); g.connect(c.destination);
    var t = c.currentTime; o.start(t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.stop(t + dur);
  };
  AudioEngine.prototype.kick = function () { this.tone(180, 0.08, "square", 0.15); };
  AudioEngine.prototype.pass = function () { this.tone(320, 0.06, "triangle", 0.1); };
  AudioEngine.prototype.tackle = function () { this.tone(90, 0.1, "sawtooth", 0.12); };
  AudioEngine.prototype.whistle = function () { this.tone(2200, 0.18, "sine", 0.1); var s = this; setTimeout(function () { s.tone(2400, 0.12, "sine", 0.1); }, 120); };
  AudioEngine.prototype.goal = function () {
    var s = this, notes = [523, 659, 784, 1046];
    notes.forEach(function (n, i) { setTimeout(function () { s.tone(n, 0.18, "square", 0.16); }, i * 110); });
  };
  AudioEngine.prototype.click = function () { this.tone(440, 0.04, "square", 0.08); };
  root.audio = new AudioEngine();
})(window);
