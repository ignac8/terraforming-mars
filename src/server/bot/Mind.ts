import mindJson from './mind.json';

/**
 * The numbers for prices and habits before any learning. Those of mind.json replace them.
 *
 * All amounts are in M€ of the moment unless the comment says otherwise. Another formula needs other numbers: the
 * learned ones belong to the code as it is.
 */
export const DEFAULT_WEIGHTS = {
  // Time
  length: 0, // generations added to the usual number that is left
  discount: 0.92, // M€ next generation against M€ now
  closing: 0.4, // how likely others end the time of a card that is at its last step
  // Points and resources
  cash: 1, // M€ that a card gives at once
  vpEnd: 9, // a point at the end
  vpFade: 0.92, // a point counts this much less per generation that it is away
  prodMc: 1, // production against the sum of what it makes, which counts later generations less
  goods: 1, // the same for other things that a card gives at once
  ownTile: 1, // a tile of a card, besides its place: nobody else can build there
  steel: 0.85, // part of the face value
  titanium: 0.85,
  plant: 0.85, // part of an eighth of a greenery
  heat: 0.8, // part of an eighth of a step of temperature
  energyExtra: 0.5, // production of energy above that of heat, per generation
  energyLoss: 1.15, // giving up energy production, times its price
  card: 4, // a drawn card early
  cardHalf: 2, // generations left at which a drawn card is worth half of that
  handFull: 0, // how much less it is with ten cards in hand
  keepBonus: 0.7, // each card seen and not kept
  hurt: 0.3, // what others lose
  guard: 1, // what protection from the attacks of others counts against the losses that can be expected
  moneyLast: 0.12, // an M€ left when the game is over for sure
  // Board
  adjacency: 0.35, // points a free place next to a city brings, with time
  greeneryAdj: 0.75, // points a greenery brings by its cities, before the place is known
  oceanSpot: 2.5,
  milestone: 0.55,
  milestoneCurve: 2,
  awardWeight: 0.35,
  awardEdge: 0.25, // how uncertain a lead is, per generation left
  awardMargin: 2,
  awardHope: 0.3, // how much an award that isn't funded yet counts, when all three can still come
  awardPush: 0.6, // how much getting ahead in a funded award counts
  // Actions of cards
  actionUse: 0.85, // the part of the generations in which an action is used
  drawUse: 0.57, // the same for actions that draw cards
  animalUse: 0.95, // the same for actions that collect points
  // Tags in play make later cards playable
  tagScience: 1.2,
  tagJovian: 1.2,
  tagEarth: 0.4,
  tagPlant: 0.4,
  tagMicrobe: 0,
  tagOther: 0.2,
  tagPower: 0.3,
  // Requirements
  saving: 0.5, // generations that a card waits for each generation of income that it costs
  tagWait: 0.7, // how long missing tags take against the usual time. Who needs them looks for them.
  tagTrust: 0.85, // chance per missing tag that it comes
  waitTrust: 0.95, // chance per generation of waiting that the card is still played
  ownPlants: 0.9, // how much the own plants say about the greeneries to come, against what is usual
  handful: 0.6, // how much of a kind in the hand counts for what the player will play of it
  hungry: 1, // energy production that lets actions of cards in play be used
  wait: 0.8, // whether a card that will be worth more later is kept until then
  enable: 0.4, // part of a card in hand that a missing tag or energy production is worth
  // Taste
  taste: 1,
  corp: 1,
  // Buying
  dearBuy: 1, // what an M€ of the price of a card counts when choosing cards: more than 1 as money always has another good use
  buyMargin: 1.5,
  buyHand: 0.5, // more per playable card already in hand
  buyRich: 0.03, // less per M€ above 25
  buyEarly: 0.3, // less per generation left: there is time to find a use for a card
  buyReserve: 3, // money kept back
  buyPressure: 1, // more if the cards in hand already cost more than the money of three generations, per 10 M€ of price
  metalFit: 0.25, // part of the price of a steel or titanium card that the player's metal is expected to save
  // Choosing an action
  dearPlay: 1, // the same for an M€ of the bill
  net: 0.35,
  urgent: 1,
  density: 0.7, // power of the price in the divisor
  densityBase: 8,
  passAt: 0.02,
  projectShy: 1.5, // M€ that a standard project has to be better by
};
export type Weights = Readonly<typeof DEFAULT_WEIGHTS>;

/** Everything a bot is made of. */
export type Mind = {
  weights: Weights;
  /** What a card is worth in M€ beyond its declared effects, by its printed name: for an early and for a late play. */
  taste: Readonly<Partial<Record<string, readonly [number, number]>>>;
  /** The same for each corporation. Printed and tournament ones have their own. */
  corps: Readonly<Partial<Record<string, number>>>;
};

/** The mind of every bot on this server. */
export const MIND: Mind = {
  weights: {...DEFAULT_WEIGHTS, ...mindJson.weights},
  taste: mindJson.taste as unknown as Mind['taste'],
  corps: mindJson.corps,
};
