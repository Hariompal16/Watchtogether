import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import LoadingButton from "../components/LoadingButton";
export default function Auth({ register = false }) {
  const [form, setForm] = useState({}),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    { login } = useAuth(),
    nav = useNavigate();
  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(
        register ? "/auth/register" : "/auth/login",
        register ? form : { identity: form.identity, password: form.password },
      );
      nav("/dashboard");
    } catch (e) {
      setError(e.response?.data?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };
  return (
    <main className="auth">
      <section className="auth-copy">
        <span className="logo">◉ WatchTogether</span>
        <h1>
          Watch the moments
          <br />
          <i>that matter.</i>
        </h1>
        <p>A shared cinema, built for the people you miss.</p>
      </section>
      <form className="auth-card" onSubmit={submit}>
        <h2>{register ? "Create your account" : "Welcome back"}</h2>
        <p>
          {register
            ? "Begin a new watch party in seconds."
            : "Sign in to return to your rooms."}
        </p>
        {error && <div className="error">{error}</div>}
        {register && (
          <>
            <input
              required
              placeholder="Full name"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <input
              required
              placeholder="Username"
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
          </>
        )}
        <input
          required
          type={register ? "email" : "text"}
          placeholder={register ? "Email address" : "Email or username"}
          onChange={(e) =>
            setForm({
              ...form,
              [register ? "email" : "identity"]: e.target.value,
            })
          }
        />
        <input
          required
          minLength="8"
          type="password"
          placeholder="Password"
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        {register && (
          <input
            required
            minLength="8"
            type="password"
            placeholder="Confirm password"
            onChange={(e) =>
              setForm({ ...form, confirmPassword: e.target.value })
            }
          />
        )}
        <LoadingButton type="submit" loading={loading}>
          {register ? "Create account" : "Sign in"}
        </LoadingButton>
        <small>
          {register ? "Already have an account?" : "New to WatchTogether?"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </small>
      </form>
    </main>
  );
}
