import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Tree-shake icon imports so pages only pay for the icons they use.
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  // Serve modern formats and cache optimized images for a month.
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 2678400,
    // Uploaded studio images are served from /api/media, so no remote hosts
    // are allowed by default. Add a host here only if you need one.
    remotePatterns: [],
  },
  output: 'standalone',
  // Keep the Postgres driver out of the bundler. It needs Node.js built-ins
  // such as fs, and the instrumentation hook is also compiled for edge.
  serverExternalPackages: ['pg'],
  // The content policy lists every outside host the app loads: analytics,
  // fonts and the Cloudflare bot check. Dev needs eval for hot reload.
  async headers() {
    const script = [
      "'self'",
      "'unsafe-inline'",
      'https://www.googletagmanager.com',
      'https://connect.facebook.net',
      'https://challenges.cloudflare.com',
    ];
    if (process.env.NODE_ENV === 'development') script.push("'unsafe-eval'");
    const csp = [
      "default-src 'self'",
      `script-src ${script.join(' ')}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://www.googletagmanager.com https://www.facebook.com",
      "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://connect.facebook.net https://challenges.cloudflare.com",
      'frame-src https://challenges.cloudflare.com',
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self' https://accept.authorize.net https://test.authorize.net",
      "object-src 'none'",
    ].join('; ');

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          { key: 'Content-Security-Policy', value: csp },
        ],
      },
    ];
  },
  webpack: (config, {dev}) => {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;
