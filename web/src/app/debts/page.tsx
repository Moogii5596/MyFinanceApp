import type { Metadata } from 'next';
import { Debts } from '@/views/Debts';
export const metadata: Metadata = { title: 'Өрүүд' };
export default function Page() { return <Debts />; }
