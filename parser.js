/*
 * Hoops Scorekeeper — voice command parser.
 * Turns text like "black 4 three pointer" or "green 23 board" into stat events.
 * Works in the browser (window.HoopsParser) and in Node (module.exports) for testing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HoopsParser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- Stat types -------------------------------------------------------
  const ACT = {
    P1:   { type: 'PTS', pts: 1, label: 'Free throw' },
    P2:   { type: 'PTS', pts: 2, label: '2 pointer' },
    P3:   { type: 'PTS', pts: 3, label: '3 pointer' },
    REB:  { type: 'REB', label: 'Rebound' },
    AST:  { type: 'AST', label: 'Assist' },
    STL:  { type: 'STL', label: 'Steal' },
    BLK:  { type: 'BLK', label: 'Block' },
    TOV:  { type: 'TOV', label: 'Turnover' },
    PF:   { type: 'PF',  label: 'Foul' },
    TECH: { type: 'PF',  label: 'Technical foul', tech: true },
  };

  // ---- Vocabulary -------------------------------------------------------
  const UNITS = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19,
  };
  const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  // Words speech engines produce instead of numbers. Only used as a jersey number
  // (right after the team), otherwise ignored ("black four FOR three").
  const HOMO = { to: '2', too: '2', for: '4', fore: '4', won: '1', ate: '8', tree: '3' };
  // Extra spellings for colors that speech engines get wrong.
  const COLOR_HOMOPHONES = {
    red: ['read'], blue: ['blew'], gray: ['grey'], grey: ['gray'], white: ['wight'],
    teal: ['teel'], navy: ['navi'], maroon: ['marine'], gold: ['gould'],
  };

  // Phrase rules, applied in order, on lower-cased text. Markers are UPPERCASE
  // so later rules can never match inside them.
  const RULES = [
    [/\b(scratch that|undo( that| last( one)?)?|delete (that|last|the last one)|cancel( that)?|never ?mind|take (that|it) back)\b/g, ' UNDO '],
    [/\b(remove|delete|erase|take away|take off|get rid of)\b/g, ' REMOVE '],
    [/\b(time ?outs?)\b/g, ' TIMEOUT '],
    [/\b(missed|misses|miss|airball|air ball|airballed|bricked|brick|no good)\b/g, ' MISS '],
    [/\band (one|1|won)\b/g, ' '],
    [/\b(free ?throws?|foul shots?|freebies?|ft|charity stripe)\b/g, ' ACT_P1 '],
    [/\b(three|3|tree) ?(pointers?|points?|pts?|balls?)\b/g, ' ACT_P3 '],
    [/\b(from (deep|downtown|way downtown|three|3|outside)|treys?|triples?|downtown|deep (ball|one|three))\b/g, ' ACT_P3 '],
    [/\b(two|2|to|too) ?(pointers?|points?|pts?)\b/g, ' ACT_P2 '],
    [/\b(one|1|won) ?(pointers?|points?|pts?)\b/g, ' ACT_P1 '],
    [/\b(lay ?ups?|jumpers?|jump ?shots?|dunks?|dunked|buckets?|baskets?|floaters?|hook ?shots?|tip ?ins?|put ?backs?|mid ?range|field goals?|finger ?rolls?)\b/g, ' ACT_P2 '],
    [/\b((offensive|defensive|off|def) )?(rebounds?|rebounded|boards?|rebs?)\b/g, ' ACT_REB '],
    [/\b(assists?|assisted|dimes?|dished|dish)\b/g, ' ACT_AST '],
    [/\b(steals?|steels?|stole|stolen)\b/g, ' ACT_STL '],
    [/\b(blocks?|blocked|swats?|swatted|rejections?|rejected)\b/g, ' ACT_BLK '],
    [/\b(turn ?overs?|turned it over|travel(ed|led|ing|ling|s)?|double dribble|lost it|threw it away)\b/g, ' ACT_TOV '],
    [/\b(technical( fouls?)?|techs?|t up)\b/g, ' ACT_TECH '],
    [/\b(fouls?|fouled|personal( fouls?)?|reach(ing)?( in)?|charge|charging)\b/g, ' ACT_PF '],
  ];

  // ---- Helpers ----------------------------------------------------------
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[#\-_/.,!?;:]/g, ' ')
      .replace(/(\d)([a-z])/g, '$1 $2')
      .replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normNum(n) {
    n = String(n).trim();
    if (/^0+$/.test(n)) return n.length >= 2 ? '00' : '0';
    return n.replace(/^0+/, '');
  }

  // Words that can't be team or player names because they mean something else.
  const STOP = new Set(['the', 'all', 'da', 'my', 'our', 'your', 'its', 'is', 'it', 'up', 'go', 'team', 'of', 'and', 'a', 'an', 'on', 'by', 'to', 'for', 'in', 'at', 'fc', 'club', 'number', 'double', 'point', 'points', 'pointer', 'oh', 'jr', 'sr']);
  function isReserved(w) {
    w = normalize(w);
    if (!w || STOP.has(w) || /\d/.test(w)) return true;
    if (w.split(' ').some((x) => x in UNITS || x in TENS || x in HOMO)) return true;
    return /[A-Z]/.test(applyRules(' ' + w + ' '));
  }

  function teamKeywords(teams) {
    const strong = new Map(); // keyword -> Set(team index)
    const weak = new Map();
    const add = (map, w, i) => { w = normalize(w); if (!w) return; if (!map.has(w)) map.set(w, new Set()); map.get(w).add(i); };
    teams.forEach((t, i) => {
      add(strong, t.color, i);
      add(strong, t.name, i);
      String(t.aliases || '').split(/[,\n]/).forEach((w) => add(strong, w, i));
      (COLOR_HOMOPHONES[normalize(t.color)] || []).forEach((w) => add(strong, w, i));
    });
    // Single words of a team name ("splash" for "Splash Bros"), when unambiguous.
    teams.forEach((t, i) => normalize(t.name).split(' ').forEach((w) => {
      if (w.length >= 3 && !strong.has(w) && !isReserved(w)) add(weak, w, i);
    }));
    const list = [];
    for (const [kw, set] of [...strong, ...weak]) if (set.size === 1) list.push({ kw, i: [...set][0] });
    list.sort((a, b) => b.kw.length - a.kw.length); // "light blue" before "blue"
    return list;
  }

  // Player names from the roster. "Mike Jones/MJ" -> "mike jones", "mike", "jones", "mj".
  function playerKeywords(teams, teamKws) {
    const taken = new Set(teamKws.map((k) => k.kw));
    const map = new Map(); // keyword -> [{team, num, name}]
    teams.forEach((t, ti) => (t.players || []).forEach((p) => {
      if (!p.name) return;
      const variants = new Set();
      String(p.name).split('/').forEach((full) => {
        const n = normalize(full); if (!n) return;
        variants.add(n);
        n.split(' ').forEach((w) => { if (w.length >= 2) variants.add(w); });
      });
      for (const v of variants) {
        if (isReserved(v) || taken.has(v)) continue;
        if (!map.has(v)) map.set(v, []);
        const list = map.get(v);
        if (!list.some((c) => c.team === ti && c.num === p.num)) list.push({ team: ti, num: p.num, name: displayName(p.name) });
      }
    }));
    return [...map].map(([kw, cands]) => ({ kw, cands })).sort((a, b) => b.kw.length - a.kw.length);
  }
  const displayName = (n) => String(n || '').split('/')[0].trim();

  function replaceTeams(s, teams, kws) {
    for (const { kw, i } of kws) {
      const re = new RegExp('\\b' + escapeRe(kw) + '(s)?\\b', 'g');
      s = s.replace(re, (m) => ' TEAM' + i + (/^blacks?$/.test(m) ? 'B' : '') + ' ');
    }
    return s;
  }

  function replacePlayers(s, pkws, table) {
    for (const { kw, cands } of pkws) {
      const re = new RegExp('\\b' + escapeRe(kw) + '(s)?\\b', 'g');
      if (!re.test(s)) continue;
      const idx = table.push({ kw, cands }) - 1;
      s = s.replace(re, ' PLR' + idx + ' ');
    }
    return s;
  }

  // ---- Fuzzy name matching ---------------------------------------------
  // Speech engines spell names their own way ("Chowdhury" for "Chaudhry",
  // "Morsi" for "Mourcy"). Words nobody recognised get compared by sound.

  // Rough sound key: consonant skeleton with look-alike spellings merged.
  function soundKey(w) {
    let s = w.toLowerCase().replace(/[^a-z]/g, '');
    if (!s) return '';
    s = s.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^ps/, 's')
      .replace(/ph/g, 'f').replace(/gh/g, 'g').replace(/(sch|sh|ch|tch)/g, 'X').replace(/th/g, '0')
      .replace(/dg/g, 'j').replace(/ck/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks')
      .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/v/g, 'f')
      .replace(/([^aeiou])h/g, '$1').replace(/^h(?=[aeiou])/, ''); // dh->d, kh->k, silent h
    const first = /^[aeiouy]/.test(s) ? 'A' : s[0];
    const rest = s.slice(1).replace(/[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
    return (first + rest).replace(/^(.)\1+/, '$1');
  }
  function editDist(a, b) {
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  const sim = (a, b) => 1 - editDist(a, b) / Math.max(a.length, b.length, 1);
  // How much "heard" sounds like the roster word "kw" (0 = not at all).
  function nameScore(heard, kw) {
    kw = kw.replace(/ /g, '');
    if (heard.length < 3 || kw.length < 3) return 0;
    const raw = sim(heard, kw);
    const k1 = soundKey(heard), k2 = soundKey(kw);
    const keySim = sim(k1, k2);
    if (k1 === k2 && k1.length >= 2 && raw >= 0.4) return 0.9 + raw / 10;
    if (raw >= 0.75 && keySim >= 0.5) return raw;
    if (raw >= 0.6 && keySim >= 0.75 && k1[0] === k2[0]) return raw;
    return 0;
  }
  // Everyday words that must never be mistaken for a name.
  const COMMON = new Set(('uh um uhh umm yeah yes yep nope okay ok nice good great bad shot shots made make makes ' +
    'got get gets with from that this what there here him his her hers she they them then than off out back again ' +
    'just was were got bro man guy guys yo hey wow damn dang play plays ball game time timeout sub subs score ' +
    'and but not now did does give gave take took left right home away side lane wing corner top key ' +
    'change run runs running pass open free fast break rain call called ref').split(' '));

  // The words this app listens for. Anything the speech engine heard that isn't
  // a known word gets snapped to whichever of these it sounds most like.
  const STAT_VOCAB = [
    ['rebound', 'REB'], ['board', 'REB'], ['assist', 'AST'], ['steal', 'STL'], ['block', 'BLK'],
    ['turnover', 'TOV'], ['travel', 'TOV'], ['traveling', 'TOV'], ['foul', 'PF'], ['charge', 'PF'], ['technical', 'TECH'],
    ['layup', 'P2'], ['jumper', 'P2'], ['bucket', 'P2'], ['dunk', 'P2'], ['floater', 'P2'], ['trey', 'P3'],
  ].map(([kw, act]) => ({ kw, act }));
  const VOCAB_WORDS = STAT_VOCAB.map((v) => v.kw);

  // Swap unrecognised words for the closest-sounding player, stat or team word.
  function fuzzyPlayers(s, pkws, table, notes, tkws = []) {
    const teamVocab = tkws.filter((k) => !/ /.test(k.kw) && k.kw.length >= 4).map((k) => ({ kw: k.kw, team: k.i }))
      .concat(tkws.filter((k) => / /.test(k.kw)).map((k) => ({ kw: k.kw.replace(/ /g, ''), team: k.i, label: k.kw })));
    const vocab = pkws.concat(STAT_VOCAB, teamVocab);
    const w = s.split(' ').filter(Boolean);
    const free = (x, min = 3) => x && /^[a-z]+$/.test(x) && x.length >= min && !STOP.has(x) && !COMMON.has(x) &&
      !(x in UNITS) && !(x in TENS) && !(x in HOMO) && !/^(points?|pointers?|pts?)$/.test(x);
    const best = (heard) => {
      let top = 0, hits = [];
      for (const k of vocab) {
        const sc = nameScore(heard, k.kw);
        if (sc > top + 1e-9) { top = sc; hits = [k]; } else if (sc > 0 && Math.abs(sc - top) < 1e-9) hits.push(k);
      }
      if (!hits.length) return null;
      if (hits[0].act) return { act: hits[0].act, kw: hits[0].kw };
      if (hits[0].team !== undefined) return { team: hits[0].team, kw: hits[0].label || hits[0].kw };
      hits = hits.filter((k) => k.cands);
      const cands = [];
      hits.forEach((k) => k.cands.forEach((c) => { if (!cands.some((x) => x.team === c.team && x.num === c.num)) cands.push(c); }));
      return { cands, kw: hits[0].kw };
    };
    const out = [];
    for (let i = 0; i < w.length; i++) {
      // Names split in two ("abu shook" for "Abushouk") first, then single words.
      let hit = null, used = 1;
      if (free(w[i], 2) && free(w[i + 1], 2) && (w[i] + w[i + 1]).length >= 5) { hit = best(w[i] + w[i + 1]); if (hit) used = 2; }
      if (!hit && free(w[i], 4)) hit = best(w[i]);
      if (!hit) { out.push(w[i]); continue; }
      const said = w.slice(i, i + used).join(' ');
      i += used - 1;
      if (hit.act) { notes.push(`“${said}” → ${hit.kw}`); out.push('ACT_' + hit.act); continue; }
      if (hit.team !== undefined) { notes.push(`“${said}” → ${hit.kw}`); out.push('TEAM' + hit.team); continue; }
      const idx = table.push({ kw: said, cands: hit.cands }) - 1;
      if (hit.cands.length === 1) notes.push(`“${said}” → ${hit.cands[0].name}`);
      out.push('PLR' + idx);
    }
    return ' ' + out.join(' ') + ' ';
  }

  function applyRules(s) {
    for (const [re, rep] of RULES) s = s.replace(re, rep);
    return s;
  }

  function tokenize(s, table) {
    const w = s.split(' ').filter(Boolean);
    const out = [];
    for (let i = 0; i < w.length; i++) {
      const x = w[i];
      const nx = w[i + 1];
      let m;
      if ((m = /^TEAM(\d+)(B?)$/.exec(x))) { out.push({ k: 'team', v: +m[1], black: !!m[2] }); continue; }
      if ((m = /^PLR(\d+)$/.exec(x))) {
        const p = table[+m[1]];
        // "Rayan Chowdhury": first + last name heard as two words -> the player both fit.
        const last = out[out.length - 1];
        if (last && last.cands) {
          const both = last.cands.filter((c) => p.cands.some((d) => d.team === c.team && d.num === c.num));
          if (both.length) { last.cands = both; last.v = both[0].num; last.said += ' ' + p.kw; continue; }
        }
        out.push({ k: 'num', v: p.cands[0].num, cands: p.cands, said: p.kw });
        continue;
      }
      if ((m = /^ACT_([A-Z0-9]+)$/.exec(x))) { out.push({ k: 'act', v: m[1] }); continue; }
      if (x === 'UNDO') { out.push({ k: 'undo' }); continue; }
      if (x === 'MISS') { out.push({ k: 'miss' }); continue; }
      if (x === 'REMOVE') { out.push({ k: 'remove' }); continue; }
      if (x === 'TIMEOUT') { out.push({ k: 'timeout' }); continue; }
      if (x === 'double' && (nx === 'zero' || nx === 'oh' || nx === 'o' || nx === '0')) { out.push({ k: 'num', v: '00' }); i++; continue; }
      if (x === 'zero' && nx === 'zero') { out.push({ k: 'num', v: '00' }); i++; continue; }
      if (/^\d+$/.test(x)) { out.push({ k: 'num', v: normNum(x) }); continue; }
      if (x in TENS) {
        if (nx && UNITS[nx] >= 1 && UNITS[nx] <= 9) { out.push({ k: 'num', v: String(TENS[x] + UNITS[nx]) }); i++; }
        else if (nx && /^[1-9]$/.test(nx)) { out.push({ k: 'num', v: String(TENS[x] + +nx) }); i++; }
        else out.push({ k: 'num', v: String(TENS[x]) });
        continue;
      }
      if (x in UNITS) { out.push({ k: 'num', v: String(UNITS[x]) }); continue; }
      if (x in HOMO) { out.push({ k: 'homo', v: HOMO[x] }); continue; }
      if (/^(points?|pointers?|pts?)$/.test(x)) { out.push({ k: 'points' }); continue; }
      // anything else ("number", "on", "the", "uh") is filler
    }
    return out;
  }

  // Parse one segment's tokens. A "player" is {v: jersey, cands?: [{team,num}], said?}.
  function parseSegment(toks) {
    const r = { jersey: null, events: [], miss: false, pending: [] };
    let cur = null;
    let lastAct = -1; // event made by the immediately preceding action token
    const asPlayer = (x) => ({ v: x.v, cands: x.cands, said: x.said });
    const push = (pl, act) => r.events.push({ num: pl.v, cands: pl.cands, said: pl.said, act });
    const setJersey = (pl) => {
      r.jersey = pl; cur = pl;
      r.pending.forEach((a) => push(cur, a));
      r.pending = [];
    };
    for (let i = 0; i < toks.length; i++) {
      const x = toks[i];
      const nx = toks[i + 1];
      if (x.k === 'miss') { r.miss = true; lastAct = -1; continue; }
      if (x.k === 'undo' || x.k === 'remove' || x.k === 'points') { lastAct = -1; continue; }
      if (x.k === 'homo' && r.jersey !== null) continue; // filler "for"/"to"
      if (x.k === 'num' || x.k === 'homo') {
        const v = x.v;
        const isName = !!x.cands;
        if (!isName && nx && nx.k === 'points') {
          // "3 2 points" heard as "32 points": last digit is the points
          if (r.jersey === null) {
            if (v.length >= 2 && /[123]$/.test(v)) { setJersey({ v: normNum(v.slice(0, -1)) }); push(cur, 'P' + v.slice(-1)); }
            else setJersey({ v });
          } else if (/^[123]$/.test(v)) push(cur, 'P' + v);
          i++; lastAct = -1; continue;
        }
        if (r.jersey === null) { setJersey(asPlayer(x)); lastAct = -1; continue; }
        if (!isName && r.events.length === 0 && r.pending.length === 0 && /^[123]$/.test(v)) { push(cur, 'P' + v); lastAct = -1; continue; }
        if (lastAct > 0) { Object.assign(r.events[lastAct], { num: v, cands: x.cands, said: x.said }); lastAct = -1; continue; } // "layup assist 10"
        cur = asPlayer(x); lastAct = -1; continue; // "steal, 10 rebound"
      }
      if (x.k === 'act') {
        if (r.jersey === null) { r.pending.push(x.v); continue; }
        push(cur, x.v);
        lastAct = r.events.length - 1;
      }
    }
    return r;
  }

  const hasNum = (toks) => toks.some((t) => t.k === 'num' || t.k === 'homo');
  const hasAct = (toks) => toks.some((t) => t.k === 'act');

  /**
   * parse(text, teams) -> { text, events: [{team, num, type, pts?, label, act, isNew}], errors, notes, undo, remove }
   * teams: [{ name, color, aliases, players: [{num, name}] }]
   */
  function parse(text, teams) {
    const res = { text: String(text || '').trim(), events: [], errors: [], notes: [], undo: 0, remove: false, timeouts: [] };
    let s = normalize(text);
    if (!s) { res.errors.push('Nothing heard'); return res; }
    s = collapseRepeats(s);
    if (looksLikeNoise(s)) { res.errors.push('That sounded like noise, not a call. Nothing recorded'); return res; }
    const tkws = teamKeywords(teams);
    const table = [];
    // Nobody's wearing black tonight? Then "black" is a misheard "block".
    if (!tkws.some((k) => k.kw === 'black')) s = s.replace(/\bblacks?\b/g, 'block');
    const pkws = playerKeywords(teams, tkws);
    s = applyRules(replacePlayers(replaceTeams(s, teams, tkws), pkws, table));
    s = fuzzyPlayers(s, pkws, table, res.notes, tkws);
    const toks = tokenize(s, table);
    res.undo = toks.filter((t) => t.k === 'undo').length;
    // "remove black 4 steal": the events found are ones to delete, not add.
    res.remove = toks.some((t) => t.k === 'remove');
    // "pink timeout" / "timeout HDE": a team timeout, not a player stat.
    if (toks.some((t) => t.k === 'timeout')) {
      const ts = [...new Set(toks.filter((t) => t.k === 'team').map((t) => t.v))];
      if (ts.length === 1) res.timeouts.push(ts[0]);
      else res.errors.push(ts.length ? 'Which team called the timeout?' : 'Timeout for which team? Say the color or team name');
      return res;
    }

    // Split into segments at each team word.
    const segs = [];
    let cur = { team: null, black: false, toks: [] };
    for (const t of toks) {
      if (t.k === 'team') {
        if (cur.team !== null || cur.toks.length) segs.push(cur);
        cur = { team: t.v, black: t.black, toks: [] };
      } else cur.toks.push(t);
    }
    if (cur.team !== null || cur.toks.length) segs.push(cur);

    // "foul on black 4" / "rebound white 4": actions before a team carry into the next segment.
    for (let i = 0; i < segs.length - 1; i++) {
      const sg = segs[i];
      if (sg.team === null && !hasNum(sg.toks) && hasAct(sg.toks)) {
        segs[i + 1].toks = sg.toks.filter((t) => t.k === 'act' || t.k === 'miss').concat(segs[i + 1].toks);
        sg.toks = [];
      }
    }

    // "rebound 4 white" / "4 white rebound": the team word came after the number.
    for (let i = 1; i < segs.length; i++) {
      const sg = segs[i], prev = segs[i - 1];
      if (sg.skip || prev.skip) continue;
      if (sg.team !== null && !hasNum(sg.toks) && prev.team === null && hasNum(prev.toks)) {
        prev.team = sg.team;
        prev.toks = prev.toks.concat(sg.toks);
        sg.skip = true;
      }
    }

    // "green 23 black" -> the speech engine heard "block" as "black".
    for (let i = 1; i < segs.length; i++) {
      const sg = segs[i], prev = segs[i - 1];
      if (sg.skip || prev.skip) continue;
      if (sg.black && sg.toks.length === 0 && prev.team !== null && hasNum(prev.toks) && !hasAct(prev.toks)) {
        prev.toks.push({ k: 'act', v: 'BLK' });
        sg.skip = true;
      }
    }

    const tname = (i) => teams[i].color || teams[i].name;
    const err = (m) => { if (!res.errors.includes(m)) res.errors.push(m); };
    for (const sg of segs) {
      if (sg.skip) continue;
      const meaningful = sg.toks.filter((t) => t.k !== 'undo' && t.k !== 'remove');
      if (sg.team === null && meaningful.length === 0) continue;
      const r = parseSegment(sg.toks);
      if (r.jersey === null) {
        if (sg.team !== null || r.pending.length) err(`Didn't catch a jersey number or name${sg.team !== null ? ' for ' + tname(sg.team) : ''}`);
        continue;
      }
      if (r.events.length === 0) {
        const who = r.jersey.said ? `“${r.jersey.said}”` : `${sg.team !== null ? tname(sg.team) + ' ' : ''}#${r.jersey.v}`;
        err(`Heard ${who} but no stat`);
        continue;
      }
      for (const ev of r.events) {
        const a = ACT[ev.act];
        if (!a) continue;
        let team = sg.team, num = ev.num;
        if (ev.cands) {
          // Said a player name: pick the matching player, using the team word if there was one.
          let c = ev.cands;
          if (sg.team !== null) { const f = c.filter((x) => x.team === sg.team); if (f.length) c = f; }
          if (c.length !== 1) {
            const who = c.map((x) => `${x.name} (${tname(x.team)} #${x.num})`).join(', ');
            err(`Which “${ev.said}”? ${who}. Say the full name, or the color and number`);
            continue;
          }
          team = c[0].team; num = c[0].num;
        } else if (team === null) {
          const owners = teams.map((t, i) => (t.players || []).some((p) => p.num === num) ? i : -1).filter((i) => i >= 0);
          if (owners.length !== 1) { err(`Which team is #${num}? Say the color too`); continue; }
          team = owners[0];
        }
        if (r.miss && a.type === 'PTS') { res.notes.push(`${tname(team)} #${num} missed shot (not counted)`); continue; }
        const isNew = !(teams[team].players || []).some((p) => p.num === num);
        res.events.push(Object.assign({ team, num, act: ev.act, isNew }, a));
      }
    }
    return res;
  }

  // For the setup screen: which names can be said, and which can't (they sound like stats/numbers).
  function voiceNames(teams) {
    const tkws = teamKeywords(teams);
    const pk = playerKeywords(teams, tkws);
    return teams.map((t, ti) => (t.players || []).filter((p) => p.name).map((p) => {
      const words = pk.filter((k) => k.cands.some((c) => c.team === ti && c.num === p.num));
      return {
        num: p.num, name: displayName(p.name),
        unique: words.filter((k) => k.cands.length === 1).map((k) => k.kw),
        shared: words.filter((k) => k.cands.length > 1).map((k) => k.kw),
      };
    }));
  }

  // Speech engines sometimes turn noise into the same words over and over
  // ("aaron allen allen aaron aaron ryan ryan"). Real calls are short and don't do that.
  function looksLikeNoise(s) {
    const w = s.split(' ').filter((x) => x.length >= 3 && !(x in UNITS) && !(x in TENS));
    const count = {};
    for (const x of w) if ((count[x] = (count[x] || 0) + 1) >= 3) return true;
    return s.split(' ').length > 22;
  }
  // "muhammad muhammad muhammad foul" -> "muhammad foul" (a boosted name stuck on repeat).
  // Number words are left alone so "zero zero" still means 00.
  function collapseRepeats(s) {
    return s.split(' ').filter((x, i, a) => i === 0 || x !== a[i - 1] || x in UNITS || x in TENS || /^\d+$/.test(x)).join(' ');
  }

  // Phrases to boost in the speech engine (on-device Chrome only).
  // Tested: boosting every spelling variant ("Mohammed", "Mohamed", "Muhammad") at
  // strength 2+ makes the model loop ("Muhammad Muhammad Muhammad…"). Boosting each
  // player's real roster name once, at 1.5, spells names right with no looping.
  const BOOST = 1.5;
  function boostPhrases(teams) {
    const out = new Map(); // lowercased -> phrase
    const add = (p) => { p = String(p || '').trim(); if (p && !out.has(p.toLowerCase())) out.set(p.toLowerCase(), p); };
    teams.forEach((t) => {
      add(t.color); add(t.name);
      (t.players || []).forEach((p) => add(displayName(p.name)));
    });
    ['three pointer', 'free throw', 'layup', 'rebound', 'assist', 'steal', 'block', 'turnover', 'foul', 'technical foul']
      .forEach(add);
    return [...out.values()].map((phrase) => ({ phrase, boost: BOOST }));
  }

  return { parse, normalize, ACT, normNum, voiceNames, displayName, boostPhrases };
});
