export type DebtType = 'bank' | 'nbfi' | 'app' | 'bnpl' | 'person' | 'other';
export type Strategy = 'snowball' | 'avalanche';
export type Situation = 'ok' | 'hard' | 'late';

export interface Debt {
  id: string;
  name: string;
  type: DebtType;
  /** Үлдэгдэл, ₮ */
  balance: number;
  /** Анх бүртгэсэн үлдэгдэл: явц тооцоход */
  startBalance: number;
  /** Сарын хүү, хувиар (2.5 = 2.5%) */
  monthlyRate: number;
  /** Сард заавал төлөх дүн, ₮ */
  minPayment: number;
  /** Сарын хэдэнд төлдөг (1–31) */
  dueDay: number;
  overdue: boolean;
  /** YYYY-MM-DD */
  createdAt: string;
}

export interface Payment {
  id: string;
  debtId: string;
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  balanceBefore: number;
  balanceAfter: number;
  overdueBefore: boolean;
}

export interface Profile {
  income: number;
  essentials: number;
  /** Доод төлбөр дээр нэмж төлөх дүн */
  extra: number;
  strategy: Strategy;
  situation: Situation;
  rolledOver: boolean;
}

export type AccountType = 'cash' | 'bank' | 'savings';
export const ACCOUNT_TYPES: Record<AccountType, string> = { cash: 'Бэлэн мөнгө', bank: 'Банк, хэтэвч', savings: 'Хадгаламж' };
export interface Account {
  id: string; name: string; type: AccountType;
  /** Эхний үлдэгдэл. Одоогийн үлдэгдлийг гүйлгээнээс үргэлж бодож гаргана. */
  opening: number;
}
export type Flow = 'income' | 'expense';
export interface Category { id: string; name: string; kind: Flow }
export interface Tx {
  id: string;
  kind: Flow | 'transfer';
  /** Үргэлж эерэг. Чиглэлийг kind заана */
  amount: number;
  date: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note: string;
  /** Өрийн төлбөрөөс үүссэн бол */
  paymentId?: string;
  recurringId?: string;
}
export interface Recurring { id: string; name: string; kind: Flow; amount: number; categoryId: string; accountId: string; day: number; createdAt: string }
export interface Goal {
  id: string; name: string; target: number;
  /** YYYY-MM-DD эсвэл хоосон */
  deadline: string;
  /** Хасах дүн = буцааж авсан */
  entries: { id: string; amount: number; date: string }[];
}

export interface AppState {
  version: 1;
  accounts: Account[];
  categories: Category[];
  txs: Tx[];
  recurring: Recurring[];
  /** Ангилал → сарын хязгаар */
  budgets: Record<string, number>;
  goals: Goal[];
  onboarded: boolean;
  demo: boolean;
  profile: Profile;
  debts: Debt[];
  payments: Payment[];
  readLessons: string[];
}

export const DEBT_TYPES: Record<DebtType, string> = {
  bank: 'Банкны зээл',
  nbfi: 'ББСБ-ын зээл',
  app: 'Аппын зээл',
  bnpl: 'Хуваан төлөлт',
  person: 'Хувь хүний өр',
  other: 'Бусад',
};
