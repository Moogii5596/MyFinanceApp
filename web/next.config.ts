import type { NextConfig } from 'next';

// Серверт мэдээлэл хадгалдаггүй тул бүрэн статик сайт болгон гаргана.
const config: NextConfig = { output: 'export', trailingSlash: true, turbopack: { root: import.meta.dirname } };
export default config;
