import {expect} from 'chai';
import {BonusCardName} from '@/common/automa/BonusCardName';
import {Tag} from '@/common/cards/Tag';
import {Phase} from '@/common/Phase';
import {SeededRandom} from '@/common/utils/Random';
import {MarsBot} from '@/server/automa/MarsBot';
import {THARSIS_MARSBOT_BOARD} from '@/server/automa/boards/TharsisMarsBot';
import {MarsBotBonusCards} from '@/server/automa/bonusCards/MarsBotBonusCards';
import {EcoLineMarsBot} from '@/server/automa/corps/base/EcoLineMarsBot';
import {HelionMarsBot} from '@/server/automa/corps/base/HelionMarsBot';
import {MiningGuildMarsBot} from '@/server/automa/corps/base/MiningGuildMarsBot';
import {SaturnSystemsMarsBot} from '@/server/automa/corps/base/SaturnSystemsMarsBot';
import {TeractorMarsBot} from '@/server/automa/corps/base/TeractorMarsBot';
import {ThorgateMarsBot} from '@/server/automa/corps/base/ThorgateMarsBot';
import {AridorMarsBot} from '@/server/automa/corps/colonies/AridorMarsBot';
import {ArklightMarsBot} from '@/server/automa/corps/colonies/ArklightMarsBot';
import {EcotecMarsBot} from '@/server/automa/corps/prelude2/EcotecMarsBot';
import {PoseidonMarsBot} from '@/server/automa/corps/colonies/PoseidonMarsBot';
import {NirgalEnterprisesMarsBot} from '@/server/automa/corps/prelude2/NirgalEnterprisesMarsBot';
import {LakefrontResortsMarsBot} from '@/server/automa/corps/turmoil/LakefrontResortsMarsBot';
import {PristarMarsBot} from '@/server/automa/corps/turmoil/PristarMarsBot';
import {SeptumTribusMarsBot} from '@/server/automa/corps/turmoil/SeptumTribusMarsBot';
import {CelesticMarsBot} from '@/server/automa/corps/venusNext/CelesticMarsBot';
import {ManutechMarsBot} from '@/server/automa/corps/venusNext/ManutechMarsBot';
import {VironMarsBot} from '@/server/automa/corps/venusNext/VironMarsBot';
import {Landlord} from '@/server/awards/Landlord';
import {DevelopmentCenter} from '@/server/cards/base/DevelopmentCenter';
import {Splice} from '@/server/cards/promo/Splice';
import {TestGameOptions, testGame} from '../../TestGame';
import {fakeCard, runAllActions} from '../../TestingUtils';
import {TRACK} from './RecordingMarsBot';
import {setTrack} from '../FakeMarsBot';

describe('MarsBotCorpResolver', () => {
  function newMarsBot(options: Partial<TestGameOptions> = {}): MarsBot {
    const [game] = testGame(1, {automa: true, ...options});
    return new MarsBot(game, THARSIS_MARSBOT_BOARD, new SeededRandom(0));
  }

  function advance(marsBot: MarsBot, trackIndex: number, steps: number) {
    for (let i = 0; i < steps; i++) {
      marsBot.advanceTrack(trackIndex);
    }
  }

  it('runs the setup box, then shows the corp its starting tags', () => {
    const marsBot = newMarsBot();

    marsBot.setCorpAndSetup(new EcotecMarsBot());

    expect(marsBot.getCorpState('plantResources')).eq(3); // 2 from the setup box, 1 for the Plant tag
  });

  it('resolves the starting tags on its tracks and for the corp', () => {
    const marsBot = newMarsBot();

    marsBot.setCorpAndSetup(new SaturnSystemsMarsBot());

    expect(marsBot.marsBotBoard.tracks[TRACK.space].position).eq(4); // 3 tags, and the advance icon on space 1
    expect(marsBot.marsBotBoard.tracks[TRACK.event].position).eq(2);
  });

  it('shows the starting tags to the player\'s cards', () => {
    const marsBot = newMarsBot({expansions: {venus: true}});
    marsBot.humanPlayer.playedCards.push(new Splice());
    const megaCredits = marsBot.humanPlayer.megaCredits;

    marsBot.setCorpAndSetup(new VironMarsBot());
    runAllActions(marsBot.game);

    expect(marsBot.humanPlayer.megaCredits).eq(megaCredits + 2);
  });

  it('tells the corp about each tag it resolves', () => {
    const marsBot = newMarsBot();
    marsBot.setCorpAndSetup(new ArklightMarsBot());
    const megacredits = marsBot.megacredits;

    marsBot.resolveProjectCard(fakeCard({tags: [Tag.PLANT]}));

    expect(marsBot.megacredits).eq(megacredits + 2);
  });

  it('tells the corp about a project card, and counts the corp\'s VP', () => {
    const marsBot = newMarsBot({expansions: {venus: true}});
    marsBot.setCorpAndSetup(new VironMarsBot());

    marsBot.resolveProjectCard(new DevelopmentCenter());

    expect(marsBot.corpVictoryPoints()).eq(1);
  });

  it('leaves the icon under a cube unresolved when the cube replaces it', () => {
    const marsBot = newMarsBot();
    marsBot.setCorpAndSetup(new HelionMarsBot());

    advance(marsBot, TRACK.building, 6);

    expect(marsBot.playedProjectCards).has.length(1); // the card the cube draws
    expect(marsBot.game.getTemperature()).eq(-30);
  });

  for (const run of [
    {corp: new HelionMarsBot(), position: 3, expected: {temperature: 0, megacredits: 0}},
    {corp: new TeractorMarsBot(), position: 1, expected: {temperature: 0, megacredits: 2}},
  ] as const) {
    it(`triggers a cube again on a later advance only when the corp says so, ${run.corp.name}`, () => {
      const marsBot = newMarsBot();
      marsBot.setCorpAndSetup(run.corp);
      advance(marsBot, TRACK.earth, run.position);
      const temperature = marsBot.game.getTemperature();
      const megacredits = marsBot.megacredits;

      marsBot.marsBotBoard.tracks[TRACK.earth].regress();
      marsBot.advanceTrack(TRACK.earth);

      expect({temperature: marsBot.game.getTemperature() - temperature, megacredits: marsBot.megacredits - megacredits}).deep.eq(run.expected);
    });
  }

  it('tells the corp when a track space finishes resolving', () => {
    const marsBot = newMarsBot();
    marsBot.setCorpAndSetup(new ManutechMarsBot());

    advance(marsBot, TRACK.science, 3); // Spaces 1 and 3 advance one more, so this reaches space 5

    expect(marsBot.marsBotBoard.tracks[TRACK.science].position).eq(6);
  });

  it('tells the corp about a Failed Action', () => {
    const marsBot = newMarsBot({expansions: {venus: true}});
    marsBot.setCorpAndSetup(new CelesticMarsBot());
    const floaters = marsBot.floaters;

    marsBot.resolveProjectCard(fakeCard({tags: []}));

    expect(marsBot.floaters).eq(floaters + 1);
  });

  it('tells the corp about a colony', () => {
    const marsBot = newMarsBot({expansions: {colonies: true}});

    marsBot.setCorpAndSetup(new PoseidonMarsBot());

    expect(marsBot.marsBotBoard.tracks.reduce((total, track) => total + track.position, 0)).eq(1);
  });

  it('tells the corp about the M€ it gains', () => {
    const marsBot = newMarsBot();
    marsBot.setCorpAndSetup(new MiningGuildMarsBot());
    const position = marsBot.marsBotBoard.tracks[TRACK.building].position;

    marsBot.gainMc(10);

    expect(marsBot.marsBotBoard.tracks[TRACK.building].position).eq(position + 1);
  });

  it('lets the corp cancel a parameter raise', () => {
    const marsBot = newMarsBot();
    marsBot.setCorpAndSetup(new PristarMarsBot());
    marsBot.setCorpState('whiteCubeOnCard', 1);

    marsBot.raiseTemperature(1);

    expect(marsBot.game.getTemperature()).eq(-30);
  });

  it('adds the corp\'s bonus to its award score', () => {
    const marsBot = newMarsBot();
    marsBot.setCorpAndSetup(new NirgalEnterprisesMarsBot());

    expect(marsBot.awardValue(new Landlord())).eq(2); // the bot owns no tile
  });

  it('keeps the corp\'s action deck card out of the bonus deck', () => {
    const marsBot = newMarsBot();
    marsBot.setCorpAndSetup(new EcoLineMarsBot());

    marsBot.actionDeck.playBonusCard(MarsBotBonusCards.create(BonusCardName.RAPID_SPROUTING));

    expect(marsBot.bonusDeck.discardPile).is.empty;
  });

  it('leaves Party Politics out of the action deck when the corp replaces it', () => {
    const marsBot = newMarsBot({expansions: {turmoil: true}});
    marsBot.setCorpAndSetup(new SeptumTribusMarsBot());

    marsBot.actionDeck.buildResearch();

    expect(marsBot.actionDeck.cards.map((card) => card.name)).not.includes(BonusCardName.PARTY_POLITICS);
  });

  it('restores the corp, its cubes and the ones its tracks reached', () => {
    const saved = newMarsBot();
    saved.setCorpAndSetup(new HelionMarsBot());
    advance(saved, TRACK.earth, 3); // a black cube on space 3
    const marsBot = newMarsBot();

    marsBot.restoreState(saved.serialize());
    marsBot.marsBotBoard.tracks[TRACK.earth].regress();
    advance(marsBot, TRACK.earth, 4); // back onto space 3, then on to the black cube on space 6

    expect(marsBot.game.getTemperature()).eq(-28);
  });

  it('restores Lakefront Resorts\' ocean bonus', () => {
    const saved = newMarsBot();
    saved.setCorpAndSetup(new LakefrontResortsMarsBot());
    const marsBot = newMarsBot();

    marsBot.restoreState(saved.serialize());

    expect(marsBot.player.oceanBonus).eq(3);
  });

  // Each track is one space short of a greenery with one of the corp's cubes. The tile pays 2 M€, and Teractor's cube 2 more.
  for (const run of [
    {corp: new TeractorMarsBot(), tag: Tag.EARTH, position: 11, expected: {cubesReached: 1, megacredits: 4, temperature: 0, cardsPlayed: 0, eventTrack: 0}},
    {corp: new HelionMarsBot(), tag: Tag.EARTH, position: 11, expected: {cubesReached: 1, megacredits: 2, temperature: 2, cardsPlayed: 0, eventTrack: 0}},
    {corp: new ThorgateMarsBot(), tag: Tag.POWER, position: 9, expected: {cubesReached: 1, megacredits: 2, temperature: 2, cardsPlayed: 0, eventTrack: 0}},
    {corp: new AridorMarsBot(), tag: Tag.PLANT, position: 2, expected: {cubesReached: 1, megacredits: 2, temperature: 0, cardsPlayed: 0, eventTrack: 0}},
  ] as const) {
    it(`triggers the corp's cube on a final greenery, with nothing chaining from it, ${run.corp.name}`, () => {
      const marsBot = newMarsBot({expansions: {colonies: true}});
      marsBot.setCorpAndSetup(run.corp);
      setTrack(marsBot, run.tag, run.position);
      marsBot.game.phase = Phase.END;
      const reached = marsBot.triggeredCubePositions.size;
      const megacredits = marsBot.megacredits;
      const temperature = marsBot.game.getTemperature();
      const eventTrack = marsBot.marsBotBoard.tracks[TRACK.event].position;

      marsBot.placeFinalGreeneries();

      expect({
        cubesReached: marsBot.triggeredCubePositions.size - reached,
        megacredits: marsBot.megacredits - megacredits,
        temperature: marsBot.game.getTemperature() - temperature,
        cardsPlayed: marsBot.playedProjectCards.length,
        eventTrack: marsBot.marsBotBoard.tracks[TRACK.event].position - eventTrack,
      }).deep.eq(run.expected);
    });
  }
});
