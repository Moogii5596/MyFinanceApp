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

export interface AppState {
  version: 1;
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
