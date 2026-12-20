const nextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingExcludes: { '/*': ['./.data/**/*'] },
  experimental: {
    serverActions: { bodySizeLimit: '24kb' },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "base-uri 'none'; form-action 'self'; frame-ancestors 'none'" },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        source: '/partner',
        headers: [{ key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }],
      },
    ];
  },
};

export default nextConfig;
