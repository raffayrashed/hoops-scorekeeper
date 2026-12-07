// Run with: node test-parser.js
const { parse } = require('./parser.js');

const teams = [
  { name: 'Ballers', color: 'black', aliases: '', players: ['0', '00', '3', '4', '10', '23'].map((num) => ({ num })) },
  { name: 'Splash Bros', color: 'green', aliases: '', players: ['1', '5', '11', '23', '32'].map((num) => ({ num })) },
];

// [input, expected summary]. Summary = "team#num:ACT" joined by ", ", or "ERR", or "UNDO", or "NONE".
const cases = [
  // scoring, many phrasings
  ['black 4 three pointer', 'B#4:P3'],
  ['Black 4 3-pointer', 'B#4:P3'],
  ['black four three', 'B#4:P3'],
  ['black for three', 'B#4:P3'],
  ['black 4 for three', 'B#4:P3'],
  ['black 4 from deep', 'B#4:P3'],
  ['black 4 trey', 'B#4:P3'],
  ['black 3 2 points', 'B#3:P2'],
  ['black 32 points', 'B#3:P2'],
  ['black three layup', 'B#3:P2'],
  ['Black 3 lay up', 'B#3:P2'],
  ['black 3 jumper', 'B#3:P2'],
  ['black 3 bucket', 'B#3:P2'],
  ['black 3 two', 'B#3:P2'],
  ['black 3 to points', 'B#3:P2'],
  ['black 10 free throw', 'B#10:P1'],
  ['black 10 one point', 'B#10:P1'],
  ['black ten 1', 'B#10:P1'],
  ['green twenty three three pointer', 'G#23:P3'],
  ['green 23 dunk', 'G#23:P2'],
  ['black double zero layup', 'B#00:P2'],
  ['black zero layup', 'B#0:P2'],
  ['black number 4 layup', 'B#4:P2'],
  ['black 4 layup and one', 'B#4:P2'],
  // other stats
  ['black 4 steal', 'B#4:STL'],
  ['black 4 steel', 'B#4:STL'],
  ['green 23 rebound', 'G#23:REB'],
  ['green 23 board', 'G#23:REB'],
  ['green 23 offensive rebound', 'G#23:REB'],
  ['green 5 assist', 'G#5:AST'],
  ['green 5 dime', 'G#5:AST'],
  ['green 5 block', 'G#5:BLK'],
  ['green 5 black', 'G#5:BLK'],
  ['green 5 turnover', 'G#5:TOV'],
  ['green 5 travel', 'G#5:TOV'],
  ['green 5 foul', 'G#5:PF'],
  ['foul on green 5', 'G#5:PF'],
  ['rebound black 10', 'B#10:REB'],
  ['green 5 technical foul', 'G#5:TECH'],
  // multiple events in one breath
  ['black 4 steal green 23 rebound', 'B#4:STL, G#23:REB'],
  ['black 4 layup assist 10', 'B#4:P2, B#10:AST'],
  ['black 4 layup assisted by 10', 'B#4:P2, B#10:AST'],
  ['black 4 layup 10 assist', 'B#4:P2, B#10:AST'],
  ['black 4 three pointer black 10 assist', 'B#4:P3, B#10:AST'],
  ['green 23 block black 4 turnover', 'G#23:BLK, B#4:TOV'],
  // team inferred when the number is only on one roster
  ['4 steal', 'B#4:STL'],
  ['32 rebound', 'G#32:REB'],
  ['23 rebound', 'ERR'], // on both rosters
  // misses don't score
  ['black 4 missed three', 'NONE'],
  ['black 4 missed layup green 23 rebound', 'G#23:REB'],
  // undo
  ['undo', 'UNDO'],
  ['scratch that', 'UNDO'],
  ['delete that', 'UNDO'],
  ['cancel', 'UNDO'],
  // remove a specific earlier play
  ['remove black 4 steal', 'RM B#4:STL'],
  ['delete green 23 rebound', 'RM G#23:REB'],
  ['take away black 4 three', 'RM B#4:P3'],
  ['remove black 4 layup assist 10', 'RM B#4:P2, B#10:AST'],
  // junk
  ['black', 'ERR'],
  ['black 4', 'ERR'],
  ['hello there', 'NONE'],
  // team name instead of color
  ['ballers 4 steal', 'B#4:STL'],
  ['splash bros 11 three', 'G#11:P3'],
  // new player not on roster still gets recorded
  ['black 44 rebound', 'B#44:REB'],
];

// --- Word order + player names, with a named roster ---
const named = [
  { name: 'Ballers', color: 'white', aliases: '', players: [
    { num: '4', name: 'Mike Jones' }, { num: '10', name: 'Jay' }, { num: '23', name: 'Chris/CP' }, { num: '3', name: 'Trey' }, { num: '7' }] },
  { name: 'Splash Bros', color: 'blue', aliases: '', players: [
    { num: '5', name: 'Dre' }, { num: '11', name: 'Mike' }, { num: '23', name: 'Andre Smith' }] },
];
cases.push(
  // order doesn't matter
  ['white 4 rebound', 'B#4:REB', named],
  ['rebound 4 white', 'B#4:REB', named],
  ['rebound white 4', 'B#4:REB', named],
  ['4 white rebound', 'B#4:REB', named],
  ['4 rebound white', 'B#4:REB', named],
  ['white rebound 4', 'B#4:REB', named],
  ['three pointer white 10', 'B#10:P3', named],
  ['layup 23 blue', 'G#23:P2', named],
  ['foul blue 5', 'G#5:PF', named],
  ['blue 5 black', 'G#5:BLK', named], // block misheard as black still works
  // player names
  ['jay layup', 'B#10:P2', named],
  ['rebound jay', 'B#10:REB', named],
  ['dre three pointer', 'G#5:P3', named],
  ['jones steal', 'B#4:STL', named],
  ['mike jones steal', 'B#4:STL', named],
  ['mike steal', 'ERR', named], // two Mikes
  ['white mike steal', 'B#4:STL', named],
  ['mike blue steal', 'G#11:STL', named],
  ['cp assist', 'B#23:AST', named],
  ['chris three', 'B#23:P3', named],
  ['jay layup assist chris', 'B#10:P2, B#23:AST', named],
  ['jay layup chris assist', 'B#10:P2, B#23:AST', named],
  ['jay steal dre turnover', 'B#10:STL, G#5:TOV', named],
  ['andre smith free throw', 'G#23:P1', named],
  ['smith foul', 'G#23:PF', named],
  ['remove jay layup', 'RM B#10:P2', named],
  ['jays rebound', 'B#10:REB', named], // "Jay's"
  // a name that is also a stat word ("Trey") stays a stat; use the number
  ['white 3 trey', 'B#3:P3', named],
  // single word from team name
  ['splash 11 three', 'G#11:P3', named],
  ['ballers 7 board', 'B#7:REB', named],
);

// Same first name: full name or last name picks the right one
const twins = [
  { name: 'Ballers', color: 'black', players: [{ num: '4', name: 'Mike Jones' }, { num: '8', name: 'Mike Smith' }, { num: '12', name: 'Chris Paul' }] },
  { name: 'Splash', color: 'green', players: [{ num: '1', name: 'Chris Brown' }, { num: '9', name: 'Mike Davis' }] },
];
cases.push(
  ['mike smith rebound', 'B#8:REB', twins],
  ['rebound mike jones', 'B#4:REB', twins],
  ['mike davis three', 'G#9:P3', twins],
  ['smith steal', 'B#8:STL', twins],
  ['mike rebound', 'ERR', twins],           // three Mikes, which one?
  ['black mike rebound', 'ERR', twins],     // still two Mikes on black
  ['green mike rebound', 'G#9:REB', twins], // only one Mike on green
  ['chris brown layup assist chris paul', 'G#1:P2, B#12:AST', twins],
  ['mike jones layup assist mike smith', 'B#4:P2, B#8:AST', twins],
);
// Team name instead of color, combined with player names
const tn = [
  { name: 'Ballers', color: 'black', players: [{ num: '4', name: 'Mike Jones' }, { num: '10', name: 'Jay' }] },
  { name: 'Splash Bros', color: 'green', players: [{ num: '9', name: 'Mike Davis' }, { num: '5', name: 'Dre' }] },
];
cases.push(
  ['ballers mike rebound', 'B#4:REB', tn],
  ['mike ballers rebound', 'B#4:REB', tn],
  ['rebound mike ballers', 'B#4:REB', tn],
  ['splash bros mike three', 'G#9:P3', tn],
  ['splash mike three', 'G#9:P3', tn],
  ['ballers 10 steal', 'B#10:STL', tn],
  ['steal 10 ballers', 'B#10:STL', tn],
  ['ballers jay layup splash bros dre rebound', 'B#10:P2, G#5:REB', tn],
);

// Real roster: speech engines misspell names, so they're matched by sound
const real = [
  { name: 'HDE', color: 'pink', aliases: 'h d e', players: [
    { num: '1', name: 'Chance Keyes' }, { num: '3', name: 'Fares Alqudwah/Faris' }, { num: '4', name: 'Arin Allen/Aaron' },
    { num: '5', name: 'River Bahawdory' }, { num: '6', name: 'Rayan Chaudhry/Ryan' }, { num: '10', name: 'Aamir Razak/Amir' },
    { num: '13', name: 'Eslam Mourcy/Islam' }, { num: '40', name: 'Bakri Abushouk' }] },
  { name: 'All Da Smoke', color: 'white', aliases: 'smoke', players: [
    { num: '1', name: 'Ibraheem Essader/Ibrahim' }, { num: '2', name: 'Mohammed Choukri/Mohamed/Muhammad' },
    { num: '3', name: 'Zain Malik/Zane' }, { num: '4', name: 'Isaiah Granger' }, { num: '7', name: 'Wilson Fowler' },
    { num: '9', name: 'Quintin Bethea/Quentin' }] },
];
cases.push(
  ['chowdhury rebound', 'B#6:REB', real],
  ['rayan chowdhury layup', 'B#6:P2', real],
  ['morsi steal', 'B#13:STL', real],
  ['mursi three', 'B#13:P3', real],
  ['bahadori board', 'B#5:REB', real],
  ['abu shook rebound', 'B#40:REB', real],
  ['abushook rebound', 'B#40:REB', real],
  ['bakary assist', 'B#40:AST', real],
  ['al qudwa layup', 'B#3:P2', real],
  ['fairies steal', 'B#3:STL', real],
  ['razzaq three', 'B#10:P3', real],
  ['amir razzaq three', 'B#10:P3', real],
  ['chance keys rebound', 'B#1:REB', real],
  ['essadar free throw', 'G#1:P1', real],
  ['ibrahim essadar free throw', 'G#1:P1', real],
  ['mohamed shukri layup', 'G#2:P2', real],
  ['shukri layup', 'G#2:P2', real],
  ['zane malek steal', 'G#3:STL', real],
  ['isiah rebound', 'G#4:REB', real],
  ['isaiah grainger block', 'G#4:BLK', real],
  ['quinton three', 'G#9:P3', real],
  ['quentin bethia three', 'G#9:P3', real],
  ['wilson fowl', 'G#7:PF', real], // fowl -> foul
  ['wilson foul', 'G#7:PF', real],
  ['arin allen rebound', 'B#4:REB', real],
  ['aaron alan rebound', 'B#4:REB', real],
  ['rayan layup chowdry', 'B#6:P2', real],
  // misheard stat and team words snap to the closest known word
  ['pink 4 asist', 'B#4:AST', real],
  ['pink 4 re bound', 'B#4:REB', real],
  ['white 9 rebounce', 'G#9:REB', real],
  ['white 9 turn over', 'G#9:TOV', real],
  ['pinc 4 steal', 'B#4:STL', real],
  ['smoak 9 three', 'G#9:P3', real],
  ['white 9 blocked shot', 'G#9:BLK', real],
  ['white 2 technicle', 'G#2:TECH', real],
  // noise turned into repeated names is thrown out
  ['Aaron Allen Allen Aaron Aaron and Ryan and Aaron Allen Allen Allen Ryan Ryan rebound', 'ERR', real],
  ['ryan ryan rebound', 'B#6:REB', real], // stuck-on-repeat name collapses
  ['muhammad muhammad muhammad muhammad foul', 'G#2:PF', real],
  // timeouts
  ['pink timeout', 'TO B', real],
  ['timeout white', 'TO G', real],
  ['time out all da smoke', 'TO G', real],
  ['HDE time out', 'TO B', real],
  ['timeout', 'ERR', real],
  // everyday words stay out of it
  ['pink 4 good rebound', 'B#4:REB', real],
  ['white 9 nice shot three', 'G#9:P3', real],
  ['white 3 made layup', 'G#3:P2', real],
);

const letter = ['B', 'G'];
let pass = 0, fail = 0;
for (const [input, want, roster] of cases) {
  const r = parse(input, roster || teams);
  let got;
  if (r.events.length) got = (r.remove ? 'RM ' : '') + r.events.map((e) => `${letter[e.team]}#${e.num}:${e.act}`).join(', ');
  else if (r.timeouts && r.timeouts.length) got = 'TO ' + letter[r.timeouts[0]];
  else if (r.undo) got = 'UNDO';
  else if (r.errors.length) got = 'ERR';
  else got = 'NONE';
  if (got === want) pass++;
  else { fail++; console.log(`FAIL  "${input}"\n      want ${want}\n      got  ${got}  ${JSON.stringify({ errors: r.errors, notes: r.notes })}`); }
}
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
