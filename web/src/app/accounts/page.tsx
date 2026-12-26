import type { Metadata } from 'next';
import { Accounts } from '@/views/Accounts';
export const metadata: Metadata = { title: 'Данс' };
export default function Page() { return <Accounts />; }
