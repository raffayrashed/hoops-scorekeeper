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

  function teamKeywords(teams) {
    const list = [];
    teams.forEach((t, i) => {
      const words = new Set();
      const add = (w) => { w = normalize(w); if (w) words.add(w); };
      add(t.color);
      add(t.name);
      String(t.aliases || '').split(/[,\n]/).forEach(add);
      const c = normalize(t.color);
      (COLOR_HOMOPHONES[c] || []).forEach(add);
      words.forEach((w) => list.push({ kw: w, i }));
    });
    // Longest first so "light blue" wins over "blue".
    list.sort((a, b) => b.kw.length - a.kw.length);
    return list;
  }

  function replaceTeams(s, teams) {
    for (const { kw, i } of teamKeywords(teams)) {
      const re = new RegExp('\\b' + escapeRe(kw) + '(s)?\\b', 'g');
      s = s.replace(re, (m) => ' TEAM' + i + (/^blacks?$/.test(m) ? 'B' : '') + ' ');
    }
    return s;
  }

  function applyRules(s) {
    for (const [re, rep] of RULES) s = s.replace(re, rep);
    return s;
  }

  function tokenize(s) {
    const w = s.split(' ').filter(Boolean);
    const out = [];
    for (let i = 0; i < w.length; i++) {
      const x = w[i];
      const nx = w[i + 1];
      let m;
      if ((m = /^TEAM(\d+)(B?)$/.exec(x))) { out.push({ k: 'team', v: +m[1], black: !!m[2] }); continue; }
      if ((m = /^ACT_([A-Z0-9]+)$/.exec(x))) { out.push({ k: 'act', v: m[1] }); continue; }
      if (x === 'UNDO') { out.push({ k: 'undo' }); continue; }
      if (x === 'MISS') { out.push({ k: 'miss' }); continue; }
      if (x === 'REMOVE') { out.push({ k: 'remove' }); continue; }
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

  // Parse one team segment: [num | act | miss | ...] tokens after a team word.
  function parseSegment(toks) {
    const r = { jersey: null, events: [], miss: false, pending: [] };
    let cur = null;
    let lastAct = -1; // index of the event created by the immediately preceding action token
    const setJersey = (v) => {
      r.jersey = v; cur = v;
      r.pending.forEach((a) => r.events.push({ num: cur, act: a }));
      r.pending = [];
    };
    for (let i = 0; i < toks.length; i++) {
      const x = toks[i];
      const nx = toks[i + 1];
      if (x.k === 'miss') { r.miss = true; lastAct = -1; continue; }
      if (x.k === 'undo' || x.k === 'points') { lastAct = -1; continue; }
      if (x.k === 'homo' && r.jersey !== null) continue; // filler "for"/"to"
      if (x.k === 'num' || x.k === 'homo') {
        const v = x.v;
        if (nx && nx.k === 'points') {
          // "3 2 points" heard as "32 points": last digit is the points
          if (r.jersey === null) {
            if (v.length >= 2 && /[123]$/.test(v)) { setJersey(normNum(v.slice(0, -1))); r.events.push({ num: cur, act: 'P' + v.slice(-1) }); }
            else setJersey(v);
          } else if (/^[123]$/.test(v)) r.events.push({ num: cur, act: 'P' + v });
          i++; lastAct = -1; continue;
        }
        if (r.jersey === null) { setJersey(v); lastAct = -1; continue; }
        if (r.events.length === 0 && /^[123]$/.test(v)) { r.events.push({ num: cur, act: 'P' + v }); lastAct = -1; continue; }
        if (lastAct > 0) { r.events[lastAct].num = v; lastAct = -1; continue; } // "layup assist 10"
        cur = v; lastAct = -1; continue; // "steal, 10 rebound"
      }
      if (x.k === 'act') {
        if (r.jersey === null) { r.pending.push(x.v); continue; }
        r.events.push({ num: cur, act: x.v });
        lastAct = r.events.length - 1;
      }
    }
    return r;
  }

  const hasNum = (toks) => toks.some((t) => t.k === 'num' || t.k === 'homo');

  /**
   * parse(text, teams) -> { text, events: [{team, num, type, pts?, label, act, isNew}], errors: [], notes: [], undo }
   * teams: [{ name, color, aliases, players: [{num, name}] }]
   */
  function parse(text, teams) {
    const res = { text: String(text || '').trim(), events: [], errors: [], notes: [], undo: 0 };
    let s = normalize(text);
    if (!s) { res.errors.push('Nothing heard'); return res; }
    s = applyRules(replaceTeams(s, teams));
    const toks = tokenize(s);
    res.undo = toks.filter((t) => t.k === 'undo').length;
    // "remove black 4 steal": the events found are ones to delete, not add.
    res.remove = toks.some((t) => t.k === 'remove');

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

    // "foul on black 4": actions before a team carry into the next segment.
    for (let i = 0; i < segs.length - 1; i++) {
      const sg = segs[i];
      if (sg.team === null && !hasNum(sg.toks) && sg.toks.some((t) => t.k === 'act')) {
        segs[i + 1].toks = sg.toks.filter((t) => t.k === 'act' || t.k === 'miss').concat(segs[i + 1].toks);
        sg.toks = [];
      }
    }

    // "green 23 black" -> the speech engine heard "block" as "black".
    for (let i = 1; i < segs.length; i++) {
      const sg = segs[i], prev = segs[i - 1];
      if (sg.black && sg.toks.length === 0 && hasNum(prev.toks) && !prev.toks.some((t) => t.k === 'act')) {
        prev.toks.push({ k: 'act', v: 'BLK' });
        sg.skip = true;
      }
    }

    for (const sg of segs) {
      if (sg.skip) continue;
      const meaningful = sg.toks.filter((t) => t.k !== 'undo' && t.k !== 'remove');
      if (sg.team === null && meaningful.length === 0) continue;
      const r = parseSegment(sg.toks);
      const teamName = sg.team !== null ? (teams[sg.team].color || teams[sg.team].name) : '';
      if (r.jersey === null) {
        if (sg.team !== null || r.pending.length) res.errors.push(`Didn't catch a jersey number${teamName ? ' for ' + teamName : ''}`);
        continue;
      }
      let team = sg.team;
      if (team === null) {
        const owners = teams.map((t, i) => (t.players || []).some((p) => p.num === r.jersey) ? i : -1).filter((i) => i >= 0);
        if (owners.length === 1) team = owners[0];
        else { res.errors.push(`Which team is #${r.jersey}? Say the color first`); continue; }
        teams[team] && (sg.team = team);
      }
      const tn = teams[team].color || teams[team].name;
      if (r.events.length === 0) { res.errors.push(`Heard ${tn} #${r.jersey} but no stat`); continue; }
      for (const ev of r.events) {
        const a = ACT[ev.act];
        if (!a) continue;
        if (r.miss && a.type === 'PTS') { res.notes.push(`${tn} #${ev.num} missed shot (not counted)`); continue; }
        const isNew = !(teams[team].players || []).some((p) => p.num === ev.num);
        res.events.push(Object.assign({ team, num: ev.num, act: ev.act, isNew }, a));
      }
    }
    return res;
  }

  return { parse, normalize, ACT, normNum };
});
