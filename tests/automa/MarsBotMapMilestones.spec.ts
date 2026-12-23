import {expect} from 'chai';
import {testGame, TestGameOptions} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {Game} from '../../src/server/Game';
import {IGame} from '../../src/server/IGame';
import {GameOptions} from '../../src/server/game/GameOptions';
import {MarsBot} from '../../src/server/automa/MarsBot';
import {MarsBotMilestoneAwardEval} from '../../src/server/automa/MarsBotMilestoneAwardEval';
import {THARSIS_MARSBOT_BOARD} from '../../src/server/automa/boards/TharsisMarsBot';
import {AutomaGameSetup} from '../../src/server/automa/AutomaGameSetup';
import {BonusCardName} from '../../src/common/automa/BonusCardName';
import {MarsBotBonusCards} from '../../src/server/automa/bonusCards/MarsBotBonusCards';
import {BoardName} from '../../src/common/boards/BoardName';
import {Tag} from '../../src/common/cards/Tag';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {SeededRandom} from '../../src/common/utils/Random';
import {getCandidates} from '../../src/server/ma/MilestoneAwardSelector';
import {milestoneManifest} from '../../src/server/milestones/Milestones';
import {awardManifest} from '../../src/server/awards/Awards';
import {MilestoneName} from '../../src/common/ma/MilestoneName';
import {AwardName} from '../../src/common/ma/AwardName';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {Space} from '../../src/server/boards/Space';
import {TileType} from '../../src/common/TileType';
import {IMilestone} from '../../src/server/milestones/IMilestone';
import {Diversifier} from '../../src/server/milestones/Diversifier';
import {RimSettler} from '../../src/server/milestones/RimSettler';
import {Metallurgist} from '../../src/server/milestones/Metallurgist';
import {Smith} from '../../src/server/milestones/Smith';
import {Trader} from '@/server/milestones/modular/Trader';
import {Coastguard} from '../../src/server/milestones/Irrigator';
import {LandSpecialist} from '../../src/server/milestones/arabiaTerra/LandSpecialist';
import {Engineer} from '../../src/server/milestones/modular/Engineer';
import {Farmer} from '../../src/server/milestones/modular/Farmer';
import {Fundraiser} from '../../src/server/milestones/modular/Fundraiser';
import {Planetologist} from '../../src/server/milestones/modular/Planetologist';
import {Merchant} from '../../src/server/milestones/modular/Merchant';
import {Pioneer} from '../../src/server/milestones/arabiaTerra/Pioneer';
import {Founder} from '../../src/server/awards/modular/Founder';
import {Traveller} from '../../src/server/awards/modular/Traveller';

// The Milestones & Awards expansion plays against the Tharsis board and its own rules.
const MODULAR: Partial<TestGameOptions> = {randomMA: RandomMAOptionType.UNLIMITED, modularMA: true};

function createGame(options: Partial<TestGameOptions>) {
  const [game, human] = testGame(1, {automa: true, ...options});
  return {game, human, marsBot: game.automaHooks!.marsBot};
}

function setTrack(marsBot: MarsBot, tag: Tag, position: number): void {
  marsBot.marsBotBoard.tracks[marsBot.marsBotBoard.tagToTrack[tag]!].position = position;
}

/** Resolves a bonus card the way a turn does, from the action deck. */
function resolveFromDeck(marsBot: MarsBot, id: BonusCardName): void {
  marsBot.actionDeck.playBonusCard(MarsBotBonusCards.create(id));
}

function claims(milestone: IMilestone, marsBot: MarsBot): boolean {
  return new MarsBotMilestoneAwardEval(marsBot).canClaimMilestone(milestone);
}

/** Puts `count` of the bot's greenery tiles next to one ocean. */
function placeTilesNextToOcean(game: ReturnType<typeof createGame>['game'], marsBot: MarsBot, count: number): void {
  const board = game.board;
  const emptyLand = (space: Space) => space.spaceType === SpaceType.LAND && space.tile === undefined;
  const ocean = board.spaces.find((space) =>
    space.spaceType === SpaceType.OCEAN && space.tile === undefined && board.getAdjacentSpaces(space).filter(emptyLand).length >= count)!;
  game.simpleAddTile(marsBot.player, ocean, {tileType: TileType.OCEAN});
  for (const space of board.getAdjacentSpaces(ocean).filter(emptyLand).slice(0, count)) {
    game.simpleAddTile(marsBot.player, space, {tileType: TileType.GREENERY});
  }
}

describe('MarsBot map milestones and awards', () => {
  describe('Hellas', () => {
    it('Rim Settler needs space 6 on the Jovian track', () => {
      const {marsBot} = createGame({boardName: BoardName.HELLAS});
      setTrack(marsBot, Tag.JOVIAN, 5);
      expect(claims(new RimSettler(), marsBot)).is.false;
      setTrack(marsBot, Tag.JOVIAN, 6);
      expect(claims(new RimSettler(), marsBot)).is.true;
    });

    it('Rim Settler with the modular milestones needs space 5 on the Energy track', () => {
      const {marsBot} = createGame({boardName: BoardName.HELLAS, ...MODULAR});
      setTrack(marsBot, Tag.POWER, 4);
      expect(claims(new RimSettler(), marsBot)).is.false;
      setTrack(marsBot, Tag.POWER, 5);
      expect(claims(new RimSettler(), marsBot)).is.true;
    });

    it('Diversifier needs space 3 on every track', () => {
      const {marsBot} = createGame({boardName: BoardName.HELLAS});
      const tracks = marsBot.marsBotBoard.tracks;
      tracks.forEach((track) => track.position = 3);
      expect(claims(new Diversifier(), marsBot)).is.true;
      tracks[2].position = 2;
      expect(claims(new Diversifier(), marsBot)).is.false;
    });

    it('Diversifier with Venus needs 7 of the 8 tracks at space 3', () => {
      const {marsBot} = createGame({boardName: BoardName.HELLAS, expansions: {venus: true}});
      const tracks = marsBot.marsBotBoard.tracks;
      expect(tracks).has.length(8);
      tracks.forEach((track) => track.position = 3);
      tracks[7].position = 0;
      expect(claims(new Diversifier(), marsBot)).is.true;
      tracks[2].position = 2;
      expect(claims(new Diversifier(), marsBot)).is.false;
    });
  });

  describe('Terra Cimmeria', () => {
    it('Financier (Fundraiser) needs space 10 on the Event track', () => {
      const {marsBot} = createGame({boardName: BoardName.TERRA_CIMMERIA});
      setTrack(marsBot, Tag.EVENT, 9);
      expect(claims(new Fundraiser(), marsBot)).is.false;
      setTrack(marsBot, Tag.EVENT, 10);
      expect(claims(new Fundraiser(), marsBot)).is.true;
    });

    it('Fundraiser with the modular milestones needs space 8 on the Event track', () => {
      const {marsBot} = createGame({boardName: BoardName.TERRA_CIMMERIA, ...MODULAR});
      setTrack(marsBot, Tag.EVENT, 7);
      expect(claims(new Fundraiser(), marsBot)).is.false;
      setTrack(marsBot, Tag.EVENT, 8);
      expect(claims(new Fundraiser(), marsBot)).is.true;
    });

    it('Planetologist adds the Earth and Venus tracks up to 5', () => {
      const {marsBot} = createGame({boardName: BoardName.TERRA_CIMMERIA, expansions: {venus: true}});
      setTrack(marsBot, Tag.EARTH, 3);
      setTrack(marsBot, Tag.VENUS, 1);
      expect(claims(new Planetologist(), marsBot)).is.false;
      setTrack(marsBot, Tag.VENUS, 2);
      expect(claims(new Planetologist(), marsBot)).is.true;
    });

    it('Planetologist with the modular milestones wants two tracks at space 3', () => {
      const {marsBot} = createGame({boardName: BoardName.TERRA_CIMMERIA, expansions: {venus: true}, ...MODULAR});
      setTrack(marsBot, Tag.EARTH, 4);
      setTrack(marsBot, Tag.VENUS, 2);
      expect(claims(new Planetologist(), marsBot)).is.false;
      setTrack(marsBot, Tag.POWER, 3);
      setTrack(marsBot, Tag.EARTH, 3);
      expect(claims(new Planetologist(), marsBot)).is.true;
    });

    it('Coast Guard stays at 3 tiles next to an ocean', () => {
      const {game, marsBot} = createGame({boardName: BoardName.TERRA_CIMMERIA});
      placeTilesNextToOcean(game, marsBot, 3);
      expect(claims(new Coastguard(), marsBot)).is.true;
    });

    it('Coastguard with the modular milestones needs 4 tiles next to an ocean', () => {
      const {game, marsBot} = createGame({boardName: BoardName.TERRA_CIMMERIA, ...MODULAR});
      placeTilesNextToOcean(game, marsBot, 3);
      expect(claims(new Coastguard(), marsBot)).is.false;
    });

    it('the Neural Instance tile is a special tile for MarsBot only', () => {
      const {game, human, marsBot} = createGame({boardName: BoardName.TERRA_CIMMERIA});
      const open = (space: Space) => space.spaceType === SpaceType.LAND && space.tile === undefined;
      const openNeighbors = (space: Space) => game.board.getAdjacentSpaces(space).filter(open);
      const center = game.board.spaces.find((space) => open(space) && openNeighbors(space).length >= 2)!;
      const [botNeighbor, humanNeighbor] = openNeighbors(center);
      game.simpleAddTile(marsBot.player, center, {tileType: TileType.NEURAL_INSTANCE});
      game.simpleAddTile(marsBot.player, botNeighbor, {tileType: TileType.GREENERY});
      game.simpleAddTile(human, humanNeighbor, {tileType: TileType.GREENERY});

      expect(new MarsBotMilestoneAwardEval(marsBot).awardScore(new Founder())).to.eq(1);
      expect(new Founder().getScore(human)).to.eq(0);
    });
  });

  describe('Utopia Planitia', () => {
    it('Specialist needs 3 destroyed bonus cards', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA});
      marsBot.actionDeck.destroyedBonusCards = 2;
      expect(claims(new LandSpecialist(), marsBot)).is.false;
      marsBot.actionDeck.destroyedBonusCards = 3;
      expect(claims(new LandSpecialist(), marsBot)).is.true;
    });

    it('counts a bonus card destroyed while resolving', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA});
      expect(marsBot.destroyedBonusCards).to.eq(0);

      resolveFromDeck(marsBot, BonusCardName.LOCAL_NEURAL_INSTANCE);

      expect(marsBot.destroyedBonusCards).to.eq(1);
    });

    it('does not count a bonus card a corporation resolves and removes in setup', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA});

      marsBot.resolveBonusCard(BonusCardName.LOCAL_NEURAL_INSTANCE);

      expect(marsBot.destroyedBonusCards).to.eq(0);
    });

    it('does not count a bonus card shuffled back into the bonus deck', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA});

      resolveFromDeck(marsBot, BonusCardName.BUILD_BUILD_BUILD);

      expect(marsBot.destroyedBonusCards).to.eq(0);
    });

    it('does not count a bonus card that stays in play', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA});

      resolveFromDeck(marsBot, BonusCardName.INVASIVE_SPECIES);

      expect(marsBot.destroyedBonusCards).to.eq(0);
    });

    it('the destroyed bonus card count survives a reload', () => {
      const {game, marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA});
      marsBot.actionDeck.destroyedBonusCards = 2;

      const restored = Game.deserialize(game.serialize());

      expect(restored.automaHooks!.marsBot.destroyedBonusCards).to.eq(2);
    });

    it('a fresh game starts without destroyed bonus cards', () => {
      const {game} = createGame({boardName: BoardName.UTOPIA_PLANITIA});

      expect(game.serialize().automaState?.destroyedBonusCards).is.undefined;
      expect(Game.deserialize(game.serialize()).automaHooks!.marsBot.destroyedBonusCards).to.eq(0);
    });

    it('Trader needs space 2 on the Energy, Earth and Venus tracks', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA, expansions: {venus: true}});
      setTrack(marsBot, Tag.POWER, 2);
      setTrack(marsBot, Tag.EARTH, 2);
      setTrack(marsBot, Tag.VENUS, 1);
      expect(claims(new Trader(), marsBot)).is.false;
      setTrack(marsBot, Tag.VENUS, 2);
      expect(claims(new Trader(), marsBot)).is.true;
    });

    it('Trader is swapped for a milestone MarsBot can play without Venus Next', () => {
      const {game} = createGame({boardName: BoardName.UTOPIA_PLANITIA});
      const names = game.milestones.map((milestone) => milestone.name);

      expect(names).has.length(5);
      expect(names).does.not.include('Trader');
      const kept = [names[0], names[1], names[3], names[4]];
      expect(kept).to.deep.eq(['Land Specialist', 'Pioneer', 'Smith', 'Researcher']);
      for (const name of names) {
        expect(AutomaGameSetup.supportsMilestone(name, game.gameOptions), name).is.true;
      }
    });

    it('Metallurgist (Smith) needs the Building and Space tracks to add up to 7', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA});
      setTrack(marsBot, Tag.BUILDING, 3);
      setTrack(marsBot, Tag.SPACE, 3);
      expect(claims(new Smith(), marsBot)).is.false;
      setTrack(marsBot, Tag.SPACE, 4);
      expect(claims(new Smith(), marsBot)).is.true;
    });

    it('Metallurgist with the modular milestones needs 9', () => {
      const {marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA, ...MODULAR});
      setTrack(marsBot, Tag.BUILDING, 4);
      setTrack(marsBot, Tag.SPACE, 4);
      expect(claims(new Metallurgist(), marsBot)).is.false;
      setTrack(marsBot, Tag.SPACE, 5);
      expect(claims(new Metallurgist(), marsBot)).is.true;
    });
  });

  describe('Vastitas Borealis', () => {
    it('Farmer needs space 6 on the Science/Microbe track', () => {
      const {marsBot} = createGame({boardName: BoardName.VASTITAS_BOREALIS});
      setTrack(marsBot, Tag.SCIENCE, 5);
      setTrack(marsBot, Tag.PLANT, 5);
      expect(claims(new Farmer(), marsBot)).is.false;
      setTrack(marsBot, Tag.SCIENCE, 6);
      expect(claims(new Farmer(), marsBot)).is.true;
    });

    it('Farmer needs space 6 on the Plant/Animal track', () => {
      const {marsBot} = createGame({boardName: BoardName.VASTITAS_BOREALIS});
      setTrack(marsBot, Tag.PLANT, 6);
      expect(claims(new Farmer(), marsBot)).is.true;
    });

    it('Farmer with the modular milestones needs space 7 on the bio track', () => {
      const {marsBot} = createGame({boardName: BoardName.VASTITAS_BOREALIS, ...MODULAR});
      setTrack(marsBot, Tag.PLANT, 6);
      expect(claims(new Farmer(), marsBot)).is.false;
      setTrack(marsBot, Tag.PLANT, 7);
      expect(claims(new Farmer(), marsBot)).is.true;
    });

    it('Engineer adds the Jovian/Earth and Energy/City tracks up to 10', () => {
      const {marsBot} = createGame({boardName: BoardName.VASTITAS_BOREALIS});
      setTrack(marsBot, Tag.POWER, 5);
      setTrack(marsBot, Tag.EARTH, 4);
      expect(claims(new Engineer(), marsBot)).is.false;
      setTrack(marsBot, Tag.JOVIAN, 5);
      expect(claims(new Engineer(), marsBot)).is.true;
    });

    it('Engineer with the modular milestones adds the Energy and Earth tracks', () => {
      const {marsBot} = createGame({boardName: BoardName.VASTITAS_BOREALIS, ...MODULAR});
      setTrack(marsBot, Tag.POWER, 5);
      setTrack(marsBot, Tag.EARTH, 4);
      expect(claims(new Engineer(), marsBot)).is.false;
      setTrack(marsBot, Tag.EARTH, 5);
      expect(claims(new Engineer(), marsBot)).is.true;
    });

    it('Traveller scores the Jovian/Earth track plus 5', () => {
      const {marsBot} = createGame({boardName: BoardName.VASTITAS_BOREALIS});
      setTrack(marsBot, Tag.EARTH, 3);
      expect(new MarsBotMilestoneAwardEval(marsBot).awardScore(new Traveller())).to.eq(8);
    });

    it('Traveller with the modular awards scores the higher of Earth and Jovian plus 5', () => {
      const {marsBot} = createGame({boardName: BoardName.VASTITAS_BOREALIS, ...MODULAR});
      setTrack(marsBot, Tag.EARTH, 3);
      setTrack(marsBot, Tag.JOVIAN, 6);
      expect(new MarsBotMilestoneAwardEval(marsBot).awardScore(new Traveller())).to.eq(11);
    });
  });

  describe('modular milestone filtering', () => {
    it('keeps Merchant without Venus Next, it needs no Venus track', () => {
      const names = (venus: boolean) => [new Merchant(), new Planetologist(), new Trader()]
        .map((m) => m.name)
        .filter((name) => AutomaGameSetup.supportsMilestone(name, {expansions: {venus}} as GameOptions));
      expect(names(false)).to.deep.eq(['Merchant']);
      expect(names(true)).to.deep.eq(['Merchant', 'Planetologist', 'Trader']);
    });
  });

  describe("map sets MarsBot can't play in full", () => {
    const milestoneNames = (game: IGame) => game.milestones.map((milestone) => milestone.name);

    function newUtopiaGame(seed: number): IGame {
      const player = TestPlayer.BLUE.newPlayer();
      return Game.newInstance('game-id', [player], player.id, 'spectator-id', {automa: true, boardName: BoardName.UTOPIA_PLANITIA}, new SeededRandom(seed));
    }

    it('Terra Cimmeria swaps Planetologist without Venus Next', () => {
      const {game} = createGame({boardName: BoardName.TERRA_CIMMERIA});
      const names = milestoneNames(game);

      expect(names).has.length(5);
      expect(names).does.not.include('Planetologist');
      expect(names.slice(1)).to.deep.eq(['Architect', 'Coastguard', 'C. Forester', 'Fundraiser']);
      expect(AutomaGameSetup.supportsMilestone(names[0], game.gameOptions), names[0]).is.true;
    });

    for (const boardName of [BoardName.UTOPIA_PLANITIA, BoardName.TERRA_CIMMERIA]) {
      it('swaps nothing with Venus Next: ' + boardName, () => {
        const {game} = createGame({boardName, expansions: {venus: true}});

        const awardNames = game.awards.map((award) => award.name);
        const expectedMilestones = [...milestoneManifest.boards[boardName], 'Hoverlord'];
        const expectedAwards = [...awardManifest.boards[boardName], 'Venuphile'];

        expect(milestoneNames(game)).to.deep.eq(expectedMilestones);
        expect(awardNames).to.deep.eq(expectedAwards);
      });
    }

    it('draws the same replacement from the same seed', () => {
      const replacements = new Set<MilestoneName>();
      for (const seed of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
        const first = milestoneNames(newUtopiaGame(seed));
        const second = milestoneNames(newUtopiaGame(seed));

        expect(first, `seed ${seed}`).to.deep.eq(second);
        replacements.add(first[2]);
      }
      expect(replacements.size).is.greaterThan(1);
    });

    it('loads a save with 4 milestones unchanged', () => {
      const serialized = createGame({boardName: BoardName.UTOPIA_PLANITIA}).game.serialize();
      // A game created before the swap kept only the milestones MarsBot could play
      serialized.milestones = ['Land Specialist', 'Pioneer', 'Smith', 'Researcher'];

      const loaded = Game.deserialize(serialized);

      expect(milestoneNames(loaded)).to.deep.eq(['Land Specialist', 'Pioneer', 'Smith', 'Researcher']);
      expect(loaded.serialize().milestones).to.deep.eq(['Land Specialist', 'Pioneer', 'Smith', 'Researcher']);
    });
  });

  // Our reading: random milestones and awards deal only those the automa rules support
  describe('random milestones and awards', () => {
    const RANDOM_OPTIONS: Partial<TestGameOptions> = {
      automa: true, randomMA: RandomMAOptionType.UNLIMITED, includeFanMA: true, expansions: {venus: true},
    };

    it('keeps the ones the automa rules cover', () => {
      const [game] = testGame(1, RANDOM_OPTIONS);
      const [milestones, awards] = getCandidates(game.gameOptions);

      expect(milestones).to.include.members(['Terraformer', 'Polar Explorer', 'Hoverlord']);
      expect(awards).to.include.members(['Landlord', 'Desert Settler', 'Venuphile']);
    });

    for (const name of ['Minimalist', 'Tropicalist', 'Economizer', 'Capitalist', 'Merchant3']) {
      it('leaves out a milestone the automa rules do not cover: ' + name, () => {
        const [game] = testGame(1, RANDOM_OPTIONS);
        const [milestones] = getCandidates(game.gameOptions);

        expect(milestones).to.not.include(name);
      });
    }

    for (const name of ['Curator', 'Tourist', 'Urbanist', 'Warmonger', 'Innovator', 'Physicist']) {
      it('leaves out an award the automa rules do not cover: ' + name, () => {
        const [game] = testGame(1, RANDOM_OPTIONS);
        const [, awards] = getCandidates(game.gameOptions);

        expect(awards).to.not.include(name);
      });
    }

    const ALL_EXPANSIONS = {expansions: {venus: true, turmoil: true}} as GameOptions;

    it('supports exactly the milestones and awards rulebook C gives MarsBot a rule for', () => {
      const milestones = (Object.keys(milestoneManifest.all) as Array<MilestoneName>)
        .filter((name) => AutomaGameSetup.supportsMilestone(name, ALL_EXPANSIONS));
      const awards = (Object.keys(awardManifest.all) as Array<AwardName>)
        .filter((name) => AutomaGameSetup.supportsAward(name, ALL_EXPANSIONS));

      expect(milestones).to.have.members([
        'Agronomist', 'Architect', 'Briber', 'Builder', 'Builder7', 'C. Forester', 'Coastguard', 'Diversifier',
        'Ecologist', 'Energizer', 'Engineer', 'Farmer', 'Fundraiser', 'Gardener', 'Generalist', 'Geologist',
        'Hoverlord', 'Hydrologist', 'Land Specialist', 'Landshaper', 'Legend', 'Legend4', 'Lobbyist', 'Mayor',
        'Merchant', 'Metallurgist', 'Philantropist', 'Pioneer', 'Planetologist', 'Planner',
        'Polar Explorer', 'Producer', 'Researcher', 'Rim Settler', 'Smith', 'Spacefarer', 'Specialist', 'Sponsor',
        'Tactician', 'Tactician4', 'Terraformer', 'Terran', 'Thawer', 'Trader', 'Tycoon', 'Tycoon10',
        'V. Spacefarer',
      ]);
      expect(awards).to.have.members([
        'A. Zoologist', 'Administrator', 'Banker', 'Benefactor', 'Biologist', 'Blacksmith', 'Botanist', 'Celebrity',
        'Collector', 'Constructor', 'Contractor', 'Cultivator', 'Desert Settler', 'Electrician',
        'Estate Dealer', 'Excentric', 'Forecaster', 'Founder', 'Highlander', 'Incorporator', 'Industrialist',
        'Investor', 'Landlord', 'Landscaper', 'Magnate', 'Manufacturer', 'Metropolist', 'Miner', 'Mogul',
        'Politician', 'Promoter', 'Scientist', 'Space Baron', 'Suburbian', 'Thermalist', 'Traveller', 'Venuphile',
        'Visionary',
      ]);
    });

    it('does not support a new milestone or award just because it can be dealt at random', () => {
      const milestones = milestoneManifest.all as Record<string, unknown>;
      const awards = awardManifest.all as Record<string, unknown>;
      milestones['New Milestone'] = {...milestoneManifest.all['Mayor'], random: 'both'};
      awards['New Award'] = {...awardManifest.all['Landlord'], random: 'both'};
      try {
        expect(AutomaGameSetup.supportsMilestone('New Milestone' as MilestoneName, ALL_EXPANSIONS)).is.false;
        expect(AutomaGameSetup.supportsAward('New Award' as AwardName, ALL_EXPANSIONS)).is.false;
      } finally {
        delete milestones['New Milestone'];
        delete awards['New Award'];
      }
    });

    for (const modularMA of [false, true]) {
      it('still deals 5 of each, all supported: ' + JSON.stringify({modularMA}), () => {
        for (let i = 0; i < 10; i++) {
          const [game] = testGame(1, {automa: true, randomMA: RandomMAOptionType.UNLIMITED, includeFanMA: true, modularMA});
          expect(game.milestones, `modular ${modularMA}`).has.length(5);
          expect(game.awards, `modular ${modularMA}`).has.length(5);
          for (const milestone of game.milestones) {
            expect(AutomaGameSetup.supportsMilestone(milestone.name, game.gameOptions), milestone.name).is.true;
          }
          for (const award of game.awards) {
            expect(AutomaGameSetup.supportsAward(award.name, game.gameOptions), award.name).is.true;
          }
        }
      });
    }
  });

  describe('map sets', () => {
    it("random milestones and awards still use the map rule of the map's own milestone", () => {
      const {marsBot} = createGame({boardName: BoardName.HELLAS, randomMA: RandomMAOptionType.UNLIMITED});
      setTrack(marsBot, Tag.JOVIAN, 6);
      expect(claims(new RimSettler(), marsBot)).is.true;
      setTrack(marsBot, Tag.JOVIAN, 5);
      expect(claims(new RimSettler(), marsBot)).is.false;
    });

    it('random milestones from another map use the generic rule', () => {
      const {marsBot} = createGame({boardName: BoardName.HELLAS, randomMA: RandomMAOptionType.UNLIMITED});
      setTrack(marsBot, Tag.EVENT, 8);
      expect(claims(new Fundraiser(), marsBot)).is.true;
    });

    it('modular games play the Tharsis board', () => {
      const {marsBot} = createGame({boardName: BoardName.HELLAS, ...MODULAR});

      expect(marsBot.marsBotBoard.tracks.map((track) => track.definition)).deep.eq(THARSIS_MARSBOT_BOARD);
    });
  });

  describe('Amazonis Planitia', () => {
    it("deals the map's own milestones and awards without swapping any", () => {
      const {game} = createGame({boardName: BoardName.AMAZONIS_PLANITIA, expansions: {turmoil: true, colonies: true}});
      const milestones = game.milestones.map((milestone) => milestone.name);
      const awards = game.awards.map((award) => award.name);

      expect(milestones).to.deep.eq(['Terran', 'Landshaper', 'Merchant3', 'Sponsor', 'Lobbyist']);
      expect(awards).to.deep.eq(['Collector', 'Innovator', 'Constructor', 'Manufacturer', 'Physicist']);
    });

    for (const run of [
      {boardName: BoardName.AMAZONIS_PLANITIA, modularMA: false, expected: true},
      {boardName: BoardName.THARSIS, modularMA: false, expected: false},
      {boardName: BoardName.AMAZONIS_PLANITIA, modularMA: true, expected: false},
    ]) {
      it('supports Merchant3, Innovator and Physicist only in a game on the map without the modular milestones: ' + JSON.stringify(run), () => {
        const options = {
          boardName: run.boardName, modularMA: run.modularMA, expansions: {venus: true, turmoil: true},
        } as GameOptions;

        expect(AutomaGameSetup.supportsMilestone('Merchant3', options)).eq(run.expected);
        expect(AutomaGameSetup.supportsAward('Innovator', options)).eq(run.expected);
        expect(AutomaGameSetup.supportsAward('Physicist', options)).eq(run.expected);
      });
    }
  });

  describe('Pioneer colony cubes', () => {
    /** Deals `Pioneer` as the only milestone and reruns the cube setup. */
    function dealPioneer(game: IGame, marsBot: MarsBot): void {
      game.milestones = [new Pioneer()];
      game.awards = [];
      marsBot.hasColonyCubes = false;
      marsBot.colonyCubePositions = new Set();
      AutomaGameSetup['placeColonyCubes'](game, marsBot);
    }

    it("Utopia Planitia's own Pioneer places no colony cubes", () => {
      const {game, marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA, expansions: {colonies: true}});
      expect(game.milestones.map((m) => m.name)).to.include('Pioneer');
      expect(marsBot.hasColonyCubes).is.false;
    });

    it('the modular Pioneer places colony cubes', () => {
      const {game, marsBot} = createGame({boardName: BoardName.UTOPIA_PLANITIA, ...MODULAR, expansions: {colonies: true}});
      dealPioneer(game, marsBot);
      expect(marsBot.hasColonyCubes).is.true;
      expect(marsBot.colonyCubePositions.size).to.eq(3);
    });

    it('Pioneer dealt at random on another map places colony cubes', () => {
      const {game, marsBot} = createGame({boardName: BoardName.THARSIS, randomMA: RandomMAOptionType.LIMITED, expansions: {colonies: true}});
      dealPioneer(game, marsBot);
      expect(marsBot.hasColonyCubes).is.true;
    });

    it('places no colony cubes without Colonies', () => {
      const {game, marsBot} = createGame({boardName: BoardName.THARSIS});
      dealPioneer(game, marsBot);
      expect(marsBot.hasColonyCubes).is.false;
    });
  });
});
