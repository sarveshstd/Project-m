import os from 'node:os';

function getLanOrigins() {
  const origins = ['localhost', '127.0.0.1'];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const iface of list ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        origins.push(iface.address);
      }
    }
  }
  return origins;
}

const isProdBuild = process.env.NEXT_BUILD_MODE === 'export';
const prodBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(isProdBuild
    ? {
      output: 'export',
      ...(prodBasePath ? { basePath: prodBasePath } : {}),
      env: {
        NEXT_PUBLIC_BASE_PATH: prodBasePath,
      },
    }
    : {}),
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  ...(!isProdBuild
    ? {
      allowedDevOrigins: getLanOrigins(),
      async rewrites() {
        return [
          {
            source: '/api/:path*',
            destination: 'http://127.0.0.1:8080/api/:path*',
          },
        ];
      },
    }
    : {}),
};

export default nextConfig;
