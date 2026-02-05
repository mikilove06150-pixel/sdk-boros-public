import { estimateTickForRate, FixedX18, getRateAtTick } from '@pendle/boros-offchain-math';
import { getCurrentTimestamp } from '../common/time';

const SWITCHING_INCENTIVE_TIMESTAMP = 1770336000;
const INCENTIVE_RANGE_FACTOR = 0.0375;

export function calculateIncentiveRange(params: {
  midApr: number;
  tickStep: number;
  incentiveRange: number;
  k_iTickThresh: number;
}) {
  const { midApr, tickStep, k_iTickThresh } = params;
  let { incentiveRange } = params;

  const currentTimestamp = getCurrentTimestamp();
  if (currentTimestamp > SWITCHING_INCENTIVE_TIMESTAMP) {
    const k_iTickThreshRate = getRateAtTick(BigInt(k_iTickThresh), BigInt(tickStep));
    incentiveRange = INCENTIVE_RANGE_FACTOR * Math.max(k_iTickThreshRate.toNumber(), Math.abs(midApr));
  }

  const lower = midApr - incentiveRange;
  const upper = midApr + incentiveRange;

  const biTickStep = BigInt(tickStep);

  const lowerTick = estimateTickForRate(FixedX18.fromNumber(lower), biTickStep, false); // roundDown= = false
  const upperTick = estimateTickForRate(FixedX18.fromNumber(upper), biTickStep, true); // roundDown = true

  const lowerRange = getRateAtTick(lowerTick, BigInt(tickStep)).round(-4);
  const upperRange = getRateAtTick(upperTick, BigInt(tickStep)).round(-4);

  return { lower: lowerRange.toNumber(), upper: upperRange.toNumber() };
}
