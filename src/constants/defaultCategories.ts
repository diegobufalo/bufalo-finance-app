import type { NewCategory } from '@/db/schema';

/** Categorias criadas no primeiro uso. `key` é a chave de tradução do nome (`categories.<key>`). */
export type SeedCategory = Pick<NewCategory, 'kind' | 'color' | 'icon'> & { key: string };

/** Ícones do conjunto Ionicons (@expo/vector-icons). */
export const DEFAULT_CATEGORIES: SeedCategory[] = [
  { key: 'salary', kind: 'INCOME', color: '#2F9E6E', icon: 'cash' },
  { key: 'freelance', kind: 'INCOME', color: '#3B7DD8', icon: 'laptop' },
  { key: 'investments', kind: 'INCOME', color: '#7A5AC8', icon: 'trending-up' },
  { key: 'gift', kind: 'INCOME', color: '#C9508B', icon: 'gift' },
  { key: 'otherIncome', kind: 'INCOME', color: '#7D8A84', icon: 'ellipsis-horizontal' },
  { key: 'food', kind: 'EXPENSE', color: '#D98E04', icon: 'fast-food' },
  { key: 'transport', kind: 'EXPENSE', color: '#3B7DD8', icon: 'car' },
  { key: 'housing', kind: 'EXPENSE', color: '#7A5AC8', icon: 'home' },
  { key: 'bills', kind: 'EXPENSE', color: '#C9508B', icon: 'receipt' },
  { key: 'health', kind: 'EXPENSE', color: '#2F9E6E', icon: 'medkit' },
  { key: 'education', kind: 'EXPENSE', color: '#4F5BD5', icon: 'school' },
  { key: 'leisure', kind: 'EXPENSE', color: '#E0B13A', icon: 'game-controller' },
  { key: 'shopping', kind: 'EXPENSE', color: '#D64545', icon: 'cart' },
  { key: 'subscriptions', kind: 'EXPENSE', color: '#1F8A8A', icon: 'repeat' },
  { key: 'otherExpense', kind: 'EXPENSE', color: '#7D8A84', icon: 'ellipsis-horizontal' },
];
