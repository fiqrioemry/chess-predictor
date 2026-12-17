export type RoleEnum = "USER" | "ADMIN";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: RoleEnum;
  status: "ACTIVE" | "INACTIVE" | "BANNED";
  verifiedAt: string | null;
  lastLogin: string | null;
};

export type MeResponse = {
  user: AuthUser;
  permissions: string[]; // ["*"] means everything
};

export type LoginResponse = {
  token: string;
  expiredAt: string;
  user: Pick<AuthUser, "id" | "name" | "role" | "email">;
};

export type RefreshResponse = {
  token: string;
  expiredAt: string;
};
