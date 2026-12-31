import React, { useState } from "react";
import { User } from "../types";
import { UserCheck, ShieldAlert, KeyRound, UserPlus, LogIn, Sparkles } from "lucide-react";

interface AuthProps {
  onAuthSuccess: (user: User) => void;
  onBack: () => void;
}

export default function Auth({ onAuthSuccess, onBack }: AuthProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [email, setEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  setError(null);
  setSuccessMsg(null);

  // Verification step
  if (!isLogin && isVerifying) {
    if (!verificationCode.trim()) {
      setError("Please enter the verification code.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          code: verificationCode.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Verification failed.");
      }

      setSuccessMsg("Registration successful! You can now log in.");

      setIsVerifying(false);
      setIsLogin(true);

      setUsername("");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setVerificationCode("");
    } catch (err: any) {
      setError(err.message || "Verification failed.");
    } finally {
      setLoading(false);
    }

    return;
  }

  // Normal validation
  if (!username.trim() || !password.trim()) {
    setError("Please fill in all fields.");
    return;
  }

  if (!isLogin && !email.trim()) {
    setError("Please enter your email address.");
    return;
  }

  if (!isLogin && password !== confirmPassword) {
    setError("Passwords do not match.");
    return;
  }

  setLoading(true);

  try {
    const endpoint = isLogin
      ? "/api/auth/login"
      : "/api/auth/register";

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: username.trim(),
        email: email.trim(),
        password: password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "An error occurred. Please try again."
      );
    }

    if (isLogin) {
      // Existing login functionality
      onAuthSuccess(data.user);
    } else {
      // Registration successful, but email verification is required
      setSuccessMsg(
        "Verification code sent to your email. Please enter the code below."
      );
      setIsVerifying(true);
    }
  } catch (err: any) {
    setError(err.message || "Failed to connect to the server.");
  } finally {
    setLoading(false);
  }
};

  return (
    <div
      className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl relative overflow-hidden"
      id="auth_container"
    >
      {/* Visual neon accents */}
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-pink-500 to-yellow-500" />
      <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-pink-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="text-center mb-8 relative">
        <div className="inline-flex p-3 bg-blue-500/10 text-blue-400 rounded-xl mb-3">
          {isLogin ? <LogIn size={28} /> : <UserPlus size={28} />}
        </div>

        <h2 className="text-2xl font-black text-white tracking-tight">
          {isLogin ? "Racer Account Login" : "Racer Registration"}
        </h2>

        <p className="text-slate-400 text-sm mt-1">
          {isLogin
            ? "Sign in to save scores & compete on the leaderboards."
            : "Create your free racing pilot profile today."}
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/20 text-red-400 p-3.5 rounded-lg text-sm mb-6 animate-pulse">
          <ShieldAlert className="flex-shrink-0 mt-0.5" size={18} />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-3.5 rounded-lg text-sm mb-6">
          <Sparkles className="flex-shrink-0 mt-0.5" size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">

        {/* Username */}
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
            Pilot Name / Username
          </label>

          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
              <UserCheck size={18} />
            </span>

            <input
              type="text"
              required
              placeholder="e.g. SpeedDemon"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-lg pl-11 pr-4 py-3 text-white placeholder-slate-600 focus:outline-none transition-all text-sm font-medium"
            />
          </div>
        </div>

        {/* Email - Registration only */}
        {!isLogin && (
          <div className="animate-fade-in">
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              Email Address
            </label>

            <div className="relative">
              <input
                type="email"
                required
                placeholder="e.g. racer@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-lg px-4 py-3 text-white placeholder-slate-600 focus:outline-none transition-all text-sm font-medium"
              />
            </div>
          </div>
        )}

        {/* Verification Code */}
{!isLogin && isVerifying && (
  <div className="animate-fade-in">
    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
      Verification Code
    </label>

    <input
      type="text"
      required
      maxLength={6}
      placeholder="Enter 6-digit code"
      value={verificationCode}
      onChange={(e) => setVerificationCode(e.target.value)}
      className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-lg px-4 py-3 text-white placeholder-slate-600 focus:outline-none transition-all text-sm font-medium"
    />
  </div>
)}

        {/* Password */}
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
            Secure Password
          </label>

          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
              <KeyRound size={18} />
            </span>

            <input
              type="password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-lg pl-11 pr-4 py-3 text-white placeholder-slate-600 focus:outline-none transition-all text-sm font-medium"
            />
          </div>
        </div>

        {/* Confirm Password - Registration only */}
        {!isLogin && (
          <div className="animate-fade-in">
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              Confirm Password
            </label>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                <KeyRound size={18} />
              </span>

              <input
                type="password"
                required
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-lg pl-11 pr-4 py-3 text-white placeholder-slate-600 focus:outline-none transition-all text-sm font-medium"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow-lg shadow-blue-700/20 transition-all text-sm uppercase tracking-wide cursor-pointer flex items-center justify-center gap-2"
        >
          {loading ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : isLogin ? (
          "Authenticate Pilot"
          ) : isVerifying ? (
          "Verify Email"
          ) : (
          "Complete Registration"
          )}
          
        </button>
      </form>

      <div className="mt-6 pt-6 border-t border-slate-800 text-center flex flex-col gap-3">
        <button
          onClick={() => {
            setIsLogin(!isLogin);
            setError(null);
            setSuccessMsg(null);
          }}
          className="text-xs text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
        >
          {isLogin
            ? "Don't have a profile? Create one here →"
            : "Already registered? Sign in here →"}
        </button>

        <button
          onClick={onBack}
          className="text-xs text-slate-500 hover:text-slate-400"
        >
          Cancel and return to Menu
        </button>
      </div>
    </div>
  );
}