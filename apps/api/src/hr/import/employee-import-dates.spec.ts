import { isoToDayFirst, parseJoiningDate } from './employee-import-dates';

describe('parseJoiningDate', () => {
  it.each([
    ['15-03-2022', '2022-03-15'],
    ['15/03/2022', '2022-03-15'],
    ['15.03.2022', '2022-03-15'],
    ['5-3-2022', '2022-03-05'],
    ['01/12/2021', '2021-12-01'],
    ['15-Mar-2022', '2022-03-15'],
    ['15 March 2022', '2022-03-15'],
    ['15 Mar, 2022', '2022-03-15'],
    ['15-SEPT-2022', '2022-09-15'],
    ['5 sep 2022', '2022-09-05'],
    ['29-02-2020', '2020-02-29'],
    ['  15-03-2022  ', '2022-03-15'],
  ])('%s -> %s', (text, iso) => {
    expect(parseJoiningDate(text)).toBe(iso);
  });

  it.each([
    '15-03-22',
    '15/03/85',
    '15-Mar-22',
    '2022-03-15',
    '03-15-2022',
    '31-04-2022',
    '29-02-2021',
    '0-3-2022',
    '15-03/2022',
    '15-Ma-2022',
    '15-Foo-2022',
    '15-03-0000',
    '44635',
    'abc',
    '',
  ])('%s is not a date', (text) => {
    expect(parseJoiningDate(text)).toBeNull();
  });
});

describe('isoToDayFirst', () => {
  it('turns YYYY-MM-DD into DD-MM-YYYY', () => {
    expect(isoToDayFirst('2022-03-05')).toBe('05-03-2022');
  });
});
