import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';

/** Returns the VP on the line named `name`, or 0 when there is no such line. */
export function vpLine(breakdown: VictoryPointsBreakdown, name: string): number {
  return breakdown.detailsCards.find((line) => line.cardName === name)?.victoryPoint ?? 0;
}
