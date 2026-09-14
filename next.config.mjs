/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // needed for Convex file uploads in RSC context
  },
  async redirects() {
    return [
      {
        source: '/error',
        destination: '/academia',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
