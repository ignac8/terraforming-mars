import {expect} from 'chai';
import {ColonyName} from '@/common/colonies/ColonyName';
import {PartyName} from '@/common/turmoil/PartyName';
import {MarsBotShippingBoard} from '@/server/automa/colonies/MarsBotShippingBoard';
import {MarsBotColonyPlacer} from '@/server/automa/colonies/MarsBotColonyPlacer';
import {Poseidon} from '@/server/cards/colonies/Poseidon';
import {ColonyDeserializer} from '@/server/colonies/ColonyDeserializer';
import {Luna} from '@/server/colonies/Luna';
import {testGame} from '../../TestGame';
import {setRulingParty} from '../../TestingUtils';
import {fakeMarsBot} from '../FakeMarsBot';
import {recordingMarsBot} from '../corps/RecordingMarsBot';
import {fakeCard} from '../../TestingUtils';
import {MarsBot} from '../../../src/server/automa/MarsBot';
import {Europa} from '../../../src/server/colonies/Europa';
import {Titan} from '../../../src/server/colonies/Titan';
import {Ceres} from '../../../src/server/colonies/Ceres';
import {BoardName} from '../../../src/common/boards/BoardName';
import {Tag} from '../../../src/common/cards/Tag';

function setup() {
  const [game, human] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}});
  const botPlayer = game.marsBotPlayer!;
  const notices: Array<string> = [];
  const {marsBot, calls} = recordingMarsBot({
    game,
    player: botPlayer,
    humanPlayer: human,
    shippingBoard: new MarsBotShippingBoard(fakeMarsBot({game})),
    notifyColonyPlaced: () => notices.push('notifyColonyPlaced()'),
  });
  return {game, human, botPlayer, marsBot, calls, notices, placer: new MarsBotColonyPlacer(marsBot)};
}

function getMarsBot(game: ReturnType<typeof testGame>[0]): MarsBot {
  return game.marsBot!;
}

describe('MarsBotColonyPlacer', () => {
  it('picks a tile MarsBot can build on, and ignores the ruling policy', () => {
    const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true, turmoil: true}});
    const botPlayer = game.marsBotPlayer!;
    const {marsBot} = recordingMarsBot({game, player: botPlayer});
    const luna = new Luna();
    luna.colonies = [botPlayer.id];
    const europa = new Europa();
    game.colonies = [luna, europa];
    setRulingParty(game, PartyName.REDS);

    expect(new MarsBotColonyPlacer(marsBot).selectColony()).eq(europa);
  });

  for (const run of [
    {colonyName: ColonyName.LUNA, expected: {stored: 2, calls: []}},
    {colonyName: ColonyName.EUROPA, expected: {stored: 0, calls: ['placeOcean()']}},
    {colonyName: ColonyName.TITAN, expected: {stored: 0, calls: ['addFloaters(2)']}},
  ] as const) {
    it("builds a colony and takes MarsBot's reward instead of the tile's: " + JSON.stringify(run), () => {
      const {game, botPlayer, marsBot, calls, placer} = setup();
      const colony = ColonyDeserializer.deserialize(run.colonyName)!;
      const queued = game.deferredActions.length;

      placer.place(colony);

      expect(colony.colonies).deep.eq([botPlayer.id]);
      expect(botPlayer.production.megacredits).eq(0);
      expect(game.deferredActions.length).eq(queued);
      expect(marsBot.shippingBoard.get(run.colonyName)).eq(run.expected.stored);
      expect(calls).deep.eq(run.expected.calls);
    });
  }

  it("moves the colony track up and tells MarsBot's corp and the player's cards", () => {
    const {human, notices, placer} = setup();
    human.playedCards.push(new Poseidon());
    const luna = new Luna();
    luna.colonies = [human.id];
    const production = human.production.megacredits;

    placer.place(luna);

    expect(luna.trackPosition).eq(2);
    expect(notices).deep.eq(['notifyColonyPlaced()']);
    expect(human.production.megacredits - production).eq(1);
  });

  describe('selectColony', () => {
    it('uses card cost to index into eligible colonies', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const luna = new Luna();
      const ceres = new Ceres();
      game.colonies = [luna, ceres];

      // Draw a project card with known cost from the test deck
      const drawnCard = game.projectDeck.drawN(game, 1)[0];
      // Put the card back so `selectColony` draws it.
      game.projectDeck.drawPile.push(drawnCard);

      const colony = new MarsBotColonyPlacer(marsBot).selectColony();
      const expectedColony = [luna, ceres][(drawnCard.cost - 1) % 2];
      expect(colony).to.eq(expectedColony);
    });

    it('discards the revealed card', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      game.colonies = [new Luna()];
      const discardBefore = game.projectDeck.discardPile.length;
      new MarsBotColonyPlacer(marsBot).selectColony();
      expect(game.projectDeck.discardPile.length).to.eq(discardBefore + 1);
    });

    it('returns undefined if no eligible colonies', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      game.colonies = []; // No colonies in game
      const colony = new MarsBotColonyPlacer(marsBot).selectColony();
      expect(colony).to.be.undefined;
    });

    it('handles 0-cost card without returning undefined (negative modulo fix)', () => {
      // JS: (0 - 1) % N = -1, so ((0-1) % N + N) % N = N-1 (last tile)
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const luna = new Luna();
      const ceres = new Ceres();
      game.colonies = [luna, ceres];
      // Inject a 0-cost card at the front of the draw pile
      game.projectDeck.drawPile.unshift(fakeCard({cost: 0}));
      // Should NOT return undefined — 0-cost maps to last tile (index N-1 = 1 = ceres)
      const selected = new MarsBotColonyPlacer(marsBot).selectColony();
      expect(selected).to.not.be.undefined;
      expect(selected!.name).to.eq(ColonyName.CERES); // (0-1+2)%2 = 1 = ceres
    });
  });

  describe('place', () => {
    it('adds MarsBot to colony.colonies array', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const luna = new Luna();
      game.colonies = [luna];
      new MarsBotColonyPlacer(marsBot).place(luna);
      expect(luna.colonies).to.include(marsBot.player.id);
    });

    it('adds 2 resources to shipping board instead of printed reward (rulebook C, p.5)', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const luna = new Luna();
      game.colonies = [luna];
      new MarsBotColonyPlacer(marsBot).place(luna);
      expect(marsBot.shippingBoard.get(ColonyName.LUNA)).to.eq(2);
    });

    it('updates trackPosition if colonies.length exceeds it', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const luna = new Luna();
      luna.trackPosition = 1;
      luna.colonies = ['phuman-id']; // 1 colony already
      game.colonies = [luna];
      new MarsBotColonyPlacer(marsBot).place(luna);
      expect(luna.trackPosition).to.be.at.least(luna.colonies.length);
    });
  });

  describe('Europa special case (rulebook C, p.5)', () => {
    it('places ocean tile instead of 2 resources', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const europa = new Europa();
      game.colonies = [europa];
      const oceansBefore = game.board.getOceanSpaces().length;
      new MarsBotColonyPlacer(marsBot).place(europa);
      expect(game.board.getOceanSpaces().length).to.eq(oceansBefore + 1);
      expect(marsBot.shippingBoard.get(ColonyName.EUROPA)).to.eq(0); // No storage
    });

    it('reveals one project card to break a tie between ocean spaces', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const europa = new Europa();
      game.colonies = [europa];
      game.projectDeck.discardPile.length = 0;
      new MarsBotColonyPlacer(marsBot).place(europa);
      expect(game.projectDeck.discardPile).has.length(1);
    });

    it('adds MarsBot to Europa colonies', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const europa = new Europa();
      game.colonies = [europa];
      new MarsBotColonyPlacer(marsBot).place(europa);
      expect(europa.colonies).to.include(marsBot.player.id);
    });

    it('places the colony and takes a failed action if ocean maxed', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const europa = new Europa();
      game.colonies = [europa];
      // Max all oceans
      while (game.canAddOcean()) {
        marsBot.turnResolver.placeOcean();
      }
      const mcBefore = marsBot.megacredits;
      new MarsBotColonyPlacer(marsBot).place(europa);
      // Should be a failed action (gains MC)
      expect(marsBot.megacredits).to.be.greaterThan(mcBefore);
      expect(europa.colonies).to.include(marsBot.player.id);
    });
  });

  describe('Titan special case (rulebook C, p.5)', () => {
    it('without Venus Next: adds 2 to Titan storage', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const titan = new Titan();
      game.colonies = [titan];
      new MarsBotColonyPlacer(marsBot).place(titan);
      expect(marsBot.shippingBoard.get(ColonyName.TITAN)).to.eq(2);
    });

    it('with Venus Next: adds 2 floaters to floaters', () => {
      const [game] = testGame(1, {
        automa: {enabled: true},
        expansions: {colonies: true, venus: true},
        boardName: BoardName.THARSIS,
      });
      const marsBot = getMarsBot(game);
      const titan = new Titan();
      game.colonies = [titan];
      const floatersBefore = marsBot.floaters;
      new MarsBotColonyPlacer(marsBot).place(titan);
      expect(marsBot.floaters).to.eq(floatersBefore + 2);
    });

    it('Titan storage overflow does NOT advance any track (rulebook C, p.5)', () => {
      const [game] = testGame(1, {automa: {enabled: true}, expansions: {colonies: true}, boardName: BoardName.THARSIS});
      const marsBot = getMarsBot(game);
      const titan = new Titan();
      game.colonies = [titan, new Luna()];
      // Add enough Titan floaters to hit overflow threshold
      marsBot.shippingBoard.add(ColonyName.TITAN, 3);
      const plantIdx = marsBot.marsBotBoard.tagToTrack[Tag.PLANT]!;
      const plantBefore = marsBot.marsBotBoard.tracks[plantIdx].position;
      new MarsBotColonyPlacer(marsBot).place(titan); // 3 + 2 reaches the overflow of 5, which Titan is exempt from (rulebook C, p.4)
      expect(marsBot.marsBotBoard.tracks[plantIdx].position).to.eq(plantBefore); // No overflow
    });
  });
});
