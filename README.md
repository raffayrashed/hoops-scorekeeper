# Hoops Scorekeeper

Voice-powered scorekeeping for rec league basketball. Call plays out loud and it keeps a live score and box score.

> "black 4 three pointer" · "green 23 rebound" · "black 3 layup assist 10" · "scratch that"

## Use it
Open the GitHub Pages link on your phone (Chrome on Android, Safari on iPhone) and allow the microphone.

1. **Teams:** enter each team's jersey color for the night, the team name, and a row per player (number + optional name; use a slash for nicknames like `Chris/CP`). Press Enter to jump to the next row. The Teams screen shows which names you can say out loud. During a game, add late arrivals in the row under each box score. **League teams:** each team card has a "Load a Carolina Muslim Basketball League team" picker (rosters in `league.js`, copied from the league's Hot Read page). Pick a team, type numbers for whoever is playing; players with no number are left out, and numbers are remembered for next time.
2. **Call plays:** hold the mic button (or use hands-free mode) and say *color + number + stat* in any order ("black 4 rebound", "rebound 4 black"), or use names ("Mike layup assist Jay"). If two players share a name, add the color. Names are matched by sound, so if the speech engine spells "Chaudhry" as "Chowdhury" it still finds the right player (the feedback line shows what it matched). The **Noise filter** button (on by default in Chrome) cleans the mic audio before speech recognition hears it: noise suppression, cutting rumble and high squeaks or whistles, and evening out the volume. Turn it off if recognition gets worse. **Backups:** tap ☁️ Backup, paste a GitHub key (fine-grained, this repo only, Contents read and write), and each game is saved to `games/` on the `game-data` branch about every 30 seconds, plus a final save on New game. Finished games also stay under New game → Past games on that device.
3. **Fix things:** say "undo" / "scratch that" for the last play, or "remove black 4 steal" for an earlier one. The last 5 plays sit right under the mic with a ✕ to delete. You can also tap a player to add stats by hand, or edit any play in the full play-by-play.
4. **Export:** copy the box score or download a CSV at the end of the night.

A high beep means the play was recorded. A low buzz means it didn't understand.

## What you can say
- **3 points:** three, three pointer, trey, from deep
- **2 points:** two, layup, jumper, bucket, dunk, 2 points
- **1 point:** free throw, foul shot, one point
- **Stats:** rebound/board, assist/dime, steal, block, turnover/travel, foul, technical
- **Combos:** "black 4 layup assist 10", "black 4 steal green 23 rebound"
- **Misses don't count:** "black 4 missed three"
- **Skip the color** if the number is only on one team: "32 rebound"

## Notes
- Voice uses the browser's built-in speech recognition, which needs an internet connection.
- The game is saved in the browser, so a refresh won't lose it.

## Development
No build step. It's plain HTML and JS. Parser tests: `node test-parser.js`
