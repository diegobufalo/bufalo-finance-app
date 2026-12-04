import { addMonths, getDaysInMonth, parseISO } from 'date-fns';
import { addDaysISO, type ISODate, toISODate } from './dates';
import { splitInstallments } from './money';

/**
 * Fatura do cartão de crédito. A fatura do mês M é a que fecha em M: junta as compras feitas
 * desde o fechamento anterior até a véspera do fechamento de M. Compra no próprio dia do
 * fechamento já entra na fatura seguinte. A fatura não é gravada: sai da soma dos lançamentos
 * do cartão com o mesmo mês de fatura.
 *
 * Mês de fatura é texto 'yyyy-MM'. Dias de fechamento e vencimento maiores que o mês (ex.: 31
 * em fevereiro) caem no último dia do mês.
 */

/** Sem dia configurado, o cartão fecha no último dia do mês e vence no dia 10 seguinte. */
const DEFAULT_CLOSING_DAY = 31;
const DEFAULT_DUE_DAY = 10;

export function addMonthKey(month: string, n: number): string {
  return toISODate(addMonths(parseISO(`${month}-01`), n)).slice(0, 7);
}

function dayIn(month: string, day: number): ISODate {
  const max = getDaysInMonth(parseISO(`${month}-01`));
  return `${month}-${String(Math.min(day, max)).padStart(2, '0')}`;
}

/** Data em que a fatura do mês fecha. */
export function invoiceClosingDate(month: string, closingDay: number | null): ISODate {
  return dayIn(month, closingDay ?? DEFAULT_CLOSING_DAY);
}

/** Mês da fatura em que cai uma compra feita em `date`. */
export function invoiceMonthFor(date: ISODate, closingDay: number | null): string {
  const month = date.slice(0, 7);
  return date < invoiceClosingDate(month, closingDay) ? month : addMonthKey(month, 1);
}

/** Vencimento da fatura: no mesmo mês do fechamento se o dia vier depois, senão no seguinte. */
export function invoiceDueDate(
  month: string,
  closingDay: number | null,
  dueDay: number | null,
): ISODate {
  const closing = closingDay ?? DEFAULT_CLOSING_DAY;
  const due = dueDay ?? DEFAULT_DUE_DAY;
  const dueMonth = due > closing ? month : addMonthKey(month, 1);
  return dayIn(dueMonth, due);
}

export type CardConfig = {
  id: string;
  closingDay: number | null;
  dueDay: number | null;
  /** Saldo inicial do cartão: negativo é o que já se devia ao cadastrar. */
  openingBalanceMinor: number;
  /** Primeira fatura acompanhada pelo app; as anteriores contam como quitadas. */
  invoicesSince: string | null;
};

export function toCardConfig(card: {
  id: string;
  openingBalanceMinor: number;
  closingDay?: number | null;
  dueDay?: number | null;
  invoicesSince?: string | null;
}): CardConfig {
  return {
    id: card.id,
    closingDay: card.closingDay ?? null,
    dueDay: card.dueDay ?? null,
    openingBalanceMinor: card.openingBalanceMinor,
    invoicesSince: card.invoicesSince ?? null,
  };
}

export type CardRow = {
  accountId: string;
  transferAccountId: string | null;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  status: 'CONFIRMED' | 'PROJECTED';
  amountMinor: number;
  occurredOn: ISODate;
  invoiceMonth?: string | null;
};

export type InvoiceStatus = 'open' | 'closed' | 'overdue' | 'paid';

export type Invoice = {
  month: string;
  closingDate: ISODate;
  dueDate: ISODate;
  /** Compras e saques no cartão (inclui o saldo inicial devido, na primeira fatura). */
  chargesMinor: number;
  /** Estornos e créditos lançados como entrada no cartão. */
  creditsMinor: number;
  totalMinor: number;
  /** Pagamentos confirmados. */
  paidMinor: number;
  /** Pagamentos ainda previstos (agendados). */
  scheduledMinor: number;
  /** total - pago; zero ou negativo quando quitada. */
  remainingMinor: number;
  status: InvoiceStatus;
};

/**
 * Mês de fatura de um lançamento do cartão. Compras usam o mês gravado ou o da data. Pagamento
 * sem mês gravado quita a última fatura já fechada na data dele.
 */
export function rowInvoiceMonth(row: CardRow, card: CardConfig): string {
  if (row.invoiceMonth) return row.invoiceMonth;
  const m = invoiceMonthFor(row.occurredOn, card.closingDay);
  return isPayment(row, card) ? addMonthKey(m, -1) : m;
}

function isPayment(row: CardRow, card: CardConfig): boolean {
  return row.type === 'TRANSFER' && row.transferAccountId === card.id;
}

export function invoiceStatus(
  inv: Pick<Invoice, 'closingDate' | 'dueDate' | 'totalMinor' | 'remainingMinor'>,
  today: ISODate,
): InvoiceStatus {
  if (today < inv.closingDate) return 'open';
  if (inv.remainingMinor <= 0) return 'paid';
  return today > inv.dueDate ? 'overdue' : 'closed';
}

/**
 * Faturas do cartão, da primeira acompanhada até a última com lançamento, em ordem. Meses sem
 * nada no meio aparecem zerados. `rows` pode trazer lançamentos de outras contas: só entram as
 * compras e créditos do cartão e os pagamentos feitos para ele.
 */
export function cardInvoices(
  card: CardConfig,
  rows: readonly CardRow[],
  today: ISODate,
): Invoice[] {
  const sums = new Map<
    string,
    { charges: number; credits: number; paid: number; scheduled: number }
  >();
  const add = (month: string, key: 'charges' | 'credits' | 'paid' | 'scheduled', v: number) => {
    const s = sums.get(month) ?? { charges: 0, credits: 0, paid: 0, scheduled: 0 };
    s[key] += v;
    sums.set(month, s);
  };
  for (const r of rows) {
    const payment = isPayment(r, card);
    if (!payment && r.accountId !== card.id) continue;
    const month = rowInvoiceMonth(r, card);
    if (payment) add(month, r.status === 'CONFIRMED' ? 'paid' : 'scheduled', r.amountMinor);
    else if (r.type === 'INCOME') add(month, 'credits', r.amountMinor);
    else add(month, 'charges', r.amountMinor);
  }
  const current = invoiceMonthFor(today, card.closingDay);
  const months = [...sums.keys()].sort();
  const first = card.invoicesSince ?? (months[0] && months[0] < current ? months[0] : current);
  if (card.openingBalanceMinor < 0) add(first, 'charges', -card.openingBalanceMinor);
  const lastWithRows = [...sums.keys()].sort().at(-1) ?? first;
  const last = lastWithRows > current ? lastWithRows : current;

  const out: Invoice[] = [];
  for (let m = first; m <= last; m = addMonthKey(m, 1)) {
    const s = sums.get(m) ?? { charges: 0, credits: 0, paid: 0, scheduled: 0 };
    const closingDate = invoiceClosingDate(m, card.closingDay);
    const dueDate = invoiceDueDate(m, card.closingDay, card.dueDay);
    const totalMinor = s.charges - s.credits;
    const remainingMinor = totalMinor - s.paid;
    out.push({
      month: m,
      closingDate,
      dueDate,
      chargesMinor: s.charges,
      creditsMinor: s.credits,
      totalMinor,
      paidMinor: s.paid,
      scheduledMinor: s.scheduled,
      remainingMinor,
      status: invoiceStatus({ closingDate, dueDate, totalMinor, remainingMinor }, today),
    });
  }
  return out;
}

/**
 * Conta que paga a fatura: a escolhida no cartão ou, sem escolha, a primeira conta corrente
 * (ou carteira) da mesma moeda.
 */
export function paymentAccountFor<
  A extends { id: string; currency: string; type?: string; archived?: boolean },
>(card: A & { paymentAccountId?: string | null }, accounts: readonly A[]): A | undefined {
  const chosen = accounts.find((a) => a.id === card.paymentAccountId);
  if (chosen) return chosen;
  const candidates = accounts.filter(
    (a) => a.currency === card.currency && !a.archived && a.id !== card.id,
  );
  return (
    candidates.find((a) => a.type === 'BANK_CHECKING') ??
    candidates.find((a) => a.type === 'WALLET')
  );
}

/** Quanto ainda se deve no cartão, somando todas as faturas (inclui parcelas futuras). */
export function cardDebt(invoices: readonly Invoice[]): number {
  return invoices.reduce((s, i) => s + Math.max(0, i.remainingMinor), 0);
}

/** Fatura em que as compras de hoje caem. */
export function currentInvoice(invoices: readonly Invoice[], today: ISODate): Invoice | undefined {
  return invoices.find((i) => i.status === 'open' && today < i.closingDate);
}

/**
 * Pagamentos que ainda faltam: para cada fatura com valor em aberto além do já agendado, um
 * pagamento no vencimento (ou amanhã, se já venceu).
 */
export function pendingInvoicePayments(
  invoices: readonly Invoice[],
  today: ISODate,
): { month: string; date: ISODate; amountMinor: number }[] {
  const tomorrow = addDaysISO(today, 1);
  return invoices
    .map((i) => ({
      month: i.month,
      date: i.dueDate > today ? i.dueDate : tomorrow,
      amountMinor: i.remainingMinor - i.scheduledMinor,
    }))
    .filter((p) => p.amountMinor > 0);
}

/**
 * Parcelas de uma compra no cartão: a primeira na data da compra e na fatura dela, as outras
 * um mês depois cada, na fatura seguinte. Os centavos que sobram vão para as primeiras.
 */
export function cardInstallmentPlan(
  purchaseDate: ISODate,
  totalMinor: number,
  count: number,
  closingDay: number | null,
): { index: number; amountMinor: number; occurredOn: ISODate; invoiceMonth: string }[] {
  const first = invoiceMonthFor(purchaseDate, closingDay);
  return splitInstallments(totalMinor, count).map((amountMinor, i) => ({
    index: i + 1,
    amountMinor,
    occurredOn: toISODate(addMonths(parseISO(purchaseDate), i)),
    invoiceMonth: addMonthKey(first, i),
  }));
}
