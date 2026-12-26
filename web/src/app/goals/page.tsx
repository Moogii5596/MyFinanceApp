import type { Metadata } from 'next';
import { Goals } from '@/views/Goals';
export const metadata: Metadata = { title: 'Зорилго' };
export default function Page() { return <Goals />; }
