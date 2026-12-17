import { z } from "zod";

export const loginRequest = z.object({
  email: z.email("Invalid email address"),
  password: z.string().min(1, "password is required"),
});

export type LoginRequest = z.infer<typeof loginRequest>;
