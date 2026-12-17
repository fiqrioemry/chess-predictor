import { isIP } from "node:net";
import { Context } from "hono";
import { getConnInfo } from "hono/bun";

// Production is Cloudflare -> Traefik -> this server, so the TCP peer is the proxy, and Traefik's
// X-Forwarded-For / X-Real-IP hold a Cloudflare edge address. Only CF-Connecting-IP is the
// visitor there; the others cover setups without Cloudflare. A client that reaches the server
// directly can forge these headers, so use the result for display, never for access control.
export function getClientIp(c: Context): string | null {
  const candidates = [
    c.req.header("cf-connecting-ip"),
    c.req.header("x-forwarded-for")?.split(",")[0],
    c.req.header("x-real-ip"),
    socketAddress(c),
  ];

  for (const candidate of candidates) {
    // ::ffff:1.2.3.4 is an IPv4 peer seen through an IPv6 socket.
    const ip = candidate?.trim().replace(/^::ffff:(?=\d+\.)/i, "");
    if (ip && isIP(ip)) return ip;
  }
  return null;
}

function socketAddress(c: Context): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined; // no Bun server behind the request, e.g. app.request() in tests
  }
}
