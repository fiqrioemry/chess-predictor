// Mirror of server/src/config/constant/permission.constant.ts
export const PERMISSIONS = {
  PREDICTION_USE: "prediction.use",

  USER_CREATE: "user.create",
  USER_READ: "user.read",
  USER_UPDATE: "user.update",
  USER_DELETE: "user.delete",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
