/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@libsql/client"],
  // Permet une compilation de vérification à part, sans toucher au .next du serveur de dev.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};
export default nextConfig;
