type loginResponse = {
  token: string;
  expiredAt: Date;
  user: {
    id: string;
    name: string;
    role: string;
    email: string;
  };
};

type createUserActivityLogData = {
  userId: string;
  action: string;
  metadata?: Record<string, any>;
};

export { loginResponse, createUserActivityLogData };
