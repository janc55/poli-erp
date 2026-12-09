/** @type {import('next').NextConfig} */
const standalone =
  process.env.NEXT_STANDALONE === undefined
    ? process.platform !== 'win32'
    : process.env.NEXT_STANDALONE === 'true';

const nextConfig = {
  ...(standalone ? { output: 'standalone' } : {}),
  transpilePackages: ['@poli-erp/shared'],
};

export default nextConfig;
