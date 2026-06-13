import type { NewCategory } from '@/db/schema';

/** Ícones usam nomes do conjunto Ionicons (@expo/vector-icons). */
type SeedCategory = Pick<NewCategory, 'name' | 'kind' | 'color' | 'icon'>;

export const DEFAULT_EXPENSE_CATEGORIES: SeedCategory[] = [
  { name: 'Alimentação', kind: 'EXPENSE', color: '#F58529', icon: 'fast-food' },
  { name: 'Transporte', kind: 'EXPENSE', color: '#0095F6', icon: 'car' },
  { name: 'Moradia', kind: 'EXPENSE', color: '#8134AF', icon: 'home' },
  { name: 'Contas', kind: 'EXPENSE', color: '#DD2A7B', icon: 'receipt' }, // água, luz, telefone...
  { name: 'Saúde', kind: 'EXPENSE', color: '#2EA043', icon: 'medkit' },
  { name: 'Educação', kind: 'EXPENSE', color: '#515BD4', icon: 'school' },
  { name: 'Lazer', kind: 'EXPENSE', color: '#FEDA77', icon: 'game-controller' },
  { name: 'Compras', kind: 'EXPENSE', color: '#ED4956', icon: 'cart' },
  { name: 'Assinaturas', kind: 'EXPENSE', color: '#00B5AD', icon: 'repeat' },
  { name: 'Outros', kind: 'EXPENSE', color: '#8E8E8E', icon: 'ellipsis-horizontal' },
];

export const DEFAULT_INCOME_CATEGORIES: SeedCategory[] = [
  { name: 'Salário', kind: 'INCOME', color: '#2EA043', icon: 'cash' },
  { name: 'Freelance', kind: 'INCOME', color: '#0095F6', icon: 'laptop' },
  { name: 'Investimentos', kind: 'INCOME', color: '#8134AF', icon: 'trending-up' },
  { name: 'Presente', kind: 'INCOME', color: '#DD2A7B', icon: 'gift' },
  { name: 'Outros', kind: 'INCOME', color: '#8E8E8E', icon: 'ellipsis-horizontal' },
];

export const DEFAULT_CATEGORIES: SeedCategory[] = [
  ...DEFAULT_INCOME_CATEGORIES,
  ...DEFAULT_EXPENSE_CATEGORIES,
];
