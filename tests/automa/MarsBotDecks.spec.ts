import {expect} from 'chai';
import {testGame, TestGameOptions} from '../TestGame';
import {Game} from '../../src/server/Game';
import {IGame} from '../../src/server/IGame';
import {MarsBot} from '../../src/server/automa/MarsBot';
import {MarsBotBonusCard} from '../../src/server/automa/bonusCards/MarsBotBonusCard';
import {MarsBotBonusCards} from '../../src/server/automa/bonusCards/MarsBotBonusCards';
import {MarsBotBonusDeckCard} from '../../src/server/automa/MarsBotBonusDeck';
import {LEGACY_BONUS_CARD_IDS} from '../../src/server/automa/legacyBonusCards';
import {BonusCardName} from '../../src/common/automa/BonusCardName';
import {BoardName} from '../../src/common/boards/BoardName';
import {CardName} from '../../src/common/cards/CardName';
import {SerializedAutomaState} from '../../src/server/SerializedGame';
import {getMarsBotCorp} from '../../src/server/automa/corps/MarsBotCorpRegistry';
import {MarsBotCorpResolver} from '../../src/server/automa/corps/MarsBotCorpResolver';
import {ConstRandom} from '../../src/common/utils/Random';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {Mine} from '../../src/server/cards/base/Mine';
import {Asteroid} from '../../src/server/cards/base/Asteroid';
import {GiantIceAsteroid} from '../../src/server/cards/base/GiantIceAsteroid';
import {SearchForLife} from '../../src/server/cards/base/SearchForLife';
import {Tardigrades} from '../../src/server/cards/base/Tardigrades';
import {IndustrialMicrobes} from '../../src/server/cards/base/IndustrialMicrobes';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {cast} from '../../src/common/utils/utils';
import {runAllActions} from '../TestingUtils';
import {TestPlayer} from '../TestPlayer';
import {bonusCardsInActionDeck, bonusCardsInBonusDeck} from './bonusCards/BonusCardGame';
import {setMarsBotRandom} from './MarsBotRandom';

function createAutomaGame(options: Partial<TestGameOptions> = {}): {game: IGame, human: TestPlayer, marsBot: MarsBot} {
  const [game, human] = testGame(1, {automa: true, boardName: BoardName.THARSIS, ...options});
  return {game, human, marsBot: game.automaHooks!.marsBot};
}

/** Puts `cards` on top of the project deck, the first one on top. */
function stackProjectDeck(game: IGame, cards: Array<IProjectCard>) {
  game.projectDeck.drawPile.push(...[...cards].reverse());
}

describe('MarsBot decks', () => {
  it("puts a corporation's generation card in the action deck only once a generation", () => {
    const {marsBot} = createAutomaGame();
    const corp = getMarsBotCorp(CardName.VITOR)!;
    marsBot.setCorpAndSetup(corp);

    corp.beforeActionPhase!(marsBot);
    corp.beforeActionPhase!(marsBot);

    const overachievements = bonusCardsInActionDeck(marsBot).filter((id) => id === BonusCardName.OVERACHIEVEMENT);
    expect(overachievements).has.length(1);
  });

  it('drops generation cards from the bonus deck of an older save', () => {
    const {game, marsBot} = createAutomaGame({expansions: {venus: true}});
    marsBot.bonusDeck.discardPile.push(MarsBotBonusCards.create(BonusCardName.GOVERNMENT_INTERVENTION));

    const restored = Game.deserialize(game.serialize()).automaHooks!.marsBot;

    expect(bonusCardsInBonusDeck(restored)).does.not.include(BonusCardName.GOVERNMENT_INTERVENTION);
  });

  it("shuffles a corporation's generation card into the action deck", () => {
    const {marsBot} = createAutomaGame();
    const corp = getMarsBotCorp(CardName.ECOLINE)!;
    marsBot.setCorpAndSetup(corp);
    // With the random draw at 0, the card goes on top instead of at the bottom
    setMarsBotRandom(marsBot, new ConstRandom(0));

    corp.beforeActionPhase!(marsBot);

    expect(marsBot.actionDeck.cards).has.length(5);
    expect(bonusCardsInActionDeck(marsBot)[0]).eq(BonusCardName.RAPID_SPROUTING);
  });

  it("shuffles Terralabs' generation card into the action deck", () => {
    const {game, marsBot} = createAutomaGame();
    const corp = getMarsBotCorp(CardName.TERRALABS_RESEARCH)!;
    marsBot.setCorpAndSetup(corp);
    setMarsBotRandom(marsBot, new ConstRandom(0));
    const topCard = game.projectDeck.drawPile[game.projectDeck.drawPile.length - 1];

    corp.beforeActionPhase!(marsBot);

    expect(marsBot.actionDeck.cards).has.length(5);
    expect(marsBot.actionDeck.cards[0]).eq(topCard);
  });

  it("shuffles UNMI's Government Subsidy into the bonus deck", () => {
    const {marsBot} = createAutomaGame();
    expect(bonusCardsInBonusDeck(marsBot)).does.not.include(BonusCardName.GOVERNMENT_SUBSIDY);

    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.UNITED_NATIONS_MARS_INITIATIVE)!);

    expect(marsBot.bonusDeck.drawPile.filter((card) => card.name === BonusCardName.GOVERNMENT_SUBSIDY)).has.length(1);
    expect(marsBot.bonusDeck.discardPile).is.empty;
  });

  it('shuffles the setup bonus card back into the bonus deck for UNMI, keeping the expansion cards', () => {
    const {marsBot} = createAutomaGame({expansions: {venus: true, turmoil: true}});
    const expansionCards: Array<BonusCardName> = [BonusCardName.GOVERNMENT_INTERVENTION, BonusCardName.PARTY_POLITICS];
    const setupCard = marsBot.actionDeck.cards.find((c) => c instanceof MarsBotBonusCard && !expansionCards.includes(c.name))!;
    expect(setupCard).is.not.undefined;
    const bonusCards = marsBot.bonusDeck.drawPile.length;

    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.UNITED_NATIONS_MARS_INITIATIVE)!);

    const bonusIdsInActionDeck = bonusCardsInActionDeck(marsBot).filter((id) => id !== undefined);
    // C12: "Do not add a bonus card to MarsBot's action deck during setup."
    expect(bonusIdsInActionDeck).to.have.members(expansionCards);
    expect(marsBot.bonusDeck.drawPile).includes(setupCard);
    // The setup card and Government Subsidy
    expect(marsBot.bonusDeck.drawPile).has.length(bonusCards + 2);
  });

  describe('a corporation destroying the setup bonus card', () => {
    /** Swaps the dealt setup bonus card for `id`, as if the bonus deck had dealt that one. */
    function dealSetupCard(marsBot: MarsBot, id: BonusCardName) {
      const dealt = marsBot.actionDeck.cards.find((c) => c instanceof MarsBotBonusCard)!;
      marsBot.actionDeck.cards = marsBot.actionDeck.cards.filter((c) => c !== dealt);
      marsBot.bonusDeck.drawPile.push(dealt);
      marsBot.actionDeck.cards.push(marsBot.bonusDeck.findAndRemove(id)!);
    }

    // Our reading of rulebook A setup step 3 and Inventrix's "destroy Lobbyists": the card is
    // destroyed and the bonus deck deals a replacement, so generation 1 keeps 4 cards.
    it('deals a replacement from the bonus deck (Inventrix)', () => {
      const {marsBot} = createAutomaGame();
      dealSetupCard(marsBot, BonusCardName.LOBBYISTS);
      const deckSize = marsBot.actionDeck.cards.length;
      const bonusCards = marsBot.bonusDeck.drawPile.length;

      marsBot.setCorpAndSetup(getMarsBotCorp(CardName.INVENTRIX)!);

      expect(marsBot.actionDeck.cards).has.length(deckSize);
      const ids = bonusCardsInActionDeck(marsBot).filter((id) => id !== undefined);
      expect(ids).has.length(1);
      expect(ids).does.not.include(BonusCardName.LOBBYISTS);
      expect(bonusCardsInBonusDeck(marsBot)).does.not.include(BonusCardName.LOBBYISTS);
      expect(marsBot.bonusDeck.drawPile).has.length(bonusCards - 1);
    });

    it('deals no replacement when the dealt card is another one', () => {
      const {marsBot} = createAutomaGame();
      dealSetupCard(marsBot, BonusCardName.INVASIVE_SPECIES);
      const before = bonusCardsInActionDeck(marsBot);

      marsBot.setCorpAndSetup(getMarsBotCorp(CardName.INVENTRIX)!);

      expect(bonusCardsInActionDeck(marsBot)).to.have.members(before);
    });

    it('keeps the replacement across a reload', () => {
      const {game, marsBot} = createAutomaGame();
      dealSetupCard(marsBot, BonusCardName.LOBBYISTS);
      marsBot.setCorpAndSetup(getMarsBotCorp(CardName.INVENTRIX)!);
      const ids = bonusCardsInActionDeck(marsBot);

      const restored = Game.deserialize(game.serialize()).automaHooks!.marsBot;

      expect(bonusCardsInActionDeck(restored)).deep.eq(ids);
    });
  });

  it("moves a bonus card into UNMI's action deck from generation 2", () => {
    const {game, marsBot} = createAutomaGame();
    const corp = getMarsBotCorp(CardName.UNITED_NATIONS_MARS_INITIATIVE)!;
    marsBot.setCorpAndSetup(corp);
    const topBonusCard = marsBot.bonusDeck.drawPile[marsBot.bonusDeck.drawPile.length - 1];
    const bonusCards = marsBot.bonusDeck.drawPile.length;

    corp.beforeActionPhase!(marsBot);
    // The 3 project cards: UNMI keeps the setup bonus card out
    expect(marsBot.actionDeck.cards).has.length(3);

    game.generation = 2;
    corp.beforeActionPhase!(marsBot);

    expect(marsBot.actionDeck.cards).has.length(4);
    expect(marsBot.actionDeck.cards).includes(topBonusCard);
    expect(marsBot.bonusDeck.drawPile).has.length(bonusCards - 1);
    expect(marsBot.bonusDeck.discardPile).is.empty;
  });

  it("puts Tycho Magnetics' Interface Hyperlink at the bottom of the bonus deck", () => {
    const {marsBot} = createAutomaGame();
    // A shuffle would put the card on top with this random draw
    setMarsBotRandom(marsBot, new ConstRandom(0.99));

    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.TYCHO_MAGNETICS)!);

    // The top of the bonus deck is the end of the draw pile
    expect(marsBot.bonusDeck.drawPile[0].name).eq(BonusCardName.INTERFACE_HYPERLINK);
  });

  it("puts Phobolog's first 2 space cards in the bonus deck and discards the others it reveals", () => {
    const {game, marsBot} = createAutomaGame();
    const mine = new Mine();
    const asteroid = new Asteroid();
    const giantIceAsteroid = new GiantIceAsteroid();
    stackProjectDeck(game, [mine, asteroid, giantIceAsteroid]);
    const bonusCards = marsBot.bonusDeck.drawPile.length;

    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.PHOBOLOG)!);

    expect(marsBot.bonusDeck.drawPile).has.length(bonusCards + 2);
    expect(marsBot.bonusDeck.drawPile).to.include.members([asteroid, giantIceAsteroid]);
    expect(game.projectDeck.discardPile).to.include(mine);
  });

  it("puts a science card in Pharmacy Union's bonus deck", () => {
    const {game, marsBot} = createAutomaGame();
    const searchForLife = new SearchForLife();
    stackProjectDeck(game, [new Mine(), searchForLife]);

    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.PHARMACY_UNION)!);

    expect(marsBot.bonusDeck.drawPile).to.include(searchForLife);
    expect(bonusCardsInBonusDeck(marsBot)).does.not.include(BonusCardName.METEOR_SHOWER);
  });

  it("puts a microbe card in Splice's bonus deck", () => {
    const {game, marsBot} = createAutomaGame();
    const tardigrades = new Tardigrades();
    stackProjectDeck(game, [new Mine(), tardigrades]);

    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.SPLICE)!);

    expect(marsBot.bonusDeck.drawPile).to.include(tardigrades);
    expect(bonusCardsInBonusDeck(marsBot)).does.not.include(BonusCardName.RESEARCH_AND_DEVELOPMENT);
  });

  it('plays a project card drawn from the bonus deck like any other card', () => {
    const {game, marsBot} = createAutomaGame();
    const asteroid = new Asteroid();
    marsBot.bonusDeck.drawPile.push(asteroid);
    const spaceTrack = marsBot.marsBotBoard.tracks[1].position;

    marsBot.maybeDrawAndResolveBonusCard();

    expect(marsBot.marsBotBoard.tracks[1].position).is.greaterThan(spaceTrack);
    expect(marsBot.playedProjectCards).to.include(asteroid);
    expect(game.projectDeck.discardPile).to.not.include(asteroid);
    expect(marsBot.bonusDeck.discardPile).to.not.include(asteroid);
  });

  it('keeps project cards in the bonus deck across a reload', () => {
    const {game, marsBot} = createAutomaGame();
    marsBot.bonusDeck.drawPile.push(new Asteroid());
    marsBot.bonusDeck.discardPile.push(new Tardigrades());

    const restored = Game.deserialize(game.serialize()).automaHooks!.marsBot;

    const drawNames = marsBot.bonusDeck.drawPile.map((c) => c.name);
    const restoredDrawNames = restored.bonusDeck.drawPile.map((c) => c.name);
    const restoredDiscardNames = restored.bonusDeck.discardPile.map((c) => c.name);
    const drawClasses = marsBot.bonusDeck.drawPile.map((c) => c.constructor);
    const restoredDrawClasses = restored.bonusDeck.drawPile.map((c) => c.constructor);
    expect(restoredDrawNames).deep.eq(drawNames);
    expect(restoredDiscardNames).deep.eq([CardName.TARDIGRADES]);
    expect(restoredDrawClasses).deep.eq(drawClasses);
    expect(restored.bonusDeck.discardPile[0]).instanceOf(Tardigrades);
  });

  it('keeps the bonus cards of the action deck across a reload, each as its own class', () => {
    const {game, marsBot} = createAutomaGame();
    marsBot.actionDeck.cards = [
      MarsBotBonusCards.create(BonusCardName.DO_IT_RIGHT),
      new Asteroid(),
      MarsBotBonusCards.create(BonusCardName.OVERACHIEVEMENT),
    ];

    const restored = Game.deserialize(game.serialize()).automaHooks!.marsBot;

    const names = marsBot.actionDeck.cards.map((c) => c.name);
    const restoredNames = restored.actionDeck.cards.map((c) => c.name);
    const classes = marsBot.actionDeck.cards.map((c) => c.constructor);
    const restoredClasses = restored.actionDeck.cards.map((c) => c.constructor);
    expect(restoredNames).deep.eq(names);
    expect(restoredClasses).deep.eq(classes);
  });

  it('loads the bonus deck of an older save, which holds bonus cards by id, and plays on from it', () => {
    const {game, marsBot} = createAutomaGame({expansions: {venus: true, colonies: true}});
    const corporateCompetition = marsBot.bonusDeck.findAndRemove(BonusCardName.CORPORATE_COMPETITION)!;
    const invasiveSpecies = marsBot.bonusDeck.findAndRemove(BonusCardName.INVASIVE_SPECIES)!;
    marsBot.addBonusCardToBottomOfBonusDeck(BonusCardName.INTERFACE_HYPERLINK);
    marsBot.bonusDeck.discard(marsBot.bonusDeck.drawPile.pop()!, new Tardigrades());
    marsBot.bonusDeck.drawPile.push(new Asteroid(), invasiveSpecies);
    // MarsBot has no M€ for Corporate Competition, so it draws another bonus card
    marsBot.actionDeck.cards = [corporateCompetition];
    const serialized = game.serialize();
    const state = serialized.automaState!;
    delete (state as Partial<SerializedAutomaState>).bonusDeck;
    const legacyEntry = (c: MarsBotBonusDeckCard) => c instanceof MarsBotBonusCard ? LEGACY_BONUS_CARD_IDS[c.name] : c.name;
    state.bonusDeckDrawPile = marsBot.bonusDeck.drawPile.map(legacyEntry);
    state.bonusDeckDiscardPile = marsBot.bonusDeck.discardPile.map(legacyEntry);

    const restored = Game.deserialize(serialized).automaHooks!.marsBot;

    expect(restored.bonusDeck.drawPile).deep.eq(marsBot.bonusDeck.drawPile);
    expect(restored.bonusDeck.discardPile).deep.eq(marsBot.bonusDeck.discardPile);
    const drawClasses = marsBot.bonusDeck.drawPile.map((c) => c.constructor);
    const restoredDrawClasses = restored.bonusDeck.drawPile.map((c) => c.constructor);
    const discardClasses = marsBot.bonusDeck.discardPile.map((c) => c.constructor);
    const restoredDiscardClasses = restored.bonusDeck.discardPile.map((c) => c.constructor);
    expect(restoredDrawClasses).deep.eq(drawClasses);
    expect(restoredDiscardClasses).deep.eq(discardClasses);

    restored.takeTurn();

    const lastDiscarded = restored.bonusDeck.discardPile.slice(-2).map((c) => c.name);
    expect(restored.bonusDeck.drawPile.at(-1)?.name).eq(CardName.ASTEROID);
    expect(lastDiscarded).deep.eq([BonusCardName.INVASIVE_SPECIES, BonusCardName.CORPORATE_COMPETITION]);
  });

  it('lets the player add a microbe to the microbe card they play against Splice', () => {
    const {game, human, marsBot} = createAutomaGame();
    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.SPLICE)!);
    const botMegacredits = marsBot.megacredits;
    const tardigrades = new Tardigrades();

    human.playCard(tardigrades);
    runAllActions(game);
    const orOptions = cast(human.popWaitingFor(), OrOptions);
    orOptions.options[0].cb();
    runAllActions(game);

    expect(tardigrades.resourceCount).eq(1);
    expect(human.megaCredits).eq(0);
    expect(marsBot.megacredits).eq(botMegacredits + 2);
  });

  it('gives the player 2 M€ for a microbe card that holds no microbes against Splice', () => {
    const {game, human, marsBot} = createAutomaGame();
    marsBot.setCorpAndSetup(getMarsBotCorp(CardName.SPLICE)!);

    human.playCard(new IndustrialMicrobes());
    runAllActions(game);

    cast(human.popWaitingFor(), undefined);
    expect(human.megaCredits).eq(2);
  });

  it('marks the corporations that need an expansion', () => {
    const required = (name: CardName) => getMarsBotCorp(name)!.requiredExpansions;

    expect(required(CardName.VALLEY_TRUST)).deep.eq(['prelude']);
    expect(required(CardName.VIRON)).deep.eq(['venus', 'colonies']);
    expect(required(CardName.CELESTIC)).deep.eq(['venus', 'colonies']);
    expect(required(CardName.MORNING_STAR_INC)).deep.eq(['venus']);
    expect(required(CardName.APHRODITE)).deep.eq(['venus']);
    expect(required(CardName.ARIDOR)).deep.eq(['colonies']);
    expect(required(CardName.POSEIDON)).deep.eq(['colonies']);
    expect(required(CardName.STORMCRAFT_INCORPORATED)).deep.eq(['venus', 'colonies']);
    expect(required(CardName.SEPTUM_TRIBUS)).deep.eq(['turmoil']);
    expect(required(CardName.CREDICOR)).is.undefined;
  });

  it('never gives MarsBot a corporation whose expansion is out of play', () => {
    const {game} = createAutomaGame();
    const expansionCorps = [
      CardName.VALLEY_TRUST, CardName.VIRON, CardName.CELESTIC, CardName.MORNING_STAR_INC, CardName.APHRODITE,
      CardName.ARIDOR, CardName.POSEIDON, CardName.STORMCRAFT_INCORPORATED, CardName.SEPTUM_TRIBUS,
    ];

    for (let i = 0; i < 46; i++) {
      const rng = {next: () => 0, nextInt: (n: number) => i % n};
      const corp = MarsBotCorpResolver.selectCorp(CardName.CREDICOR, game.gameOptions, rng);
      expect(expansionCorps).does.not.include(corp.name);
    }
  });
});
