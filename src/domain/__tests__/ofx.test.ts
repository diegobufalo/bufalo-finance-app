import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  decodeOfx,
  externalIdFor,
  ofxAmount,
  OfxFormatError,
  ofxDescription,
  parseOfx,
  planImport,
} from '../ofx';

const fixture = (name: string) =>
  decodeOfx(new Uint8Array(readFileSync(join(__dirname, 'fixtures', name))));

describe('OFX', () => {
  it('lê OFX 1.x em SGML com acentos em Windows-1252', () => {
    const s = parseOfx(fixture('checking-sgml.ofx'));
    expect(s).toMatchObject({
      currency: 'BRL',
      bankAccountId: '12345-6',
      isCreditCard: false,
      startDate: '2026-06-01',
      endDate: '2026-06-10',
    });
    expect(s.transactions).toEqual([
      {
        fitId: 'A001',
        date: '2026-06-02',
        amountMinor: -12345,
        name: '',
        memo: 'PADARIA SÃO JOÃO',
      },
      {
        fitId: 'A002',
        date: '2026-06-05',
        amountMinor: 500000,
        name: 'SALARIO',
        memo: 'SALARIO EMPRESA & CIA',
      },
      { fitId: 'A003', date: '2026-06-08', amountMinor: -8990, name: '', memo: 'CONTA DE LUZ' },
    ]);
  });

  it('lê OFX 2.x em XML de cartão, em UTF-8', () => {
    const s = parseOfx(fixture('card-xml.ofx'));
    expect(s.isCreditCard).toBe(true);
    expect(s.bankAccountId).toBe('5555********1234');
    expect(s.transactions.map((t) => [t.fitId, t.amountMinor, t.name])).toEqual([
      ['c-1', -3990, 'Streaming Ação'],
      ['c-2', 1000, 'Estorno'],
    ]);
  });

  it('valores com vírgula, ponto de milhar ou sem centavos', () => {
    expect(ofxAmount('-1.234,56')).toBe(-123456);
    expect(ofxAmount('1,234.5')).toBe(123450);
    expect(ofxAmount('+7')).toBe(700);
    expect(ofxAmount('1.000')).toBe(100000);
    expect(() => ofxAmount('abc')).toThrow(OfxFormatError);
  });

  it('rejeita o que não é OFX e lançamento sem data', () => {
    expect(() => parseOfx('hello')).toThrow(OfxFormatError);
    expect(() => parseOfx('<OFX><STMTTRN><TRNAMT>1</STMTTRN>')).toThrow(OfxFormatError);
  });

  it('sem FITID, monta um identificador estável', () => {
    const s = parseOfx('<OFX><STMTTRN><DTPOSTED>20260101<TRNAMT>-1<MEMO>X</STMTTRN></OFX>');
    expect(s.transactions[0].fitId).toBe('2026-01-01:-100:X');
  });

  it('descrição: nome, ou memo quando é mais completo', () => {
    expect(ofxDescription({ name: 'PIX', memo: 'PIX ENVIADO JOAO' })).toBe('PIX ENVIADO JOAO');
    expect(ofxDescription({ name: 'Loja', memo: '' })).toBe('Loja');
    expect(ofxDescription({ name: '', memo: 'Memo' })).toBe('Memo');
  });

  it('decodifica UTF-8 e cai para Latin-1 quando não é UTF-8 válido', () => {
    expect(decodeOfx(new Uint8Array([0x63, 0xc3, 0xa3, 0x6f]))).toBe('cão');
    expect(decodeOfx(new Uint8Array([0x63, 0xe3, 0x6f]))).toBe('cão');
    expect(decodeOfx(new Uint8Array([0xf0, 0x9f, 0x98, 0x80]))).toBe('😀');
    expect(decodeOfx(new Uint8Array([0xc3]))).toBe('Ã');
  });
});

describe('planImport', () => {
  const statement = parseOfx(fixture('checking-sgml.ofx'));

  it('marca duplicados, sugere categoria e acha o previsto', () => {
    const items = planImport(
      statement,
      'acc',
      new Set([externalIdFor('acc', 'A002')]),
      [
        {
          description: 'Padaria São João',
          categoryId: 'old',
          assetId: null,
          type: 'EXPENSE',
          occurredOn: '2026-01-01',
        },
        {
          description: 'padaria sao joao',
          categoryId: 'food',
          assetId: 'house',
          type: 'EXPENSE',
          occurredOn: '2026-05-01',
        },
        {
          description: null,
          categoryId: 'x',
          assetId: null,
          type: 'EXPENSE',
          occurredOn: '2026-05-01',
        },
      ],
      [
        { id: 'far', type: 'EXPENSE', amountMinor: 8990, occurredOn: '2026-06-20' },
        { id: 'light', type: 'EXPENSE', amountMinor: 8990, occurredOn: '2026-06-10' },
        { id: 'light2', type: 'EXPENSE', amountMinor: 8990, occurredOn: '2026-06-09' },
      ],
    );
    expect(
      items.map((i) => [
        i.fitId,
        i.type,
        i.amountMinor,
        i.categoryId,
        i.assetId,
        i.duplicate,
        i.projectedId,
      ]),
    ).toEqual([
      ['A001', 'EXPENSE', 12345, 'food', 'house', false, null],
      ['A002', 'INCOME', 500000, null, null, true, null],
      ['A003', 'EXPENSE', 8990, null, null, false, 'light2'],
    ]);
  });
});
