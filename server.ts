import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

const emailTransporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.SMTP_EMAIL,
    pass: process.env.SMTP_APP_PASSWORD,
  },
});

const app = express();
const PORT = 3000;
const DB_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DB_DIR, "db.json");

interface PendingRegistration {
  username: string;
  email: string;
  passwordHash: string;
  verificationCode: string;
  expiresAt: number;
}

const pendingRegistrations = new Map<string, PendingRegistration>();

// Ensure data directory and db.json exist
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

interface User {
  id: string;
  username: string;
  email?: string;
  passwordHash: string;
  totalScore: number;
}

interface ScoreEntry {
  username: string;
  score: number;
  timestamp: string;
  isGuest: boolean;
}

interface Database {
  users: User[];
  guestScores: ScoreEntry[];
}

function readDB(): Database {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("Error reading database file, resetting:", error);
  }
  const defaultDB: Database = { users: [], guestScores: [] };
  fs.writeFileSync(DB_FILE, JSON.stringify(defaultDB, null, 2));
  return defaultDB;
}

function writeDB(db: Database) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}
// password Hashing Process
function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

app.use(express.json());

// API Routes
// 1. Register
app.post("/api/auth/register", async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: "Username, email and password are required" });
  }

  const cleanUsername = username.trim();
  const cleanEmail = email.trim().toLowerCase();

  const db = readDB();
  const existingUser = db.users.find(
    (u) => u.username.toLowerCase() === cleanUsername.toLowerCase()
  );

  if (existingUser) {
    return res.status(400).json({ error: "Username already exists" });
  }

  // Check email
  const existingEmail = db.users.find(
    (u) => u.email && u.email.toLowerCase() === cleanEmail
  );

  if (existingEmail) {
    return res.status(400).json({
      error: "This email is already registered",
    });
  }

  // Generate 6-digit verification code
  const verificationCode = Math.floor(
    100000 + Math.random() * 900000
  ).toString();

  // Store registration temporarily
  pendingRegistrations.set(cleanEmail, {
    username: cleanUsername,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    verificationCode,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  try {
    await emailTransporter.sendMail({
      from: process.env.SMTP_EMAIL,
      to: cleanEmail,
      subject: "Car Racing Champion - Email Verification Code",
      text: `Your Car Racing Champion verification code is: ${verificationCode}

This code will expire in 10 minutes.`,
    });

    return res.json({
      success: true,
      verificationRequired: true,
      message: "Verification code sent to your email.",
    });
  } catch (error) {
    console.error("Email sending failed:", error);

    pendingRegistrations.delete(cleanEmail);

    return res.status(500).json({
      error: "Could not send verification email. Please try again.",
    });
  }
});

// Email Verification
app.post("/api/auth/verify", (req, res) => {
  const { email, code } = req.body;

  if (!email || !code) {
    return res.status(400).json({
      error: "Email and verification code are required",
    });
  }

  const cleanEmail = email.trim().toLowerCase();
  const pending = pendingRegistrations.get(cleanEmail);

  if (!pending) {
    return res.status(400).json({
      error: "No pending registration found for this email",
    });
  }

  // Check code expiry
  if (Date.now() > pending.expiresAt) {
    pendingRegistrations.delete(cleanEmail);

    return res.status(400).json({
      error: "Verification code has expired. Please register again.",
    });
  }

  // Check verification code
  if (pending.verificationCode !== code.trim()) {
    return res.status(400).json({
      error: "Invalid verification code",
    });
  }

  const db = readDB();

  // Final email check before saving
  const existingEmail = db.users.find(
    (u) => u.email && u.email.toLowerCase() === cleanEmail
  );

  if (existingEmail) {
    pendingRegistrations.delete(cleanEmail);

    return res.status(400).json({
      error: "This email is already registered",
    });
  }

  // Now registration is officially complete
  const newUser: User = {
    id: crypto.randomUUID(),
    username: pending.username,
    email: pending.email,
    passwordHash: pending.passwordHash,
    totalScore: 0,
  };

  db.users.push(newUser);
  writeDB(db);

  // Remove temporary verification data
  pendingRegistrations.delete(cleanEmail);

  return res.json({
    success: true,
    message: "Registration successful!",
    user: {
      username: newUser.username,
      totalScore: newUser.totalScore,
    },
  });
});

// 2. Login
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  const db = readDB();
  const user = db.users.find(
    (u) => u.username.toLowerCase() === username.toLowerCase()
  );

  if (!user || user.passwordHash !== hashPassword(password)) {
    return res.status(401).json({ error: "Invalid username or password" });
  }

  return res.json({
    success: true,
    user: { username: user.username, totalScore: user.totalScore },
  });
});

// 3. Submit Score
app.post("/api/leaderboard/submit", (req, res) => {
  const { username, score, isGuest } = req.body;
  if (!username || score === undefined || typeof score !== "number") {
    return res.status(400).json({ error: "Invalid parameters" });
  }

  const db = readDB();

  if (!isGuest) {
    const userIndex = db.users.findIndex(
      (u) => u.username.toLowerCase() === username.toLowerCase()
    );
    if (userIndex !== -1) {
      db.users[userIndex].totalScore += score;
      writeDB(db);
    } else {
      // Fallback if user is not found, treat as guest
      db.guestScores.push({
        username: username.trim(),
        score: score,
        timestamp: new Date().toISOString(),
        isGuest: true,
      });
      writeDB(db);
    }
  } else {
    db.guestScores.push({
      username: username.trim() || "Guest Player",
      score: score,
      timestamp: new Date().toISOString(),
      isGuest: true,
    });
    writeDB(db);
  }

  return res.json({ success: true });
});

// 4. Get Leaderboard
app.get("/api/leaderboard", (req, res) => {
  const db = readDB();

  // The leaderboard should contain: Name, Position, and Total Score
  // We can combine registered users (using their totalScore) and any guest score runs.
  // Wait, registered users are persistent players, their score is their total accumulated score.
  // Guests have separate individual game runs.
  // Let's create a combined leaderboard list.
  const leaderboardEntries: { name: string; score: number; isGuest: boolean }[] = [];

  // Add registered users with totalScore > 0
  db.users.forEach((u) => {
    if (u.totalScore > 0) {
      leaderboardEntries.push({
        name: u.username,
        score: u.totalScore,
        isGuest: false,
      });
    }
  });

  // Add guest score runs
  db.guestScores.forEach((g) => {
    leaderboardEntries.push({
      name: `${g.username} (Guest)`,
      score: g.score,
      isGuest: true,
    });
  });

  // Sort descending by score
  leaderboardEntries.sort((a, b) => b.score - a.score);

  // Return the leaderboard with positions
  const rankedLeaderboard = leaderboardEntries.map((entry, index) => ({
    position: index + 1,
    name: entry.name,
    score: entry.score,
    isGuest: entry.isGuest,
  }));

  return res.json(rankedLeaderboard);
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
