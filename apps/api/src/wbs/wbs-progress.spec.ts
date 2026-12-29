import { percentOf, progressAmounts, progressFigures, type ProgressRow } from './wbs-progress';

const row = (values: Partial<ProgressRow>): ProgressRow => ({
  wbsNodeId: 'node',
  itemId: 'item',
  boqQuantity: '0',
  boqAmount: '0',
  indentedQuantity: '0',
  orderedQuantity: '0',
  orderedAmount: '0',
  ...values,
});

describe('WBS progress figures', () => {
  it('sums the lines and takes the balance from ordered, not indented', () => {
    expect(
      progressFigures([
        row({ boqQuantity: '10.000', boqAmount: '1000.00' }),
        row({ indentedQuantity: '8.000' }),
        row({ orderedQuantity: '4.000', orderedAmount: '450.00' }),
      ]),
    ).toMatchObject({
      indentedQuantity: '8.000',
      balanceQuantity: '6.000',
      balanceAmount: '550.00',
    });
  });

  it('shows a negative balance for an item outside the BoQ, with no percentage', () => {
    expect(progressAmounts([row({ orderedAmount: '25.00' })])).toEqual({
      boqAmount: '0.00',
      orderedAmount: '25.00',
      balanceAmount: '-25.00',
      orderedPercent: null,
    });
  });

  it('rounds the percentage half-up to 2 decimals', () => {
    expect(percentOf('2.000', '3.000')).toBe('66.67');
    expect(percentOf('0.00', '5.00')).toBe('0.00');
    expect(percentOf('15.00', '10.00')).toBe('150.00');
  });
});
