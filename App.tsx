import React, { useState, useEffect } from "react";
import { User, GameMode, GameStats } from "./types";
import GameCanvas from "./components/GameCanvas";
import Auth from "./components/Auth";
import Leaderboard from "./components/Leaderboard";
import { Trophy, LogIn, LogOut, Car, Sparkles, User as UserIcon, Award, Play, AlertCircle, RefreshCw } from "lucide-react";

export default function App() {
  // Navigation / screen routing states
  const [screen, setScreen] = useState<"menu" | "auth" | "game" | "game_over">("menu");
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [gameMode, setGameMode] = useState<GameMode>("guest");
  
  // Game ending stats
  const [lastGameStats, setLastGameStats] = useState<GameStats | null>(null);
  
  // Guest submissions
  const [guestNickname, setGuestNickname] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Read saved user session from localStorage (helps if page is refreshed in the iframe)
  useEffect(() => {
    const savedUser = localStorage.getItem("racer_pilot_user");
    if (savedUser) {
      try {
        setCurrentUser(JSON.parse(savedUser));
      } catch (e) {
        localStorage.removeItem("racer_pilot_user");
      }
    }
  }, []);

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem("racer_pilot_user", JSON.stringify(user));
    setScreen("menu");
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem("racer_pilot_user");
  };

  const handleGameOver = (stats: GameStats) => {
    setLastGameStats(stats);
    setSubmitted(false);
    setSubmitError(null);
    
    // Auto populate default guest name if applicable
    if (!currentUser) {
      setGuestNickname("Guest Pilot");
    }

    setScreen("game_over");
  };

  const submitScoreToDatabase = async () => {
    if (submitted || isSubmitting) return;

    const usernameToSubmit = currentUser ? currentUser.username : guestNickname.trim();
    if (!usernameToSubmit) {
      setSubmitError("Please enter a valid nickname.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    // Score to submit: Player 1 score is the primary pilot score
    const scoreToSubmit = lastGameStats ? lastGameStats.scoreP1 : 0;

    try {
      const response = await fetch("/api/leaderboard/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: usernameToSubmit,
          score: scoreToSubmit,
          isGuest: !currentUser,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to submit score.");
      }

      setSubmitted(true);
      
      // Update local totalScore for active logged-in pilot
      if (currentUser) {
        const updatedUser = {
          ...currentUser,
          totalScore: currentUser.totalScore + scoreToSubmit,
        };
        setCurrentUser(updatedUser);
        localStorage.setItem("racer_pilot_user", JSON.stringify(updatedUser));
      }
    } catch (err: any) {
      setSubmitError(err.message || "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col font-sans selection:bg-blue-500/30 selection:text-blue-200" id="app_root">
      {/* Top cyber navigation bar */}
      <header className="border-b border-slate-800 bg-slate-900/40 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => setScreen("menu")}>
          <div className="p-2 bg-gradient-to-br from-blue-500 to-pink-500 rounded-lg text-white shadow-md shadow-blue-500/20">
            <Car size={24} className="animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-wider uppercase bg-gradient-to-r from-blue-400 via-pink-400 to-yellow-400 bg-clip-text text-transparent">
              Racing Champion
            </h1>
            <p className="text-[10px] text-slate-500 font-mono uppercase tracking-widest leading-none">
              High Speed HTML5 Arcade
            </p>
          </div>
        </div>

        {/* User login / status area */}
        <div className="flex items-center gap-3">
          {currentUser ? (
            <div className="flex items-center gap-4 bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl">
              <div className="flex flex-col items-end">
                <span className="text-[10px] text-slate-500 font-mono font-semibold uppercase tracking-wider leading-none">
                  Logged In Pilot
                </span>
                <span className="text-sm font-black text-slate-200 mt-1">
                  {currentUser.username}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div className="flex flex-col items-end">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider leading-none">
                  Total Score
                </span>
                <span className="text-xs font-bold text-yellow-400 font-mono mt-1">
                  {currentUser.totalScore.toLocaleString()}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="ml-2 p-2 hover:bg-slate-800 text-slate-500 hover:text-red-400 rounded-lg transition"
                title="Log Out Pilot"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            screen !== "auth" && (
              <button
                onClick={() => setScreen("auth")}
                className="flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs font-bold uppercase tracking-wider rounded-xl text-slate-200 transition cursor-pointer"
              >
                <LogIn size={14} /> Registered Login
              </button>
            )
          )}
        </div>
      </header>

      {/* Main page stage */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-10 flex flex-col items-center justify-center">
        
        {/* VIEW 1: DASHBOARD / HOME MENU */}
        {screen === "menu" && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 w-full items-start">
            
            {/* Left/Middle Column - Mode Selection menu */}
            <div className="lg:col-span-3 flex flex-col gap-6 bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-blue-500" />
              
              <div className="mb-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-full font-mono text-[10px] uppercase tracking-wider mb-3">
                  <Sparkles size={10} /> v1.0.4 Online Arcade
                </div>
                <h2 className="text-3xl font-black text-white tracking-tight leading-tight">
                  Choose Your Racing Formula
                </h2>
                <p className="text-slate-400 text-sm mt-1.5">
                  Engage in high-octane dodging matches. Create an account to save cumulative career records and dominate the PRO standings!
                </p>
              </div>

              {/* Mode Selectors List */}
              <div className="grid grid-cols-1 gap-4">
                
                {/* 1. Guest Mode - Solo Player */}
                <div className="group bg-slate-950 hover:bg-slate-950/80 border border-slate-800 hover:border-blue-500/50 p-5 rounded-xl transition-all cursor-pointer flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  onClick={() => {
                    setGameMode("guest");
                    setScreen("game");
                  }}
                >
                  <div className="flex gap-4 items-start">
                    <div className="p-3 bg-blue-500/10 text-blue-400 rounded-lg group-hover:scale-105 transition">
                      <Car size={24} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-white text-base group-hover:text-blue-400 transition">
                          Guest Mode (Solo Practice)
                        </h3>
                        <span className="px-1.5 py-0.5 bg-slate-800 text-[8px] text-slate-400 font-bold rounded uppercase">
                          No Account
                        </span>
                      </div>
                      <p className="text-slate-400 text-xs mt-1">
                        Drive alone, practice controls, stay on road. Submit Guest High Scores when you crash.
                      </p>
                    </div>
                  </div>
                  <button className="px-4 py-2 bg-slate-900 hover:bg-blue-600 border border-slate-800 hover:border-blue-500 text-slate-300 hover:text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1">
                    <Play size={12} /> Play
                  </button>
                </div>

                {/* Registered Account block placeholder */}
                {!currentUser ? (
                  <div className="border border-slate-800/80 bg-slate-950/40 p-6 rounded-xl text-center flex flex-col items-center justify-center py-8">
                    <LogIn className="text-slate-500 mb-3" size={24} />
                    <h4 className="font-bold text-slate-300 text-sm uppercase tracking-wider">
                      Unlock Registered Pilot Modes
                    </h4>
                    <p className="text-slate-500 text-xs max-w-sm mt-1 mb-4">
                      Log in to access two additional game formulas: challenging our advanced BOT, or competing head-to-head with a second local player on the same keyboard!
                    </p>
                    <button
                      onClick={() => setScreen("auth")}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-wider rounded-lg shadow-lg shadow-blue-700/10 transition-all cursor-pointer"
                    >
                      Login / Register Account
                    </button>
                  </div>
                ) : (
                  <>
                    {/* 2. Registered: BOT Challenge */}
                    <div className="group bg-slate-950 hover:bg-slate-950/80 border border-slate-800 hover:border-pink-500/50 p-5 rounded-xl transition-all cursor-pointer flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                      onClick={() => {
                        setGameMode("bot");
                        setScreen("game");
                      }}
                    >
                      <div className="flex gap-4 items-start">
                        <div className="p-3 bg-pink-500/10 text-pink-400 rounded-lg group-hover:scale-105 transition">
                          <Award size={24} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-white text-base group-hover:text-pink-400 transition">
                              Formula BOT (vs Computer)
                            </h3>
                            <span className="px-1.5 py-0.5 bg-pink-500/10 border border-pink-500/10 text-[8px] text-pink-400 font-bold rounded uppercase">
                              PRO MODE
                            </span>
                          </div>
                          <p className="text-slate-400 text-xs mt-1">
                            Compete against a smart automated BOT car. Surpass its racing score and out-survive its AI steering routines!
                          </p>
                        </div>
                      </div>
                      <button className="px-4 py-2 bg-slate-900 hover:bg-pink-600 border border-slate-800 hover:border-pink-500 text-slate-300 hover:text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1">
                        <Play size={12} /> Play BOT
                      </button>
                    </div>

                    {/* 3. Registered: Player 2 (Local versus) */}
                    <div className="group bg-slate-950 hover:bg-slate-950/80 border border-slate-800 hover:border-yellow-500/50 p-5 rounded-xl transition-all cursor-pointer flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                      onClick={() => {
                        setGameMode("player2");
                        setScreen("game");
                      }}
                    >
                      <div className="flex gap-4 items-start">
                        <div className="p-3 bg-yellow-500/10 text-yellow-500 rounded-lg group-hover:scale-105 transition">
                          <Trophy size={24} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-white text-base group-hover:text-yellow-400 transition">
                              Dual Player co-op / versus
                            </h3>
                            <span className="px-1.5 py-0.5 bg-yellow-500/10 border border-yellow-500/10 text-[8px] text-yellow-400 font-bold rounded uppercase">
                              2 Player Co-op
                            </span>
                          </div>
                          <p className="text-slate-400 text-xs mt-1">
                            Double the fun! One uses <span className="font-mono text-yellow-400 font-semibold bg-yellow-500/10 px-1 rounded">WASD</span>, the other uses <span className="font-mono text-yellow-400 font-semibold bg-yellow-500/10 px-1 rounded">Arrows</span>. Compete side-by-side.
                          </p>
                        </div>
                      </div>
                      <button className="px-4 py-2 bg-slate-900 hover:bg-yellow-600 border border-slate-800 hover:border-yellow-500 text-slate-300 hover:text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1">
                        <Play size={12} /> Play Local 2P
                      </button>
                    </div>
                  </>
                )}

              </div>
            </div>

            {/* Right Column - Championship Leaderboards Standings */}
            <div className="lg:col-span-2">
              <Leaderboard />
            </div>

          </div>
        )}

        {/* VIEW 2: PILOT REGISTRATION / SIGN IN */}
        {screen === "auth" && (
          <div className="w-full flex items-center justify-center py-6 animate-fade-in">
            <Auth
              onAuthSuccess={handleLoginSuccess}
              onBack={() => setScreen("menu")}
            />
          </div>
        )}

        {/* VIEW 3: ACTIVE GAME STAGE */}
        {screen === "game" && (
          <div className="w-full animate-fade-in">
            <GameCanvas
              mode={gameMode}
              username={currentUser ? currentUser.username : "Guest"}
              onGameOver={handleGameOver}
              onBack={() => setScreen("menu")}
            />
          </div>
        )}

        {/* VIEW 4: GAME OVER RESULTS HUD */}
        {screen === "game_over" && lastGameStats && (
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl relative overflow-hidden" id="game_over_container">
            <div className="absolute top-0 left-0 w-full h-1 bg-red-500" />
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-red-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="text-center mb-8">
              <span className="px-3 py-1 bg-red-500/10 border border-red-500/20 rounded font-mono text-xs uppercase tracking-widest text-red-400 mb-4 inline-block font-bold">
                Crash Detected / Racing Complete
              </span>
              <h2 className="text-4xl font-black text-white uppercase tracking-tight">
                Race Results
              </h2>
            </div>

            {/* Statistics Display Grid */}
            <div className="grid grid-cols-2 gap-4 mb-8">
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-center">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                  {currentUser ? `${currentUser.username} Score` : "Player 1 Score"}
                </span>
                <span className="text-2xl font-black text-blue-400 font-mono">
                  {lastGameStats.scoreP1.toLocaleString()}
                </span>
              </div>

              {(gameMode === "player2" || gameMode === "bot") && (
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-center">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    {gameMode === "bot" ? "BOT AI Score" : "Player 2 Score"}
                  </span>
                  <span className={`text-2xl font-black font-mono ${gameMode === "bot" ? "text-pink-400" : "text-yellow-400"}`}>
                    {(lastGameStats.scoreP2 !== undefined ? lastGameStats.scoreP2 : 0).toLocaleString()}
                  </span>
                </div>
              )}

<div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-center col-span-2">
  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
    Distance Traveled
  </span>

  {gameMode === "guest" ? (
    <span className="text-xl font-bold text-slate-300 font-mono">
      {lastGameStats.distance} Meters
    </span>
  ) : (
    <div className="text-lg font-bold text-slate-300 font-mono">
      <div>
        {gameMode === "bot" ? "Player" : "Player 1"}:{" "}
        {lastGameStats.distanceP1 ?? 0} Meters
      </div>

      <div>
        {gameMode === "bot" ? "BOT" : "Player 2"}:{" "}
        {lastGameStats.distanceP2 ?? 0} Meters
      </div>
    </div>
  )}
</div>
            </div>

            {/* Outcome message */}
            {gameMode === "player2" && lastGameStats.scoreP2 !== undefined && (
              <div className="text-center py-3.5 px-4 bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 rounded-lg font-bold text-sm mb-6 uppercase tracking-wider">
                {lastGameStats.scoreP1 > lastGameStats.scoreP2 ? "🏆 Player 1 (WASD) Wins!" : lastGameStats.scoreP2 > lastGameStats.scoreP1 ? "🏆 Player 2 (Arrows) Wins!" : "🤝 Perfect Tie Match!"}
              </div>
            )}

            {gameMode === "bot" && lastGameStats.scoreP2 !== undefined && (
              <div className="text-center py-3.5 px-4 bg-slate-950 border border-slate-800 rounded-lg text-sm mb-6 font-bold">
                {lastGameStats.scoreP1 > lastGameStats.scoreP2 ? (
                  <span className="text-green-400 uppercase tracking-wider">🏆 AI Out-Scored! You Won!</span>
                ) : (
                  <span className="text-pink-400 uppercase tracking-wider">🤖 AI Out-Survived You! Try Again!</span>
                )}
              </div>
            )}

            {/* Score submission card block */}
            {!submitted ? (
              <div className="bg-slate-950 p-5 rounded-xl border border-slate-850 mb-8">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                  {currentUser ? "Publish Career Score" : "Submit Guest Record"}
                </h4>
                <p className="text-[11px] text-slate-500 mb-4">
                  {currentUser
                    ? `This score of ${lastGameStats.scoreP1.toLocaleString()} will be permanently added to your cumulative pilot account total.`
                    : "Enter your custom pilot name or initials to post your single run score onto our championship board."}
                </p>

                {submitError && (
                  <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 text-red-400 text-xs p-3 rounded mb-4">
                    <AlertCircle className="flex-shrink-0 mt-0.5" size={14} />
                    <span>{submitError}</span>
                  </div>
                )}

                {currentUser ? (
                  <button
                    onClick={submitScoreToDatabase}
                    disabled={isSubmitting}
                    className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider rounded-lg transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSubmitting ? <RefreshCw className="animate-spin w-4 h-4" /> : "Save Cumulative Score"}
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={15}
                      placeholder="Pilot Nickname"
                      value={guestNickname}
                      onChange={(e) => setGuestNickname(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-800 focus:border-blue-500 rounded-lg px-3.5 py-2.5 text-white placeholder-slate-600 focus:outline-none text-xs font-bold"
                    />
                    <button
                      onClick={submitScoreToDatabase}
                      disabled={isSubmitting}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider rounded-lg transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isSubmitting ? <RefreshCw className="animate-spin w-4 h-4" /> : "Submit"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-4 rounded-lg text-xs font-bold text-center mb-8">
                ✨ Run submitted! View rankings on the championship board.
              </div>
            )}

            {/* Stage Actions */}
            <div className="flex gap-3">
              <button
                onClick={() => setScreen("game")}
                className="flex-1 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold rounded-lg text-xs uppercase tracking-wider transition cursor-pointer"
              >
                Race Again
              </button>
              <button
                onClick={() => setScreen("menu")}
                className="flex-1 py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-xs uppercase tracking-wider transition cursor-pointer"
              >
                Back to Menu
              </button>
            </div>

          </div>
        )}

      </main>

      {/* Cyber Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-[10px] text-slate-600 font-mono uppercase tracking-widest mt-auto">
        Designed for High-Speed Performance • 2026 Championship Edition
      </footer>
    </div>
  );
}
