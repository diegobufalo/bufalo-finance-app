import { type ISODate, monthKey } from './dates';

/** Patrimônio: bem com valor atualizado à mão (imóvel, veículo...). */
export const ASSET_KINDS = ['PROPERTY', 'VEHICLE', 'OTHER'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export type Valuation = { valueMinor: number; valuedOn: ISODate; createdAt?: number };

/** Avaliações da mais recente para a mais antiga; no mesmo dia, vale a gravada por último. */
export function sortValuations<T extends Valuation>(list: readonly T[]): T[] {
  return [...list].sort(
    (a, b) => b.valuedOn.localeCompare(a.valuedOn) || (b.createdAt ?? 0) - (a.createdAt ?? 0),
  );
}

/** Valor do bem numa data: a avaliação mais recente até ela (sem nenhuma, undefined). */
export function valueOn<T extends Valuation>(list: readonly T[], date: ISODate): T | undefined {
  return sortValuations(list).find((v) => v.valuedOn <= date);
}

export type AssetCost = {
  accountId?: string;
  categoryId: string | null;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: number;
  occurredOn: ISODate;
};

/**
 * Custo de um patrimônio: saídas ligadas a ele, menos as entradas (ex.: venda de peça,
 * reembolso do seguro), no mês de `ref` e no ano de `ref`, e o total do ano por categoria.
 */
export function assetCosts(rows: readonly AssetCost[], ref: ISODate) {
  const month = monthKey(ref);
  const year = ref.slice(0, 4);
  let monthMinor = 0;
  let yearMinor = 0;
  const byCat = new Map<string | null, number>();
  for (const r of rows) {
    if (r.type === 'TRANSFER' || !r.occurredOn.startsWith(year)) continue;
    const v = r.type === 'EXPENSE' ? r.amountMinor : -r.amountMinor;
    yearMinor += v;
    if (monthKey(r.occurredOn) === month) monthMinor += v;
    byCat.set(r.categoryId, (byCat.get(r.categoryId) ?? 0) + v);
  }
  const byCategory = [...byCat.entries()]
    .map(([categoryId, totalMinor]) => ({ categoryId, totalMinor }))
    .sort((a, b) => b.totalMinor - a.totalMinor);
  return { monthMinor, yearMinor, byCategory };
}

/**
 * Patrimônio sugerido para uma descrição: o do lançamento mais recente com a mesma descrição
 * (sem diferenciar maiúsculas nem espaços nas pontas).
 */
export function suggestAsset(
  history: readonly { description: string | null; assetId: string | null; occurredOn: ISODate }[],
  description: string,
): string | null {
  const key = description.trim().toLowerCase();
  if (!key) return null;
  let best: { assetId: string; occurredOn: ISODate } | null = null;
  for (const h of history) {
    if (!h.assetId || h.description?.trim().toLowerCase() !== key) continue;
    if (!best || h.occurredOn > best.occurredOn)
      best = { assetId: h.assetId, occurredOn: h.occurredOn };
  }
  return best?.assetId ?? null;
}
