# Progress: Dark Koosons (poom's app)

## v1 (first full build)
What works:
- Title screen with Continue / New journey / Controls. The game saves itself in the browser.
- Walk-around world seen from above: 5 areas in a straight line
  (The Ashen Road, Dolmor Gate, Castle Lower Halls, Castle Upper Keep, The Throne of Ash).
- Touching a foe starts a side-on gauntlet: run, jump, cut (forward, up, and down-in-the-air bounce),
  dodge roll that keeps you safe mid-roll, stamina bar, and a "!" warning before every enemy attack.
- 5 normal enemies (Husk, Hollow Archer, Ash Hound, Dolmor Knight, Wraith), fights with up to 3 waves.
- 3 bosses: Gatewarden Morvane and The Hollow King (two phases each) and The Butcher of Dolmor (optional).
- Healing only from green life gems: they drop when you hit and kill foes, on every 5th hit in a row
  without being hit, and when you roll through an attack at the last moment.
- Death: you lose only your embers (money). They wait where you died; die again first and they are gone.
- Braziers (rest points): heal, set your respawn point, bring foes back. One sits before every boss.
- Builds: 4 armour sets, 4 abilities (pick 2), 3 sword affinities (fire, frost, bleed).
- Koosons: 8 in the game (bosses, sealed chests behind elite fights, one very expensive at the merchant).
  16 things to spend them on, so you must choose. You can take them all back at any brazier.
- Allies: Brannoch the smith (sword upgrades), Ysolde the peddler (shop), Ser Odran (helps in boss fights).
- A rusted key and a locked cell in the castle.
- Ending screen with your time and deaths, plus "Journey +1" (start again with stronger foes).
- Controls: keyboard and mouse, controller, and on-screen buttons on touch screens.
- Sounds made in the browser, screen shake and a tiny freeze on every hit. Press M to mute.

Tested: automatic browser tests at phone (390x844), tablet (1024x768) and desktop sizes with no errors;
every menu, chest, ally, door, lock, death, controller input, boss win and the ending were run by script.

Known bugs / not sure yet:
- Difficulty has NOT been played by a human yet. Numbers (enemy damage, life gem drops, boss life) may
  need tuning after a real playthrough.
- On a phone held upright the game picture is small. It is made for a computer screen.
- No music yet, only sound effects.

## v0 (setup)
- Repo created. Waiting for the app card and the first one-shot build.

## Owner's ideas list
- [x] Builds: choose armour, abilities and more (straight sword all game)
- [x] Linear world
- [x] Hard game
- [x] Koosons: rare upgrades from bosses and valuable things
- [x] Life gems drop from enemies to heal you
- [x] Legacy dungeon (the castle), loot from enemies / bosses / chests
- [x] Recruit allies that each do something
- [x] Dark fantasy, dull colours, pixel look
- [x] Die = lose money, reclaim it where you died
- [x] Keyboard and mouse, and controller
- [ ] About one hour for a full playthrough (needs a real playtest to confirm)
