/**
 * Lançamento dividido em categorias: o total fica no lançamento e cada parte diz quanto dele
 * vai para uma categoria. Sem partes, o lançamento inteiro é da própria categoria.
 */

export type SplitPart = { categoryId: string | null; amountMinor: number };

/** Partes de um lançamento por categoria; sem divisão, uma parte só com o total. */
export function categoryAmounts(
  tx: { categoryId: string | null; amountMinor: number },
  splits?: readonly SplitPart[] | null,
): SplitPart[] {
  if (splits && splits.length > 0) return splits.map((s) => ({ ...s }));
  return [{ categoryId: tx.categoryId, amountMinor: tx.amountMinor }];
}

/** Quanto do lançamento vai para uma categoria (null = sem categoria). */
export function amountForCategory(
  tx: { categoryId: string | null; amountMinor: number },
  splits: readonly SplitPart[] | null | undefined,
  categoryId: string | null,
): number {
  return categoryAmounts(tx, splits)
    .filter((p) => p.categoryId === categoryId)
    .reduce((s, p) => s + p.amountMinor, 0);
}

/** Total ainda não distribuído entre as partes (negativo quando as partes passam do total). */
export function splitRemainder(totalMinor: number, parts: readonly SplitPart[]): number {
  return totalMinor - parts.reduce((s, p) => s + p.amountMinor, 0);
}

/**
 * Erro de uma divisão como chave de tradução, ou null se válida: pelo menos duas partes, todas
 * com categoria e valor positivo, somando exatamente o total.
 */
export function splitError(totalMinor: number, parts: readonly SplitPart[]): string | null {
  if (parts.length < 2) return 'split_min_parts';
  if (parts.some((p) => !p.categoryId)) return 'split_category_required';
  if (parts.some((p) => !Number.isInteger(p.amountMinor) || p.amountMinor <= 0))
    return 'split_amount_required';
  if (splitRemainder(totalMinor, parts) !== 0) return 'split_sum_mismatch';
  return null;
}

/** Agrupa as partes pelo id do lançamento. */
export function groupSplits<T extends SplitPart & { transactionId: string }>(
  rows: readonly T[],
): Map<string, SplitPart[]> {
  const map = new Map<string, SplitPart[]>();
  for (const r of rows) {
    const list = map.get(r.transactionId) ?? [];
    list.push({ categoryId: r.categoryId, amountMinor: r.amountMinor });
    map.set(r.transactionId, list);
  }
  return map;
}
