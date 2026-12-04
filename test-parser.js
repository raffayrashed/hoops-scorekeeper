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

const letter = ['B', 'G'];
let pass = 0, fail = 0;
for (const [input, want] of cases) {
  const r = parse(input, teams);
  let got;
  if (r.events.length) got = (r.remove ? 'RM ' : '') + r.events.map((e) => `${letter[e.team]}#${e.num}:${e.act}`).join(', ');
  else if (r.undo) got = 'UNDO';
  else if (r.errors.length) got = 'ERR';
  else got = 'NONE';
  if (got === want) pass++;
  else { fail++; console.log(`FAIL  "${input}"\n      want ${want}\n      got  ${got}  ${JSON.stringify({ errors: r.errors, notes: r.notes })}`); }
}
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
