/** Session du pilote : un cookie signé HMAC-SHA256 (Web Crypto, compatible middleware Edge). */

export const SESSION_COOKIE = "pilot_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 jours

const encoder = new TextEncoder();

async function hmac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(secret: string, now = Date.now()): Promise<string> {
  const payload = String(now + SESSION_MAX_AGE * 1000);
  return `${payload}.${await hmac(secret, payload)}`;
}

export async function verifySessionToken(secret: string, token: string | undefined, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || Number(payload) < now) return false;
  return safeEqual(sig, await hmac(secret, payload));
}

export async function passwordMatches(input: string, expected: string): Promise<boolean> {
  // Compare des empreintes de même longueur pour ne rien révéler par le temps de réponse.
  const [a, b] = await Promise.all([hmac("pilot", input), hmac("pilot", expected)]);
  return safeEqual(a, b);
}
