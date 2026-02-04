import { getMaxRateDeviation } from '../src/entities/market/market';

describe('getMaxRateDeviation', () => {
  it('should calculate maxRateDeviation correctly', () => {
    const maxRateDeviationFactorBase1e4 = 3000;
    const markApr = 0.12;
    const k_tickThresh = 2624;
    const tickStep = 2;

    const result = getMaxRateDeviation(maxRateDeviationFactorBase1e4, markApr, k_tickThresh, tickStep);

    console.log('maxRateDeviation:', result);
  });
});
