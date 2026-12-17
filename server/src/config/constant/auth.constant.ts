const authSuccessMessage = {
  LOGIN_SUCCESS: "User logged in successfully",
  REFRESH_SUCCESS: "Token refreshed successfully",
  GET_ME_SUCCESS: "Authenticated user retrieved successfully",
};

const authErrorMessage = {
  BAD_REQUEST: "Bad request",
  SESSION_REVOKED: "Session has been revoked",
  INVALID_CREDENTIALS: "Invalid email or password",
  USER_NOT_FOUND: "User not found",
  UNAUTHORIZED: "Unauthorized",
  FORBIDDEN: "Forbidden",
  TOO_MANY_REQUESTS: "Too many requests, please try again later",
  INVALID_TOKEN: "Invalid token",
  EMAIL_NOT_VERIFIED: "Email not verified",
  ACCOUNT_BANNED: "Account banned",
  INTERNAL_SERVER_ERROR: "Internal server error",
  ROUTE_NOT_FOUND: "Route not found",
};

const authErrorCode = {
  ROUTE_NOT_FOUND: "ROUTE_NOT_FOUND",
  BAD_REQUEST: "BAD_REQUEST",
  INTERNAL_SERVER_ERROR: "INTERNAL_SERVER_ERROR",
  FORBIDDEN: "FORBIDDEN",
  UNAUTHORIZED: "UNAUTHORIZED",
  TOO_MANY_REQUESTS: "TOO_MANY_REQUESTS",
  SESSION_REVOKED: "SESSION_REVOKED",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  USER_NOT_FOUND: "USER_NOT_FOUND",
  EMAIL_NOT_VERIFIED: "EMAIL_NOT_VERIFIED",
  ACCOUNT_BANNED: "ACCOUNT_BANNED",
  INVALID_TOKEN: "INVALID_TOKEN",
};

const authLimit = {
  // Sliding session: how often (seconds) an active session gets its expiry pushed forward.
  // The lifetime itself is SESSION_EXPIRES_IN, see config/env.ts.
  SESSION_RENEW_INTERVAL: 60 * 60,

  LOGIN: {
    limit: 5, // limit each IP to 5 login requests per windowSec
    windowSec: 60,
  },

  GET_ME: {
    limit: 60,
    windowSec: 60,
  },
};

export { authSuccessMessage, authErrorMessage, authErrorCode, authLimit };
