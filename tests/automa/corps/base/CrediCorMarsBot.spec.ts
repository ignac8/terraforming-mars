import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {MarsBotCorps} from '@/server/automa/corps/MarsBotCorps';
import {CrediCorMarsBot} from '@/server/automa/corps/base/CrediCorMarsBot';
import {newProjectCard} from '@/server/createCard';
import {createAutomaGame, fakeCard, setupWithAndWithoutEffect} from '../CorpGame';
import {recordingMarsBot} from '../RecordingMarsBot';

describe('CrediCorMarsBot', () => {
  for (const run of [
    {cardName: CardName.MAGNETIC_FIELD_GENERATORS, cost: 20, expected: ['gainMc(4)']},
    {cardName: CardName.ARTIFICIAL_LAKE, cost: 15, expected: []},
  ]) {
    it('gains 4 M€ for a card that costs 20 or more, ' + JSON.stringify(run), () => {
      const {marsBot, calls} = recordingMarsBot();

      new CrediCorMarsBot().onProjectCardResolved(marsBot, newProjectCard(run.cardName)!);

      expect(calls).deep.eq(run.expected);
    });
  }

  it('gains 4 M€ when card costs 20+', () => {
    const {marsBot} = createAutomaGame();
    const corp = MarsBotCorps.get(CardName.CREDICOR)!;
    marsBot.setCorpAndSetup(corp);

    const mcBefore = marsBot.megacredits;
    corp.onProjectCardResolved!(marsBot, fakeCard('Expensive', {cost: 25}));
    expect(marsBot.megacredits).to.eq(mcBefore + 4);
  });

  it('does not gain M€ when card costs less than 20', () => {
    const {marsBot} = createAutomaGame();
    const corp = MarsBotCorps.get(CardName.CREDICOR)!;
    marsBot.setCorpAndSetup(corp);

    const mcBefore = marsBot.megacredits;
    corp.onProjectCardResolved!(marsBot, fakeCard('Cheap', {cost: 15}));
    expect(marsBot.megacredits).to.eq(mcBefore);
  });

  it('has mostExpensive draft priority', () => {
    const corp = MarsBotCorps.get(CardName.CREDICOR)!;
    expect(corp.draftPriority).to.deep.eq({type: 'mostExpensive'});
  });

  // Starting tags resolve as a revealed card (rulebook B, setup step 4)
  it('gets no card resolved at setup, as a corp without starting tags', () => {
    const {withEffect, without} = setupWithAndWithoutEffect(CardName.CREDICOR);
    expect(withEffect).to.deep.eq(without);
  });
});
