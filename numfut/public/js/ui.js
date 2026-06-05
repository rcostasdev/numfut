// public/js/ui.js
// All DOM-based screens (everything that is not the canvas): menus, team
// select, lobby, settings, results, leaderboard, overlays. The state machine in
// main.js calls these render methods and listens via UI.onAction(name, data).
(function (root) {
  "use strict";
  var C = root.Constants, Teams = root.Teams;

  var UI = {
    onAction: function () {},
    nickname: localStorage.getItem("numfut_name") || "",
    root: null
  };

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function clear() { UI.root.innerHTML = ""; }
  function mount(node) { clear(); UI.root.appendChild(node); }
  function act(name, data) { if (root.audio) root.audio.click(); UI.onAction(name, data); }

  // Convert an overall rating (0..10) to 1..5 stars.
  function stars(overall) {
    var n = Math.max(1, Math.min(5, Math.round(overall / 2)));
    return "\u2605".repeat(n) + "\u2606".repeat(5 - n);
  }
  function teamColor(id) { var t = Teams.byId(id); return t ? t.primaryColor : "#1565c0"; }

  UI.init = function (rootEl) { UI.root = rootEl; };

  // ---- LOADING ----
  UI.loading = function (pct) {
    var s = el("div", "screen menu-bg");
    s.appendChild(el("div", "logo", "NumFut"));
    s.appendChild(el("div", "tagline", "O Jogo dos N\u00fameros"));
    var bar = el("div", "loadbar"); var fill = el("div", "loadbar-fill");
    fill.style.width = (pct || 0) + "%"; bar.appendChild(fill); s.appendChild(bar);
    s.appendChild(el("div", "muted", "A carregar... " + Math.round(pct || 0) + "%"));
    mount(s);
  };

  // ---- MAIN MENU ----
  UI.mainMenu = function () {
    var s = el("div", "screen menu-bg");
    s.appendChild(el("div", "logo", "NumFut"));
    s.appendChild(el("div", "tagline", "O Jogo dos N\u00fameros \u26bd"));
    var list = el("div", "menu-list");
    var bOnline = el("button", "btn btn-gold", "\u26bd Jogar Online (Multijogador)");
    bOnline.onclick = function () { act("online"); };
    var bTrain = el("button", "btn", "\ud83c\udfaf Treino");
    bTrain.onclick = function () { act("training"); };
    var bBoard = el("button", "btn btn-ghost", "\ud83c\udfc6 Classifica\u00e7\u00f5es");
    bBoard.onclick = function () { act("leaderboard"); };
    var bHow = el("button", "btn btn-ghost", "\u2328\ufe0f Como Jogar");
    bHow.onclick = function () { act("howto"); };
    var bSet = el("button", "btn btn-ghost", "\u2699\ufe0f Defini\u00e7\u00f5es");
    bSet.onclick = function () { act("settings"); };
    [bOnline, bTrain, bBoard, bHow, bSet].forEach(function (b) { list.appendChild(b); });
    s.appendChild(list);
    var tick = el("div", "ticker", "Portugal \u2605\u2605\u2605\u2605\u2605 \u00b7 16 equipas \u00b7 Capit\u00e3o #7 \u00b7 Joga com um amigo online \u00b7 ");
    s.appendChild(tick);
    mount(s);
  };

  // ---- HOW TO PLAY ----
  UI.howto = function () {
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Como Jogar"));
    var rows = [
      ["WASD / Setas", "Mover o jogador"],
      ["TAB", "Trocar de jogador"],
      ["ESPA\u00c7O", "Passe curto"],
      ["Z", "Passe longo"],
      ["X", "Passe em profundidade"],
      ["C (manter + soltar)", "Remate (for\u00e7a pela carga)"],
      ["SHIFT", "Sprint (gasta energia)"],
      ["E", "Desarme"],
      ["Q", "Painel de substitui\u00e7\u00f5es"],
      ["ESC", "Pausa"]
    ];
    var tbl = el("table", "stats-table");
    rows.forEach(function (r) {
      var tr = el("tr", "row");
      tr.appendChild(el("td", "badge", r[0]));
      tr.appendChild(el("td", null, r[1]));
      tbl.appendChild(tr);
    });
    panel.appendChild(tbl);
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  // ---- TEAM SELECT ----
  UI.teamSelect = function (opts) {
    opts = opts || {};
    var s = el("div", "screen menu-bg");
    s.appendChild(el("h2", "center", opts.title || "Escolhe a tua equipa"));
    var grid = el("div", "grid16");
    Teams.TEAMS.forEach(function (t) {
      var card = el("div", "team-card" + (t.id === "portugal" ? " best" : ""));
      card.style.borderColor = t.primaryColor;
      card.innerHTML = '<div class="flag">' + (t.flag || "\u26bd") + '</div>' +
        '<div class="tname">' + t.name + '</div>' +
        '<div class="tstars">' + stars(t.stats.overall) + '</div>';
      card.onclick = function () {
        var sel = grid.querySelector(".sel"); if (sel) sel.classList.remove("sel");
        card.classList.add("sel"); act("selectTeam", { teamId: t.id });
      };
      grid.appendChild(card);
    });
    s.appendChild(grid);
    var bar = el("div", "center");
    var next = el("button", "btn btn-gold", opts.nextLabel || "Confirmar \u2192");
    next.onclick = function () { act("confirmTeam"); };
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    bar.appendChild(back); bar.appendChild(next); s.appendChild(bar);
    mount(s);
  };

  // ---- FORMATION SELECT ----
  UI.formationSelect = function () {
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Forma\u00e7\u00e3o"));
    var list = el("div", "menu-list");
    ["4-4-2", "4-3-3", "3-5-2", "5-3-2", "4-2-3-1"].forEach(function (f) {
      var b = el("button", "btn", f);
      b.onclick = function () { act("selectFormation", { formation: f }); };
      list.appendChild(b);
    });
    panel.appendChild(list);
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  // ---- ONLINE LOBBY HUB (create / join / public) ----
  UI.onlineHub = function () {
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Jogar Online"));
    var nameWrap = el("div", "field-wrap");
    nameWrap.appendChild(el("label", null, "O teu nome"));
    var nameI = el("input", "input"); nameI.value = UI.nickname; nameI.placeholder = "Jogador";
    nameI.oninput = function () { UI.nickname = nameI.value; localStorage.setItem("numfut_name", nameI.value); act("setName", { name: nameI.value }); };
    nameWrap.appendChild(nameI); panel.appendChild(nameWrap);
    var bCreate = el("button", "btn btn-gold", "Criar sala privada");
    bCreate.onclick = function () { act("createRoom"); };
    panel.appendChild(bCreate);
    var joinWrap = el("div", "field-wrap");
    var codeI = el("input", "input"); codeI.placeholder = "C\u00f3digo da sala"; codeI.maxLength = 6;
    codeI.style.textTransform = "uppercase";
    var bJoin = el("button", "btn btn-green", "Entrar");
    bJoin.onclick = function () { act("joinRoom", { code: (codeI.value || "").toUpperCase().trim() }); };
    joinWrap.appendChild(codeI); joinWrap.appendChild(bJoin); panel.appendChild(joinWrap);
    var bPub = el("button", "btn", "Ver salas p\u00fablicas");
    bPub.onclick = function () { act("publicRooms"); };
    panel.appendChild(bPub);
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  // ---- PUBLIC ROOMS LIST ----
  UI.publicRooms = function (rooms) {
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Salas p\u00fablicas"));
    if (!rooms || !rooms.length) panel.appendChild(el("div", "muted", "Nenhuma sala dispon\u00edvel. Cria uma!"));
    (rooms || []).forEach(function (r) {
      var row = el("div", "row");
      row.innerHTML = '<span>' + r.hostName + ' \u00b7 ' + r.code + '</span><span class="badge">' + r.players + '/2</span>';
      var b = el("button", "btn btn-small btn-green", "Entrar");
      b.onclick = function () { act("joinRoom", { code: r.code }); };
      row.appendChild(b); panel.appendChild(row);
    });
    var refresh = el("button", "btn btn-ghost btn-small", "\u21bb Atualizar");
    refresh.onclick = function () { act("publicRooms"); };
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    panel.appendChild(refresh); panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  // ---- LOBBY (inside a room) ----
  UI.lobby = function (state) {
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel lobby");
    panel.appendChild(el("h2", null, "Sala " + (state.code || "")));
    var code = el("div", "code-big", state.code || "\u2014");
    code.title = "Clica para copiar"; code.style.cursor = "pointer";
    code.onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(state.code); act("copyCode"); };
    panel.appendChild(code);
    panel.appendChild(el("div", "muted", "Partilha este c\u00f3digo (ou o link /join/" + (state.code || "") + ") com o teu amigo."));
    var players = el("div", "lobby-players");
    (state.players || []).forEach(function (p) {
      var card = el("div", "team-card" + (p.ready ? " sel" : ""));
      card.innerHTML = '<div class="flag">' + (p.flag || "\u26bd") + '</div><div class="tname">' + p.name + '</div>' +
        '<div class="muted">' + (p.teamName || "a escolher...") + '</div>' +
        '<div class="badge">' + (p.ready ? "Pronto" : "A aguardar") + '</div>';
      players.appendChild(card);
    });
    panel.appendChild(players);
    if (state.spectators) panel.appendChild(el("div", "muted", "\ud83d\udc41 " + state.spectators + " espectador(es)"));
    // Chat.
    var chat = el("div", "chatbox");
    (state.chat || []).forEach(function (m) { chat.appendChild(el("div", null, "<b>" + m.name + ":</b> " + m.text)); });
    panel.appendChild(chat);
    var chatWrap = el("div", "field-wrap");
    var chatI = el("input", "input"); chatI.placeholder = "Mensagem...";
    chatI.onkeydown = function (e) { if (e.key === "Enter" && chatI.value) { act("chat", { text: chatI.value }); chatI.value = ""; } };
    chatWrap.appendChild(chatI); panel.appendChild(chatWrap);
    var bar = el("div", "center");
    if (state.isHost) {
      var bSettings = el("button", "btn btn-ghost btn-small", "\u2699\ufe0f Op\u00e7\u00f5es da sala");
      bSettings.onclick = function () { act("roomSettings"); };
      bar.appendChild(bSettings);
    }
    var bTeam = el("button", "btn btn-small", "Mudar equipa");
    bTeam.onclick = function () { act("changeTeam"); };
    var bReady = el("button", "btn btn-gold", state.you && state.you.ready ? "Cancelar" : "Estou pronto!");
    bReady.onclick = function () { act("ready", { ready: !(state.you && state.you.ready) }); };
    var bLeave = el("button", "btn btn-ghost btn-small", "Sair");
    bLeave.onclick = function () { act("leaveRoom"); };
    bar.appendChild(bTeam); bar.appendChild(bReady); bar.appendChild(bLeave);
    panel.appendChild(bar);
    if (state.spectator) {
      var sp = el("div", "waiting", "Entraste como espectador. O jogo come\u00e7a quando os dois jogadores estiverem prontos.");
      panel.appendChild(sp);
    }
    mount(s); s.appendChild(panel);
  };

  // ---- ROOM SETTINGS (host only) ----
  UI.roomSettings = function (settings) {
    settings = settings || {};
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Op\u00e7\u00f5es da sala"));
    function selectRow(label, options, current, key) {
      var row = el("div", "field-wrap");
      row.appendChild(el("label", null, label));
      var sel = el("select", "input");
      options.forEach(function (o) {
        var op = el("option", null, o.label); op.value = o.value;
        if (o.value == current) op.selected = true; sel.appendChild(op);
      });
      sel.onchange = function () { act("roomSettings", { key: key, value: sel.value }); };
      row.appendChild(sel); panel.appendChild(row);
    }
    selectRow("Dura\u00e7\u00e3o de cada parte", [
      { label: "2 min", value: 120 }, { label: "5 min", value: 300 }, { label: "8 min", value: 480 }
    ], settings.half || 300, "half");
    selectRow("Clima", [
      { label: "Limpo", value: C.WEATHER.CLEAR }, { label: "Chuva", value: C.WEATHER.RAIN },
      { label: "Neve", value: C.WEATHER.SNOW }, { label: "Noite", value: C.WEATHER.NIGHT }
    ], settings.weather || C.WEATHER.CLEAR, "weather");
    selectRow("Sala p\u00fablica", [{ label: "N\u00e3o", value: "0" }, { label: "Sim", value: "1" }], settings.public ? "1" : "0", "public");
    var back = el("button", "btn btn-gold", "Guardar");
    back.onclick = function () { act("back"); };
    panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  // ---- TRAINING MENU ----
  UI.trainingMenu = function () {
    var s = el("div", "screen menu-bg");
    s.appendChild(el("h2", "center", "Treino"));
    var grid = el("div", "mode-grid");
    var modes = [
      { id: "vsAI", icon: "\ud83e\udd16", name: "Jogo vs IA", desc: "Partida completa contra o computador" },
      { id: "livre", icon: "\u26bd", name: "Treino livre", desc: "Campo livre, sem advers\u00e1rios" },
      { id: "remate", icon: "\ud83c\udfaf", name: "Treino de remate", desc: "10 remates de v\u00e1rias posi\u00e7\u00f5es" },
      { id: "penaltis", icon: "\ud83e\udd45", name: "Penaltis", desc: "Marca e defende grandes penalidades" },
      { id: "dribles", icon: "\ud83c\udfc3", name: "Desafio de dribles", desc: "Passa pelas portas em 60s" },
      { id: "guarda", icon: "\ud83e\udde4", name: "Guarda-redes", desc: "Defende 20 remates" },
      { id: "passe", icon: "\ud83d\udd01", name: "Passe e controlo", desc: "Interceta os passes" }
    ];
    modes.forEach(function (m) {
      var card = el("div", "mode-card");
      card.innerHTML = '<div class="flag">' + m.icon + '</div><div class="tname">' + m.name + '</div><div class="muted">' + m.desc + '</div>';
      card.onclick = function () { act("selectTraining", { mode: m.id }); };
      grid.appendChild(card);
    });
    s.appendChild(grid);
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    s.appendChild(back);
    mount(s);
  };

  // ---- DIFFICULTY (for vsAI) ----
  UI.difficultySelect = function () {
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Dificuldade"));
    var list = el("div", "menu-list");
    [["principiante", "Principiante"], ["amador", "Amador"], ["profissional", "Profissional"], ["lenda", "Lenda"], ["divino", "Divino"]].forEach(function (d) {
      var b = el("button", "btn diff-row", d[1]);
      b.onclick = function () { act("selectDifficulty", { difficulty: d[0] }); };
      list.appendChild(b);
    });
    panel.appendChild(list);
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  // ---- COUNTDOWN OVERLAY ----
  UI.countdown = function (n) {
    var o = document.getElementById("overlay") || el("div");
    o.id = "overlay"; o.className = "overlay";
    o.innerHTML = '<div class="countdown">' + (n > 0 ? n : "VAI!") + '</div>';
    if (!o.parentNode) UI.root.appendChild(o);
  };
  UI.clearOverlay = function () { var o = document.getElementById("overlay"); if (o) o.remove(); };

  // ---- PAUSE ----
  UI.pause = function () {
    var o = el("div", "overlay"); o.id = "overlay";
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Pausa"));
    var bResume = el("button", "btn btn-gold", "Continuar");
    bResume.onclick = function () { act("resume"); };
    var bQuit = el("button", "btn btn-ghost", "Sair para o menu");
    bQuit.onclick = function () { act("quitMatch"); };
    panel.appendChild(bResume); panel.appendChild(bQuit);
    o.appendChild(panel); UI.root.appendChild(o);
  };

  // ---- SUBSTITUTIONS ----
  UI.subs = function (state) {
    var o = el("div", "overlay"); o.id = "overlay";
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Substitui\u00e7\u00f5es (" + (state.used || 0) + "/" + C.MAX_SUBS + ")"));
    var cols = el("div", "columns");
    var onField = el("div", "sub-col"); onField.appendChild(el("h3", null, "Em campo"));
    (state.onField || []).forEach(function (p) {
      var b = el("button", "btn btn-small" + (state.selOut === p.number ? " sel" : ""), "#" + p.number + " " + p.name);
      b.onclick = function () { act("subSelectOut", { number: p.number }); };
      onField.appendChild(b);
    });
    var bench = el("div", "sub-col"); bench.appendChild(el("h3", null, "Suplentes"));
    (state.bench || []).forEach(function (p) {
      var b = el("button", "btn btn-small" + (state.selIn === p.number ? " sel" : ""), "#" + p.number + " " + p.name);
      b.onclick = function () { act("subSelectIn", { number: p.number }); };
      bench.appendChild(b);
    });
    cols.appendChild(onField); cols.appendChild(bench); panel.appendChild(cols);
    var bDo = el("button", "btn btn-gold", "Confirmar troca");
    bDo.onclick = function () { act("confirmSub"); };
    var bClose = el("button", "btn btn-ghost", "Fechar");
    bClose.onclick = function () { act("resume"); };
    panel.appendChild(bDo); panel.appendChild(bClose);
    o.appendChild(panel); UI.root.appendChild(o);
  };

  // ---- HALFTIME ----
  UI.halftime = function (state) {
    var o = el("div", "overlay"); o.id = "overlay";
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Intervalo"));
    panel.appendChild(el("div", "code-big", state.score.home + " - " + state.score.away));
    panel.appendChild(statsTable(state));
    var b = el("button", "btn btn-gold", "Continuar para a 2\u00aa parte");
    b.onclick = function () { act("resume"); };
    panel.appendChild(b);
    o.appendChild(panel); UI.root.appendChild(o);
  };

  function statsTable(state) {
    var t = el("table", "stats-table");
    function row(label, h, a) {
      var tr = el("tr", "row");
      tr.appendChild(el("td", null, h)); tr.appendChild(el("td", "badge", label)); tr.appendChild(el("td", null, a));
      t.appendChild(tr);
    }
    var p = state.possession || { home: 50, away: 50 };
    var tot = (p.home + p.away) || 1;
    row("Posse", Math.round(p.home / tot * 100) + "%", Math.round(p.away / tot * 100) + "%");
    row("Remates", (state.shots && state.shots.home) || 0, (state.shots && state.shots.away) || 0);
    row("\u00e0 baliza", (state.shotsOn && state.shotsOn.home) || 0, (state.shotsOn && state.shotsOn.away) || 0);
    return t;
  }

  // ---- FULLTIME ----
  UI.fulltime = function (state) {
    var o = el("div", "overlay"); o.id = "overlay";
    var panel = el("div", "panel");
    var result = state.score.home === state.score.away ? "Empate!" :
      (state.youWon ? "Vit\u00f3ria! \ud83c\udfc6" : "Derrota");
    panel.appendChild(el("h2", null, "Fim do jogo \u2014 " + result));
    panel.appendChild(el("div", "code-big", state.score.home + " - " + state.score.away));
    panel.appendChild(statsTable(state));
    if (state.online) {
      var bRe = el("button", "btn btn-gold", "Revanche");
      bRe.onclick = function () { act("rematch"); };
      panel.appendChild(bRe);
    }
    var bMenu = el("button", "btn btn-ghost", "Menu principal");
    bMenu.onclick = function () { act("quitMatch"); };
    panel.appendChild(bMenu);
    o.appendChild(panel); UI.root.appendChild(o);
  };

  // ---- TRAINING RESULTS ----
  UI.trainingResults = function (data) {
    var o = el("div", "overlay"); o.id = "overlay";
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Resultado do treino"));
    var t = el("table", "stats-table");
    function row(k, v) { var tr = el("tr", "row"); tr.appendChild(el("td", "badge", k)); tr.appendChild(el("td", null, v)); t.appendChild(tr); }
    if (data.type === "remate") { row("Remates", data.stats.total); row("\u00c0 baliza", data.stats.onTarget); row("Golos", data.stats.goals); }
    else if (data.type === "penaltis") { row("Tu", data.hScore); row("Advers\u00e1rio", data.aScore); }
    else if (data.type === "dribles") { row("Portas", data.score); row("Tempo", Math.round(data.time) + "s"); }
    else if (data.type === "guarda") { row("Remates", data.stats.shots); row("Defesas", data.stats.saves); }
    else if (data.type === "vsAI") { row("Resultado", data.score.home + " - " + data.score.away); }
    else if (data.type === "passe") { row("Interce\u00e7\u00f5es", data.stats.intercepts); }
    panel.appendChild(t);
    var bAgain = el("button", "btn btn-gold", "Repetir");
    bAgain.onclick = function () { act("retryTraining"); };
    var bMenu = el("button", "btn btn-ghost", "Menu");
    bMenu.onclick = function () { act("quitMatch"); };
    panel.appendChild(bAgain); panel.appendChild(bMenu);
    o.appendChild(panel); UI.root.appendChild(o);
  };

  // ---- LEADERBOARD ----
  UI.leaderboard = function (rows) {
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "\ud83c\udfc6 Classifica\u00e7\u00f5es online"));
    var t = el("table", "stats-table");
    var head = el("tr", "row");
    ["#", "Jogador", "V", "E", "D", "Golos"].forEach(function (h) { head.appendChild(el("td", "badge", h)); });
    t.appendChild(head);
    (rows || []).forEach(function (r, i) {
      var tr = el("tr", "row");
      [i + 1, r.name, r.wins, r.draws, r.losses, r.goals].forEach(function (c) { tr.appendChild(el("td", null, c)); });
      t.appendChild(tr);
    });
    if (!rows || !rows.length) panel.appendChild(el("div", "muted", "Ainda sem jogos registados."));
    panel.appendChild(t);
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  // ---- SETTINGS ----
  UI.settings = function (cfg) {
    cfg = cfg || {};
    var s = el("div", "screen menu-bg");
    var panel = el("div", "panel");
    panel.appendChild(el("h2", null, "Defini\u00e7\u00f5es"));
    function toggle(label, key, val) {
      var row = el("div", "row");
      row.appendChild(el("span", null, label));
      var b = el("button", "btn btn-small" + (val ? " btn-green" : " btn-ghost"), val ? "Ligado" : "Desligado");
      b.onclick = function () { act("toggleSetting", { key: key, value: !val }); };
      row.appendChild(b); panel.appendChild(row);
    }
    toggle("M\u00fasica", "music", cfg.music !== false);
    toggle("Efeitos sonoros", "sfx", cfg.sfx !== false);
    toggle("Vibra\u00e7\u00e3o (telem\u00f3vel)", "haptics", cfg.haptics !== false);
    var back = el("button", "btn btn-ghost", "\u2190 Voltar");
    back.onclick = function () { act("back"); };
    panel.appendChild(back);
    mount(s); s.appendChild(panel);
  };

  UI.toast = function (msg) {
    var t = el("div", "toast", msg); UI.root.appendChild(t);
    setTimeout(function () { t.classList.add("show"); }, 10);
    setTimeout(function () { t.remove(); }, 2600);
  };

  root.UI = UI;
})(window);
