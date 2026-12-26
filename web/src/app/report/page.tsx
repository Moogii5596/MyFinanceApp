import type { Metadata } from 'next';
import { Report } from '@/views/Report';
export const metadata: Metadata = { title: 'Тайлан' };
export default function Page() { return <Report />; }
