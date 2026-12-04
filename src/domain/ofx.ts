import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { ISODate } from './dates';
import { normalizeDescription } from './subscriptions';

/** Extrato lido de um arquivo OFX (1.x em SGML ou 2.x em XML). */
export type OfxStatement = {
  currency: string | null;
  /** Número da conta ou do cartão no banco. */
  bankAccountId: string | null;
  isCreditCard: boolean;
  startDate: ISODate | null;
  endDate: ISODate | null;
  transactions: OfxTransaction[];
};

export type OfxTransaction = {
  fitId: string;
  date: ISODate;
  /** Positivo entra, negativo sai. */
  amountMinor: number;
  name: string;
  memo: string;
};

export class OfxFormatError extends Error {
  constructor() {
    super('Invalid OFX file');
    this.name = 'OfxFormatError';
  }
}

/**
 * Bytes do arquivo como texto. Arquivos que declaram CHARSET 1252 ou ISO-8859-1 (comum nos
 * bancos brasileiros), ou que não são UTF-8 válido, são lidos como Latin-1.
 */
export function decodeOfx(bytes: Uint8Array): string {
  const head = String.fromCharCode(...bytes.subarray(0, 512)).toUpperCase();
  const latin = /CHARSET:\s*1252|CHARSET:\s*ISO-?8859|ENCODING="(WINDOWS-1252|ISO-8859-1)"/.test(
    head,
  );
  if (!latin) {
    const utf8 = decodeUtf8(bytes);
    if (utf8 !== null) return utf8;
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 4096)
    out += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return out;
}

/** UTF-8 estrito; null quando a sequência é inválida. */
function decodeUtf8(b: Uint8Array): string | null {
  let out = '';
  for (let i = 0; i < b.length;) {
    const c = b[i];
    let n = 0;
    let cp = c;
    if (c >= 0xf0 && c < 0xf8) [n, cp] = [3, c & 0x07];
    else if (c >= 0xe0) [n, cp] = [2, c & 0x0f];
    else if (c >= 0xc0) [n, cp] = [1, c & 0x1f];
    else if (c >= 0x80) return null;
    if (i + n >= b.length && n > 0) return null;
    for (let k = 1; k <= n; k++) {
      if ((b[i + k] & 0xc0) !== 0x80) return null;
      cp = (cp << 6) | (b[i + k] & 0x3f);
    }
    out += String.fromCodePoint(cp);
    i += n + 1;
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function field(block: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(block);
  if (!m) return null;
  return m[1].trim().replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ENTITIES[e]);
}

/** 20260115120000[-3:BRT] → 2026-01-15. */
function ofxDate(v: string | null): ISODate | null {
  const m = v ? /^(\d{4})(\d{2})(\d{2})/.exec(v) : null;
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** "-1.234,56", "-1234.56" ou "1234" → centavos, sem passar por número com vírgula. */
export function ofxAmount(v: string): number {
  const s = v.replace(/\s/g, '');
  const negative = s.startsWith('-');
  const digits = s.replace(/^[+-]/, '');
  const sep = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  const hasCents = sep >= 0 && digits.length - sep - 1 <= 2;
  const whole = (hasCents ? digits.slice(0, sep) : digits).replace(/[.,]/g, '');
  const cents = hasCents ? digits.slice(sep + 1).padEnd(2, '0') : '00';
  if (!/^\d*$/.test(whole) || !/^\d{2}$/.test(cents)) throw new OfxFormatError();
  const minor = Number(whole || '0') * 100 + Number(cents);
  return negative ? -minor : minor;
}

export function parseOfx(text: string): OfxStatement {
  const start = text.search(/<OFX>/i);
  if (start < 0) throw new OfxFormatError();
  const body = text.slice(start);
  const blocks = body.split(/<STMTTRN>/i).slice(1);
  const transactions = blocks.map((raw) => {
    const block = raw.split(/<\/STMTTRN>/i)[0];
    const date = ofxDate(field(block, 'DTPOSTED'));
    const amount = field(block, 'TRNAMT');
    if (!date || amount === null) throw new OfxFormatError();
    const amountMinor = ofxAmount(amount);
    return {
      fitId: field(block, 'FITID') ?? `${date}:${amountMinor}:${field(block, 'MEMO') ?? ''}`,
      date,
      amountMinor,
      name: field(block, 'NAME') ?? '',
      memo: field(block, 'MEMO') ?? '',
    };
  });
  return {
    currency: field(body, 'CURDEF'),
    bankAccountId: field(body, 'ACCTID'),
    isCreditCard: /<CCSTMTRS>/i.test(body),
    startDate: ofxDate(field(body, 'DTSTART')),
    endDate: ofxDate(field(body, 'DTEND')),
    transactions,
  };
}

/** Descrição legível: o nome, ou o memo quando o nome está vazio ou é genérico. */
export function ofxDescription(t: Pick<OfxTransaction, 'name' | 'memo'>): string {
  const name = t.name.trim();
  const memo = t.memo.trim();
  if (!name) return memo;
  if (!memo || memo === name || name.length >= memo.length) return name;
  return memo;
}

export type ImportHistoryRow = {
  description: string | null;
  categoryId: string | null;
  assetId: string | null;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  occurredOn: ISODate;
};

export type ProjectedRow = {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: number;
  occurredOn: ISODate;
};

export type ImportItem = {
  fitId: string;
  externalId: string;
  date: ISODate;
  type: 'INCOME' | 'EXPENSE';
  amountMinor: number;
  description: string;
  categoryId: string | null;
  assetId: string | null;
  /** Já importado antes (mesmo FITID na mesma conta). */
  duplicate: boolean;
  /** Lançamento previsto de mesmo valor e data próxima, para confirmar em vez de criar outro. */
  projectedId: string | null;
};

/** Identificador de dedup de um lançamento importado: conta + FITID. */
export const externalIdFor = (accountId: string, fitId: string) => `ofx:${accountId}:${fitId}`;

const MATCH_DAYS = 3;

/**
 * Prepara a revisão da importação: marca o que já foi importado, sugere categoria e
 * patrimônio pelo lançamento mais recente com a mesma descrição e acha um previsto de mesmo
 * tipo e valor até 3 dias de distância (cada previsto casa com um lançamento só).
 */
export function planImport(
  statement: OfxStatement,
  accountId: string,
  existingExternalIds: ReadonlySet<string>,
  history: readonly ImportHistoryRow[],
  projected: readonly ProjectedRow[],
): ImportItem[] {
  const suggest = new Map<string, ImportHistoryRow>();
  for (const h of [...history].sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))) {
    if (!h.description || h.type === 'TRANSFER') continue;
    suggest.set(`${h.type}:${normalizeDescription(h.description)}`, h);
  }
  const used = new Set<string>();
  return statement.transactions
    .filter((t) => t.amountMinor !== 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => {
      const type = t.amountMinor < 0 ? ('EXPENSE' as const) : ('INCOME' as const);
      const amountMinor = Math.abs(t.amountMinor);
      const description = ofxDescription(t);
      const externalId = externalIdFor(accountId, t.fitId);
      const duplicate = existingExternalIds.has(externalId);
      const hint = suggest.get(`${type}:${normalizeDescription(description)}`);
      const match = duplicate
        ? undefined
        : projected
            .filter(
              (p) =>
                !used.has(p.id) &&
                p.type === type &&
                p.amountMinor === amountMinor &&
                Math.abs(differenceInCalendarDays(parseISO(p.occurredOn), parseISO(t.date))) <=
                  MATCH_DAYS,
            )
            .sort(
              (a, b) =>
                Math.abs(differenceInCalendarDays(parseISO(a.occurredOn), parseISO(t.date))) -
                Math.abs(differenceInCalendarDays(parseISO(b.occurredOn), parseISO(t.date))),
            )[0];
      if (match) used.add(match.id);
      return {
        fitId: t.fitId,
        externalId,
        date: t.date,
        type,
        amountMinor,
        description,
        categoryId: hint?.categoryId ?? null,
        assetId: hint?.assetId ?? null,
        duplicate,
        projectedId: match?.id ?? null,
      };
    });
}
