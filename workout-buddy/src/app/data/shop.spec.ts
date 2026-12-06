import { purchaseOf, ShopError } from './shop';

describe('purchaseOf', () => {
  it('prices the lantern at 10 and the second buddy at 30', () => {
    expect(purchaseOf('lantern', 10, false, 5)).toEqual({
      itemId: 'lantern',
      cost: 10,
      purchasedAt: 5,
    });
    expect(purchaseOf('buddy-2', 30, false, 5).cost).toBe(30);
  });

  it('explains a shortfall and refuses a second purchase', () => {
    expect(() => purchaseOf('buddy-2', 29, false, 0)).toThrow('costs 30 gold and you have 29');
    expect(() => purchaseOf('lantern', 99, true, 0)).toThrow(ShopError);
  });
});
