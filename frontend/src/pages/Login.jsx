import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { formatApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      navigate("/styles");
    } catch (err) {
      setError(formatApiError(err.response?.data?.detail) || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 flex" data-testid="login-page">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-zinc-950 flex-col justify-between p-12">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-white rounded-sm"></div>
            <span className="text-white font-bold text-lg font-heading">Line Apparel</span>
          </div>
        </div>
        <div>
          <blockquote className="text-zinc-300 text-lg font-light leading-relaxed mb-6">
            "The single source of truth for every style, season, and supplier relationship."
          </blockquote>
          <p className="text-zinc-500 text-sm">PLM Platform for the Apparel Industry</p>
        </div>
        <div>
          <img
            src="https://images.unsplash.com/photo-1620799139507-2a76f79a2f4d?w=600&auto=format&fit=crop&q=60"
            alt="Apparel"
            className="w-full h-48 object-cover rounded-sm opacity-40"
          />
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm animate-fade-in">
          <div className="lg:hidden flex items-center gap-2 mb-10">
            <div className="w-5 h-5 bg-zinc-950 rounded-sm"></div>
            <span className="font-bold text-lg font-heading">Line Apparel PLM</span>
          </div>

          <h1 className="text-3xl font-bold text-zinc-950 mb-2 font-heading">Sign in</h1>
          <p className="text-zinc-500 text-sm mb-8">Access your PLM workspace</p>

          <form onSubmit={handleSubmit} className="space-y-5" data-testid="login-form">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
                className="rounded-sm border-zinc-200 focus:border-zinc-950 focus:ring-1 focus:ring-zinc-950 h-10"
                data-testid="login-email-input"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs font-semibold uppercase tracking-widest text-zinc-500">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="rounded-sm border-zinc-200 focus:border-zinc-950 focus:ring-1 focus:ring-zinc-950 h-10"
                data-testid="login-password-input"
              />
            </div>

            {error && (
              <div className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-sm px-3 py-2" data-testid="login-error">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-10 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm font-medium transition-colors"
              data-testid="login-submit-button"
            >
              {loading ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <p className="text-zinc-400 text-xs mt-8 text-center">
            Line Apparel PLM &copy; 2026. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
