import { RoleEnum } from "generated/prisma";

export const PERMISSIONS = {
  PREDICTION_USE: "prediction.use",

  USER_CREATE: "user.create",
  USER_READ: "user.read",
  USER_UPDATE: "user.update",
  USER_DELETE: "user.delete",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const USER_PERMISSIONS: Permission[] = [PERMISSIONS.PREDICTION_USE];

export const ROLE_PERMISSIONS: Record<RoleEnum, Permission[] | ["*"]> = {
  [RoleEnum.USER]: USER_PERMISSIONS,
  [RoleEnum.ADMIN]: ["*"],
};

export function getPermissionsForRole(role: RoleEnum): Permission[] | ["*"] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(role: RoleEnum, permission: Permission): boolean {
  const perms = getPermissionsForRole(role);
  if (perms[0] === "*") return true;
  return (perms as Permission[]).includes(permission);
}
