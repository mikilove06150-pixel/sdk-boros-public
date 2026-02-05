import { calculateIncentiveRange } from '../src/ui-support/incentive';

describe('getIncentiveRange', () => {
  it('check the range', () => {
    const midApr = 0.0525;
    const incentiveRange = 0.002;
    const tickStep = 2;
    const k_tickThresh = 2624;

    const range = calculateIncentiveRange({ midApr, incentiveRange, tickStep, k_iTickThresh: k_tickThresh });
    console.log(range);
  });
});
