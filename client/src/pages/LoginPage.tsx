import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Icon } from "@/components/Icon";
import { ApiError } from "@/lib/axios";
import { useLogin } from "@/features/auth/auth.query";
import { loginSchema, type LoginInput } from "@/schemas/auth.schema";

export default function LoginPage() {
  const login = useLogin();
  const [showPassword, setShowPassword] = useState(false);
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
        <div className="login-brand">
          <span className="brand-mark big" aria-hidden>♞</span>
          <h1>Chess Predictor</h1>
          <p className="muted">Log in to analyse your games</p>
        </div>

        {formError && (
          <div className="alert" role="alert">
            {formError}
          </div>
        )}

        <label className="field">
          <span className="sr-only">Email</span>
          <span className="input-wrap">
            <Icon name="mail" />
            <input
              type="email"
              placeholder="Email"
              autoComplete="email"
              autoFocus
              aria-invalid={!!errors.email}
              {...register("email")}
            />
          </span>
          {errors.email && <small className="field-error">{errors.email.message}</small>}
        </label>

        <label className="field">
          <span className="sr-only">Password</span>
          <span className="input-wrap">
            <Icon name="lock" />
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              {...register("password")}
            />
            <button
              className="peek"
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              <Icon name={showPassword ? "eyeOff" : "eye"} />
            </button>
          </span>
          {errors.password && <small className="field-error">{errors.password.message}</small>}
        </label>

        <button className="btn big block" type="submit" disabled={login.isPending}>
          {login.isPending ? "Logging in…" : "Log In"}
        </button>
      </form>
    </main>
  );
}
