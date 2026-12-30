/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@libsql/client"],
  // Permet une compilation de vérification à part, sans toucher au .next du serveur de dev.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // R42 : les anciennes adresses (avant les modules) restent valables.
  async redirects() {
    const moved = {
      "/aids": "/insurance/aids",
      "/withdrawals": "/insurance/withdrawals",
      "/changes": "/insurance/changes",
      "/insurance/entries": "/entries",
      "/history": "/insurance/sheets",
      "/insurance/history": "/insurance/sheets",
      "/fund/history": "/fund/sheets",
      "/reports": "/insurance/reports",
      "/positions": "/members/positions",
      "/members/fund": "/fund",
      "/settings/fund": "/fund/settings",
      "/events": "/settings/events",
    };
    return Object.entries(moved).map(([source, destination]) => ({ source, destination, permanent: false }));
  },
};
export default nextConfig;
