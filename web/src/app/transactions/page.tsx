import type { Metadata } from 'next';
import { Transactions } from '@/views/Transactions';
export const metadata: Metadata = { title: 'Гүйлгээ' };
export default function Page() { return <Transactions />; }
