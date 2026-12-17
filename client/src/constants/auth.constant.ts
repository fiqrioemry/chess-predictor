// The server slides the session expiry on normal requests, but only on requests; an
// open tab that sits idle would still run down. Renew it this often while the app is open.
export const SESSION_REFRESH_INTERVAL_MS = 30 * 60 * 1000;
