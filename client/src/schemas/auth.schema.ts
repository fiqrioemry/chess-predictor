import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().min(1, "Email is required").pipe(z.email("Invalid email address")),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;
