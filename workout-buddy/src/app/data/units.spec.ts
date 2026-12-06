import { convert, display } from './units';

describe('units', () => {
  it('shows 100 lb as 45.4 kg and 45.4 kg as 100.1 lb', () => {
    expect(display(convert(100, 'lb', 'kg'))).toBe(45.4);
    expect(display(convert(45.4, 'kg', 'lb'))).toBe(100.1);
  });

  it('leaves the same unit alone and round-trips at full precision', () => {
    expect(convert(75, 'lb', 'lb')).toBe(75);
    expect(convert(convert(100, 'lb', 'kg'), 'kg', 'lb')).toBeCloseTo(100, 10);
  });
});
