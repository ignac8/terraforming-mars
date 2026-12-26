import {expect} from 'chai';
import {Goals} from '@/server/bot/Goals';
import {MIND} from '@/server/bot/Mind';
import {View} from '@/server/bot/View';
import {awardManifest} from '@/server/awards/Awards';
import {newCard} from '@/server/createCard';
import {ICard} from '@/server/cards/ICard';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {AwardName} from '@/common/ma/AwardName';
import {TileType} from '@/common/TileType';
import {testGame} from '../TestGame';

describe('Goals', () => {
  const card = (name: CardName) => (goals: Goals) => goals.card(newCard(name) as ICard);

  // Milestones and unfunded awards are left out, so that only the funded one counts
  for (const run of [
    {award: 'Scientist', what: 'a science tag', play: card(CardName.RESEARCH), expected: true},
    {award: 'Scientist', what: 'a building tag', play: card(CardName.MINE), expected: false},
    {award: 'Celebrity', what: 'a dear card', play: card(CardName.AI_CENTRAL), expected: true},
    {award: 'Celebrity', what: 'a dear event', play: card(CardName.COMET), expected: false},
    {award: 'Banker', what: 'M€ production', play: (goals: Goals) => goals.production('megacredits', 1), expected: true},
    {award: 'Banker', what: 'steel production', play: (goals: Goals) => goals.production('steel', 1), expected: false},
    {award: 'Benefactor', what: 'the terraform rating', play: (goals: Goals) => goals.rating(1), expected: true},
    {award: 'Landlord', what: 'the terraform rating', play: (goals: Goals) => goals.rating(1), expected: false},
  ] as const) {
    it(`sees what ${run.what} brings for ${run.award}`, () => {
      const [game, player, player2] = testGame(3);
      const award = awardManifest.createOrThrow(run.award);
      game.milestones = [];
      game.awards = [award];
      game.fundedAwards = [{award, player: player2}];

      expect(run.play(new Goals(new View(player, MIND))) > 0).eq(run.expected);
    });
  }

  for (const run of [
    {award: 'Landlord', expected: {greenery: true, city: true}},
    {award: 'Cultivator', expected: {greenery: true, city: false}},
  ] as ReadonlyArray<{award: AwardName, expected: {greenery: boolean, city: boolean}}>) {
    it(`sees what a tile brings for ${run.award} next to tiles that are there`, () => {
      const [game, player] = testGame(3);
      const award = awardManifest.createOrThrow(run.award);
      game.milestones = [];
      game.awards = [award];
      const [first, second] = game.board.getAvailableSpacesOnLand(player);
      game.simpleAddTile(player, first, {tileType: TileType.GREENERY});
      const goals = new Goals(new View(player, MIND));

      expect(goals.tile(second, TileType.GREENERY) > 0).eq(run.expected.greenery);
      expect(goals.tile(second, TileType.CITY) > 0).eq(run.expected.city);
    });
  }

  it('gives the same worth whatever it was asked before', () => {
    const [game, player] = testGame(3);
    const [space, other] = game.board.getAvailableSpacesOnLand(player);
    const questions: ReadonlyArray<(goals: Goals) => number> = [
      card(CardName.MINE),
      card(CardName.RESEARCH),
      (goals) => goals.production('megacredits', 1),
      (goals) => goals.production('megacredits', 2),
      (goals) => goals.rating(1),
      (goals) => goals.rating(2),
      (goals) => goals.tile(space, TileType.CITY),
      (goals) => goals.tile(other, TileType.CITY),
    ];
    const goals = new Goals(new View(player, MIND));

    expect(questions.map((ask) => ask(goals))).deep.eq(questions.map((ask) => ask(new Goals(new View(player, MIND)))));
  });

  it('counts a step close to a milestone more', () => {
    const [game, player] = testGame(3, {boardName: BoardName.HELLAS});
    game.awards = [];
    const step = (energy: number) => {
      player.production.override({energy});
      return new Goals(new View(player, MIND)).production('energy', 1);
    };
    expect(step(5)).greaterThan(step(3));
    expect(step(6)).eq(0);
  });

  it('leaves the game alone when a score throws', () => {
    const [game, player] = testGame(3);
    const award = awardManifest.createOrThrow('Landlord');
    game.awards = [award];
    const space = game.board.getAvailableSpacesOnLand(player)[0];
    const before = JSON.stringify(game.serialize());
    const goals = new Goals(new View(player, MIND));
    award.getScore = () => {
      throw new Error('no score');
    };

    expect(() => goals.card(newCard(CardName.MINE) as ICard)).to.throw('no score');
    expect(() => goals.production('steel', 1)).to.throw('no score');
    expect(() => goals.rating(1)).to.throw('no score');
    expect(() => goals.tile(space, TileType.CITY)).to.throw('no score');
    expect(JSON.stringify(game.serialize())).eq(before);
  });
});
