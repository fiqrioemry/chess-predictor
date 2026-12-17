export function generateRandomToken(): string {
  return crypto.randomUUID();
}
