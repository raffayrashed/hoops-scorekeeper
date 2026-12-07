/* Hoops Scorekeeper — app logic */
(() => {
  'use strict';
  const P = window.HoopsParser;
  const ACT = P.ACT;
  const LS_KEY = 'hoops-scorekeeper-v1';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PAD = ['P1', 'P2', 'P3', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'PF'];
  const PAD_LABEL = { P1: '+1 FT', P2: '+2', P3: '+3', REB: 'Rebound', AST: 'Assist', STL: 'Steal', BLK: 'Block', TOV: 'Turnover', PF: 'Foul', TECH: 'Technical' };
  const COLORS = ['black', 'white', 'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'gray', 'navy', 'maroon', 'gold', 'teal', 'brown', 'silver'];

  // ---------- State ----------
  const mkTeam = (name, color) => ({ name, color, aliases: '', players: [] });
  const defaultState = () => ({
    teams: [mkTeam('', 'black'), mkTeam('', 'green')],
    events: [], timeouts: [], period: 1, started: false, nextId: 1, nextGroup: 1,
    settings: { beep: true, mode: 'ptt' },
  });
  let state = load() || defaultState();
  state.timeouts = state.timeouts || [];
  let storageOk = true;
  function load() { try { return JSON.parse(localStorage.getItem(LS_KEY)); } catch (e) { return null; } }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { storageOk = false; }
    if (typeof backupSoon === 'function') backupSoon();
  }

  const teamLabel = (i) => { const t = state.teams[i]; return t ? (t.color || t.name || `Team ${i + 1}`) : '?'; };
  // Very dark colors get lifted so they're visible on the dark background.
  const DISPLAY = { black: '#5a5f6b', navy: '#2b4c9b', maroon: '#a03040', brown: '#8a5a32' };
  const colorOf = (c) => { c = String(c || '').trim().toLowerCase(); return DISPLAY[c] || (c && CSS.supports('color', c) ? c : '#888'); };
  const teamColor = (i) => colorOf(state.teams[i]?.color);
  const periodLabel = (p) => (p <= 2 ? `H${p}` : p === 3 ? 'OT' : `OT${p - 2}`);
  const sortNums = (a, b) => (parseInt(a, 10) - parseInt(b, 10)) || a.length - b.length || a.localeCompare(b);
  const playerName = (ti, num) => P.displayName(state.teams[ti]?.players.find((p) => p.num === num)?.name || '');
  const evText = (e) => (e.type === 'PTS' ? `+${e.pts} ${e.label}` : e.label);

  function ensurePlayer(ti, num) {
    const t = state.teams[ti];
    if (t && !t.players.some((p) => p.num === num)) { t.players.push({ num, name: '' }); t.players.sort((a, b) => sortNums(a.num, b.num)); }
  }

  // ---------- Stats ----------
  const blank = (num) => ({ num, pts: 0, p2: 0, p3: 0, ft: 0, REB: 0, AST: 0, STL: 0, BLK: 0, TOV: 0, PF: 0 });
  function computeStats() {
    const out = state.teams.map((t) => ({ score: 0, fouls: {}, players: new Map(t.players.map((p) => [p.num, blank(p.num)])) }));
    for (const e of state.events) {
      const ts = out[e.team]; if (!ts) continue;
      if (!ts.players.has(e.num)) ts.players.set(e.num, blank(e.num));
      const ps = ts.players.get(e.num);
      if (e.type === 'PTS') {
        ps.pts += e.pts; ts.score += e.pts;
        if (e.pts === 3) ps.p3++; else if (e.pts === 2) ps.p2++; else ps.ft++;
      } else ps[e.type]++;
      if (e.type === 'PF') ts.fouls[e.period] = (ts.fouls[e.period] || 0) + 1;
    }
    return out;
  }

  // ---------- Events ----------
  function addEvents(list, src, heard) {
    ensureGameId();
    const group = state.nextGroup++;
    const ids = [];
    for (const ev of list) {
      ensurePlayer(ev.team, ev.num);
      const id = state.nextId++;
      ids.push(id);
      state.events.push({ id, group, ts: Date.now(), period: state.period, team: ev.team, num: ev.num, act: ev.act,
        type: ev.type, pts: ev.pts, label: ev.label, src, heard: heard || '' });
    }
    save(); render(ids);
  }
  function undoLast(n = 1) {
    const removed = [];
    for (let k = 0; k < n && state.events.length; k++) {
      const g = state.events[state.events.length - 1].group;
      removed.push(...state.events.filter((e) => e.group === g));
      state.events = state.events.filter((e) => e.group !== g);
    }
    save(); render();
    return removed;
  }

  // ---------- Feedback / sound ----------
  let audioCtx = null;
  function beep(ok) {
    if (!state.settings.beep) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const play = (freq, start, dur) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = ok ? 'sine' : 'square'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, audioCtx.currentTime + start);
        g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + start + dur);
        o.connect(g).connect(audioCtx.destination); o.start(audioCtx.currentTime + start); o.stop(audioCtx.currentTime + start + dur + 0.02);
      };
      if (ok) { play(880, 0, 0.09); play(1320, 0.1, 0.12); } else { play(220, 0, 0.18); play(180, 0.2, 0.25); }
    } catch (e) { /* no audio */ }
  }
  function feedback(kind, mainHtml, subHtml) {
    const fb = $('#feedback');
    fb.className = kind || '';
    fb.innerHTML = (mainHtml ? `<div class="main">${mainHtml}</div>` : '') + (subHtml ? `<div class="sub">${subHtml}</div>` : '');
  }
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }
  // "HDE Rayan Chaudhry #6" (team name, falls back to color when there's no name)
  const whoHtml = (e) => { const t = state.teams[e.team] || {}; const n = playerName(e.team, e.num);
    return `<b>${esc(t.name || teamLabel(e.team).toUpperCase())}</b> ${n ? esc(n) + ' ' : ''}<b>#${esc(e.num)}</b>`; };
  const chip = (e) => `<span class="chip"><span class="dot" style="background:${teamColor(e.team)}"></span>${whoHtml(e)} · ${esc(evText(e))}${e.isNew ? ' <span class="newtag">new player</span>' : ''}</span>`;

  // ---------- Command handling (voice + typed) ----------
  function handleUtterance(alts, src) {
    alts = alts.map((a) => String(a || '').trim()).filter(Boolean);
    if (!alts.length) return;
    let best = null;
    const score = (r) => (r.events.length + r.timeouts.length) * 10 - r.errors.length * 5 + (r.undo ? 1 : 0);
    for (const a of alts) {
      const r = P.parse(a, state.teams);
      if ((r.events.length || r.timeouts.length) && !r.errors.length) { best = r; break; }
      if (!best || score(r) > score(best)) best = r;
    }
    const heard = `Heard: “${esc(best.text)}”`;
    if (best.timeouts.length) { best.timeouts.forEach((ti) => callTimeout(ti, heard)); return; }
    if (best.undo && !best.events.length) {
      const removed = undoLast(best.undo);
      if (removed.length) { beep(true); feedback('ok', `↶ Undid: ${removed.map(chip).join(' ')}`, heard); }
      else { beep(false); feedback('bad', 'Nothing to undo', heard); }
      return;
    }
    if (best.remove && best.events.length) {
      const removed = [], missing = [];
      for (const want of best.events) {
        // most recent play matching team + number + stat
        const hit = state.events.slice().reverse().find((e) => e.team === want.team && e.num === want.num && e.act === want.act && !removed.includes(e));
        if (hit) removed.push(hit); else missing.push(want);
      }
      if (removed.length) {
        state.events = state.events.filter((e) => !removed.includes(e));
        save(); render(); beep(true);
      } else beep(false);
      feedback(removed.length ? 'ok' : 'bad',
        removed.length ? `🗑 Removed: ${removed.map(chip).join(' ')}` : '<span class="err">✗ No matching play to remove</span>',
        heard + (missing.length ? ` · <span class="err">not found: ${missing.map((m) => esc(`${teamLabel(m.team)} #${m.num} ${evText(m)}`)).join(', ')}</span>` : ''));
      return;
    }
    if (best.events.length) {
      addEvents(best.events, src, best.text);
      beep(true);
      const extra = [...best.notes.map(esc), ...best.errors.map((e) => `<span class="err">⚠ ${esc(e)}</span>`)].join(' · ');
      feedback('ok', best.events.map(chip).join(' ') + ' <button class="inline-undo" data-undo>↶ Undo</button>', heard + (extra ? ' · ' + extra : ''));
      return;
    }
    if (best.notes.length) { feedback('', esc(best.notes.join(' · ')), heard); return; }
    beep(false);
    feedback('bad', `<span class="err">✗ ${esc(best.errors[0] || "Didn't understand that")}</span>`, heard + ' — nothing recorded');
  }

  // ---------- Speech recognition ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false, wantListening = false, stopTimer = null;
  function ensureRec() {
    if (rec) return rec;
    rec = new SR();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.onstart = () => { listening = true; updateMicUI(); };
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) handleUtterance(Array.from(r, (a) => a.transcript), 'voice');
        else interim += r[0].transcript;
      }
      // Safety net: never show a word stuck on repeat ("Muhammad Muhammad Muhammad").
      interim = interim.replace(/\b([A-Za-z']+)(\s+\1\b)+/gi, '$1');
      $('#interim').textContent = interim ? `…${interim}` : '';
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (boostActive && e.error !== 'not-allowed') {
        // On-device mode failed: drop back to normal mode and keep listening.
        boostBroken = true; boostActive = false; renderMode();
        feedback('bad', '<span class="err">Name boost unavailable right now</span>', `Using normal voice mode (${esc(e.error)}).`);
        return;
      }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        wantListening = false;
        feedback('bad', '<span class="err">Microphone is blocked</span>', 'Allow mic access for this page in your browser settings, then try again.');
      } else if (e.error === 'network') {
        feedback('bad', '<span class="err">Speech service unreachable</span>', 'Voice needs an internet connection in this browser. Check the wifi. Typing still works.');
      } else feedback('bad', `<span class="err">Mic error: ${esc(e.error)}</span>`, '');
    };
    rec.onend = () => {
      listening = false;
      $('#interim').textContent = '';
      if (wantListening) { try { recStart(); } catch (err) { /* will retry on next press */ } }
      updateMicUI();
    };
    return rec;
  }
  // ---------- Noise filter ----------
  // Newer Chrome lets speech recognition take an audio track, so we can clean the
  // mic audio first: browser noise suppression, cut rumble and squeaks/whistles
  // outside the voice range, then even out the volume.
  let trackSupport = null, filterTrack = null, filterPending = null, audioCtx2 = null;
  function filterSupported() {
    if (trackSupport !== null) return trackSupport;
    trackSupport = false;
    if (!SR || !navigator.mediaDevices?.getUserMedia || !window.AudioContext) return false;
    const t = new SR();
    try { t.start('x'); t.abort(); } catch (e) { trackSupport = e instanceof TypeError; }
    return trackSupport;
  }
  function getFilterTrack() {
    if (filterTrack && filterTrack.readyState === 'live') return Promise.resolve(filterTrack);
    if (filterPending) return filterPending;
    filterPending = navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true, channelCount: 1 },
    }).then((stream) => {
      audioCtx2 = audioCtx2 || new AudioContext();
      audioCtx2.resume();
      const src = audioCtx2.createMediaStreamSource(stream);
      const hp = audioCtx2.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180; hp.Q.value = 0.7; // floor rumble, bouncing balls
      const lp = audioCtx2.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800; lp.Q.value = 0.7;  // sneaker squeaks, whistles
      const comp = audioCtx2.createDynamicsCompressor();
      comp.threshold.value = -35; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
      const gain = audioCtx2.createGain(); gain.gain.value = 1.6;
      const dest = audioCtx2.createMediaStreamDestination();
      src.connect(hp).connect(lp).connect(comp).connect(gain).connect(dest);
      filterTrack = dest.stream.getAudioTracks()[0];
      return filterTrack;
    }).finally(() => { filterPending = null; });
    return filterPending;
  }
  const useFilter = () => state.settings.filter !== false && filterSupported();

  // ---------- Name boost (on-device speech + phrase list) ----------
  // Chrome can run speech recognition on the device and favor a list of phrases
  // (tonight's names, team words, stat words). Needs a one-time model download per device.
  const BOOST_LANG = { langs: ['en-US'], processLocally: true };
  let odStatus = 'unknown', boostActive = false, boostBroken = false;
  const boostSupported = () => !!(SR && SR.available && SR.install && window.SpeechRecognitionPhrase && 'phrases' in SR.prototype);
  async function checkOnDevice() {
    if (!boostSupported()) { odStatus = 'unsupported'; renderMode(); return; }
    try { odStatus = await SR.available(BOOST_LANG); } catch (e) { odStatus = 'unavailable'; }
    renderMode();
  }
  const useBoost = () => state.settings.boost !== false && odStatus === 'available' && !boostBroken;
  function configureRec() {
    if (!('processLocally' in rec)) return;
    boostActive = useBoost();
    try {
      rec.processLocally = boostActive;
      rec.phrases = boostActive ? P.boostPhrases(state.teams).map((p) => new SpeechRecognitionPhrase(p.phrase, p.boost)) : [];
    } catch (e) { boostActive = false; try { rec.processLocally = false; rec.phrases = []; } catch (e2) { /* ignore */ } }
  }
  async function boostClick() {
    if (odStatus === 'unknown') await checkOnDevice();
    if (odStatus === 'unsupported' || odStatus === 'unavailable') {
      feedback('bad', '<span class="err">Name boost not available on this device</span>', 'It needs a recent Chrome on a computer or Android. Voice still works normally, and names are still matched by sound.');
      return;
    }
    if (odStatus === 'downloadable' || odStatus === 'downloading') {
      stopListening();
      odStatus = 'downloading'; renderMode();
      feedback('', 'Downloading the speech model…', 'One time on this device. Keep this page open; it usually takes a minute or two.');
      let ok = false;
      try { ok = await SR.install(BOOST_LANG); } catch (e) { ok = false; }
      await checkOnDevice();
      if (ok && odStatus === 'available') {
        state.settings.boost = true; boostBroken = false; save(); renderMode();
        feedback('ok', '🎯 Name boost is on', "Speech now runs on this device and favors tonight's names and stat words. Works without internet too.");
      } else feedback('bad', '<span class="err">Download did not finish</span>', 'Check the internet connection and tap 🎯 Name boost to try again.');
      return;
    }
    stopListening();
    boostBroken = false;
    state.settings.boost = state.settings.boost === false; save(); renderMode();
    toast(state.settings.boost !== false ? 'Name boost ON' : 'Name boost OFF');
  }

  function recStart() {
    configureRec();
    if (!useFilter()) { rec.start(); return; }
    audioCtx2?.resume();
    getFilterTrack().then((track) => {
      if (wantListening && !listening) { try { rec.start(track); } catch (e) { /* already starting */ } }
    }).catch(() => {
      trackSupport = false; // mic refused or failed: plain mode
      if (wantListening && !listening) { try { rec.start(); } catch (e) { /* ignore */ } }
      renderMode();
    });
  }

  function startListening() {
    if (!SR) return;
    clearTimeout(stopTimer);
    ensureRec();
    wantListening = true;
    if (!listening) { try { recStart(); } catch (e) { /* already starting */ } }
    updateMicUI();
  }
  function stopListening(delay = 0) {
    clearTimeout(stopTimer);
    const doStop = () => { wantListening = false; if (rec && listening) rec.stop(); updateMicUI(); };
    if (delay) stopTimer = setTimeout(doStop, delay); else doStop();
  }
  function updateMicUI() {
    const mic = $('#mic');
    const live = wantListening;
    mic.classList.toggle('live', live);
    if (state.settings.mode === 'hands') mic.textContent = live ? '🔴 Listening… tap to stop' : '🎤 Tap to start listening';
    else mic.textContent = live ? '🔴 Listening… release when done' : '🎤 Hold to talk';
  }

  function wireMic() {
    const mic = $('#mic');
    if (!SR) { $('#noSpeech').hidden = false; mic.disabled = true; }
    mic.addEventListener('contextmenu', (e) => e.preventDefault());
    mic.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!SR) return;
      if (state.settings.mode === 'hands') { wantListening ? stopListening() : startListening(); return; }
      mic.setPointerCapture?.(e.pointerId);
      startListening();
    });
    const release = () => { if (state.settings.mode === 'ptt' && wantListening) stopListening(500); };
    mic.addEventListener('pointerup', release);
    mic.addEventListener('pointercancel', release);

    // Space bar = push to talk on a laptop
    let spaceDown = false;
    const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !typing() && !$('#game').hidden && SR && $('#sheetBg').hidden) {
        e.preventDefault();
        if (!spaceDown && state.settings.mode === 'ptt') { spaceDown = true; startListening(); }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !typing()) { e.preventDefault(); $('#btnUndo').click(); }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && spaceDown) { spaceDown = false; stopListening(500); }
    });

    $('#modeSeg').addEventListener('click', (e) => {
      const m = e.target.closest('button')?.dataset.mode; if (!m) return;
      stopListening();
      state.settings.mode = m; save(); renderMode();
    });
  }
  function renderMode() {
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.settings.mode));
    // On/off switches: green with an ON pill when on, dimmed with OFF when off.
    const toggle = (el, label, on, na) => {
      el.classList.toggle('is-on', !!on && !na); el.classList.toggle('is-off', !on || !!na);
      el.innerHTML = `${label}<span class="pill">${na ? 'N/A' : on ? 'ON' : 'OFF'}</span>`;
    };
    toggle($('#btnSound'), state.settings.beep ? '🔔 Beeps' : '🔕 Beeps', state.settings.beep);
    const fNa = trackSupport === false;
    toggle($('#btnFilter'), '🎧 Noise filter', state.settings.filter !== false, fNa);
    const bb = $('#btnBoost');
    if (odStatus === 'downloadable' || odStatus === 'downloading') {
      bb.classList.remove('is-on'); bb.classList.add('is-off');
      bb.innerHTML = `🎯 Name boost<span class="pill get">${odStatus === 'downloading' ? '…' : 'GET'}</span>`;
      bb.title = 'Tap to download the speech model (one time on this device)';
    } else {
      toggle(bb, '🎯 Name boost', state.settings.boost !== false && !boostBroken, !(odStatus === 'available'));
      bb.title = odStatus === 'available' ? "Favors tonight's names and stat words. Tap to switch." : 'Not available on this device';
    }
    $('#btnFilter').title = fNa ? "This browser can't filter speech audio" : 'Cleans up gym noise before speech recognition. Tap to switch.';
    updateMicUI();
  }

  // ---------- Rendering ----------
  function render(freshIds = []) {
    const setup = !state.started;
    $('#setup').hidden = !setup;
    $('#game').hidden = setup;
    if (setup) { renderSetup(); return; }
    const stats = computeStats();
    renderScores(stats);
    renderBoxes(stats);
    renderLog(freshIds);
    renderRecent(freshIds);
    $('#btnPeriod').textContent = periodLabel(state.period);
  }

  // ---------- Timeouts: 2 per team per half (1 in overtime) ----------
  const toLimit = (p) => (p <= 2 ? 2 : 1);
  const toUsed = (ti, p = state.period) => state.timeouts.filter((t) => t.team === ti && t.period === p).length;
  function timeoutDots(ti) {
    const lim = toLimit(state.period), left = lim - toUsed(ti);
    const dots = Array.from({ length: lim }, (_, k) => k < left
      ? `<button class="to-dot left" data-to-use="${ti}" title="Tap to use a timeout">●</button>`
      : `<button class="to-dot used" data-to-back="${ti}" title="Used. Tap to give it back">○</button>`).join('');
    return `<div class="tos ${left === 0 ? 'none' : ''}">Timeouts ${periodLabel(state.period)}: ${dots} <b>${left} left</b></div>`;
  }
  function callTimeout(ti, sub = '') {
    const left = toLimit(state.period) - toUsed(ti);
    const name = esc(state.teams[ti].name || teamLabel(ti).toUpperCase());
    if (left <= 0) { beep(false); feedback('bad', `<span class="err">${name} has no timeouts left this half</span>`, sub); return; }
    state.timeouts.push({ team: ti, period: state.period, ts: Date.now() });
    save(); render(); beep(true);
    feedback('ok', `⏱ Timeout ${name} · ${left - 1} left in ${periodLabel(state.period)}`, sub);
  }
  function giveBackTimeout(ti) {
    for (let k = state.timeouts.length - 1; k >= 0; k--) {
      const t = state.timeouts[k];
      if (t.team === ti && t.period === state.period) { state.timeouts.splice(k, 1); save(); render(); toast('Timeout given back'); return; }
    }
  }

  function renderScores(stats) {
    [0, 1].forEach((i) => {
      const t = state.teams[i], s = stats[i];
      const tf = s.fouls[state.period] || 0;
      const el = $('#score' + i);
      el.style.setProperty('--tc', teamColor(i));
      el.innerHTML = `<div class="name"><b>${esc(t.color || '')}</b> ${esc(t.name || '')}</div>
        <div class="pts">${s.score}</div>
        <div class="tf ${tf >= 7 ? 'hot' : ''}">Team fouls ${periodLabel(state.period)}: ${tf}</div>
        ${timeoutDots(i)}`;
    });
  }

  function renderBoxes(stats) {
    const cols = [['pts', 'PTS'], ['PF', 'PF'], ['p3', '3PM'], ['ft', 'FTM'], ['REB', 'REB'], ['AST', 'AST'], ['STL', 'STL'], ['BLK', 'BLK'], ['TOV', 'TO']];
    // Keep whatever is half-typed in the add-player rows (a voice call can re-render mid-typing).
    const keep = [...document.querySelectorAll('#boxes [data-addform]')].map((f) => ({
      num: f.querySelector('.pnum').value, name: f.querySelector('.pname').value,
      focus: f.contains(document.activeElement) ? document.activeElement.className : null,
    }));
    $('#boxes').innerHTML = state.teams.map((t, i) => {
      const s = stats[i];
      const rows = [...s.players.values()].sort((a, b) => sortNums(a.num, b.num));
      const tot = blank(''); rows.forEach((r) => cols.forEach(([k]) => (tot[k] += r[k])));
      const cell = (k, v) => {
        let cls = k === 'pts' ? 'pts' : '';
        if (k === 'PF' && v >= 5) cls = 'pf5'; else if (k === 'PF' && v === 4) cls = 'pf4';
        if (!v && k !== 'pts') cls += ' zero';
        return `<td class="${cls}">${v}</td>`;
      };
      const body = rows.length ? rows.map((r) => `<tr data-team="${i}" data-num="${esc(r.num)}">
          <td class="pl">#${esc(r.num)}<small>${esc(playerName(i, r.num))}</small></td>${cols.map(([k]) => cell(k, r[k])).join('')}</tr>`).join('')
        : `<tr><td colspan="${cols.length + 1}" class="empty">No players yet. Add them below, or just start calling stats.</td></tr>`;
      return `<div class="card" style="border-top:6px solid ${teamColor(i)}">
        <h2><span class="dot" style="background:${teamColor(i)}"></span>${esc((t.color || '').toUpperCase())} <span style="color:var(--muted);font-weight:400">${esc(t.name)}</span></h2>
        <div class="tablewrap"><table>
          <thead><tr><th style="text-align:left">Player</th>${cols.map(([, h]) => `<th>${h}</th>`).join('')}</tr></thead>
          <tbody>${body}</tbody>
          <tfoot><tr><td class="pl">Team</td>${cols.map(([k]) => `<td class="${k === 'pts' ? 'pts' : ''}">${tot[k]}</td>`).join('')}</tr></tfoot>
        </table></div>
        <form class="prow addp" data-addform="${i}" autocomplete="off">
          <input class="pnum" inputmode="numeric" placeholder="#" aria-label="Jersey number">
          <input class="pname" placeholder="Add player: name (optional)" aria-label="Player name" enterkeyhint="done">
          <button class="primary" type="submit">+ Add</button>
        </form></div>`;
    }).join('');
    document.querySelectorAll('#boxes [data-addform]').forEach((f, i) => {
      const k = keep[i]; if (!k) return;
      f.querySelector('.pnum').value = k.num; f.querySelector('.pname').value = k.name;
      if (k.focus) f.querySelector('.' + k.focus.split(' ')[0])?.focus();
    });
  }

  // Inline add-player row under each box score: number, name, Enter.
  function addPlayerInline(form) {
    const ti = +form.dataset.addform;
    const numEl = form.querySelector('.pnum'), nameEl = form.querySelector('.pname');
    const raw = numEl.value.replace(/\D/g, '');
    if (!raw) { numEl.focus(); toast('Enter a jersey number'); return; }
    const num = P.normNum(raw), name = nameEl.value.trim();
    const existing = state.teams[ti].players.find((p) => p.num === num);
    ensurePlayer(ti, num);
    if (name) state.teams[ti].players.find((p) => p.num === num).name = name;
    save();
    numEl.value = ''; nameEl.value = '';
    render();
    document.querySelector(`#boxes [data-addform="${ti}"] .pnum`)?.focus();
    toast(`${existing ? 'Updated' : 'Added'} ${teamLabel(ti).toUpperCase()} #${num}${name ? ' ' + P.displayName(name) : ''}`);
  }

  function renderLog(freshIds) {
    const log = $('#log');
    if (!state.events.length) { log.innerHTML = '<li class="empty">Nothing yet. Hold the mic button and call the first play.</li>'; return; }
    const fresh = new Set(freshIds);
    log.innerHTML = state.events.slice().reverse().map((e) => {
      const time = new Date(e.ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      return `<li class="${fresh.has(e.id) ? 'fresh' : ''}">
        <span class="dot" style="background:${teamColor(e.team)}"></span>
        <div class="what">${whoHtml(e)} · ${esc(evText(e))}
          <small>${periodLabel(e.period)} · ${time} · ${e.src === 'voice' ? '🎤 “' + esc(e.heard) + '”' : e.src === 'typed' ? '⌨ “' + esc(e.heard) + '”' : 'manual'}</small></div>
        <button data-edit="${e.id}">Edit</button>
        <button class="danger" data-del="${e.id}" title="Delete">✕</button></li>`;
    }).join('');
  }

  function renderRecent(freshIds) {
    const el = $('#recent');
    const last = state.events.slice(-5).reverse();
    if (!last.length) { el.innerHTML = ''; return; }
    const fresh = new Set(freshIds);
    el.innerHTML = `<div class="recent-head">Recent plays <a href="#logCard" class="seeall">See all ${state.events.length} ↓</a></div>` +
      last.map((e) => `<div class="recent-row ${fresh.has(e.id) ? 'fresh' : ''}">
        <span class="dot" style="background:${teamColor(e.team)}"></span>
        <span class="what">${whoHtml(e)} · ${esc(evText(e))}</span>
        <button data-edit="${e.id}">Edit</button>
        <button class="danger del" data-del="${e.id}" aria-label="Delete this play">✕</button></div>`).join('');
  }

  function deleteEvent(id) {
    const ev = state.events.find((x) => x.id === id); if (!ev) return;
    state.events = state.events.filter((x) => x.id !== id);
    save(); render();
    toast(`Deleted ${teamLabel(ev.team).toUpperCase()} #${ev.num} ${evText(ev)}`);
  }

  // ---------- Setup ----------
  function renderSetup() {
    $('#setupTeams').innerHTML = state.teams.map((t, i) => `
      <div class="card setup-team" style="--tc:${teamColor(i)}" data-team="${i}">
        <h2><span class="dot" style="background:${teamColor(i)}"></span>Team ${i + 1}</h2>
        ${LEAGUE ? `<select data-league aria-label="Load a league team" style="margin-bottom:4px">
          <option value="">📋 Load a ${esc(LEAGUE.name)} team…</option>
          ${LEAGUE.teams.map((lt, k) => `<option value="${k}" ${lt.name === t.name ? 'selected' : ''}>${esc(lt.name)}</option>`).join('')}
        </select>` : ''}
        <div class="row2">
          <div><label>Jersey color tonight (what you'll say)</label>
            <input data-f="color" list="colorList" value="${esc(t.color)}" placeholder="black"></div>
          <div><label>Team name</label><input data-f="name" value="${esc(t.name)}" placeholder="Ballers"></div>
        </div>
        <label>Players <span style="opacity:.8">· name is optional · add nicknames with a slash, e.g. <i>Chris/CP</i></span></label>
        <div class="roster" data-roster>${(t.players.length ? t.players : [{ num: '', name: '' }]).map(rosterRow).join('')}</div>
        <button type="button" class="addrow" data-addrow>+ Add player</button>
        <div class="voicecheck" data-vc="${i}"></div>
        <label>Other words you might say for this team (optional)</label>
        <input data-f="aliases" value="${esc(t.aliases)}" placeholder="e.g. dark, home">
      </div>`).join('') + `<datalist id="colorList">${COLORS.map((c) => `<option value="${c}">`).join('')}</datalist>`;
    $('#btnStart').textContent = state.events.length ? 'Back to game' : 'Start game';
    renderVoiceCheck();
  }
  // Shows, under each roster, which names you can say out loud.
  function renderVoiceCheck() {
    const cards = [...document.querySelectorAll('#setupTeams [data-team]')];
    const draft = cards.map((card) => ({
      color: card.querySelector('[data-f=color]').value, name: card.querySelector('[data-f=name]').value,
      aliases: card.querySelector('[data-f=aliases]').value, players: readRoster(card),
    }));
    const info = P.voiceNames(draft);
    cards.forEach((card, ti) => {
      const el = card.querySelector('[data-vc]');
      const rows = info[ti];
      if (!rows.length) { el.innerHTML = ''; return; }
      el.innerHTML = '🎤 You can say: ' + rows.map((r) => {
        if (r.unique.length) return `<span class="vc-ok">${esc(r.unique.join(' / '))}</span> <small>#${esc(r.num)}</small>`;
        if (r.shared.length) return `<span class="vc-warn" title="Another player has this name, so add the color">${esc(r.shared.join(' / '))} + color</span> <small>#${esc(r.num)}</small>`;
        return `<span class="vc-bad" title="This name sounds like a stat or number. Add a nickname with a slash">${esc(r.name)}: number only</span> <small>#${esc(r.num)}</small>`;
      }).join(' · ');
    });
  }
  function rosterRow(p) {
    return `<div class="prow">
      <input class="pnum" inputmode="numeric" placeholder="#" value="${esc(p.num)}" aria-label="Jersey number">
      <input class="pname" placeholder="Name (optional)" value="${esc(p.name)}" aria-label="Player name" enterkeyhint="next">
      <button type="button" class="ghost danger rm" data-rmrow aria-label="Remove player">✕</button></div>`;
  }
  function addRosterRow(card) {
    const list = card.querySelector('[data-roster]');
    list.insertAdjacentHTML('beforeend', rosterRow({ num: '', name: '' }));
    list.lastElementChild.querySelector('.pnum').focus();
  }
  function readRoster(card) {
    const seen = new Map();
    card.querySelectorAll('.prow').forEach((row) => {
      const raw = row.querySelector('.pnum').value.replace(/\D/g, '');
      if (!raw) return;
      const num = P.normNum(raw);
      seen.set(num, { num, name: row.querySelector('.pname').value.trim() });
    });
    return [...seen.values()].sort((a, b) => sortNums(a.num, b.num));
  }
  // ---------- League rosters (league.js) ----------
  const LEAGUE = window.HOOPS_LEAGUE || null;
  const NUM_KEY = 'hoops-numbers-v1';
  const keyOf = (s) => P.normalize(P.displayName(s));
  function loadNums() { try { return JSON.parse(localStorage.getItem(NUM_KEY)) || {}; } catch (e) { return {}; } }
  // Jersey numbers used last time, per league team and player, so they fill in next game.
  function rememberNums() {
    if (!LEAGUE) return;
    const all = loadNums();
    state.teams.forEach((t) => {
      if (!LEAGUE.teams.some((lt) => lt.name === t.name)) return;
      const m = all[keyOf(t.name)] = all[keyOf(t.name)] || {};
      t.players.forEach((p) => { if (p.name) m[keyOf(p.name)] = p.num; });
    });
    try { localStorage.setItem(NUM_KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
  }
  function loadLeagueTeam(card, k) {
    const lt = LEAGUE.teams[k];
    const saved = loadNums()[keyOf(lt.name)] || {};
    const known = {};
    Object.entries(lt.nums || {}).forEach(([n, v]) => (known[keyOf(n)] = v));
    const rows = lt.players.map((name) => ({ name, num: saved[keyOf(name)] ?? known[keyOf(name)] ?? '' }));
    rows.sort((a, b) => (!a.num - !b.num) || (a.num && b.num ? sortNums(a.num, b.num) : 0));
    card.querySelector('[data-f=name]').value = lt.name;
    card.querySelector('[data-f=aliases]').value = lt.aliases || '';
    card.querySelector('[data-roster]').innerHTML = rows.map(rosterRow).join('');
    renderVoiceCheck();
    const missing = rows.filter((r) => !r.num).length;
    toast(missing ? `${lt.name} loaded. Add numbers for tonight's players (no number = not playing)` : `${lt.name} loaded`);
    const first = [...card.querySelectorAll('.pnum')].find((x) => !x.value);
    if (first) first.focus();
  }

  function readSetup() {
    document.querySelectorAll('#setupTeams [data-team]').forEach((card) => {
      const t = state.teams[+card.dataset.team];
      t.color = card.querySelector('[data-f=color]').value.trim().toLowerCase();
      t.name = card.querySelector('[data-f=name]').value.trim();
      t.aliases = card.querySelector('[data-f=aliases]').value.trim();
      t.players = readRoster(card);
    });
  }

  // ---------- Sheets ----------
  function openSheet(html, onClick) {
    const bg = $('#sheetBg'), sh = $('#sheet');
    sh.innerHTML = html;
    bg.hidden = false;
    sh.onclick = onClick || null;
    const f = sh.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 50);
  }
  function closeSheet() { $('#sheetBg').hidden = true; $('#sheet').innerHTML = ''; }

  function playerSheet(ti, num) {
    const name = playerName(ti, num);
    openSheet(`<h3><span class="dot" style="background:${teamColor(ti)}"></span>${esc(teamLabel(ti).toUpperCase())} #${esc(num)} ${esc(name)}</h3>
      <div class="help">Tap a stat to add it.</div>
      <div class="statpad">${PAD.map((k) => `<button data-k="${k}" class="${/^P\d$/.test(k) ? 'pts' : ''}">${PAD_LABEL[k]}</button>`).join('')}</div>
      <label>Name (nicknames with a slash, e.g. Chris/CP)</label><input id="pName" value="${esc(state.teams[ti].players.find((p) => p.num === num)?.name || '')}" placeholder="optional">
      <div class="actions"><button class="primary" data-close>Done</button><button class="danger" data-remove>Remove player</button></div>`,
    (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k;
      if (k) {
        addEvents([Object.assign({ team: ti, num, act: k }, ACT[k])], 'manual');
        beep(true); toast(`${teamLabel(ti).toUpperCase()} #${num} · ${evText(ACT[k])}`);
        savePlayerName(); closeSheet(); return;
      }
      if (e.target.closest('[data-close]')) { savePlayerName(); closeSheet(); render(); }
      if (e.target.closest('[data-remove]')) {
        const n = state.events.filter((ev) => ev.team === ti && ev.num === num).length;
        if (n) { toast(`#${num} has ${n} stats. Delete those in the play-by-play first.`); return; }
        state.teams[ti].players = state.teams[ti].players.filter((p) => p.num !== num);
        save(); closeSheet(); render();
      }
    });
    function savePlayerName() {
      const p = state.teams[ti].players.find((x) => x.num === num);
      const v = $('#pName')?.value.trim() ?? '';
      if (p && p.name !== v) { p.name = v; save(); }
    }
  }

  function editSheet(id) {
    const ev = state.events.find((e) => e.id === id); if (!ev) return;
    const types = ['P1', 'P2', 'P3', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'PF', 'TECH'];
    const periods = [...new Set([1, 2, 3, state.period, ev.period])].sort((a, b) => a - b);
    const curAct = ev.act || (ev.type === 'PTS' ? 'P' + ev.pts : ev.type);
    const teamName = (i) => state.teams[i].name || teamLabel(i).toUpperCase();
    // Player dropdown for a team: "#6 Rayan Chaudhry", plus a choice for typing any number.
    const playerOpts = (ti, num) => {
      const list = state.teams[ti].players.slice().sort((a, b) => sortNums(a.num, b.num));
      const onRoster = list.some((p) => p.num === num);
      return list.map((p) => `<option value="${esc(p.num)}" ${p.num === num ? 'selected' : ''}>#${esc(p.num)}${p.name ? ' ' + esc(P.displayName(p.name)) : ''}</option>`).join('') +
        `<option value="" ${onRoster ? '' : 'selected'}>Other (type the number) →</option>`;
    };
    openSheet(`<h3>Edit play</h3>
      ${ev.heard ? `<div class="help">Heard: “${esc(ev.heard)}”</div>` : ''}
      <div class="row2">
        <div><label>Team</label><select id="edTeam">${state.teams.map((t, i) => `<option value="${i}" ${i === ev.team ? 'selected' : ''}>${esc(teamName(i))}</option>`).join('')}</select></div>
        <div><label>Stat</label><select id="edAct">${types.map((k) => `<option value="${k}" ${k === curAct ? 'selected' : ''}>${esc(evText(ACT[k]))}</option>`).join('')}</select></div>
      </div>
      <div class="row2" style="grid-template-columns: 1fr 110px">
        <div><label>Player</label><select id="edPlayer">${playerOpts(ev.team, ev.num)}</select></div>
        <div><label>or Jersey #</label><input id="edNum" inputmode="numeric" value="${esc(ev.num)}"></div>
      </div>
      <div class="row2">
        <div><label>Half</label><select id="edPer">${periods.map((p) => `<option value="${p}" ${p === ev.period ? 'selected' : ''}>${periodLabel(p)}</option>`).join('')}</select></div>
      </div>
      <div class="actions"><button class="primary" data-ok>Save</button><button data-close>Cancel</button><button class="danger" data-del>Delete</button></div>`,
    (e) => {
      if (e.target.closest('[data-close]')) closeSheet();
      if (e.target.closest('[data-del]')) { state.events = state.events.filter((x) => x.id !== id); save(); closeSheet(); render(); }
      if (e.target.closest('[data-ok]')) {
        const num = P.normNum($('#edNum').value.replace(/\D/g, ''));
        if (!num) { toast('Enter a jersey number'); return; }
        const act = $('#edAct').value;
        Object.assign(ev, ACT[act], { act, team: +$('#edTeam').value, num, period: +$('#edPer').value });
        if (ev.type !== 'PTS') delete ev.pts;
        if (act !== 'TECH') delete ev.tech;
        ensurePlayer(ev.team, num);
        save(); closeSheet(); render([id]);
      }
    });
    // Keep the player dropdown and the number box in step.
    const sel = $('#edPlayer'), numIn = $('#edNum');
    $('#edTeam').onchange = () => { sel.innerHTML = playerOpts(+$('#edTeam').value, P.normNum(numIn.value.replace(/\D/g, '') || 'x')); if (!sel.value) numIn.value = ''; };
    sel.onchange = () => { if (sel.value) numIn.value = sel.value; else { numIn.value = ''; numIn.focus(); } };
    numIn.oninput = () => {
      const n = P.normNum(numIn.value.replace(/\D/g, '') || 'x');
      sel.value = [...sel.options].some((o) => o.value === n) ? n : '';
    };
  }

  // ---------- Export ----------
  function boxScoreText() {
    const stats = computeStats();
    const lines = [`${new Date().toLocaleDateString()}  FINAL`, ''];
    lines.push(state.teams.map((t, i) => `${teamLabel(i).toUpperCase()}${t.name ? ' (' + t.name + ')' : ''} ${stats[i].score}`).join('  —  '), '');
    const pad = (s, n) => String(s).padEnd(n);
    state.teams.forEach((t, i) => {
      lines.push(`${teamLabel(i).toUpperCase()}${t.name ? ' — ' + t.name : ''}`);
      lines.push(pad('#', 5) + pad('Name', 12) + ['PTS', '3PM', 'FTM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF'].map((h) => pad(h, 5)).join(''));
      [...stats[i].players.values()].sort((a, b) => sortNums(a.num, b.num)).forEach((r) => {
        lines.push(pad(r.num, 5) + pad(playerName(i, r.num).slice(0, 11), 12) + [r.pts, r.p3, r.ft, r.REB, r.AST, r.STL, r.BLK, r.TOV, r.PF].map((v) => pad(v, 5)).join(''));
      });
      lines.push('');
    });
    return lines.join('\n');
  }
  function boxScoreCSV() {
    const stats = computeStats();
    const rows = [['Team', 'Color', 'Jersey', 'Name', 'PTS', '2PM', '3PM', 'FTM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF']];
    state.teams.forEach((t, i) => [...stats[i].players.values()].sort((a, b) => sortNums(a.num, b.num)).forEach((r) =>
      rows.push([t.name, t.color, r.num, playerName(i, r.num), r.pts, r.p2, r.p3, r.ft, r.REB, r.AST, r.STL, r.BLK, r.TOV, r.PF])));
    return rows.map((r) => r.map((v) => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
  }
  function exportSheet() {
    const txt = boxScoreText();
    openSheet(`<h3>Box score</h3>
      <textarea id="exTxt" readonly style="min-height:260px;font-family:ui-monospace,Consolas,monospace;font-size:12px">${esc(txt)}</textarea>
      <div class="actions"><button class="primary" data-copy>Copy text</button><button data-csv>Download CSV</button><button data-close>Close</button></div>`,
    async (e) => {
      if (e.target.closest('[data-close]')) closeSheet();
      if (e.target.closest('[data-copy]')) {
        try { await navigator.clipboard.writeText(txt); toast('Copied'); }
        catch (err) { const ta = $('#exTxt'); ta.select(); document.execCommand?.('copy'); toast('Selected. Copy it from the box'); }
      }
      if (e.target.closest('[data-csv]')) {
        const blob = new Blob([boxScoreCSV()], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `boxscore-${new Date().toISOString().slice(0, 10)}-${state.teams.map((t, i) => teamLabel(i)).join('-vs-')}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    });
  }

  function newGameSheet() {
    const where = backupReady() ? 'It goes to <b>Past games</b> and gets a final backup to GitHub.' : 'It goes to <b>Past games</b> on this device.';
    openSheet(`<h3>Start a new game?</h3>
      <div class="help">${state.events.length ? 'This game is saved first. ' + where : 'The current game has no plays yet.'}</div>
      <div class="actions" style="flex-direction:column">
        <button class="primary" data-keep>New game, keep these teams and rosters</button>
        <button data-fresh>New game, new teams</button>
        <button data-past>Past games</button>
        <button data-close>Cancel</button></div>`,
    (e) => {
      if (e.target.closest('[data-close]')) closeSheet();
      if (e.target.closest('[data-past]')) pastGamesSheet();
      if (e.target.closest('[data-keep]')) {
        finishGame();
        state.events = []; state.timeouts = []; state.period = 1; state.gameId = null; state.gameStarted = null;
        save(); closeSheet(); render(); feedback('', '', 'New game started.');
      }
      if (e.target.closest('[data-fresh]')) { finishGame(); const s = state.settings; state = defaultState(); state.settings = s; save(); closeSheet(); render(); }
    });
  }

  // ---------- Game history (on this device) ----------
  const HIST_KEY = 'hoops-history-v1';
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function ensureGameId() {
    if (!state.gameId) { state.gameId = Date.now().toString(36); state.gameStarted = new Date().toISOString(); }
  }
  const snapshot = () => ({ gameId: state.gameId, gameStarted: state.gameStarted, period: state.period, teams: clone(state.teams), events: clone(state.events), timeouts: clone(state.timeouts || []) });
  function loadHistory() { try { return JSON.parse(localStorage.getItem(HIST_KEY)) || []; } catch (e) { return []; } }
  function archive(game) {
    if (!game.events.length) return;
    const h = loadHistory().filter((g) => g.gameId !== game.gameId);
    h.unshift(Object.assign(game, { savedAt: new Date().toISOString() }));
    try { localStorage.setItem(HIST_KEY, JSON.stringify(h.slice(0, 60))); } catch (e) { toast("Couldn't save to Past games (storage full)"); }
  }
  // End of a game: keep it locally and push one last backup.
  function finishGame() {
    if (!state.events.length) return;
    ensureGameId();
    const g = snapshot();
    archive(clone(g));
    if (backupReady()) { clearTimeout(bk.timer); bk.timer = null; backupGame(g, true); }
  }
  // Run fn with a saved game loaded in place of the live one (for scores / CSV).
  function withGame(g, fn) {
    const live = state;
    state = Object.assign({}, live, { teams: g.teams, events: g.events, period: g.period });
    try { return fn(); } finally { state = live; }
  }
  function gameTitle(g) {
    return g.teams.map((t, i) => `${(t.color || '').toUpperCase()}${t.name ? ' ' + t.name : ''}`).join(' vs ');
  }
  function pastGamesSheet() {
    const h = loadHistory();
    const rows = h.map((g, k) => {
      const sc = withGame(g, computeStats);
      const d = new Date(g.gameStarted || g.savedAt);
      return `<div class="recent-row" style="padding:8px">
        <div class="what"><b>${sc[0].score} – ${sc[1].score}</b> · ${esc(gameTitle(g))}<br><small style="color:var(--muted)">${esc(d.toLocaleDateString())} ${esc(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))} · ${g.events.length} plays</small></div>
        <button data-open="${k}">Open</button><button data-gcsv="${k}">CSV</button></div>`;
    }).join('');
    openSheet(`<h3>Past games</h3>
      <div class="help">Saved on this device when you start a new game.${backupReady() ? ' Also backed up to GitHub.' : ''} <b>Open</b> loads a game back in to view or fix it.</div>
      <div style="margin-top:10px">${rows || '<div class="empty">No past games yet.</div>'}</div>
      <div class="actions"><button data-close>Close</button></div>`,
    (e) => {
      if (e.target.closest('[data-close]')) closeSheet();
      const o = e.target.closest('[data-open]');
      if (o) {
        const g = h[+o.dataset.open];
        finishGame();
        const ids = g.events.map((x) => x.id), groups = g.events.map((x) => x.group);
        Object.assign(state, clone({ teams: g.teams, events: g.events, timeouts: g.timeouts || [], period: g.period, gameId: g.gameId, gameStarted: g.gameStarted }),
          { started: true, nextId: Math.max(0, ...ids) + 1, nextGroup: Math.max(0, ...groups) + 1 });
        save(); closeSheet(); render(); toast('Game loaded');
      }
      const c = e.target.closest('[data-gcsv]');
      if (c) { const g = h[+c.dataset.gcsv]; downloadFile(withGame(g, boxScoreCSV), `boxscore-${(g.gameStarted || '').slice(0, 10)}-${g.teams.map((t) => t.color).join('-vs-')}.csv`, 'text/csv'); }
    });
  }
  function downloadFile(text, name, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Backup to GitHub ----------
  // Each game is one JSON file on the repo's "game-data" branch (a separate branch
  // so backups don't rebuild the website). Saves ~30s after changes during a game.
  const BK_KEY = 'hoops-backup-v1';
  const bk = { cfg: null, timer: null, busy: false, again: false, status: 'off', at: null, msg: '', sha: {} };
  try { bk.cfg = JSON.parse(localStorage.getItem(BK_KEY)); } catch (e) { /* none */ }
  bk.cfg = Object.assign({ repo: 'raffayrashed/hoops-scorekeeper', branch: 'game-data', token: '', auto: true }, bk.cfg || {});
  const backupReady = () => !!(bk.cfg.token && bk.cfg.repo && bk.cfg.branch);
  function saveBackupCfg() { try { localStorage.setItem(BK_KEY, JSON.stringify(bk.cfg)); } catch (e) { /* ignore */ } }

  function backupSoon() {
    if (!backupReady() || !bk.cfg.auto || !state.started || !state.events.length) return;
    if (bk.status !== 'fail') setBk('pending');
    if (!bk.timer) bk.timer = setTimeout(() => { bk.timer = null; backupNow(); }, 30000);
  }
  function backupNow() {
    if (!backupReady() || !state.events.length) return Promise.resolve(false);
    clearTimeout(bk.timer); bk.timer = null;
    ensureGameId();
    return backupGame(snapshot(), false);
  }
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team';
  function gamePath(g) {
    const d = new Date(g.gameStarted || Date.now());
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return `games/${day}_${g.teams.map((t) => slug(t.name || t.color)).join('-vs-')}_${g.gameId}.json`;
  }
  function gameJSON(g, final) {
    const stats = withGame(g, computeStats);
    const box = [];
    g.teams.forEach((t, i) => [...stats[i].players.values()].sort((a, b) => sortNums(a.num, b.num)).forEach((r) =>
      box.push({ team: t.name, color: t.color, num: r.num, name: P.displayName(t.players.find((p) => p.num === r.num)?.name || ''),
        pts: r.pts, fg2: r.p2, fg3: r.p3, ft: r.ft, reb: r.REB, ast: r.AST, stl: r.STL, blk: r.BLK, to: r.TOV, pf: r.PF })));
    return JSON.stringify({
      app: 'hoops-scorekeeper', final, savedAt: new Date().toISOString(), gameStarted: g.gameStarted, period: g.period,
      score: g.teams.map((t, i) => ({ team: t.name, color: t.color, points: stats[i].score })),
      box, teams: g.teams, events: g.events,
    }, null, 1);
  }
  function b64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function gh(path, opts = {}) {
    return fetch(`https://api.github.com/repos/${bk.cfg.repo}/${path}`, Object.assign({}, opts, {
      headers: { Authorization: `Bearer ${bk.cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    }));
  }
  async function putFile(path, content, message) {
    const url = `contents/${path.split('/').map(encodeURIComponent).join('/')}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (bk.sha[path] === undefined) {
        const r = await gh(`${url}?ref=${encodeURIComponent(bk.cfg.branch)}`);
        if (r.ok) bk.sha[path] = (await r.json()).sha;
        else if (r.status === 404) bk.sha[path] = null;
        else throw httpErr(r.status);
      }
      const body = { message, content: b64(content), branch: bk.cfg.branch };
      if (bk.sha[path]) body.sha = bk.sha[path];
      const r = await gh(url, { method: 'PUT', body: JSON.stringify(body) });
      if (r.ok) { bk.sha[path] = (await r.json()).content.sha; return; }
      if ((r.status === 409 || r.status === 422) && attempt === 0) { delete bk.sha[path]; continue; } // file changed elsewhere: refetch
      throw httpErr(r.status, r.status === 422 || r.status === 404 ? await r.text() : '');
    }
  }
  function httpErr(status, text = '') {
    let m = `GitHub error ${status}`;
    if (status === 401) m = 'GitHub key is wrong or expired';
    else if (status === 403 || status === 404) m = /branch/i.test(text) ? `Branch "${bk.cfg.branch}" not found` : "GitHub key can't write to this repo";
    else if (status === 422 && /branch/i.test(text)) m = `Branch "${bk.cfg.branch}" not found`;
    const e = new Error(m); e.status = status; return e;
  }
  async function backupGame(g, final) {
    if (bk.busy) { bk.again = true; return false; }
    bk.busy = true; setBk('saving');
    try {
      const sc = withGame(g, computeStats);
      await putFile(gamePath(g), gameJSON(g, final),
        `${final ? 'Final' : 'Backup'}: ${gameTitle(g)} ${sc[0].score}-${sc[1].score}`);
      bk.at = new Date(); setBk('ok');
      return true;
    } catch (e) {
      bk.msg = e.status ? e.message : 'No internet. Will retry';
      setBk('fail');
      if (!e.status && state.started) bk.timer = bk.timer || setTimeout(() => { bk.timer = null; backupNow(); }, 30000);
      return false;
    } finally {
      bk.busy = false;
      if (bk.again) { bk.again = false; backupSoon(); }
    }
  }
  function setBk(s) { bk.status = s; renderCloud(); }
  function renderCloud() {
    const b = $('#btnCloud'); if (!b) return;
    const t = bk.at ? bk.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    if (!backupReady()) { b.textContent = '☁️ Backup'; b.title = 'Set up backup to GitHub'; }
    else if (bk.status === 'saving') b.textContent = '☁️ Saving…';
    else if (bk.status === 'fail') { b.textContent = '⚠️ Backup'; b.title = bk.msg; }
    else if (bk.status === 'pending') b.textContent = '☁️ …';
    else b.textContent = t ? `☁️ ${t}` : '☁️ On';
    b.classList.toggle('bad', bk.status === 'fail');
  }
  function backupSheet() {
    const c = bk.cfg;
    const status = !backupReady() ? 'Not set up on this device.'
      : bk.status === 'fail' ? `<span class="err">⚠ ${esc(bk.msg)}</span>`
      : bk.at ? `Last backup ${esc(bk.at.toLocaleTimeString())}.` : 'Set up. Backs up during the game.';
    const newKey = `https://github.com/settings/personal-access-tokens/new`;
    openSheet(`<h3>☁️ Backup to GitHub</h3>
      <div class="help">${status}<br>Each game is saved as a file in <code>games/</code> on the <code>${esc(c.branch)}</code> branch of <code>${esc(c.repo)}</code>, about every 30 seconds while you play, and once more when you start a new game.</div>
      <label>GitHub key for this device</label>
      <input id="bkToken" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…" value="${esc(c.token)}">
      <details class="help" style="margin-top:8px"><summary>How to get a key (2 minutes, once per device)</summary>
        <ol style="padding-left:18px;margin:6px 0">
          <li>Open <a href="${newKey}" target="_blank" rel="noopener" style="color:var(--accent)">GitHub → new fine-grained token</a></li>
          <li>Name it (e.g. "scorekeeper laptop"), pick an expiration</li>
          <li>Repository access → <b>Only select repositories</b> → <b>${esc(c.repo.split('/')[1] || c.repo)}</b></li>
          <li>Permissions → Repository → <b>Contents: Read and write</b></li>
          <li>Generate, copy it, paste it above</li>
        </ol>That key can only change files in this one repo. On a borrowed laptop, tap <b>Remove key</b> when you're done.</details>
      <label style="display:flex;gap:8px;align-items:center"><input id="bkAuto" type="checkbox" style="width:auto" ${c.auto ? 'checked' : ''}> Back up automatically during games</label>
      <details class="help"><summary>Repo and branch</summary>
        <div class="row2"><div><label>Repo</label><input id="bkRepo" value="${esc(c.repo)}"></div><div><label>Branch</label><input id="bkBranch" value="${esc(c.branch)}"></div></div></details>
      <div class="actions"><button class="primary" data-bksave>Save and back up now</button><button data-close>Close</button>${c.token ? '<button class="danger" data-bkforget>Remove key</button>' : ''}</div>
      <div id="bkResult" class="help" style="margin-top:8px"></div>`,
    async (e) => {
      if (e.target.closest('[data-close]')) closeSheet();
      if (e.target.closest('[data-bkforget]')) { c.token = ''; saveBackupCfg(); setBk('off'); closeSheet(); toast('Key removed from this device'); }
      if (e.target.closest('[data-bksave]')) {
        c.token = $('#bkToken').value.trim(); c.auto = $('#bkAuto').checked;
        c.repo = $('#bkRepo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '') || c.repo;
        c.branch = $('#bkBranch').value.trim() || 'game-data';
        bk.sha = {}; saveBackupCfg();
        const out = $('#bkResult');
        if (!c.token) { out.innerHTML = '<span class="err">Paste a key first</span>'; renderCloud(); return; }
        out.textContent = 'Checking…';
        let ok;
        if (state.events.length) ok = await backupNow();
        else {
          try { await putFile('connected.json', JSON.stringify({ checkedAt: new Date().toISOString() }), 'Backup check'); bk.at = new Date(); setBk('ok'); ok = true; }
          catch (err) { bk.msg = err.status ? err.message : 'No internet'; setBk('fail'); ok = false; }
        }
        out.innerHTML = ok ? '<span class="vc-ok">✓ Connected. Backups are on.</span>' : `<span class="err">✗ ${esc(bk.msg)}</span>`;
      }
    });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && bk.timer) backupNow(); });

  // ---------- Wake lock (keep the phone screen on during a game) ----------
  let wakeLock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock && !document.hidden && state.started) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); } } catch (e) { /* not allowed */ }
  }
  document.addEventListener('visibilitychange', keepAwake);

  // ---------- Wiring ----------
  function wire() {
    wireMic();
    $('#btnUndo').onclick = () => {
      const removed = undoLast(1);
      if (removed.length) feedback('ok', `↶ Undid: ${removed.map(chip).join(' ')}`, ''); else toast('Nothing to undo');
    };
    $('#btnBoost').onclick = boostClick;
    $('#btnFilter').onclick = () => {
      if (!filterSupported()) { renderMode(); feedback('bad', '<span class="err">Noise filter not available</span>', 'This browser can\'t send cleaned-up audio to speech recognition. Use Chrome on Android or a computer, or a headset mic.'); return; }
      stopListening();
      state.settings.filter = state.settings.filter === false; save(); renderMode();
      toast(state.settings.filter !== false ? 'Noise filter ON' : 'Noise filter OFF');
    };
    $('#btnSound').onclick =() => { state.settings.beep = !state.settings.beep; save(); renderMode(); if (state.settings.beep) beep(true); };
    document.querySelector('.scoreboard').addEventListener('click', (e) => {
      const u = e.target.closest('[data-to-use]'); if (u) { callTimeout(+u.dataset.toUse); return; }
      const b = e.target.closest('[data-to-back]'); if (b) giveBackTimeout(+b.dataset.toBack);
    });
    $('#btnPeriod').onclick = () => {
      openSheet(`<h3>Which half?</h3><div class="statpad">${[1, 2, 3, 4, 5].map((p) => `<button data-p="${p}" class="${p === state.period ? 'pts' : ''}">${periodLabel(p)}</button>`).join('')}</div>
        <div class="help" style="margin-top:10px">New plays get tagged with this. Team fouls reset each half.</div>`,
      (e) => { const p = e.target.closest('[data-p]')?.dataset.p; if (p) { state.period = +p; save(); closeSheet(); render(); } });
    };
    $('#cmdForm').onsubmit = (e) => {
      e.preventDefault();
      const v = $('#cmd').value.trim(); if (!v) return;
      handleUtterance([v], 'typed');
      $('#cmd').value = '';
    };
    $('#btnSetup').onclick = () => { if (state.started) { stopListening(); state.started = false; render(); } };
    $('#btnStart').onclick = () => {
      readSetup();
      rememberNums();
      const c0 = state.teams[0].color, c1 = state.teams[1].color;
      if (!c0 || !c1) { toast('Enter both jersey colors'); return; }
      if (c0 === c1) { toast("Both teams can't be the same color"); return; }
      ensureGameId(); state.started = true; save(); render(); keepAwake();
    };
    $('#setupTeams').addEventListener('click', (e) => {
      const card = e.target.closest('[data-team]'); if (!card) return;
      if (e.target.closest('[data-addrow]')) { addRosterRow(card); return; }
      const rm = e.target.closest('[data-rmrow]');
      if (rm) {
        rm.closest('.prow').remove();
        if (!card.querySelector('.prow')) addRosterRow(card);
        renderVoiceCheck();
      }
    });
    $('#setupTeams').addEventListener('change', (e) => {
      const sel = e.target.closest('[data-league]');
      if (sel && sel.value !== '') loadLeagueTeam(sel.closest('[data-team]'), +sel.value);
    });
    $('#setupTeams').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const row = e.target.closest('.prow'); if (!row) return;
      e.preventDefault();
      if (e.target.classList.contains('pnum')) { row.querySelector('.pname').focus(); return; }
      // Enter on a name: go to the next row, or make a new one
      const next = row.nextElementSibling;
      if (next) next.querySelector('.pnum').focus(); else addRosterRow(row.closest('[data-team]'));
    });
    $('#setupTeams').addEventListener('input', (e) => {
      if (e.target.dataset.f || e.target.closest('.prow')) renderVoiceCheck();
      if (e.target.dataset.f === 'color') {
        const card = e.target.closest('[data-team]'); const c = e.target.value.trim();
        const col = colorOf(c);
        card.style.setProperty('--tc', col); card.querySelector('.dot').style.background = col;
      }
    });
    $('#btnExport').onclick = exportSheet;
    $('#btnNew').onclick = newGameSheet;
    $('#btnCloud').onclick = backupSheet;
    $('#boxes').addEventListener('submit', (e) => { e.preventDefault(); addPlayerInline(e.target); });
    $('#boxes').addEventListener('keydown', (e) => {
      // Enter in the number box jumps to the name box
      if (e.key === 'Enter' && e.target.classList.contains('pnum') && e.target.value.trim()) { e.preventDefault(); e.target.nextElementSibling.focus(); }
    });
    $('#boxes').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-num]');
      if (tr) playerSheet(+tr.dataset.team, tr.dataset.num);
    });
    const playClicks = (e) => {
      const ed = e.target.closest('[data-edit]'); if (ed) { editSheet(+ed.dataset.edit); return; }
      const del = e.target.closest('[data-del]'); if (del) deleteEvent(+del.dataset.del);
    };
    $('#log').addEventListener('click', playClicks);
    $('#recent').addEventListener('click', playClicks);
    $('#feedback').addEventListener('click', (e) => { if (e.target.closest('[data-undo]')) $('#btnUndo').click(); });
    $('#sheetBg').addEventListener('click', (e) => { if (e.target.id === 'sheetBg') closeSheet(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheetBg').hidden) closeSheet(); });
  }

  wire();
  renderMode();
  checkOnDevice();
  renderCloud();
  render();
  keepAwake();
  save();
  if (!storageOk) toast("Heads up: this browser won't save the game if you close the page");
  // For testing in the console: hoops.say('black 4 three')
  window.hoops = { say: (t) => handleUtterance([t], 'typed'), state: () => state };
})();
