const LOCAL_API = "http://localhost:5000/api/v1";
const DEPLOYED_API = "https://next-inovation-six.vercel.app/api/v1";

const isLocal = (url: string | undefined) => !url || /localhost|127\.0\.0\.1/.test(url);

// Docker sets a private API_INTERNAL_URL. A public URL wins next.
// On Vercel the public URL is often still localhost, so use the deployed API.
export const apiBase =
  !isLocal(process.env.API_INTERNAL_URL) ? process.env.API_INTERNAL_URL!
  : !isLocal(process.env.NEXT_PUBLIC_API_BASE_URL) ? process.env.NEXT_PUBLIC_API_BASE_URL!
  : process.env.VERCEL === "1" ? DEPLOYED_API
  : (process.env.NEXT_PUBLIC_API_BASE_URL ?? LOCAL_API);
