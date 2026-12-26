import type { Metadata } from 'next';
import { Help } from '@/views/Help';
export const metadata: Metadata = { title: 'Төлбөр хүрэхгүй бол' };
export default function Page() { return <Help />; }
