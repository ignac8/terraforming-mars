import {expect} from 'chai';
import {BoardName} from '@/common/boards/BoardName';
import {Expansion} from '@/common/cards/GameModule';
import {AwardName} from '@/common/ma/AwardName';
import {MilestoneName} from '@/common/ma/MilestoneName';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {BotWords} from '@/server/bot/BotWords';
import {testGame} from '../TestGame';

type Run = {boardName: BoardName, expansions?: Partial<Record<Expansion, boolean>>, solarPhaseOption?: boolean, milestones?: Array<MilestoneName>, awards?: Array<AwardName>, expected: string};

const USUAL_MILESTONES: Array<MilestoneName> = ['Terraformer', 'Tactician', 'Generalist', 'Legend', 'Mayor'];
const USUAL_AWARDS: Array<AwardName> = ['Landlord', 'Magnate', 'Celebrity', 'Benefactor', 'Miner'];

describe('BotWords', () => {
  for (const run of [
    {boardName: BoardName.THARSIS, expected: ''},
    {boardName: BoardName.HELLAS, expected: ''},
    {boardName: BoardName.ELYSIUM, expected: ''},
    {boardName: BoardName.THARSIS, expansions: {tournament: true}, expected: ''},
    {boardName: BoardName.THARSIS, expansions: {promo: true}, expected: 'big\n'},
    {boardName: BoardName.THARSIS, expansions: {venus: true}, expected: 'big\n'},
    {boardName: BoardName.THARSIS, expansions: {turmoil: true}, expected: 'big\n'},
    {boardName: BoardName.THARSIS, solarPhaseOption: true, expected: 'big\n'},
    {boardName: BoardName.UTOPIA_PLANITIA, expected: ''},
    {boardName: BoardName.VASTITAS_BOREALIS, expected: ''},
    {boardName: BoardName.TERRA_CIMMERIA, expected: ''},
    {boardName: BoardName.AMAZONIS_PLANITIA, expected: 'big\n'},
    {boardName: BoardName.THARSIS, milestones: USUAL_MILESTONES, awards: USUAL_AWARDS, expected: ''},
    {boardName: BoardName.THARSIS, milestones: [...USUAL_MILESTONES.slice(1), 'Briber'], awards: USUAL_AWARDS, expected: 'big\n'},
    {boardName: BoardName.THARSIS, milestones: USUAL_MILESTONES, awards: [...USUAL_AWARDS.slice(1), 'Collector'], expected: 'big\n'},
    {boardName: BoardName.THARSIS, milestones: USUAL_MILESTONES.slice(1), awards: USUAL_AWARDS.slice(1), expected: 'big\n'},
  ] as ReadonlyArray<Run>) {
    it('only sends games that the smaller program knows to it ' + JSON.stringify(run), () => {
      const {milestones, awards} = run;
      const isDealt = milestones !== undefined && awards !== undefined;
      const [game] = testGame(2, {boardName: run.boardName, expansions: run.expansions, solarPhaseOption: run.solarPhaseOption, ...(isDealt ? {randomMA: RandomMAOptionType.MANUAL, customMA: {milestones, awards}} : {})});

      expect(BotWords.program(game)).eq(run.expected);
    });
  }
});
