import React, { useRef, useEffect, useState } from "react";
import { GameMode, GameStats } from "../types";
import { Trophy, Play, RotateCcw, Volume2, VolumeX, Keyboard } from "lucide-react";

interface GameCanvasProps {
  mode: GameMode;
  username: string;
  onGameOver: (stats: GameStats) => void;
  onBack: () => void;
}

// Environment elements
interface EnvObject {
  id: number;
  type: "tree" | "building";
  x: number;
  y: number;
  height: number;
  width: number;
  color: string;
  windowCols?: number;
  windowRows?: number;
}

// Obstacle / Traffic cars
interface Obstacle {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  color: string;
  type: "car" | "cone" | "truck";
}

// Particle for explosion/smoke
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
}

export default function GameCanvas({ mode, username, onGameOver, onBack }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // States
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [playerDistances, setPlayerDistances] = useState({
    p1: 0,
    p2: 0,
  });

  // High score tracking during current session
  const [liveStats, setLiveStats] = useState<GameStats>({
    scoreP1: 0,
    distance: 0,
    crashedP1: false,
    livesP1: 3,
    livesP2: mode === "player2" || mode === "bot" ? 3 : undefined,
    livesBot: mode === "bot" ? 3 : undefined,
  });

  // Game configuration & state refs (to avoid re-running useEffect)
  const stateRef = useRef({
    isPlaying: false,
    isPaused: false,
    keys: {} as Record<string, boolean>,
    roadOffsetP1: 0,
    roadOffsetP2: 0,
    speedP1: 0,
    speedP2: 0, // BOT or Player 2 // BOT or Player 2
    xP1: 330,
    yP1: 480,
    xP2: 900,
    yP2: 480,
    crashedP1: false,
    crashedP2: false,
    livesP1: 3,
    livesP2: 3,
    collisionCooldownP1: 0,
    collisionCooldownP2: 0,
    scoreP1: 0,
    scoreP2: 0,
    distance: 0,
    distanceP1: 0,
    distanceP2: 0,
    envObjectsP1: [] as EnvObject[],
    envObjectsP2: [] as EnvObject[],
    obstaclesP1: [] as Obstacle[],
    obstaclesP2: [] as Obstacle[],
    particles: [] as Particle[],
    lastSpawnTimeP1: 0,
    lastSpawnTimeP2: 0,
    screenShake: 0,
  });

  // Audio elements (Synthesis using Web Audio API so it's fully client-side and requires no files!)
  const audioCtxRef = useRef<AudioContext | null>(null);

  const initAudio = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  };

  const playSynthSound = (type: "engine" | "crash" | "coin" | "nitro" | "warning") => {
    if (!soundEnabledRef.current || !audioCtxRef.current) return;
    try {
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "warning") {
        osc.type = "square";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.13);
      } else if (type === "engine") {
        osc.type = "sawtooth";
        // Map frequency based on current player speed
        const speedFactor = stateRef.current.speedP1 / 15;
        osc.frequency.setValueAtTime(60 + speedFactor * 120, ctx.currentTime);
        gain.gain.setValueAtTime(0.04, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
      } else if (type === "crash") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(100, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(10, ctx.currentTime + 0.5);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
      } else if (type === "coin") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      }
    } catch (e) {
      console.warn("Audio Context error:", e);
    }
  };

  // Keyboard handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      stateRef.current.keys[e.key.toLowerCase()] = true;
      stateRef.current.keys[e.key] = true; // Support arrows directly

      if (e.key === " " || e.key === "p" || e.key === "P") {
        if (stateRef.current.isPlaying) {
          setIsPaused((prev) => {
            stateRef.current.isPaused = !prev;
            return !prev;
          });
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      stateRef.current.keys[e.key.toLowerCase()] = false;
      stateRef.current.keys[e.key] = false;
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // Initialize environment objects (scenery)
  const initEnvironment = () => {
  const listP1: EnvObject[] = [];
  const listP2: EnvObject[] = [];

  // -------------------------
  // P1 ROAD - Environment
  // -------------------------

  // Left side objects
  for (let y = -100; y < 700; y += 120) {
    const x = 15 + Math.random() * 80;
    const type = Math.random() > 0.4 ? "tree" : "building";
    const height =
      type === "tree" ? 40 + Math.random() * 30 : 60 + Math.random() * 60;
    const width =
      type === "tree" ? 30 + Math.random() * 20 : 50 + Math.random() * 30;

    const color =
      type === "tree"
        ? ["#15803d", "#166534", "#14532d"][Math.floor(Math.random() * 3)]
        : ["#475569", "#334155", "#1e293b", "#0f172a"][
            Math.floor(Math.random() * 4)
          ];

    listP1.push({
      id: Math.random(),
      type,
      x,
      y: y + Math.random() * 40,
      height,
      width,
      color,
      windowCols:
        type === "building" ? 2 + Math.floor(Math.random() * 3) : undefined,
      windowRows:
        type === "building" ? 3 + Math.floor(Math.random() * 4) : undefined,
    });
  }

  // Right side objects
  for (let y = -100; y < 700; y += 120) {
    const x = 640 + Math.random() * 80;
    const type = Math.random() > 0.45 ? "tree" : "building";
    const height =
      type === "tree" ? 40 + Math.random() * 30 : 60 + Math.random() * 60;
    const width =
      type === "tree" ? 30 + Math.random() * 20 : 50 + Math.random() * 30;

    const color =
      type === "tree"
        ? ["#15803d", "#166534", "#14532d"][Math.floor(Math.random() * 3)]
        : ["#475569", "#334155", "#1e293b", "#0f172a"][
            Math.floor(Math.random() * 4)
          ];

    listP1.push({
      id: Math.random(),
      type,
      x,
      y: y + Math.random() * 40,
      height,
      width,
      color,
      windowCols:
        type === "building" ? 2 + Math.floor(Math.random() * 3) : undefined,
      windowRows:
        type === "building" ? 3 + Math.floor(Math.random() * 4) : undefined,
    });
  }

  // -------------------------
  // BOT / P2 ROAD - Environment
  // Same environment style, separate objects
  // -------------------------

  // Left side objects
  for (let y = -100; y < 700; y += 120) {
    const x = 15 + Math.random() * 80;
    const type = Math.random() > 0.4 ? "tree" : "building";
    const height =
      type === "tree" ? 40 + Math.random() * 30 : 60 + Math.random() * 60;
    const width =
      type === "tree" ? 30 + Math.random() * 20 : 50 + Math.random() * 30;

    const color =
      type === "tree"
        ? ["#15803d", "#166534", "#14532d"][Math.floor(Math.random() * 3)]
        : ["#475569", "#334155", "#1e293b", "#0f172a"][
            Math.floor(Math.random() * 4)
          ];

    listP2.push({
      id: Math.random(),
      type,
      x,
      y: y + Math.random() * 40,
      height,
      width,
      color,
      windowCols:
        type === "building" ? 2 + Math.floor(Math.random() * 3) : undefined,
      windowRows:
        type === "building" ? 3 + Math.floor(Math.random() * 4) : undefined,
    });
  }

  // Right side objects
  for (let y = -100; y < 700; y += 120) {
    const x = 640 + Math.random() * 80;
    const type = Math.random() > 0.45 ? "tree" : "building";
    const height =
      type === "tree" ? 40 + Math.random() * 30 : 60 + Math.random() * 60;
    const width =
      type === "tree" ? 30 + Math.random() * 20 : 50 + Math.random() * 30;

    const color =
      type === "tree"
        ? ["#15803d", "#166534", "#14532d"][Math.floor(Math.random() * 3)]
        : ["#475569", "#334155", "#1e293b", "#0f172a"][
            Math.floor(Math.random() * 4)
          ];

    listP2.push({
      id: Math.random(),
      type,
      x,
      y: y + Math.random() * 40,
      height,
      width,
      color,
      windowCols:
        type === "building" ? 2 + Math.floor(Math.random() * 3) : undefined,
      windowRows:
        type === "building" ? 3 + Math.floor(Math.random() * 4) : undefined,
    });
  }

  stateRef.current.envObjectsP1 = listP1;
  stateRef.current.envObjectsP2 = listP2;
};

  // Start countdown trigger
  const startGame = () => {
    initAudio();
    initEnvironment();
    setPlayerDistances({ p1: 0, p2: 0 });
    setLiveStats({
      scoreP1: 0,
      distance: 0,
      crashedP1: false,
      crashedP2: false,
      livesP1: 3,
      livesP2: mode === "player2" || mode === "bot" ? 3 : undefined,
      livesBot: mode === "bot" ? 3 : undefined,
    });

    // Reset reference state
    stateRef.current = {
      isPlaying: false,
      isPaused: false,
      keys: stateRef.current.keys,
      roadOffsetP1: 0,
      roadOffsetP2: 0,
      speedP1: 0,
      speedP2: 0,
      xP1: mode === "player2" || mode === "bot" ? 330 : 400,
      yP1: 480,
      xP2: 900,
      yP2: 480,
      crashedP1: false,
      crashedP2: false,
      livesP1: 3,
      livesP2: 3,
      collisionCooldownP1: 0,
      collisionCooldownP2: 0,
      scoreP1: 0,
      scoreP2: 0,
      distance: 0,
      distanceP1: 0,
      distanceP2: 0,
      envObjectsP1: stateRef.current.envObjectsP1,
      envObjectsP2: stateRef.current.envObjectsP2,
      obstaclesP1: [],
      obstaclesP2: [],
      particles: [],
      lastSpawnTimeP1: 0,
      lastSpawnTimeP2: 0,
      screenShake: 0,
    };

    setIsPlaying(false);
    setIsPaused(false);
    setCountdown(3);
  };

  // Countdown timer countdown
  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      setCountdown(null);
      setIsPlaying(true);
      stateRef.current.isPlaying = true;
      return;
    }

    const timer = setTimeout(() => {
      setCountdown(countdown - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown]);

  // Main Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId: number;

    // Guest = original single road
    // BOT / P2 = two separate roads
    const isDualMode = mode === "bot" || mode === "player2";

    const roadWidth = 400;
    const roadX1 = isDualMode ? 100 : 200;
    const roadX2 = isDualMode ? 700 : 200;

    const roadLeft1 = roadX1;
    const roadRight1 = roadX1 + roadWidth;

    const roadLeft2 = roadX2;
    const roadRight2 = roadX2 + roadWidth;

    // ------------------------------------------------
    // Spawn obstacle for P1 road
    // ------------------------------------------------
    const spawnObstacleP1 = () => {
      const s = stateRef.current;
      const now = Date.now();

      if (now - s.lastSpawnTimeP1 < 1400) return;

      const lanes = [
        roadX1 + 40,
        roadX1 + 110,
        roadX1 + 180,
        roadX1 + 250,
        roadX1 + 320,
      ];

      const randomLaneX = lanes[Math.floor(Math.random() * lanes.length)];

      const collidesWithExisting = s.obstaclesP1.some(
        (o) => Math.abs(o.x - randomLaneX) < 40 && o.y < 100
      );

      if (collidesWithExisting) return;

      const colors = [
        "#ef4444",
        "#eab308",
        "#a855f7",
        "#ec4899",
        "#f97316",
        "#3b82f6",
      ];

      const isCone = Math.random() < 0.15;
      const isTruck = !isCone && Math.random() < 0.2;

      const type = isCone ? "cone" : isTruck ? "truck" : "car";
      const height = type === "cone" ? 25 : type === "truck" ? 75 : 45;
      const width = type === "cone" ? 25 : 30;

      s.obstaclesP1.push({
        id: Math.random(),
        x: randomLaneX - width / 2,
        y: -100,
        width,
        height,
        speed:
          type === "truck"
            ? 2
            : type === "cone"
            ? 0
            : 3 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        type,
      });

      s.lastSpawnTimeP1 = now;
    };

    // ------------------------------------------------
    // Spawn obstacle for P2 / BOT road
    // ------------------------------------------------
    const spawnObstacleP2 = () => {
      const s = stateRef.current;
      const now = Date.now();

      if (now - s.lastSpawnTimeP2 < 1400) return;

      const lanes = [
        roadX2 + 40,
        roadX2 + 110,
        roadX2 + 180,
        roadX2 + 250,
        roadX2 + 320,
      ];

      const randomLaneX = lanes[Math.floor(Math.random() * lanes.length)];

      const collidesWithExisting = s.obstaclesP2.some(
        (o) => Math.abs(o.x - randomLaneX) < 40 && o.y < 100
      );

      if (collidesWithExisting) return;

      const colors = [
        "#ef4444",
        "#eab308",
        "#a855f7",
        "#ec4899",
        "#f97316",
        "#3b82f6",
      ];

      const isCone = Math.random() < 0.15;
      const isTruck = !isCone && Math.random() < 0.2;

      const type = isCone ? "cone" : isTruck ? "truck" : "car";
      const height = type === "cone" ? 25 : type === "truck" ? 75 : 45;
      const width = type === "cone" ? 25 : 30;

      s.obstaclesP2.push({
        id: Math.random(),
        x: randomLaneX - width / 2,
        y: -100,
        width,
        height,
        speed:
          type === "truck"
            ? 2
            : type === "cone"
            ? 0
            : 3 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        type,
      });

      s.lastSpawnTimeP2 = now;
    };

    // ------------------------------------------------
    // Collision handling
    // ------------------------------------------------
    const handleCollisions = () => {
      const s = stateRef.current;

      const carW = 28;
      const carH = 50;

      if (s.collisionCooldownP1 > 0) s.collisionCooldownP1--;
      if (s.collisionCooldownP2 > 0) s.collisionCooldownP2--;

      const boxP1 = {
        x: s.xP1 - carW / 2,
        y: s.yP1 - carH / 2,
        w: carW,
        h: carH,
      };

      const boxP2 = {
        x: s.xP2 - carW / 2,
        y: s.yP2 - carH / 2,
        w: carW,
        h: carH,
      };

      const checkAABB = (
        b1: { x: number; y: number; w: number; h: number },
        b2: { x: number; y: number; w: number; h: number }
      ) => {
        return (
          b1.x < b2.x + b2.w &&
          b1.x + b1.w > b2.x &&
          b1.y < b2.y + b2.h &&
          b1.y + b1.h > b2.y
        );
      };

      const registerCrash = (player: 1 | 2) => {
        if (player === 1) {
          if (s.livesP1 <= 0 || s.collisionCooldownP1 > 0) return;

          s.livesP1 -= 1;
          s.collisionCooldownP1 = 55;
          s.speedP1 = 0;
          s.screenShake = 15;

          playSynthSound("crash");
          spawnExplosion(s.xP1, s.yP1);

          if (s.livesP1 <= 0) {
            s.crashedP1 = true;
          } else {
            s.crashedP1 = false;
            s.xP1 = mode === "guest" ? 400 : roadX1 + 200;
            s.yP1 = 480;

            if (s.livesP1 === 1) {
              playSynthSound("warning");
              window.setTimeout(() => playSynthSound("warning"), 180);
            }
          }
        } else {
          if (s.livesP2 <= 0 || s.collisionCooldownP2 > 0) return;

          s.livesP2 -= 1;
          s.collisionCooldownP2 = 55;
          s.speedP2 = 0;
          s.screenShake = 15;

          playSynthSound("crash");
          spawnExplosion(s.xP2, s.yP2);

          if (s.livesP2 <= 0) {
            s.crashedP2 = true;
          } else {
            s.crashedP2 = false;
            s.xP2 = roadX2 + 200;
            s.yP2 = 480;

            if (s.livesP2 === 1) {
              playSynthSound("warning");
              window.setTimeout(() => playSynthSound("warning"), 180);
            }
          }
        }
      };

      // Guest mode - only P1 road
      if (mode === "guest") {
        s.obstaclesP1.forEach((obs) => {
          const obsBox = {
            x: obs.x,
            y: obs.y,
            w: obs.width,
            h: obs.height,
          };

          if (
            !s.crashedP1 &&
            s.livesP1 > 0 &&
            s.collisionCooldownP1 <= 0 &&
            checkAABB(boxP1, obsBox)
          ) {
            registerCrash(1);
          }
        });

        s.envObjectsP1.forEach((obj) => {
          const objBox = {
            x: obj.x,
            y: obj.y,
            w: obj.width,
            h: obj.height,
          };

          if (
            !s.crashedP1 &&
            s.livesP1 > 0 &&
            s.collisionCooldownP1 <= 0 &&
            checkAABB(boxP1, objBox)
          ) {
            registerCrash(1);
          }
        });

        return;
      }

      // ------------------------------------------------
      // Dual mode - P1 road collisions
      // ------------------------------------------------
      s.obstaclesP1.forEach((obs) => {
        const obsBox = {
          x: obs.x,
          y: obs.y,
          w: obs.width,
          h: obs.height,
        };

        if (
          !s.crashedP1 &&
          s.livesP1 > 0 &&
          s.collisionCooldownP1 <= 0 &&
          checkAABB(boxP1, obsBox)
        ) {
          registerCrash(1);
        }
      });

      s.envObjectsP1.forEach((obj) => {
        const objBox = {
          x: obj.x,
          y: obj.y,
          w: obj.width,
          h: obj.height,
        };

        if (
          !s.crashedP1 &&
          s.livesP1 > 0 &&
          s.collisionCooldownP1 <= 0 &&
          checkAABB(boxP1, objBox)
        ) {
          registerCrash(1);
        }
      });

      // ------------------------------------------------
      // Dual mode - P2 / BOT road collisions
      // ------------------------------------------------
      s.obstaclesP2.forEach((obs) => {
        const obsBox = {
          x: obs.x,
          y: obs.y,
          w: obs.width,
          h: obs.height,
        };

        if (
          !s.crashedP2 &&
          s.livesP2 > 0 &&
          s.collisionCooldownP2 <= 0 &&
          checkAABB(boxP2, obsBox)
        ) {
          registerCrash(2);
        }
      });

      s.envObjectsP2.forEach((obj) => {
        const objBox = {
          x: obj.x,
          y: obj.y,
          w: obj.width,
          h: obj.height,
        };

        if (
          !s.crashedP2 &&
          s.livesP2 > 0 &&
          s.collisionCooldownP2 <= 0 &&
          checkAABB(boxP2, objBox)
        ) {
          registerCrash(2);
        }
      });
    };

    const spawnExplosion = (x: number, y: number) => {
      const colors = ["#f97316", "#ef4444", "#facc15", "#374151"];

      for (let i = 0; i < 35; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 5;

        stateRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          size: 4 + Math.random() * 6,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          life: 30 + Math.random() * 20,
        });
      }
    };

    // ------------------------------------------------
    // Update game
    // ------------------------------------------------
    const updateGame = () => {
      const s = stateRef.current;

      if (!s.isPlaying || s.isPaused) return;

      if (s.screenShake > 0) {
        s.screenShake *= 0.9;
        if (s.screenShake < 0.5) s.screenShake = 0;
      }

      // ==============================================
      // PLAYER 1
      // ==============================================
      if (!s.crashedP1) {
        if (s.keys["w"] || s.keys["W"]) {
          s.speedP1 += 0.2;

          if (s.speedP1 > 12) s.speedP1 = 12;

          playSynthSound("engine");
        } else if (s.keys["s"] || s.keys["S"]) {
          s.speedP1 -= 0.3;

          if (s.speedP1 < -2) s.speedP1 = -2;
        } else {
          s.speedP1 *= 0.98;

          if (Math.abs(s.speedP1) < 0.05) s.speedP1 = 0;
        }

        const turnFactor =
          Math.min(Math.abs(s.speedP1) / 3, 1) * 3.5;

        if (s.keys["a"] || s.keys["A"]) {
          s.xP1 -= turnFactor;
        }

        if (s.keys["d"] || s.keys["D"]) {
          s.xP1 += turnFactor;
        }

        const leftLimit = mode === "guest" ? 30 : roadLeft1 + 30;
        const rightLimit =
          mode === "guest" ? 770 : roadRight1 - 30;

        s.xP1 = Math.max(leftLimit, Math.min(rightLimit, s.xP1));

        if (
          s.xP1 < (mode === "guest" ? 200 : roadLeft1) ||
          s.xP1 > (mode === "guest" ? 600 : roadRight1)
        ) {
          if (s.speedP1 > 3.5) s.speedP1 -= 0.4;

          if (Math.abs(s.speedP1) > 1 && Math.random() < 0.3) {
            s.particles.push({
              x: s.xP1,
              y: s.yP1 + 25,
              vx: (Math.random() - 0.5) * 2,
              vy: 2 + Math.random() * 2,
              size: 2 + Math.random() * 3,
              color: "#166534",
              alpha: 0.6,
              life: 15,
            });
          }
        }

        if (s.speedP1 > 0) {
          s.scoreP1 += Math.floor(s.speedP1 / 2);

          s.distanceP1 += s.speedP1 / 60;

          if (mode === "guest") {
            s.distance = s.distanceP1;
          }
        }
      }

      // ==============================================
      // PLAYER 2
      // ==============================================
      if (mode === "player2" && !s.crashedP2) {
        if (s.keys["ArrowUp"]) {
          s.speedP2 += 0.2;

          if (s.speedP2 > 12) s.speedP2 = 12;
        } else if (s.keys["ArrowDown"]) {
          s.speedP2 -= 0.3;

          if (s.speedP2 < -2) s.speedP2 = -2;
        } else {
          s.speedP2 *= 0.98;

          if (Math.abs(s.speedP2) < 0.05) s.speedP2 = 0;
        }

        const turnFactor =
          Math.min(Math.abs(s.speedP2) / 3, 1) * 3.5;

        if (s.keys["ArrowLeft"]) {
          s.xP2 -= turnFactor;
        }

        if (s.keys["ArrowRight"]) {
          s.xP2 += turnFactor;
        }

        s.xP2 = Math.max(
          roadLeft2 + 30,
          Math.min(roadRight2 - 30, s.xP2)
        );

        if (
          s.xP2 < roadLeft2 ||
          s.xP2 > roadRight2
        ) {
          if (s.speedP2 > 3.5) s.speedP2 -= 0.4;
        }

        if (s.speedP2 > 0) {
          s.scoreP2 += Math.floor(s.speedP2 / 2);
          s.distanceP2 += s.speedP2 / 60;
        }
      }

      // ==============================================
      // BOT AI
      // ==============================================
      if (mode === "bot" && !s.crashedP2) {
        // BOT has its own speed.
        const targetSpeed = 8;

        if (s.speedP2 < targetSpeed) {
          s.speedP2 += 0.15;
        } else {
          s.speedP2 -= 0.05;
        }

let obstacleAhead = false;
const scanDistance = 260;
let closestObs: Obstacle | null = null;

s.obstaclesP2.forEach((obs) => {
  const obstacleCenter = obs.x + obs.width / 2;

  if (
    obs.y < s.yP2 &&
    obs.y > s.yP2 - scanDistance &&
    Math.abs(obstacleCenter - s.xP2) < 90
  ) {
    obstacleAhead = true;

    if (!closestObs || obs.y > closestObs.y) {
      closestObs = obs;
    }
  }
});

let steerDir = 0;

if (obstacleAhead && closestObs) {
  // BOT sometimes makes a mistake and does not dodge.
  // This allows occasional crashes and life loss.
  const shouldDodge = Math.random() > 0.50;

  if (shouldDodge) {
    const centerObsX =
      closestObs.x + closestObs.width / 2;

    const leftRoom = centerObsX - roadLeft2;
    const rightRoom = roadRight2 - centerObsX;

    if (
      leftRoom > rightRoom &&
      s.xP2 > roadLeft2 + 45
    ) {
      steerDir = -1;
    } else if (
      s.xP2 < roadRight2 - 45
    ) {
      steerDir = 1;
    } else {
      steerDir = -1;
    }
  } else {
    // Intentionally stay in the obstacle path sometimes.
    // This makes the BOT occasionally crash.
    steerDir = 0;
  }
} else {
  // Keep BOT near the center of its own road.
  const centerOffset =
    s.xP2 - (roadX2 + 200);

  if (Math.abs(centerOffset) > 20) {
    steerDir =
      centerOffset > 0 ? -0.3 : 0.3;
  }
}

        s.xP2 += steerDir * 4;

        s.xP2 = Math.max(
          roadLeft2 + 20,
          Math.min(roadRight2 - 20, s.xP2)
        );

        if (s.speedP2 > 0) {
          s.scoreP2 += Math.floor(s.speedP2 / 2);
          s.distanceP2 += s.speedP2 / 60;
        }
      }

      // ==============================================
      // SEPARATE ROAD MOVEMENT
      // ==============================================

      s.roadOffsetP1 =
        (s.roadOffsetP1 + s.speedP1) % 80;

      if (mode === "player2" || mode === "bot") {
        s.roadOffsetP2 =
          (s.roadOffsetP2 + s.speedP2) % 80;
      }

      // ==============================================
      // SEPARATE SCENERY MOVEMENT
      // ==============================================

      s.envObjectsP1.forEach((obj) => {
        obj.y += s.speedP1;

        if (obj.y > 650) {
          obj.y = -100 - Math.random() * 50;
        }
      });

      if (mode === "player2" || mode === "bot") {
        s.envObjectsP2.forEach((obj) => {
          obj.y += s.speedP2;

          if (obj.y > 650) {
            obj.y = -100 - Math.random() * 50;
          }
        });
      }

      // ==============================================
      // SEPARATE TRAFFIC MOVEMENT
      // ==============================================

      spawnObstacleP1();

      if (mode === "player2" || mode === "bot") {
        spawnObstacleP2();
      }

      s.obstaclesP1.forEach((obs) => {
        obs.y += s.speedP1 - obs.speed;
      });

      s.obstaclesP2.forEach((obs) => {
        obs.y += s.speedP2 - obs.speed;
      });

      s.obstaclesP1 = s.obstaclesP1.filter(
        (obs) => obs.y < 700 && obs.y > -200
      );

      s.obstaclesP2 = s.obstaclesP2.filter(
        (obs) => obs.y < 700 && obs.y > -200
      );

      // ==============================================
      // PARTICLES
      // ==============================================
      s.particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        p.alpha = Math.max(0, p.life / 50);
      });

      s.particles = s.particles.filter(
        (p) => p.life > 0
      );

      handleCollisions();

      // ==============================================
      // GAME OVER
      // ==============================================
      const allCrashed =
        (mode === "guest" && s.livesP1 <= 0) ||
        ((mode === "player2" || mode === "bot") &&
          s.livesP1 <= 0 &&
          s.livesP2 <= 0);

      if (allCrashed) {
        s.isPlaying = false;
        setIsPlaying(false);

        setTimeout(() => {
          onGameOver({
            scoreP1: s.scoreP1,
            scoreP2:
              mode === "player2" || mode === "bot"
                ? s.scoreP2
                : undefined,
            distance: Math.floor(s.distance),
            distanceP1: Math.floor(s.distanceP1),
            distanceP2: Math.floor(s.distanceP2),
            crashedP1: s.crashedP1,
            crashedP2: s.crashedP2,
            livesP1: s.livesP1,
            livesP2:
              mode === "player2" || mode === "bot"
                ? s.livesP2
                : undefined,
            livesBot:
              mode === "bot"
                ? s.livesP2
                : undefined,
          });
        }, 1200);
      }

      // ==============================================
      // UPDATE HUD
      // ==============================================
      if (Math.random() < 0.2) {
        setLiveStats({
          scoreP1: s.scoreP1,
          scoreP2:
            mode === "player2" || mode === "bot"
              ? s.scoreP2
              : undefined,
          distance: Math.floor(s.distance),
          crashedP1: s.crashedP1,
          crashedP2: s.crashedP2,
          livesP1: s.livesP1,
          livesP2:
            mode === "player2" || mode === "bot"
              ? s.livesP2
              : undefined,
          livesBot:
            mode === "bot"
              ? s.livesP2
              : undefined,
        });

        setPlayerDistances({
          p1: Math.floor(s.distanceP1),
          p2: Math.floor(s.distanceP2),
        });
        }
      };

    // ------------------------------------------------
    // Draw helpers
    // ------------------------------------------------

    const drawRoad = (
      x: number,
      offset: number,
      envObjects: EnvObject[],
      obstacles: Obstacle[],
      showEnvironment: boolean
    ) => {
      // Grass
      ctx.fillStyle = "#14532d";
      ctx.fillRect(x - 100, 0, roadWidth + 200, 600);

      // Grass details
      ctx.strokeStyle = "#166534";
      ctx.lineWidth = 1.5;

      for (let i = offset % 40; i < 600; i += 40) {
        ctx.beginPath();
        ctx.moveTo(x - 100, i);
        ctx.lineTo(x, i + 10);

        ctx.moveTo(x + roadWidth, i);
        ctx.lineTo(x + roadWidth + 100, i + 10);

        ctx.stroke();
      }

      // Road
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(x, 0, roadWidth, 600);

      // Yellow borders
      ctx.fillStyle = "#eab308";
      ctx.fillRect(x - 4, 0, 4, 600);
      ctx.fillRect(x + roadWidth, 0, 4, 600);

      // Lane lines
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 4;
      ctx.setLineDash([30, 40]);
      ctx.lineDashOffset = -offset;

      ctx.beginPath();
      ctx.moveTo(x + 133, 0);
      ctx.lineTo(x + 133, 600);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + 266, 0);
      ctx.lineTo(x + 266, 600);
      ctx.stroke();

      ctx.setLineDash([]);

      // Environment
      if (showEnvironment) {
        envObjects.forEach((obj) => {
          if (obj.type === "building") {
            ctx.fillStyle = "#0f172a";
            ctx.fillRect(
              obj.x + 4 + (x - 200),
              obj.y + 4,
              obj.width,
              obj.height
            );

            ctx.fillStyle = obj.color;
            ctx.fillRect(
              obj.x + (x - 200),
              obj.y,
              obj.width,
              obj.height
            );

            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1;
            ctx.strokeRect(
              obj.x + (x - 200),
              obj.y,
              obj.width,
              obj.height
            );

            if (obj.windowCols && obj.windowRows) {
              ctx.fillStyle = "#fef08a";

              const winW = 4;
              const winH = 6;

              const padX =
                (obj.width -
                  obj.windowCols * winW) /
                (obj.windowCols + 1);

              const padY =
                (obj.height -
                  obj.windowRows * winH) /
                (obj.windowRows + 1);

              for (let r = 0; r < obj.windowRows; r++) {
                for (let c = 0; c < obj.windowCols; c++) {
                  if ((r + c) % 3 !== 0) {
                    ctx.fillRect(
                      obj.x +
                        (x - 200) +
                        padX +
                        c * (winW + padX),
                      obj.y +
                        padY +
                        r * (winH + padY),
                      winW,
                      winH
                    );
                  }
                }
              }
            }
          } else {
            const drawX = obj.x + (x - 200);

            ctx.fillStyle = "#78350f";
            ctx.fillRect(
              drawX + obj.width / 2 - 4,
              obj.y + obj.height - 15,
              8,
              15
            );

            ctx.fillStyle =
              "rgba(0, 0, 0, 0.2)";

            ctx.beginPath();

            ctx.arc(
              drawX + obj.width / 2 + 2,
              obj.y + obj.height / 2 + 2,
              obj.width / 2,
              0,
              Math.PI * 2
            );

            ctx.fill();

            ctx.fillStyle = obj.color;

            ctx.beginPath();

            ctx.arc(
              drawX + obj.width / 2,
              obj.y + obj.height / 2 - 5,
              obj.width / 2,
              0,
              Math.PI * 2
            );

            ctx.fill();

            ctx.fillStyle = "#22c55e";

            ctx.beginPath();

            ctx.arc(
              drawX + obj.width / 2,
              obj.y + obj.height / 2 - 10,
              obj.width / 3,
              0,
              Math.PI * 2
            );

            ctx.fill();
          }
        });
      }

      // Obstacles
      obstacles.forEach((obs) => {
if (obs.type === "cone") {
  const cx = obs.x + obs.width / 2;
  const topY = obs.y;
  const bottomY = obs.y + obs.height;

  // Cone body
  ctx.fillStyle = "#f97316";
  ctx.beginPath();

  ctx.moveTo(cx, topY);
  ctx.lineTo(
    obs.x + obs.width - 2,
    bottomY - 5
  );
  ctx.quadraticCurveTo(
    cx,
    bottomY + 4,
    obs.x + 2,
    bottomY - 5
  );

  ctx.closePath();
  ctx.fill();

  // White reflective stripe
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();

  ctx.moveTo(
    obs.x + obs.width * 0.25,
    topY + obs.height * 0.42
  );

  ctx.lineTo(
    obs.x + obs.width * 0.75,
    topY + obs.height * 0.42
  );

  ctx.lineTo(
    obs.x + obs.width * 0.68,
    topY + obs.height * 0.58
  );

  ctx.lineTo(
    obs.x + obs.width * 0.32,
    topY + obs.height * 0.58
  );

  ctx.closePath();
  ctx.fill();

  // Wide orange base
  ctx.fillStyle = "#ea580c";
  ctx.beginPath();
  ctx.roundRect(
    obs.x - 4,
    bottomY - 8,
    obs.width + 8,
    8,
    2
  );
  ctx.fill();
} else {
          const carColor = obs.color;
          const w = obs.width;
          const h = obs.height;

          ctx.fillStyle = "#000000";

          ctx.fillRect(
            obs.x - 2,
            obs.y + 6,
            3,
            10
          );

          ctx.fillRect(
            obs.x + w - 1,
            obs.y + 6,
            3,
            10
          );

          ctx.fillRect(
            obs.x - 2,
            obs.y + h - 16,
            3,
            10
          );

          ctx.fillRect(
            obs.x + w - 1,
            obs.y + h - 16,
            3,
            10
          );

          ctx.fillStyle = carColor;

          ctx.fillRect(
            obs.x,
            obs.y,
            w,
            h
          );

          ctx.fillStyle = "#1e293b";

          ctx.fillRect(
            obs.x + 3,
            obs.y + h * 0.35,
            w - 6,
            h * 0.35
          );

          ctx.fillStyle = "#94a3b8";

          ctx.fillRect(
            obs.x + 4,
            obs.y + h * 0.3,
            w - 8,
            4
          );

          ctx.fillStyle = "#fef08a";

          ctx.fillRect(
            obs.x + 4,
            obs.y + h - 2,
            4,
            3
          );

          ctx.fillRect(
            obs.x + w - 8,
            obs.y + h - 2,
            4,
            3
          );
        }
      });
    };

    // ------------------------------------------------
    // Draw game
    // ------------------------------------------------
    const drawGame = () => {
      const s = stateRef.current;

      ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
      );

      ctx.save();

      if (s.screenShake > 0) {
        const dx =
          (Math.random() - 0.5) *
          s.screenShake;

        const dy =
          (Math.random() - 0.5) *
          s.screenShake;

        ctx.translate(dx, dy);
      }

      if (!isDualMode) {
        // Guest - original road
        drawRoad(
          200,
          s.roadOffsetP1,
          s.envObjectsP1,
          s.obstaclesP1,
          true
        );
      } else {
        // P1 road
        drawRoad(
          roadX1,
          s.roadOffsetP1,
          s.envObjectsP1,
          s.obstaclesP1,
          true
        );

        // P2 / BOT road
        drawRoad(
          roadX2,
          s.roadOffsetP2,
          s.envObjectsP2,
          s.obstaclesP2,
          true
        );
      }

      // ------------------------------------------------
      // Player car drawer
      // ------------------------------------------------
      const drawPlayerCar = (
        x: number,
        y: number,
        color: string,
        activeKeys: {
          accel: boolean;
          steerLeft: boolean;
          steerRight: boolean;
        },
        label: string,
        crashed: boolean
      ) => {
        if (crashed) return;

        const w = 28;
        const h = 50;

        const rx = x - w / 2;
        const ry = y - h / 2;

        ctx.fillStyle = "#111827";

        ctx.fillRect(
          rx - 3,
          ry + 6,
          4,
          10
        );

        ctx.fillRect(
          rx + w - 1,
          ry + 6,
          4,
          10
        );

        ctx.fillRect(
          rx - 3,
          ry + h - 16,
          4,
          10
        );

        ctx.fillRect(
          rx + w - 1,
          ry + h - 16,
          4,
          10
        );

        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;

        ctx.strokeRect(
          rx - 1,
          ry - 1,
          w + 2,
          h + 2
        );

        ctx.fillStyle = color;

        ctx.fillRect(
          rx,
          ry,
          w,
          h
        );

        ctx.fillStyle = "#ffffff";

        ctx.fillRect(
          rx + w / 2 - 2,
          ry,
          4,
          h
        );

        ctx.fillStyle = "#0f172a";

        ctx.fillRect(
          rx + 4,
          ry + 12,
          w - 8,
          18
        );

        ctx.fillStyle = "#38bdf8";

        ctx.fillRect(
          rx + 5,
          ry + 13,
          w - 10,
          4
        );

        ctx.fillStyle = "#1e293b";

        ctx.fillRect(
          rx - 4,
          ry + h - 5,
          w + 8,
          5
        );

        ctx.fillStyle = "#ffffff";

        ctx.fillRect(
          rx + 4,
          ry - 2,
          4,
          3
        );

        ctx.fillRect(
          rx + w - 8,
          ry - 2,
          4,
          3
        );

        const headlightGrad =
          ctx.createLinearGradient(
            x,
            ry,
            x,
            ry - 120
          );

        headlightGrad.addColorStop(
          0,
          "rgba(255, 255, 255, 0.35)"
        );

        headlightGrad.addColorStop(
          1,
          "rgba(255, 255, 255, 0)"
        );

        ctx.fillStyle = headlightGrad;

        ctx.beginPath();

        ctx.moveTo(x, ry);

        ctx.lineTo(
          rx - 45,
          ry - 120
        );

        ctx.lineTo(
          rx + w + 45,
          ry - 120
        );

        ctx.closePath();

        ctx.fill();

        ctx.fillStyle =
          activeKeys.accel
            ? "#ef4444"
            : "#7f1d1d";

        ctx.fillRect(
          rx + 2,
          ry + h - 2,
          4,
          2
        );

        ctx.fillRect(
          rx + w - 6,
          ry + h - 2,
          4,
          2
        );

        ctx.fillStyle = "#ffffff";
        ctx.font =
          "bold 9px Inter, sans-serif";
        ctx.textAlign = "center";

        ctx.fillText(
          label,
          x,
          ry - 8
        );
      };

      // P1 car
      const keysP1 = {
        accel: !!(
          s.keys["w"] ||
          s.keys["W"]
        ),
        steerLeft: !!(
          s.keys["a"] ||
          s.keys["A"]
        ),
        steerRight: !!(
          s.keys["d"] ||
          s.keys["D"]
        ),
      };

      drawPlayerCar(
        isDualMode ? s.xP1 : s.xP1,
        s.yP1,
        "#3b82f6",
        keysP1,
        username || "P1",
        s.crashedP1
      );

      // P2 / BOT car
      if (mode === "player2") {
        const keysP2 = {
          accel: !!s.keys["ArrowUp"],
          steerLeft: !!s.keys["ArrowLeft"],
          steerRight: !!s.keys["ArrowRight"],
        };

        drawPlayerCar(
          s.xP2,
          s.yP2,
          "#eab308",
          keysP2,
          "P2",
          s.crashedP2
        );
      } else if (mode === "bot") {
        const keysBot = {
          accel: s.speedP2 > 2,
          steerLeft: false,
          steerRight: false,
        };

        drawPlayerCar(
          s.xP2,
          s.yP2,
          "#ec4899",
          keysBot,
          "BOT AI",
          s.crashedP2
        );
      }

      // Particles
      s.particles.forEach((p) => {
        ctx.save();

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        ctx.beginPath();

        ctx.arc(
          p.x,
          p.y,
          p.size,
          0,
          Math.PI * 2
        );

        ctx.fill();

        ctx.restore();
      });

      ctx.restore();
    };

    const tick = () => {
      updateGame();
      drawGame();

      animationId =
        requestAnimationFrame(tick);
    };

    tick();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [isPlaying, isPaused, mode, username]);

  return (
    <div className="flex flex-col items-center justify-center w-full" id="game_canvas_container" ref={containerRef}>
      {/* HUD Info Header */}
      <div className="flex flex-wrap items-center justify-between w-full max-w-[800px] bg-slate-900 border border-slate-800 p-4 rounded-t-xl gap-4">
        <div className="flex items-center gap-3">
          <div className="px-3 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded font-mono text-sm uppercase tracking-wider">
            {mode} mode
          </div>
          <div className="text-slate-400 text-sm font-medium">
            Racer: <span className="text-white font-bold">{username}</span>
          </div>
        </div>

        {/* Live HUD Scores */}
        <div className="flex items-center gap-6">
          <div className="flex flex-col items-end">
            <span className="text-[10px] uppercase text-slate-500 tracking-wider font-semibold">P1 Score</span>
            <span className="text-xl font-black text-blue-400 font-mono">
              {liveStats.scoreP1.toLocaleString()}
            </span>
          </div>

          {(mode === "player2" || mode === "bot") && (
            <div className="flex flex-col items-end border-l border-slate-800 pl-6">
              <span className="text-[10px] uppercase text-slate-500 tracking-wider font-semibold">
                {mode === "bot" ? "BOT Score" : "P2 Score"}
              </span>
              <span className={`text-xl font-black font-mono ${mode === "bot" ? "text-pink-400" : "text-yellow-400"}`}>
                {(liveStats.scoreP2 !== undefined ? liveStats.scoreP2 : liveStats.scoreBot || 0).toLocaleString()}
              </span>
            </div>
          )}

          <div className="flex flex-col items-end border-l border-slate-800 pl-6">
            <span className="text-[10px] uppercase text-slate-500 tracking-wider font-semibold">P1 Lives</span>
            <span className={`text-xl font-black font-mono ${liveStats.livesP1 === 1 ? "text-red-400 animate-pulse" : "text-emerald-400"}`}>
              {"♥".repeat(Math.max(0, liveStats.livesP1 ?? 3))}
            </span>
          </div>

          {(mode === "player2" || mode === "bot") && (
            <div className="flex flex-col items-end border-l border-slate-800 pl-6">
              <span className="text-[10px] uppercase text-slate-500 tracking-wider font-semibold">
                {mode === "bot" ? "BOT Lives" : "P2 Lives"}
              </span>
              <span className={`text-xl font-black font-mono ${liveStats.livesP2 === 1 ? "text-red-400 animate-pulse" : "text-emerald-400"}`}>
                {"♥".repeat(Math.max(0, liveStats.livesP2 ?? 3))}
              </span>
            </div>
          )}

          <div className="flex flex-col items-end border-l border-slate-800 pl-6">
            <span className="text-[10px] uppercase text-slate-500 tracking-wider">
              Distance
            </span>

             {mode === "guest" ? (
               <span className="text-xl font-bold text-slate-200 font-mono">
                {liveStats.distance} m
              </span>
             ) : (
               <div className="text-sm font-bold text-slate-200 font-mono text-right">
                 <div>
                   Player: {playerDistances.p1} m
                 </div>
                 <div>
                   {mode === "bot" ? "BOT" : "Player 2"}: {playerDistances.p2} m
                 </div>
               </div>
              )}
            </div>

        {/* HUD Toolbar Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const nextSoundState = !soundEnabled;
              soundEnabledRef.current = nextSoundState;
              setSoundEnabled(nextSoundState);
            }}
           className="p-2 hover:bg-slate-800 text-slate-400 hover:text-white rounded transition"
           title="Toggle Sound Synthesizer"
          >
           {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button
            onClick={() => {
              setIsPaused((p) => {
                stateRef.current.isPaused = !p;
                return !p;
              });
            }}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded text-slate-300 transition"
          >
            {isPaused ? "Resume (P)" : "Pause (P)"}
          </button>
          <button
            onClick={startGame}
            className="p-2 hover:bg-slate-800 text-red-400 hover:text-red-300 rounded transition"
            title="Restart Game"
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </div>

      {/* Canvas Viewport Frame */}
      <div className="relative w-full max-w-[700px] border-x border-b border-slate-800 bg-black overflow-hidden shadow-2xl shadow-blue-900/10 rounded-b-xl aspect-[2/1]">
        <canvas
          ref={canvasRef}
          width={1200}
          height={600}
          className="w-full h-full block"
        />

        {/* Start Game Initial overlay */}
        {!isPlaying && countdown === null && !liveStats.crashedP1 && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-10 animate-fade-in">
            <Trophy className="text-yellow-400 w-16 h-16 mb-4 animate-bounce" />
            <h2 className="text-3xl font-black tracking-tight text-white mb-2 uppercase">
              Ready to Race?
            </h2>
            <p className="text-slate-400 text-sm max-w-md mb-6">
              Navigate the highway, dodge traffic, stay on the road, and achieve the highest possible score!
            </p>

            {/* Controller Controls Card */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-lg mb-8 text-left bg-slate-900/60 p-4 rounded-lg border border-slate-800">
              <div className="flex gap-3 items-start">
                <div className="p-2 bg-blue-500/10 rounded text-blue-400">
                  <Keyboard size={20} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                    Player 1 Controls
                  </h4>
                  <p className="text-xs text-slate-400">
                    <span className="font-mono text-blue-400 font-bold bg-blue-500/10 px-1 py-0.5 rounded">W</span> Accelerate
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    <span className="font-mono text-blue-400 font-bold bg-blue-500/10 px-1 py-0.5 rounded">A</span> / <span className="font-mono text-blue-400 font-bold bg-blue-500/10 px-1 py-0.5 rounded">D</span> Steer
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    <span className="font-mono text-blue-400 font-bold bg-blue-500/10 px-1 py-0.5 rounded">S</span> Brake / Reverse
                  </p>
                </div>
              </div>

              {(mode === "player2" || mode === "bot") && (
                <div className="flex gap-3 items-start border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-4">
                  <div className="p-2 bg-yellow-500/10 rounded text-yellow-400">
                    <Keyboard size={20} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-1">
                      {mode === "bot" ? "BOT AI Competitor" : "Player 2 Controls"}
                    </h4>
                    {mode === "bot" ? (
                      <p className="text-xs text-slate-400 italic">
                        The computer controls the BOT car automatically. Race to out-score it!
                      </p>
                    ) : (
                      <>
                        <p className="text-xs text-slate-400">
                          <span className="font-mono text-yellow-400 font-bold bg-yellow-500/10 px-1 py-0.5 rounded">↑</span> Accelerate
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          <span className="font-mono text-yellow-400 font-bold bg-yellow-500/10 px-1 py-0.5 rounded">←</span> / <span className="font-mono text-yellow-400 font-bold bg-yellow-500/10 px-1 py-0.5 rounded">→</span> Steer
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          <span className="font-mono text-yellow-400 font-bold bg-yellow-500/10 px-1 py-0.5 rounded">↓</span> Brake / Reverse
                        </p>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-4">
              <button
                onClick={startGame}
                className="flex items-center gap-2 px-8 py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow-lg shadow-blue-700/20 transition-all text-sm uppercase tracking-wide cursor-pointer"
              >
                <Play size={16} /> Start Race
              </button>
              <button
                onClick={onBack}
                className="px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg transition text-sm uppercase tracking-wide"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        )}

        {/* Countdown Overlay */}
        {countdown !== null && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-20">
            <div className="text-center animate-ping text-8xl font-black text-blue-500 select-none">
              {countdown === 0 ? "GO!" : countdown}
            </div>
          </div>
        )}

        {/* Game Paused Overlay */}
        {isPaused && (
          <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-10 animate-fade-in">
            <h2 className="text-4xl font-extrabold text-white mb-2 tracking-wide uppercase">
              GAME PAUSED
            </h2>
            <p className="text-slate-400 text-sm mb-6">
              Press <span className="font-mono text-white bg-slate-800 px-1.5 py-0.5 rounded">P</span> or click Resume to continue
            </p>
            <button
              onClick={() => {
                setIsPaused(false);
                stateRef.current.isPaused = false;
              }}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-md transition"
            >
              Resume Game
            </button>
            <button
              onClick={onBack}
              className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-md transition mt-3"
              >
                Quit
              </button>
          </div>
        )}
      </div>

      <div className="mt-4 text-center text-xs text-slate-500 max-w-md px-4">
        Stay within the solid yellow lane lines to maintain full racing speed. Grass on the shoulder will trigger severe rolling resistance drag. Watch out for oncoming traffic!
      </div>
    </div>
    </div>
  );
}
