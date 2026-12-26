import type { Metadata } from 'next';
import { Account } from '@/views/Account';
export const metadata: Metadata = { title: 'Бүртгэл' };
export default function Page() { return <Account />; }
