import {expect} from 'chai';
import {BotTurn} from '@/server/bot/BotTurn';
import {BotWords} from '@/server/bot/BotWords';
import {AICentral} from '@/server/cards/base/AICentral';
import {Ants} from '@/server/cards/base/Ants';
import {ArtificialLake} from '@/server/cards/base/ArtificialLake';
import {BusinessContacts} from '@/server/cards/base/BusinessContacts';
import {Comet} from '@/server/cards/base/Comet';
import {SellPatentsStandardProject} from '@/server/cards/base/standardProjects/SellPatentsStandardProject';
import {Helion} from '@/server/cards/corporation/Helion';
import {UnitedNationsMarsInitiativeTournament} from '@/server/cards/tournament/UnitedNationsMarsInitiativeTournament';
import {keep, LogType} from '@/server/deferredActions/ChooseCards';
import {Game} from '@/server/Game';
import {IGame} from '@/server/IGame';
import {incognitoMask} from '@/server/incognito/IncognitoMask';
import {SelectCard} from '@/server/inputs/SelectCard';
import {OrOptions} from '@/server/inputs/OrOptions';
import {SelectPayment} from '@/server/inputs/SelectPayment';
import {SelectPlayer} from '@/server/inputs/SelectPlayer';
import {SelectResources} from '@/server/inputs/SelectResources';
import {Pluto} from '@/server/colonies/Pluto';
import {CardName} from '@/common/cards/CardName';
import {Payment} from '@/common/inputs/Payment';
import {Phase} from '@/common/Phase';
import {Timer} from '@/common/Timer';
import {GlobalEventName} from '@/common/turmoil/globalEvents/GlobalEventName';
import {Units} from '@/common/Units';
import {testGame} from '../TestGame';
import {runAllActions} from '../TestingUtils';
import {TestPlayer} from '../TestPlayer';

const NAMES = [CardName.AI_CENTRAL, CardName.ANTS, CardName.ARTIFICIAL_LAKE, CardName.BUSINESS_CONTACTS, CardName.COMET, CardName.HELION];

describe('BotTurn', () => {
  const words = new BotWords(NAMES);
  let game: IGame;
  let player: TestPlayer;
  let player2: TestPlayer;
  let turn: BotTurn;

  beforeEach(() => {
    [game, player, player2] = testGame(2);
    game.phase = Phase.ACTION;
    player.playedCards.push(new Helion());
    player2.playedCards.push(new Helion());
    player.megaCredits = 7;
    player.cardsInHand = [new BusinessContacts()];
    player2.cardsInHand = [new Ants()];
    game.projectDeck.drawPile = [new Ants(), new ArtificialLake(), new Comet(), new AICentral()];
    game.projectDeck.discardPile = [];
    turn = new BotTurn(words, player);
    player.popWaitingFor();
    player.takeAction();
  });

  function ask(): string {
    const input = player.getWaitingFor();
    if (input === undefined) {
      throw new Error('nothing is asked');
    }
    return turn.ask(input);
  }

  function answer(text: string) {
    const input = player.getWaitingFor();
    if (input === undefined) {
      throw new Error('nothing is asked');
    }
    player.process(words.response(player, input, text));
    turn.answered(text);
  }

  it('tells a seat its own cards and only the number of all others', () => {
    const text = ask();
    expect(text).to.contain(' 0.hand=3 ').and.to.contain(' 1.hand=#1 ').and.to.contain(' deck=4 ');

    player2.cardsInHand = [new Comet()];
    game.projectDeck.drawPile.reverse();
    expect(ask()).to.eq(text);
  });

  it('tells the points without what a slow player loses to the clock', () => {
    const text = ask();
    Object.assign(game.gameOptions, {escapeVelocity: {thresholdMinutes: 1, bonusSectionsPerAction: 0, penaltyPeriodMinutes: 1, penaltyVPPerPeriod: 1}});
    player2.timer = Timer.deserialize({sumElapsed: 5 * 60_000, startedAt: 0, running: false, enabled: true, lastStoppedAt: 0});
    expect(player2.getVictoryPoints().escapeVelocity).to.eq(-4);

    expect(ask()).to.eq(text);
  });

  it('tells a question in the middle of an effect with the way there', () => {
    const before = ask();
    answer('play 3 7 0 0 0 0 0 0');

    const lines = ask().split('\n');
    expect(lines.slice(0, 5).join('\n')).to.eq(before);
    expect(lines[5]).to.eq('answer play 3 7 0 0 0 0 0 0');
    expect(lines[6]).to.eq('drawn 0,4,2,1');
    expect(lines[8]).to.match(/^ask cards\[2,2\]0,1,2,4 offer /);
  });

  it('starts again with the next turn', () => {
    ask();
    answer('play 3 7 0 0 0 0 0 0');
    ask();
    answer('cards 0,4');

    const lines = ask().split('\n');
    expect(lines.map((line) => line.split(' ')[0])).to.deep.eq(['setup', 'bought', 'thrown', 'state', 'ask']);
    expect(player.cardsInHand.map((card) => card.name)).to.deep.eq([CardName.AI_CENTRAL, CardName.COMET]);
  });

  it('tells of a card that comes back because the deck has run out', () => {
    const [ants, lake] = [new Ants(), new ArtificialLake()];
    player.cardsInHand = [ants, lake];
    game.projectDeck.drawPile = [];
    player.popWaitingFor();
    player.defer(new SelectCard('Select a card to discard', 'Discard', player.cardsInHand).andThen(([card]) => {
      player.discardCardFromHand(card);
      player.drawCard();
      player.defer(new SelectCard('Again', 'Discard', player.cardsInHand));
      return undefined;
    }));
    runAllActions(game);

    ask();
    answer('cards 1');

    expect(player.cardsInHand).to.deep.eq([lake, ants]);
    expect(ask()).to.contain('\ndrawn 1\n');
  });

  it('tells how often the discard pile has become the deck', () => {
    expect(ask()).to.not.contain('shuffled');

    for (const expected of [1, 2]) {
      game.projectDeck.discard(...game.projectDeck.drawPile.splice(0));
      game.projectDeck.draw(game);
      expect(ask()).to.contain('\nshuffled ' + expected + '\n');
    }
  });

  it('tells people nothing about the corporation that a bot has picked', () => {
    Object.assign(player2, {isBot: true});
    player2.pickedCorporationCard = new Helion();
    const input = player.getWaitingFor();
    const [forBots, forPeople] = [words, new BotWords(NAMES, {picksOfBots: false})].map((one) => input && new BotTurn(one, player).ask(input));
    const toldBefore = forPeople;

    player2.pickedCorporationCard = undefined;
    expect(input && new BotTurn(new BotWords(NAMES, {picksOfBots: false}), player).ask(input)).to.eq(toldBefore);
    expect(input && new BotTurn(words, player).ask(input)).to.not.eq(forBots);
  });

  it('knows whom a person chose by the color that was shown in an incognito game', () => {
    Object.assign(game.gameOptions, {incognito: true});
    const shown = incognitoMask(game, player.id)?.colors.get(player2.color);
    if (shown === undefined) {
      throw new Error('nothing is hidden');
    }
    expect(shown).to.not.eq(player2.color);
    const input = new SelectPlayer([player, player2], 'Whom?');
    expect(words.answer(player, input, {type: 'player', player: shown})).to.eq('player 1');
  });

  for (const {paid, expected} of [
    {paid: {}, expected: ''},
    {paid: {megacredits: 7}, expected: ' 7'},
    {paid: {heat: 2, titanium: 1}, expected: ' 0 0 1 2'},
    {paid: {megacredits: 1, kuiperAsteroids: 3}, expected: ' 1 0 0 0 0 0 3'},
    {paid: {floaters: 1}, expected: ' 0 0 0 0 0 0 0 0 0 1'},
  ]) {
    it('puts a payment into words and back ' + JSON.stringify(paid), () => {
      const input = new SelectPayment('Pay', 5, {});
      const response = {type: 'payment', payment: Payment.of(paid)} as const;
      expect(words.answer(player, input, response)).to.eq('pay' + expected);
      expect(words.response(player, input, 'pay' + expected)).to.deep.eq(response);

      const options = new OrOptions(input);
      const chosen = {type: 'or', index: 0, response} as const;
      expect(words.answer(player, options, chosen)).to.eq('payoption 0' + expected);
      expect(words.response(player, options, 'payoption 0' + expected)).to.deep.eq(chosen);
    });
  }

  it('puts chosen resources into words and back', () => {
    const input = new SelectResources('Gain', 6);
    const response = {type: 'resources', units: Units.of({megacredits: 1, titanium: 2, heat: 3})} as const;
    expect(words.answer(player, input, response)).to.eq('units 1 0 2 0 0 3');
    expect(words.response(player, input, 'units 1 0 2 0 0 3')).to.deep.eq(response);
  });

  it('keeps what the bot remembers with the game', () => {
    ask();
    turn.remember('1,2,3');

    expect(ask().split('\n')[1]).to.eq('memory 1,2,3');
    expect(Game.deserialize(game.serialize()).players[0].botMemory).to.eq('1,2,3');
  });

  it('loads a game that was saved before bots remembered anything', () => {
    const serialized = JSON.parse(JSON.stringify(game.serialize()));
    expect(serialized.players[0]).to.not.have.property('botMemory');
    expect(Game.deserialize(serialized).players[0].botMemory).to.be.undefined;
  });

  it('tells how many cards everybody has bought and thrown away', () => {
    const heard = () => ask().split('\n').filter((line) => /^(bought|thrown) /.test(line));
    const cards = [new Ants(), new ArtificialLake(), new Comet()];
    expect(heard()).to.deep.eq(['bought -,-', 'thrown 0,0']);
    keep(player2, cards.slice(0, 2), cards.slice(2), LogType.BOUGHT);
    keep(player, [], cards, LogType.BOUGHT);
    // From a card, later in the same generation
    keep(player2, cards.slice(2), [], LogType.BOUGHT);
    new SellPatentsStandardProject().action(player2).cb(player2.cardsInHand.slice(0, 2));
    expect(heard()).to.deep.eq(['bought 0,2', 'thrown 0,2']);
    game.log('Generation ${0}', (b) => b.forNewGeneration().number(2));
    expect(heard()).to.deep.eq(['bought -,-', 'thrown 0,2']);
    // This corporation starts with that
    game.log('${0} played ${1}', (b) => b.player(player).card(new UnitedNationsMarsInitiativeTournament()));
    expect(heard()).to.deep.eq(['bought -,-', 'thrown 3,2']);
  });

  const pluto = new Pluto();
  for (const run of [
    {what: 'an event', log: () => game.log('${0} played ${1} [ ${2} ]', (b) => b.player(player).cardName(CardName.UNEXPECTED_APPLICATION).markdown('4')), expected: '1,0'},
    {what: 'a prelude', log: () => game.log('${0} played ${1}', (b) => b.player(player2).cardName(CardName.PROJECT_EDEN)), expected: '0,3'},
    {what: 'a first action', log: () => game.log('${0} took the first action of ${1} corporation', (b) => b.player(player).cardName(CardName.SPIRE)), expected: '3,0'},
    {what: 'an action', log: () => game.log('${0} used ${1} action', (b) => b.player(player2).cardName(CardName.FOCUSED_ORGANIZATION)), expected: '0,1'},
    {what: 'an action for M€', log: () => game.log('${0} gained ${1}:r:mc: by discarding ${2} cards', (b) => b.player(player2).number(4).number(2)), expected: '0,2'},
    {what: 'a trade, from the owner of a colony', log: () => game.log('${0} spent ${1}:r:energy: to trade with ${2}', (b) => b.player(player).number(3).colony(pluto)), expected: '0,1'},
    {what: 'a global event, from all', log: () => game.log('Resolving global event ${0}', (b) => b.globalEventName(GlobalEventName.PARADIGM_BREAKDOWN)), expected: '2,2'},
  ]) {
    it('tells what others throw away for ' + run.what, () => {
      pluto.colonies.splice(0, Infinity, player2.id);
      game.colonies = [pluto];
      run.log();
      expect(ask()).to.contain('\nthrown ' + run.expected + '\n');
    });
  }

  it('keeps purchases of a tournament to itself until all have bought', () => {
    game.gameOptions.expansions.tournament = true;
    game.gotoResearchPhase();
    keep(player2, [new Ants()], [], LogType.BOUGHT);
    expect(ask()).to.contain('\nbought -,-\n');
  });
});
