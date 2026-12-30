import { describe, expect, it } from 'vitest';
import { timeOptions } from './DailySummaryCard';

describe('timeOptions', () => {
  it('offers every 5 minutes of the day', () => {
    const times = timeOptions('08:00');
    expect(times).toHaveLength(288);
    expect(times.slice(0, 3)).toEqual(['00:00', '00:05', '00:10']);
    expect(times.at(-1)).toBe('23:55');
  });

  it('keeps a saved time that isn’t on the grid, in order', () => {
    const times = timeOptions('08:07');
    expect(times).toHaveLength(289);
    expect(times.slice(times.indexOf('08:05'), times.indexOf('08:05') + 3)).toEqual(['08:05', '08:07', '08:10']);
  });
});
