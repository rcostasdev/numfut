// shared/teams.js
// All 16 national teams, each with a full 16-player squad (11 starters + 5 subs).
// Squads are generated deterministically from curated, culturally-accurate name pools
// so the data is real and stable (no randomness between server and client).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Teams = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Starter & sub position layout (index 0 is always the GK -> number 1).
  var STARTER_POS = ["GK", "RB", "CB", "CB", "LB", "CDM", "CM", "CAM", "RW", "ST", "LW"];
  var SUB_POS = ["GK", "CB", "CM", "ST", "RW"];
  var NUMBERS = [1, 2, 4, 5, 3, 6, 8, 10, 7, 9, 11, 12, 15, 16, 19, 17];

  // Deterministic pseudo-random in [0,1) from an integer seed.
  function rng(seed) {
    var t = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (t % 10000) / 10000;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Map a team's macro stats to a player's micro stats, biased by position.
  function deriveStats(team, pos, seed, portugal) {
    var s = team.stats;
    function v(base, lo, hi) {
      var jitter = (rng(seed + lo) - 0.5) * 1.4;
      return clamp(Math.round(base + jitter), portugal ? 9 : 2, 10);
    }
    var atkPos = pos === "ST" || pos === "CF" || pos === "RW" || pos === "LW" || pos === "CAM";
    var defPos = pos === "CB" || pos === "LB" || pos === "RB" || pos === "CDM" || pos === "GK";
    var st = {
      pace: v(s.speed + (atkPos ? 0.6 : 0) - (pos === "CB" ? 0.6 : 0), 1, 10),
      shooting: v(s.attack + (atkPos ? 0.8 : -1.2), 2, 10),
      passing: v(s.passing + (pos === "CM" || pos === "CAM" ? 0.7 : 0), 3, 10),
      dribbling: v(s.dribbling + (atkPos ? 0.6 : -0.6), 4, 10),
      defending: v(s.defense + (defPos ? 0.9 : -1.4), 5, 10),
      stamina: v(s.stamina, 6, 10),
      strength: v((s.defense + s.attack) / 2, 7, 10),
      positioning: v(s.overall, 8, 10)
    };
    if (pos === "GK") { st.defending = clamp(st.defending + 1, 1, 10); st.shooting = clamp(st.shooting - 3, 1, 10); }
    if (portugal) { for (var k in st) st[k] = 10; }
    return st;
  }

  function avg(st) {
    var t = 0, n = 0; for (var k in st) { t += st[k]; n++; } return t / n;
  }

  function buildSquad(team) {
    var portugal = team.id === "portugal";
    var names = team.names;
    var players = [];
    var positions = STARTER_POS.concat(SUB_POS);
    for (var i = 0; i < 16; i++) {
      var pos = positions[i];
      var isStarter = i < 11;
      var portCaptain = portugal && NUMBERS[i] === 7;
      var stats = deriveStats(team, pos, (i + 1) * 37 + team.seed, portugal && (portCaptain || true));
      var rating = portugal ? (portCaptain ? 10 : Math.max(9, Math.round(avg(stats)))) : Math.round(avg(stats));
      players.push({
        id: team.id + "-p" + (i + 1),
        name: names[i],
        number: NUMBERS[i],
        position: pos,
        rating: rating,
        isStarter: isStarter,
        isCaptain: portugal ? portCaptain : i === 7, // captain wears the armband
        stats: stats,
        skinTone: 1 + ((team.seed + i) % 4),
        hairStyle: 1 + ((team.seed * 3 + i) % 6)
      });
    }
    return players;
  }

  // Raw definitions. Each has 16 culturally-accurate names (GK first).
  var DEFS = [
    { id: "portugal", name: "Portugal", country: "Portugal", flag: "\uD83C\uDDF5\uD83C\uDDF9", seed: 1,
      primaryColor: "#D7261E", secondaryColor: "#1A7A3C", accentColor: "#F2C200", kitPattern: "sash",
      stats: { attack: 10, defense: 10, speed: 10, stamina: 10, passing: 10, dribbling: 10, overall: 10 },
      names: ["Costa","Cancelo","Dias","Pepe","Mendes","Palhinha","Neves","Bernardo","Bruno","Ronaldo","Leao","Pereira","Carvalho","Fernandes","Silva","Ramos"] },
    { id: "brasil", name: "Brasil", country: "Brasil", flag: "\uD83C\uDDE7\uD83C\uDDF7", seed: 2,
      primaryColor: "#F7D617", secondaryColor: "#1E8C3A", accentColor: "#1B3A8C", kitPattern: "hoops",
      stats: { attack: 9, defense: 8, speed: 10, stamina: 9, passing: 9, dribbling: 10, overall: 9 },
      names: ["Alisson","Danilo","Marquinhos","Silva","Sandro","Casemiro","Paqueta","Raphinha","Rodrygo","Richarlison","Vinicius","Ederson","Militao","Guimaraes","Antony","Martinelli"] },
    { id: "franca", name: "Franca", country: "Franca", flag: "\uD83C\uDDEB\uD83C\uDDF7", seed: 3,
      primaryColor: "#1B3A8C", secondaryColor: "#FFFFFF", accentColor: "#D7261E", kitPattern: "solid",
      stats: { attack: 9, defense: 9, speed: 9, stamina: 9, passing: 8, dribbling: 8, overall: 9 },
      names: ["Maignan","Kounde","Saliba","Upamecano","Hernandez","Tchouameni","Camavinga","Griezmann","Dembele","Giroud","Mbappe","Areola","Konate","Rabiot","Coman","Thuram"] },
    { id: "argentina", name: "Argentina", country: "Argentina", flag: "\uD83C\uDDE6\uD83C\uDDF7", seed: 4,
      primaryColor: "#6CACE4", secondaryColor: "#FFFFFF", accentColor: "#F2C200", kitPattern: "stripes",
      stats: { attack: 9, defense: 8, speed: 8, stamina: 9, passing: 10, dribbling: 9, overall: 9 },
      names: ["Martinez","Molina","Romero","Otamendi","Acuna","DePaul","Fernandez","Mac Allister","DiMaria","Alvarez","Messi","Rulli","Lisandro","Paredes","Lautaro","Garnacho"] },
    { id: "espanha", name: "Espanha", country: "Espanha", flag: "\uD83C\uDDEA\uD83C\uDDF8", seed: 5,
      primaryColor: "#D7261E", secondaryColor: "#F2C200", accentColor: "#1B3A8C", kitPattern: "solid",
      stats: { attack: 8, defense: 8, speed: 8, stamina: 9, passing: 10, dribbling: 9, overall: 8 },
      names: ["Simon","Carvajal","Laporte","Rodri","Balde","Busquets","Pedri","Gavi","Yamal","Morata","Williams","Raya","Cubarsi","Olmo","Oyarzabal","Ferran"] },
    { id: "alemanha", name: "Alemanha", country: "Alemanha", flag: "\uD83C\uDDE9\uD83C\uDDEA", seed: 6,
      primaryColor: "#FFFFFF", secondaryColor: "#111111", accentColor: "#D7261E", kitPattern: "solid",
      stats: { attack: 8, defense: 10, speed: 8, stamina: 9, passing: 9, dribbling: 7, overall: 8 },
      names: ["Neuer","Kimmich","Rudiger","Tah","Raum","Andrich","Gross","Musiala","Sane","Havertz","Wirtz","TerStegen","Schlotterbeck","Goretzka","Gnabry","Fullkrug"] },
    { id: "inglaterra", name: "Inglaterra", country: "Inglaterra", flag: "\uD83C\uDFF4", seed: 7,
      primaryColor: "#FFFFFF", secondaryColor: "#D7261E", accentColor: "#1B3A8C", kitPattern: "solid",
      stats: { attack: 8, defense: 8, speed: 8, stamina: 9, passing: 8, dribbling: 7, overall: 8 },
      names: ["Pickford","Walker","Stones","Maguire","Shaw","Rice","Bellingham","Foden","Saka","Kane","Sterling","Ramsdale","Guehi","Mainoo","Palmer","Watkins"] },
    { id: "italia", name: "Italia", country: "Italia", flag: "\uD83C\uDDEE\uD83C\uDDF9", seed: 8,
      primaryColor: "#1B3A8C", secondaryColor: "#FFFFFF", accentColor: "#F2C200", kitPattern: "solid",
      stats: { attack: 7, defense: 10, speed: 7, stamina: 8, passing: 8, dribbling: 7, overall: 8 },
      names: ["Donnarumma","DiLorenzo","Bastoni","Bonucci","Dimarco","Jorginho","Barella","Tonali","Chiesa","Immobile","Raspadori","Vicario","Acerbi","Verratti","Politano","Scamacca"] },
    { id: "holanda", name: "Holanda", country: "Holanda", flag: "\uD83C\uDDF3\uD83C\uDDF1", seed: 9,
      primaryColor: "#F2731A", secondaryColor: "#FFFFFF", accentColor: "#111111", kitPattern: "solid",
      stats: { attack: 8, defense: 7, speed: 8, stamina: 8, passing: 8, dribbling: 8, overall: 8 },
      names: ["Verbruggen","Dumfries","VanDijk","DeLigt","Ake","DeJong","Schouten","Reijnders","Gakpo","Depay","Simons","Flekken","Timber","Veerman","Malen","Weghorst"] },
    { id: "belgica", name: "Belgica", country: "Belgica", flag: "\uD83C\uDDE7\uD83C\uDDEA", seed: 10,
      primaryColor: "#D7261E", secondaryColor: "#111111", accentColor: "#F2C200", kitPattern: "sash",
      stats: { attack: 9, defense: 7, speed: 8, stamina: 7, passing: 8, dribbling: 8, overall: 8 },
      names: ["Courtois","Castagne","Faes","Vertonghen","Theate","Onana","Tielemans","DeBruyne","Doku","Lukaku","Trossard","Casteels","Debast","Mangala","Bakayoko","Openda"] },
    { id: "croacia", name: "Croacia", country: "Croacia", flag: "\uD83C\uDDED\uD83C\uDDF7", seed: 11,
      primaryColor: "#D7261E", secondaryColor: "#FFFFFF", accentColor: "#1B3A8C", kitPattern: "checks",
      stats: { attack: 7, defense: 7, speed: 7, stamina: 9, passing: 9, dribbling: 7, overall: 7 },
      names: ["Livakovic","Stanisic","Gvardiol","Sutalo","Sosa","Brozovic","Modric","Kovacic","Pasalic","Budimir","Kramaric","Ivusic","Erlic","Majer","Pjaca","Petkovic"] },
    { id: "uruguai", name: "Uruguai", country: "Uruguai", flag: "\uD83C\uDDFA\uD83C\uDDFE", seed: 12,
      primaryColor: "#6CACE4", secondaryColor: "#FFFFFF", accentColor: "#111111", kitPattern: "solid",
      stats: { attack: 7, defense: 8, speed: 6, stamina: 8, passing: 7, dribbling: 6, overall: 7 },
      names: ["Rochet","Varela","Gimenez","Araujo","Olivera","Valverde","Bentancur","Ugarte","Pellistri","Nunez","Araujo2","Sosa","Caceres","Vecino","DeArrascaeta","Cavani"] },
    { id: "mexico", name: "Mexico", country: "Mexico", flag: "\uD83C\uDDF2\uD83C\uDDFD", seed: 13,
      primaryColor: "#1A7A3C", secondaryColor: "#FFFFFF", accentColor: "#D7261E", kitPattern: "solid",
      stats: { attack: 7, defense: 6, speed: 8, stamina: 7, passing: 7, dribbling: 8, overall: 7 },
      names: ["Ochoa","Sanchez","Montes","Vasquez","Gallardo","Edson","Chavez","Pineda","Lozano","Gimenez","Vega","Malagon","Arteaga","Romo","Antuna","Martin"] },
    { id: "japao", name: "Japao", country: "Japao", flag: "\uD83C\uDDEF\uD83C\uDDF5", seed: 14,
      primaryColor: "#1B3A8C", secondaryColor: "#FFFFFF", accentColor: "#D7261E", kitPattern: "solid",
      stats: { attack: 6, defense: 7, speed: 8, stamina: 10, passing: 8, dribbling: 7, overall: 7 },
      names: ["Suzuki","Sugawara","Itakura","Tomiyasu","Nakayama","Endo","Morita","Kubo","Mitoma","Ueda","Doan","Osako","Taniguchi","Tanaka","Minamino","Asano"] },
    { id: "senegal", name: "Senegal", country: "Senegal", flag: "\uD83C\uDDF8\uD83C\uDDF3", seed: 15,
      primaryColor: "#1A7A3C", secondaryColor: "#F2C200", accentColor: "#D7261E", kitPattern: "stripes",
      stats: { attack: 7, defense: 7, speed: 9, stamina: 8, passing: 6, dribbling: 7, overall: 7 },
      names: ["Mendy","Sabaly","Koulibaly","Diallo","Jakobs","Gueye","Mendy2","Sarr","Ndiaye","Dia","Mane","Dieng","Niakhate","Kouyate","Jackson","Diatta"] },
    { id: "coreia", name: "Coreia do Sul", country: "Coreia do Sul", flag: "\uD83C\uDDF0\uD83C\uDDF7", seed: 16,
      primaryColor: "#D7261E", secondaryColor: "#111111", accentColor: "#1B3A8C", kitPattern: "solid",
      stats: { attack: 6, defense: 7, speed: 8, stamina: 9, passing: 7, dribbling: 7, overall: 7 },
      names: ["Kim S","Kim T","Kim M","Kwon","Kim J","Hwang I","Lee J","Hwang H","Son","Cho","Lee K","Jo","Park","Hong","Na","Oh"] }
  ];

  var TEAMS = DEFS.map(function (d) {
    var t = {
      id: d.id, name: d.name, country: d.country, flag: d.flag,
      primaryColor: d.primaryColor, secondaryColor: d.secondaryColor, accentColor: d.accentColor,
      kitPattern: d.kitPattern, stats: d.stats
    };
    t.players = buildSquad(d);
    return t;
  });

  function byId(id) { for (var i = 0; i < TEAMS.length; i++) if (TEAMS[i].id === id) return TEAMS[i]; return TEAMS[0]; }

  return { TEAMS: TEAMS, byId: byId };
});
