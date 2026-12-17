type createSessionData = {
  id: string;
  userId: string;
  token: string;
  userAgent: string;
  ipAddress: string | null;
  expiresAt: Date;
};

export { createSessionData };
