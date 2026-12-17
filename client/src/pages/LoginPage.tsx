import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@/lib/axios";
import { useLogin } from "@/features/auth/auth.query";
import { loginSchema, type LoginInput } from "@/schemas/auth.schema";

export default function LoginPage() {
  const login = useLogin();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = (values: LoginInput) =>
    login.mutate(values, {
      onError: (err) => {
        // Put the server's per-field validation messages next to their fields.
        if (err instanceof ApiError && err.errors) {
          for (const [field, message] of Object.entries(err.errors)) {
            if (field === "email" || field === "password") setError(field, { message });
          }
        }
      },
    });

  const formError = login.error && !(login.error instanceof ApiError && login.error.errors) ? login.error.message : null;

  return (
    <main className="center-page">
      <form className="card login" onSubmit={handleSubmit(onSubmit)} noValidate>
        <h1>Chess Predictor</h1>
        <p className="muted">Sign in to continue</p>

        {formError && (
          <div className="alert" role="alert">
            {formError}
          </div>
        )}

        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="email" autoFocus aria-invalid={!!errors.email} {...register("email")} />
          {errors.email && <small className="field-error">{errors.email.message}</small>}
        </label>

        <label className="field">
          <span>Password</span>
          <input type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...register("password")} />
          {errors.password && <small className="field-error">{errors.password.message}</small>}
        </label>

        <button className="btn primary block" type="submit" disabled={login.isPending}>
          {login.isPending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
