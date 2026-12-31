# The bot

It plays the seats of bots with the base game and Corporate Era, for 2 to 5 players. To think ahead it plays the game to its end many times, so it
needs the rules in a form that is much faster than `src/server`: they are written here once more. `assets/bot/bot.wasm` is made from this folder and
runs in threads of the server, see `src/server/bot`. **The game itself never uses these rules.** What a bot answers goes through the same `process`
call as the answer of a person.

Nobody needs Rust to run, build or test the server: the wasm file is in the repository.

The code here has the same licence as the rest of the repository, see `LICENSE`.

## A test or the log says that the bot doesn't know a card or rule any more

`tests/bot/RustRules.spec.ts` compares the two sides, and it fails after a change of a card or rule that these games use. The build of the Docker
image does the same with `npm run bot:check`, but only plays a short list: the numbers that `ts/games.json` has under `build`. They should take about
a minute, and it ends after 5 at most (`BOT_CHECK_MINUTES`). The last lines say how many games it has played. It writes what differs to `build/bot-rules.json`. The
server reads that when it starts. Bots can still play, but the form for a new game warns that they may play badly in places, the log says what
differs, and `bot_rules_differences` in the metrics is more than 0 (-1: not compared). A bot that meets something unknown in a running game does the
same. Bots do without what differs: cards that the build has named or that are new are left out of all that a bot is told, as if nobody could
see them, bots don't claim or fund the milestones and awards that it has named, and in a turn a bot leaves out whatever its own rules say in
another way than the game. A card of which only the code has changed, not what it declares, is just a line in the log and counted in
`bot_cards_rewritten`. If games differ too, bots do without all these cards: nobody knows then which of them is the reason.

All that is only about what bots play. A difference in an expansion, a map or goals that they don't play yet is just a line in the log and counted in
`bot_rules_unplayed`. The same goes for a game of the short list that bots wouldn't get. `src/common/game/validateNewGameConfig.ts` decides what bots
play, and `ts/played.ts` asks it. After a change there run `npm run bot:cards` once. The tests fail in either case.

What to do:

1. Install [rustup](https://rustup.rs). `rust-toolchain.toml` names the compiler, it comes by itself.
2. In the main folder, `npm run bot:cards` reads all that cards declare (costs, tags, requirements, `behavior`, `action`, points) and the boards from
   the game again. `git diff rust` shows what has changed.
3. If the test names the *code* of a card, or a game differs, change the Rust side by hand: `src/cards` has the methods of cards, `src/rules.rs` and
   `src/effects.rs` the rules, `src/aims.rs` what milestones and awards count, `src/course.rs` the order of play. If only the way it is written has changed in the game, there is nothing to do here.
4. `npm run bot:build` makes the wasm file again.
5. `npm run bot:prove` plays 300 games on both sides and compares the whole state after every answer. It takes some minutes. `npm run bot:prove
   '{"first": 0, "last": 60, "only": "Pets,Moss"}'` brings the named cards into the hands as often as possible: use it for each card that you change.
6. `tests/bot/RustRules.spec.ts` has the hash of the file and asks for the new one. If the bot plays in another way now, and not only with other cards
   or rules, `BotThoughts.BOT` goes up by 1 as well.
7. Commit the sources together with `assets/bot/bot.wasm`. On GitHub the workflow *Rust bot* builds the file again and compares it.

A difference names the game, the answer and the first part of the state that isn't the same:

    game 71: after answer 130 (a 1 play 38 7 0 0 0 0 0 0 Moss): the game has 1.stock=12,0,0,1,0,0, we have 1.stock=12,0,0,2,0,0

`a 1 play 38 7 0 0 0 0 0 0` is player 1 (from 0) playing card 38 for 7 M€. `ts/record.ts` explains the lines and has more settings.

## New cards and expansions

Cards of games without expansions have the first numbers, those of each expansion come after them, in `names` of `ts/cards.ts`. So a new expansion
goes to the end and changes no other number. The order of the decks is another one: `data::PROJECTS` and `data::CORPORATIONS` have it.
A new project card or corporation of the base game, Corporate Era or the tournament rules does move all numbers behind it. A new card needs lines in
`src/bot/learned.rs`, where the compiler asks for them: M€ that the card is worth beyond what its effects say, and how much more to pick it in a
draft, once for games of 2 and once for larger ones. Zeros are a fair start. Bots can't play with other expansions, and the form for a new game
doesn't offer them there.

The rules here know Prelude, Prelude 2 and the promo cards as well, without cards that need another expansion. Bots don't play them well yet, so the
form doesn't offer them: nothing is learned about these cards, they have zeros in `learned.rs`, and `src/bot/preludes.rs` and `src/bot/promo.rs` only
have a first estimate for what they ask. What only these cards need in a state is left out of the words for other games.
`npm run bot:prove '{"first": 0, "last": 60, "preludes": 1}'` and `npm run bot:prove '{"first": 0, "last": 60, "promo": 1, "only": "promo"}'` prove them.

World Government Terraforming is known too, and the form doesn't offer it either. A bot that is asked takes the first parameter that isn't finished,
unless it thinks ahead: what the choice does to the length of the game isn't estimated yet. `npm run bot:prove '{"first": 0, "last": 60,
"government": 1}'` plays such games.

Venus is known with its cards, its tag, its two goals and the standard project Air Scrapping. Bots have learned nothing about it either.
`npm run bot:prove '{"first": 0, "last": 60, "venus": 1, "only": "venus"}'` proves it, and with `"short": true` players often have just too little M€.

They know Turmoil too, with its cards and corporations, those of Prelude 2 that need it, and all global events, but no random political agendas.
The form doesn't offer it either: `src/bot/government.rs` only has a first estimate for delegates, and bots don't keep M€ back for the Reds.
`npm run bot:prove '{"first": 0, "last": 60, "turmoil": 1}'` plays such games. What to look out for:

- Whatever raises the rating costs M€ while the Reds rule. What a card declares is counted by itself, and one with `computeTr` needs `raises` in its
  `Code`. A rule of its own that raises the rating adds `Game::reds_cost` to what the player has to have. `Game::raise_rating` takes
  the M€, and without them the rating stays.
- `Game::is_policy` is only true in the action phase, `Turmoil::ruling` always names the party.
- In a game with Prelude 2 but without Prelude nobody starts with preludes, and WG Project still draws some: `Setup::draws_preludes` says whether there
  is a deck of them, `Setup::preludes` whether the players get any.
- The deck of global events is hidden, and only the three that lie open and those that are over are told to a bot.

A card with methods of its own needs an entry in one of the files of `src/cards`. `various.rs` has an example of each kind. What to look out for:

- When the game does something at once, do it at once. For `player.defer(...)` and `game.defer(new X(...))` there is `g.defer(p, Act::X { .. })`, or
  `g.later` with another priority. `.andThen(...)` is `then: Then::Go(Step::new(this, n))`, which calls `go` of the card with step `n`.
- A question that `bespokePlay` returns is asked later, but what can be chosen is worked out now. If the game works it out later
  (`player.defer(() => new ...)`), use `Act::Go(step)` and return the question from `go`.
- A card isn't on the table yet while it is played. For `on_card_played` it is, and a card reacts to itself.
- Options come in the order of the game. A resource together with an amount of it or a card for it is one option for each resource.
- If the game makes a mistake, make the same one here and say so in a comment.

## Payments

A payment is one list of amounts, by `source` in `src/def.rs` and `SOURCES` in `src/server/bot/BotWords.ts`: M€, steel, titanium, heat, plants, and
then resources on cards. In words the zeros at the end are left out.

- A new card that pays goes to the end of both lists, in `ON_CARDS` with how many M€ one of its resources pays.
- `Game::budget` and `Game::project_budget` say what it can pay for, with a bit in `Budget::with`.

## Two programs

`bot.wasm` holds two programs from the same sources. The larger one plays every game that the rules know. The smaller one is for the base game on
all maps but Amazonis Planitia, with the goals of these maps. It is faster, because thinking copies the whole state of a game all the time.

- `BotWords.program` chooses for each game. An option that the smaller program doesn't know has to be asked there, and the smaller program has to refuse
  it when it reads the setup, see `Named::setup` in `src/words.rs`.
- In the sources `cfg!(feature = "big")` tells them apart. What only the larger one needs asks a constant like `HAS_EXPANSIONS` in `src/sizes.rs` first, so
  that it isn't even there in the smaller one.
- The server names the program in `Question.program`, and `RustBot` puts it in front of the text.
- `cargo test` tests the smaller one, `cargo test --features big` the larger one. `npm run bot:prove` plays each game with the program that the server
  would choose, and with `"big": true` always with the larger one. With `"both": true` both play the same games and have to give the same answers.

## Maps, milestones and awards

The rules know the official maps and all milestones and awards of these maps, together with
those that come up at random as long as goals of fans are off. A game has any 5 of each. The form for a new game may allow bots less than that, see
`src/common/game/validateNewGameConfig.ts`.

- A new map goes into `BOARDS` in `ts/cards.ts` and `ts/record.ts`. `ts/cards.ts` stops at a bonus that the rules don't know.
- A new option of a game is a word in `BotWords.rules` on the server and in `Named::setup` in `src/words.rs`. The bot refuses a word that it doesn't know.
- A new milestone or award needs a name in `src/def.rs` and lines in `src/aims.rs` and `src/bot/touch.rs`, where the compiler asks for them.
- `npm run bot:prove '{"first": 0, "last": 60, "boards": "all", "goals": true}'` plays on all maps with random goals.

Bots play on all of these maps but Amazonis Planitia, with the goals of the map. On each of the six they have learned numbers of their own, one set
for each number of players and one more for 2 players with all changed cards: `src/bot/by_map.rs`. A set that isn't there is `None`, and then the
numbers for all maps count. The setting `maps` in `Thinking.ts` turns all of these sets on. How often a bot really wins where it tells a chance is
known for some maps, levels and numbers of players only, see `src/client/utils/HonestChance.ts`.

## Colonies

The rules of the colony tiles are in `src/colonies.rs`, and the code of the cards and corporations of that expansion in `src/cards/colonies.rs`.
Cards that need Turmoil too aren't here. Bots haven't learned any of it: what a trade, a colony and these cards are worth to them is a
first guess, in `src/bot/colonies.rs`. So the form doesn't offer bots there. This proves the rules:

```bash
npm run bot:prove '{"first": 0, "last": 60, "colonies": true, "only": "colonies"}'
```

- A tile goes by its number in `data::COLONIES`, which is its place in the list that the game deals from.
- When several players have a colony where somebody trades, all choose at the same time, and the turn goes on after the last one: `Colonies::giving`.
  A seat that is asked there isn't told how many more bonuses the others get, so while thinking ahead it takes this one to be the last.
- Floaters of Stormcraft Incorporated are heat. Everything that spends heat asks `Game::spend_heat`, and what is allowed looks at `available_heat`.

## What is where

| | |
| --- | --- |
| `src/sizes.rs` | how much room a game has, and whether the program has room for expansions |
| `src/state.rs`, `src/def.rs`, `src/jobs.rs` | the state of a game, what cards declare, and what waits to be done |
| `src/rules.rs`, `src/effects.rs`, `src/answer.rs`, `src/course.rs` | what is allowed, effects, answers, the order of play |
| `src/preludes.rs` | how preludes are dealt, drafted and played, Head Start and Merger |
| `src/turmoil.rs`, `src/events.rs` | parties, delegates and the end of a generation in a game with Turmoil, and the global events |
| `src/aims.rs` | what milestones and awards count, for the rules and for the bot |
| `src/colonies.rs` | colony tiles, trade fleets and trades |
| `src/cards` | effects of cards that are code, those of the promo cards in `src/cards/promo` and those of Colonies in `src/cards/colonies.rs` |
| `src/data.rs`, `src/bot/data.rs` | made by `ts/cards.ts` from the game |
| `src/bot` | the bot without thinking ahead. All numbers that it has learned are in `learned.rs`, those for single maps in `by_map.rs`, and `Mind::of` chooses those for a game |
| `src/bot/touch.rs` | what a card changes and what milestones, awards and paying cards look at, so that a worth that can't change isn't worked out again. A new one of these needs its line there; `cargo test` stops where one is missing |
| `src/ahead` | thinking ahead: tries the best few answers on copies of the game in which the hidden cards are drawn anew |
| `src/ahead/why.rs` | what the bot thought, for people to read in the replay once the game has ended. `BotThoughts.ts` on the server keeps it with the answer |
| `src/site.rs`, `src/told.rs`, `src/recall.rs`, `src/words.rs` | how the server asks and what it is told: only what the seat can see |
| `src/replay.rs` | follows a recorded game and compares |
| `wasm` | the interface to JavaScript |
| `big` | the same sources as a second program with room for larger games, in the same wasm file. It is slower, so it only gets the games that the other one does not know. A text for it begins with a line `big` |
| `ts` | reads the cards, records games |

How long and how hard bots think is set on the server with `BOT_THINKING`, see `.env.sample`. New values need no new build. The levels that people choose from are in `src/common/bot/BotLevel.ts`. They think less than the server allows, or don't think ahead and misjudge cards: `Mind::misjudging`.

What a newer bot does beside its numbers, such as trying two actions together, is a setting too: `BOTS` in `src/server/bot/Thinking.ts` has these for each bot, and `PLAYS` says which bot plays games of 2, 3, 4 and 5 players. To go back to an earlier one, change its number there. It needs no new build of the wasm file.

## Going back to a version without bots

Finish or remove all games with bots first. Such a version takes the seat of a bot for that of a person whose link anybody may open.
