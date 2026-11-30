const isLocal = (url) => !url || /localhost|127\.0\.0\.1/.test(url);
const onVercel = process.env.VERCEL === "1";
// Vercel builds often still have the localhost defaults. Point those at the live API and site.
const publicApi = !isLocal(process.env.NEXT_PUBLIC_API_BASE_URL)
  ? process.env.NEXT_PUBLIC_API_BASE_URL
  : onVercel ? "https://next-inovation-six.vercel.app/api/v1" : "http://localhost:5000/api/v1";
const publicSite = !isLocal(process.env.NEXT_PUBLIC_SITE_URL)
  ? process.env.NEXT_PUBLIC_SITE_URL
  : onVercel ? "https://next-inovation-5rz8.vercel.app" : "http://localhost:3000";

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_API_BASE_URL: publicApi,
    NEXT_PUBLIC_SITE_URL: publicSite,
  },
  output: "standalone", // small production image (see Dockerfile)
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};
export default nextConfig;
