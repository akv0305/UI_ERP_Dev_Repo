import { AddBoqLineRequest, APPROVAL_DOCUMENT_TYPES, RejectBoqRequest } from '@uie/contracts';
import { amountPaise, money, rollUp, sumPaise } from './boq-math';

const UUID = '11111111-1111-4111-8111-111111111111';

describe('BoQ amounts (PD-006)', () => {
  it('rounds each line half-up to the paisa', () => {
    expect(money(amountPaise('1.005', '1'))).toBe('1.01');
    expect(money(amountPaise('1', '0.0049'))).toBe('0.00');
    expect(money(amountPaise('1', '0.005'))).toBe('0.01');
    expect(money(amountPaise('12.345', '678.9012'))).toBe('8381.04');
  });

  it('sums the rounded lines, not the exact products', () => {
    const line = money(amountPaise('1', '0.005'));

    expect(money(sumPaise([line, line, line]))).toBe('0.03');
  });
});

describe('rollUp', () => {
  const node = (id: string, parentId: string | null, level: number) => ({
    id,
    parentId,
    level,
    code: id,
    name: id,
  });

  it('adds every line to its element and all elements above, skipping empty branches', () => {
    const nodes = [node('a', null, 1), node('a1', 'a', 2), node('a2', 'a', 2), node('b', null, 1)];
    const totals = rollUp(nodes, [
      { wbsNodeId: 'a1', amount: '10.10' },
      { wbsNodeId: 'a1', amount: '0.20' },
      { wbsNodeId: 'a2', amount: '5.00' },
    ]);

    expect(totals.map((t) => [t.wbsNodeId, t.ownAmount, t.amount])).toEqual([
      ['a', '0.00', '15.30'],
      ['a1', '10.30', '10.30'],
      ['a2', '5.00', '5.00'],
    ]);
  });
});

describe('BoQ contracts', () => {
  const line = { wbsNodeId: UUID, itemId: UUID, quantity: '1', rate: '0' };

  it('needs quantity above 0 and accepts rate 0', () => {
    expect(AddBoqLineRequest.safeParse(line).success).toBe(true);
    expect(AddBoqLineRequest.safeParse({ ...line, quantity: '0' }).success).toBe(false);
    expect(AddBoqLineRequest.safeParse({ ...line, rate: '-1' }).success).toBe(false);
    expect(AddBoqLineRequest.safeParse({ ...line, rate: '1.00001' }).success).toBe(false);
  });

  it('needs remarks to reject', () => {
    expect(RejectBoqRequest.safeParse({ remarks: '  ' }).success).toBe(false);
  });

  it('offers BOQ as an approval document type', () => {
    expect(APPROVAL_DOCUMENT_TYPES).toContain('BOQ');
  });
});
