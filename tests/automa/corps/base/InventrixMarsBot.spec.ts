import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {getMarsBotCorp} from '@/server/automa/corps/MarsBotCorpRegistry';
import {InventrixMarsBot} from '@/server/automa/corps/base/InventrixMarsBot';
import {newProjectCard} from '@/server/createCard';
import {createAutomaGame, fakeCard, resetCorpRegistry} from '../CorpGame';
import {recordingMarsBot} from '../RecordingMarsBot';

describe('InventrixMarsBot', () => {
  beforeEach(resetCorpRegistry);

  // The Setup box (rulebook B p.1). With Venus Next the bonus deck's Lobbyists is B15
  it('removes Lobbyists at setup', () => {
    const {marsBot, calls} = recordingMarsBot();

    new InventrixMarsBot().setup(marsBot);

    expect(calls).deep.eq(['removeBonusCard(Lobbyists)', 'removeBonusCard(Lobbyists (Venus))']);
  });

  for (const run of [
    {cardName: CardName.ARTIFICIAL_LAKE, requirements: 'with', expected: ['gainMc(2)']},
    {cardName: CardName.MAGNETIC_FIELD_GENERATORS, requirements: 'without', expected: []},
  ]) {
    it('gains 2 M€ for a card with requirements, ' + JSON.stringify(run), () => {
      const {marsBot, calls} = recordingMarsBot();

      new InventrixMarsBot().onProjectCardResolved(marsBot, newProjectCard(run.cardName)!);

      expect(calls).deep.eq(run.expected);
    });
  }

  it('gains 2 M€ for cards with requirements', () => {
    const {marsBot} = createAutomaGame();
    const corp = getMarsBotCorp(CardName.INVENTRIX)!;
    marsBot.setCorpAndSetup(corp);
    const mcBefore = marsBot.megacredits;
    corp.onProjectCardResolved!(marsBot, fakeCard('Req', {cost: 10, requirements: true}));
    expect(marsBot.megacredits).to.eq(mcBefore + 2);
  });

  it('does NOT gain M€ for cards without requirements', () => {
    const {marsBot} = createAutomaGame();
    const corp = getMarsBotCorp(CardName.INVENTRIX)!;
    marsBot.setCorpAndSetup(corp);
    const mcBefore = marsBot.megacredits;
    corp.onProjectCardResolved!(marsBot, fakeCard('NoReq', {cost: 10}));
    expect(marsBot.megacredits).to.eq(mcBefore);
  });
});
