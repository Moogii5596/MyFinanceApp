import type { NextConfig } from 'next';

// Хуудаснууд статик. Бүртгэл, синкийг worker/ хариуцна.
const config: NextConfig = { output: 'export', trailingSlash: true, turbopack: { root: import.meta.dirname } };
export default config;
