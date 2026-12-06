import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInitialData } from "./data/seed.mjs";
import { generateTutorReply, summarizeNoteContent, moderateStudyMessage } from "./aiEngine.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, "public");
const DB_PATH = path.join(__dirname, "data", "db.json");
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "0.0.0.0";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function loadDb() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Failed to read db.json, resetting:", err.message);
  }
  const initial = createInitialData();
  saveDb(initial);
  return initial;
}

function saveDb(data) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1e6) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function pushNotification(db, title, body) {
  db.notifications = db.notifications || [];
  db.notifications.unshift({
    id: "notif-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
    title,
    body,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    read: false
  });
  db.notifications = db.notifications.slice(0, 25);
}

function getMostRecentSunday8pm(now = new Date()) {
  const d = new Date(now);
  const day = d.getDay(); // 0 = Sunday
  d.setDate(d.getDate() - day);
  d.setHours(20, 0, 0, 0);
  if (d.getTime() > now.getTime()) {
    d.setDate(d.getDate() - 7);
  }
  return d;
}

function checkWeeklyLeaderboardReset(db) {
  db.leaderboardMeta = db.leaderboardMeta || {
    lastResetAt: new Date().toISOString(),
    lastWeekWinner: null
  };
  const lastReset = new Date(db.leaderboardMeta.lastResetAt || db.leaderboardMeta.weekStartedAt || Date.now()).getTime();
  const sunday8pm = getMostRecentSunday8pm().getTime();
  if (lastReset >= sunday8pm) return false;

  // Find #1 student across rooms/profile with highest weeklyXp
  const candidates = [];
  if (db.profile?.username) {
    candidates.push({
      username: db.profile.username,
      name: db.profile.name,
      weeklyXp: db.profile.weeklyXp || 0
    });
  }
  for (const room of Object.values(db.studyRooms || {})) {
    for (const m of room.members || []) {
      if (!candidates.some((c) => c.username === m.username)) {
        candidates.push({ username: m.username, name: m.name, weeklyXp: m.weeklyXp || 0 });
      }
    }
  }
  candidates.sort((a, b) => b.weeklyXp - a.weeklyXp);
  const top = candidates[0];

  if (top && top.weeklyXp > 0) {
    db.leaderboardMeta.lastWeekWinner = {
      username: top.username,
      name: top.name,
      weeklyXp: top.weeklyXp
    };
    if (top.username === db.profile.username) {
      db.profile.tier = "pro";
      db.profile.proEarnedByLeaderboard = true;
      pushNotification(
        db,
        "You Won Xytrox Pro!",
        `You topped the Weekly Leaderboard with ${top.weeklyXp} Weekly XP and earned Xytrox Pro for this week.`
      );
    }
  } else {
    db.profile.proEarnedByLeaderboard = false;
  }

  db.profile.weeklyXp = 0;
  db.profile.weeklyGamePoints = 0;
  for (const room of Object.values(db.studyRooms || {})) {
    for (const m of room.members || []) {
      m.weeklyXp = 0;
      m.weeklyGamePoints = 0;
    }
  }
  db.leaderboardMeta.lastResetAt = new Date().toISOString();
  pushNotification(db, "Weekly Leaderboard Reset", "A new study week has begun (Sunday 8:00 PM reset).");
  return true;
}

function awardWeeklyXp(db, amount) {
  if (amount <= 0) return;
  db.profile.xp = (db.profile.xp || 0) + amount;
  db.profile.weeklyXp = (db.profile.weeklyXp || 0) + amount;
  for (const room of Object.values(db.studyRooms || {})) {
    const member = (room.members || []).find((m) => m.username === db.profile.username);
    if (member) {
      member.xp = db.profile.xp;
      member.weeklyXp = db.profile.weeklyXp;
    }
  }
}

function logActivity(db, label, xpDelta = 0) {
  if (!db.stats) {
    db.stats = {
      quizzesTaken: 0,
      quizzesPassed: 0,
      totalQuizCorrect: 0,
      totalQuizQuestions: 0,
      flashcardsReviewed: 0,
      tasksCompleted: 0,
      activityLog: []
    };
  }
  db.stats.activityLog.unshift({
    id: "act-" + Date.now(),
    label,
    xp: xpDelta,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  });
  db.stats.activityLog = db.stats.activityLog.slice(0, 15);
}

function syncSelectedCourses(db, level, selectedCourses) {
  if (!Array.isArray(selectedCourses) || selectedCourses.length === 0) return;
  const existing = db.courses[level] || [];
  const palette = ["#8b5cf6", "#a855f7", "#7c3aed", "#c084fc"];
  db.courses[level] = selectedCourses.map((title, idx) => {
    const found = existing.find((c) => c.title.toLowerCase() === String(title).toLowerCase());
    if (found) return found;
    return {
      id: `custom-${level}-${idx}-${Date.now()}`,
      title: String(title).trim(),
      tag: level === "secondary" ? "Secondary Subject" : "University Course",
      progress: 0,
      mastery: "New",
      nextTopic: "Core Foundations",
      dueCount: 0,
      color: palette[idx % palette.length]
    };
  });
}

function bumpStreakAndCourse(db, subjectHint = "", progressDelta = 5) {
  if (db.profile.streakDays === 0) db.profile.streakDays = 1;
  const list = db.courses[db.profile.level] || [];
  const target =
    list.find((c) => subjectHint && c.title.toLowerCase().includes(subjectHint.toLowerCase())) ||
    list[0];
  if (target) {
    target.progress = Math.min(100, target.progress + progressDelta);
    target.mastery = target.progress >= 80 ? "A" : target.progress >= 50 ? "B+" : target.progress > 0 ? "In Progress" : "New";
  }
}

async function handleApi(req, res, pathname) {
  if (req.method === "OPTIONS") {
    return sendJson(res, 204, {});
  }

  const db = loadDb();
  if (checkWeeklyLeaderboardReset(db)) {
    saveDb(db);
  }

  // Ensure profile always has a 6-digit Xy Chat verification code
  if (db.profile && !db.profile.xyChatCode) {
    db.profile.xyChatCode = String(Math.floor(100000 + Math.random() * 900000));
    saveDb(db);
  }

  // Generate/refresh 6-digit Xy Chat verification code
  if (req.method === "POST" && pathname === "/api/integration/xy-chat/code") {
    db.profile.xyChatCode = String(Math.floor(100000 + Math.random() * 900000));
    pushNotification(
      db,
      "Xy Chat Verification Code",
      `Your 6-digit Xy Chat verification code is: ${db.profile.xyChatCode}`
    );
    saveDb(db);
    return sendJson(res, 200, { xyChatCode: db.profile.xyChatCode, profile: db.profile, notifications: db.notifications });
  }

  // Inter-app verification endpoint for Xy Chat (by 6-digit code, username, or email)
  if (pathname === "/api/integration/xy-chat/verify" && (req.method === "GET" || req.method === "POST")) {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const body = req.method === "POST" ? await readBody(req) : {};
    const queryCode = String(body.code || reqUrl.searchParams.get("code") || "").trim();
    const queryUsername = String(body.username || reqUrl.searchParams.get("username") || "")
      .replace(/^@/, "")
      .trim()
      .toLowerCase();
    const queryEmail = String(body.email || reqUrl.searchParams.get("email") || "").trim().toLowerCase();

    const p = db.profile || {};
    const matchesCode = queryCode && p.xyChatCode && String(p.xyChatCode) === queryCode;
    const matchesUsername = queryUsername && p.username && p.username.toLowerCase() === queryUsername;
    const matchesEmail = queryEmail && p.email && p.email.toLowerCase() === queryEmail;

    if (matchesCode || matchesUsername || matchesEmail) {
      return sendJson(res, 200, {
        verified: true,
        app: "xytrox-learn",
        account: {
          username: p.username,
          name: p.name,
          tier: p.tier || "free",
          level: p.level,
          courseOfStudy: p.courseOfStudy || "",
          xp: p.xp || 0,
          streakDays: p.streakDays || 0,
          avatarUrl: p.avatarUrl || "",
          xyChatPerks: {
            verifiedScholarBadge: true,
            proPerksUnlocked: p.tier === "pro",
            studyRoomSync: true
          }
        }
      });
    }
    return sendJson(res, 200, { verified: false, app: "xytrox-learn", account: null });
  }

  if (req.method === "GET" && pathname === "/api/state") {
    return sendJson(res, 200, db);
  }

  if (req.method === "GET" && pathname === "/api/study-rooms") {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const q = (reqUrl.searchParams.get("q") || "").trim().toLowerCase();
    const rooms = Object.values(db.studyRooms || {}).filter((r) =>
      !q || r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q)
    );
    return sendJson(res, 200, { rooms, leaderboardMeta: db.leaderboardMeta });
  }

  const body = await readBody(req);

  if (req.method === "POST" && pathname === "/api/profile") {
    const allowed = [
      "name",
      "username",
      "email",
      "password",
      "avatarUrl",
      "bio",
      "tier",
      "loggedIn",
      "onboarded",
      "level",
      "institution",
      "courseOfStudy",
      "selectedCourses",
      "learningStyles",
      "uninterestedTriggers",
      "motivators",
      "studyChallenge",
      "studyRhythm",
      "staceyTone",
      "dailyGoalMinutes",
      "theme"
    ];
    for (const key of allowed) {
      if (body[key] !== undefined) db.profile[key] = body[key];
    }
    if (body.username !== undefined) {
      db.profile.username = String(body.username).toLowerCase().replace(/[^a-z0-9_]/g, "") || "student";
    } else if (body.name && !db.profile.username) {
      db.profile.username = String(body.name).toLowerCase().replace(/[^a-z0-9_]/g, "") || "student";
    }
    if (Array.isArray(body.selectedCourses) && body.selectedCourses.length > 0) {
      syncSelectedCourses(db, db.profile.level, body.selectedCourses);
    }
    if (body.level === "secondary" && !body.institution) {
      db.profile.institution = "Secondary School • Year 12 / Grade 11";
    } else if (body.level === "university" && !body.institution) {
      db.profile.institution = "University Mode • Year 2";
    }
    saveDb(db);
    return sendJson(res, 200, { profile: db.profile, courses: db.courses });
  }

  if (req.method === "POST" && pathname === "/api/auth/logout") {
    db.profile.loggedIn = false;
    saveDb(db);
    return sendJson(res, 200, { profile: db.profile });
  }

  if (req.method === "POST" && pathname === "/api/auth/login") {
    const emailInput = String(body.email || "").trim().toLowerCase();
    const passInput = String(body.password || "");
    if (!emailInput || !passInput) {
      return sendJson(res, 400, { error: "Email and password are required." });
    }
    const storedEmail = String(db.profile.email || "").trim().toLowerCase();
    const storedUser = String(db.profile.username || "").trim().toLowerCase();
    const matchesIdentity = emailInput === storedEmail || emailInput === storedUser;
    if (!matchesIdentity || passInput !== String(db.profile.password || "")) {
      return sendJson(res, 401, { error: "Invalid email/username or password." });
    }
    db.profile.loggedIn = true;
    saveDb(db);
    return sendJson(res, 200, { profile: db.profile });
  }

  if (req.method === "POST" && pathname === "/api/auth/forgot-password") {
    const emailInput = String(body.email || "").trim().toLowerCase();
    const storedEmail = String(db.profile.email || "").trim().toLowerCase();
    if (!emailInput || emailInput !== storedEmail) {
      return sendJson(res, 404, { error: "No registered account found with that email address." });
    }

    const recoveredPassword = String(db.profile.password || "Password123");
    // Optional external mail webhook if configured on server
    if (process.env.XYTROX_MAIL_WEBHOOK) {
      try {
        await fetch(process.env.XYTROX_MAIL_WEBHOOK, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: db.profile.email,
            subject: "Xytrox Learn — Password Recovery",
            text: `Hi ${db.profile.name}, your Xytrox Learn password is: ${recoveredPassword}`
          })
        });
      } catch {
        // ignore webhook failure
      }
    }

    pushNotification(
      db,
      "Password Recovery Email Sent",
      `Your password was sent to ${db.profile.email}.`
    );
    saveDb(db);
    return sendJson(res, 200, {
      sent: true,
      email: db.profile.email,
      // Included for local dev/demo inbox preview when no SMTP server is attached
      previewMessage: `Email to ${db.profile.email}: Hi ${db.profile.name}, your Xytrox Learn password is "${recoveredPassword}".`
    });
  }

  if (req.method === "POST" && pathname === "/api/auth/change-password") {
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");
    if (currentPassword !== String(db.profile.password || "")) {
      return sendJson(res, 400, { error: "Current password is incorrect." });
    }
    if (newPassword.length < 6) {
      return sendJson(res, 400, { error: "New password must be at least 6 characters." });
    }
    db.profile.password = newPassword;
    pushNotification(db, "Password Changed", "Your Xytrox Learn account password was updated.");
    saveDb(db);
    return sendJson(res, 200, { updated: true, notifications: db.notifications });
  }

  if (req.method === "POST" && pathname === "/api/tasks/toggle") {
    const task = db.tasks.find((t) => t.id === body.id);
    if (!task) return sendJson(res, 404, { error: "Task not found" });
    task.done = !task.done;
    if (task.done) {
      awardWeeklyXp(db, 25);
      db.stats.tasksCompleted = (db.stats.tasksCompleted || 0) + 1;
      bumpStreakAndCourse(db, task.subject, 6);
      logActivity(db, `Completed task: ${task.title}`, 25);
    } else {
      db.profile.xp = Math.max(0, db.profile.xp - 25);
      db.profile.weeklyXp = Math.max(0, (db.profile.weeklyXp || 0) - 25);
      db.stats.tasksCompleted = Math.max(0, (db.stats.tasksCompleted || 0) - 1);
    }
    saveDb(db);
    return sendJson(res, 200, { task, xp: db.profile.xp, weeklyXp: db.profile.weeklyXp, streakDays: db.profile.streakDays, courses: db.courses, stats: db.stats });
  }

  if (req.method === "POST" && pathname === "/api/tasks") {
    const newTask = {
      id: "t-" + Date.now(),
      title: String(body.title || "").trim() || "New study session",
      subject: String(body.subject || "General").trim(),
      level: body.level || db.profile.level,
      duration: String(body.duration || "20 min"),
      done: false
    };
    db.tasks.unshift(newTask);
    saveDb(db);
    return sendJson(res, 201, { task: newTask });
  }

  if (req.method === "POST" && pathname === "/api/decks/review") {
    const deck = db.decks.find((d) => d.id === body.deckId);
    const card = deck?.cards.find((c) => c.id === body.cardId);
    if (!card) return sendJson(res, 404, { error: "Card not found" });
    card.confidence = Math.max(1, Math.min(5, Number(body.confidence || 3)));
    awardWeeklyXp(db, 15);
    db.stats.flashcardsReviewed = (db.stats.flashcardsReviewed || 0) + 1;
    bumpStreakAndCourse(db, deck.subject, 3);
    logActivity(db, `Reviewed flashcard in ${deck.title}`, 15);
    saveDb(db);
    return sendJson(res, 200, { card, xp: db.profile.xp, weeklyXp: db.profile.weeklyXp, streakDays: db.profile.streakDays, courses: db.courses, stats: db.stats });
  }

  if (req.method === "POST" && pathname === "/api/decks/card") {
    let deck = db.decks.find((d) => d.id === body.deckId);
    if (!deck) {
      deck = {
        id: "deck-" + Date.now(),
        title: String(body.deckTitle || "AI Generated Deck"),
        level: db.profile.level,
        subject: String(body.subject || "General"),
        cards: []
      };
      db.decks.unshift(deck);
    }
    const cardsToAdd = Array.isArray(body.cards)
      ? body.cards
      : [{ front: body.front, back: body.back }];

    const added = [];
    for (const item of cardsToAdd) {
      if (item?.front && item?.back) {
        const card = {
          id: "c-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
          front: String(item.front).trim(),
          back: String(item.back).trim(),
          confidence: 2
        };
        deck.cards.push(card);
        added.push(card);
      }
    }
    saveDb(db);
    return sendJson(res, 201, { deck, added });
  }

  if (req.method === "POST" && pathname === "/api/notes") {
    if (body.id) {
      const existing = db.notes.find((n) => n.id === body.id);
      if (existing) {
        existing.title = body.title ?? existing.title;
        existing.subject = body.subject ?? existing.subject;
        existing.content = body.content ?? existing.content;
        if (body.imageData !== undefined) existing.imageData = body.imageData;
        if (body.fileMeta !== undefined) existing.fileMeta = body.fileMeta;
        existing.updatedAt = "Just now";
        saveDb(db);
        return sendJson(res, 200, { note: existing });
      }
    }
    const note = {
      id: "n-" + Date.now(),
      title: String(body.title || "Untitled Study Note").trim(),
      subject: String(body.subject || "General").trim(),
      level: db.profile.level,
      updatedAt: "Just now",
      content: String(body.content || ""),
      imageData: body.imageData || null,
      fileMeta: body.fileMeta || null
    };
    db.notes.unshift(note);
    saveDb(db);
    return sendJson(res, 201, { note });
  }

  if (req.method === "POST" && pathname === "/api/quiz/submit") {
    const score = Number(body.score || 0);
    const total = Math.max(1, Number(body.total || 1));
    const accuracy = Math.round((score / total) * 100);
    const passed = accuracy >= 50 && score > 0;
    const earnedXp = passed ? score * 25 + 20 : 0;

    db.stats.quizzesTaken = (db.stats.quizzesTaken || 0) + 1;
    db.stats.totalQuizCorrect = (db.stats.totalQuizCorrect || 0) + score;
    db.stats.totalQuizQuestions = (db.stats.totalQuizQuestions || 0) + total;
    if (passed) {
      db.stats.quizzesPassed = (db.stats.quizzesPassed || 0) + 1;
      awardWeeklyXp(db, earnedXp);
      bumpStreakAndCourse(db, "", 10);
      logActivity(db, `Passed Adaptive Quiz (${score}/${total})`, earnedXp);
    } else {
      logActivity(db, `Attempted Adaptive Quiz (${score}/${total} — failed)`, 0);
    }
    saveDb(db);
    return sendJson(res, 200, {
      passed,
      earnedXp,
      totalXp: db.profile.xp,
      weeklyXp: db.profile.weeklyXp,
      streakDays: db.profile.streakDays,
      courses: db.courses,
      stats: db.stats,
      accuracy
    });
  }

  if (req.method === "POST" && pathname === "/api/focus/log") {
    const mins = Math.max(1, Math.min(240, Number(body.minutes || 25)));
    const dayIndex = (new Date().getDay() + 6) % 7;
    if (db.weeklyHours[dayIndex]) {
      db.weeklyHours[dayIndex].minutes += mins;
    }
    const earnedXp = mins * 2;
    awardWeeklyXp(db, earnedXp);
    bumpStreakAndCourse(db, "", 5);
    logActivity(db, `Logged ${mins}m Focus Session`, earnedXp);
    saveDb(db);
    return sendJson(res, 200, { weeklyHours: db.weeklyHours, xp: db.profile.xp, weeklyXp: db.profile.weeklyXp, streakDays: db.profile.streakDays, stats: db.stats, earnedXp });
  }

  if (req.method === "POST" && pathname === "/api/thoughts") {
    const text = String(body.text || "").trim();
    if (!text) return sendJson(res, 400, { error: "Thought cannot be empty" });
    const thought = {
      id: "th-" + Date.now(),
      text: text.slice(0, 280),
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };
    db.thoughts = db.thoughts || [];
    db.thoughts.unshift(thought);
    saveDb(db);
    return sendJson(res, 201, { thought, thoughts: db.thoughts });
  }

  if (req.method === "POST" && pathname === "/api/thoughts/delete") {
    db.thoughts = (db.thoughts || []).filter((t) => t.id !== body.id);
    saveDb(db);
    return sendJson(res, 200, { thoughts: db.thoughts });
  }

  if (req.method === "POST" && pathname === "/api/study-room/join") {
    db.studyRooms = db.studyRooms || {};
    let roomId = body.roomId ? String(body.roomId) : "";
    const courseTopic =
      String(body.course || db.profile.courseOfStudy || db.profile.selectedCourses?.[0] || "General Study").trim();

    if (roomId && db.studyRooms[roomId]) {
      const target = db.studyRooms[roomId];
      const alreadyIn = target.members.some((m) => m.username === db.profile.username);
      if (!alreadyIn && target.members.length >= 10) {
        return sendJson(res, 400, { error: "This room is full (10/10 students + Stacey)." });
      }
    } else {
      const baseKey = courseTopic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "general-study";
      let roomIndex = 1;
      roomId = baseKey;
      while (db.studyRooms[roomId] && db.studyRooms[roomId].members.length >= 10 && !db.studyRooms[roomId].members.some((m) => m.username === db.profile.username)) {
        roomIndex += 1;
        roomId = `${baseKey}-${roomIndex}`;
      }
      if (!db.studyRooms[roomId]) {
        db.studyRooms[roomId] = {
          id: roomId,
          name: roomIndex === 1 ? `${courseTopic} Room` : `${courseTopic} Room #${roomIndex}`,
          members: [],
          messages: [
            {
              id: "sr-stacey-" + Date.now(),
              isStacey: true,
              username: "stacey_ai",
              name: "Stacey",
              badge: "AI Moderator",
              avatarUrl: "",
              text: `Welcome to ${courseTopic} Room! Limit: 10 students + Stacey (11 max). Keep discussions strictly academic — mention @stacey if you need help.`,
              time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            }
          ]
        };
      }
    }

    const room = db.studyRooms[roomId];
    const uname = db.profile.username || "student";
    const memberPayload = {
      username: uname,
      name: db.profile.name,
      avatarUrl: db.profile.avatarUrl || "",
      bio: db.profile.bio || "",
      level: db.profile.level,
      courseOfStudy: db.profile.courseOfStudy || "",
      xp: db.profile.xp || 0,
      weeklyXp: db.profile.weeklyXp || 0,
      weeklyGamePoints: db.profile.weeklyGamePoints || 0
    };
    const existingIdx = room.members.findIndex((m) => m.username === uname);
    if (existingIdx === -1) {
      room.members.push(memberPayload);
    } else {
      room.members[existingIdx] = memberPayload;
    }

    saveDb(db);
    return sendJson(res, 200, { room, studyRooms: db.studyRooms });
  }

  if (req.method === "POST" && pathname === "/api/study-room/add-member") {
    const roomId = String(body.roomId || "");
    const rawUsername = String(body.username || "").replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
    const room = db.studyRooms?.[roomId];
    if (!room) return sendJson(res, 404, { error: "Room not found" });
    if (!rawUsername) return sendJson(res, 400, { error: "Enter a valid @username" });
    if (room.members.length >= 10) return sendJson(res, 400, { error: "Room is at max capacity (10 students + Stacey)." });
    if (room.members.some((m) => m.username === rawUsername)) {
      return sendJson(res, 400, { error: `@${rawUsername} is already in this room.` });
    }
    const newMember = {
      username: rawUsername,
      name: rawUsername,
      avatarUrl: "",
      bio: "Invited peer student",
      level: db.profile.level,
      courseOfStudy: db.profile.courseOfStudy || "",
      xp: 0,
      weeklyXp: 0,
      weeklyGamePoints: 0
    };
    room.members.push(newMember);
    room.messages.push({
      id: "sr-stacey-add-" + Date.now(),
      isStacey: true,
      username: "stacey_ai",
      name: "Stacey",
      badge: "AI Moderator",
      avatarUrl: "",
      text: `@${rawUsername} was added to ${room.name} (${room.members.length}/10 students).`,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    saveDb(db);
    return sendJson(res, 200, { room, studyRooms: db.studyRooms });
  }

  if (req.method === "POST" && pathname === "/api/notifications/read") {
    db.notifications = (db.notifications || []).map((n) => ({ ...n, read: true }));
    saveDb(db);
    return sendJson(res, 200, { notifications: db.notifications });
  }

  if (req.method === "POST" && pathname === "/api/study-room") {
    const roomId = String(body.roomId || "general-study");
    const text = String(body.text || "").trim();
    if (!text) return sendJson(res, 400, { error: "Message required" });

    db.studyRooms = db.studyRooms || {};
    const room = db.studyRooms[roomId];
    if (!room) return sendJson(res, 404, { error: "Study room not found" });

    const mod = moderateStudyMessage(text);
    if (!mod.allowed) {
      room.messages.push({
        id: "sr-mod-" + Date.now(),
        isStacey: true,
        username: "stacey_ai",
        name: "Stacey",
        badge: "AI Moderator",
        avatarUrl: "",
        text: mod.reason,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      });
      saveDb(db);
      return sendJson(res, 400, { error: mod.reason, room });
    }

    const msg = {
      id: "sr-" + Date.now(),
      isStacey: false,
      username: db.profile.username || "student",
      name: db.profile.name || "Student",
      badge: db.profile.level === "secondary" ? "Secondary School" : `University • ${db.profile.courseOfStudy || "Studies"}`,
      avatarUrl: db.profile.avatarUrl || "",
      text: text.slice(0, 500),
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };
    room.messages.push(msg);

    // If student tags @stacey in the room, Stacey responds academically
    if (/@stacey\b/i.test(text)) {
      const aiRes = await generateTutorReply({
        message: text.replace(/@stacey\b/gi, "").trim() || "Give a quick study tip for this room.",
        level: db.profile.level,
        subject: room.name,
        profile: db.profile
      });
      room.messages.push({
        id: "sr-stacey-" + Date.now(),
        isStacey: true,
        username: "stacey_ai",
        name: "Stacey",
        badge: "AI Moderator",
        avatarUrl: "",
        text: aiRes.reply,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      });
    }

    saveDb(db);
    return sendJson(res, 201, { message: msg, room, studyRooms: db.studyRooms });
  }

  if (req.method === "POST" && pathname === "/api/study-room/game") {
    const points = Math.max(0, Number(body.points || 0));
    const roomId = String(body.roomId || "general-study");
    if (points > 0) {
      db.profile.weeklyGamePoints = (db.profile.weeklyGamePoints || 0) + points;
      awardWeeklyXp(db, points);
      bumpStreakAndCourse(db, "", 4);
      logActivity(db, `Weekly Study Game (+${points} pts)`, points);
    }
    const room = db.studyRooms?.[roomId];
    if (room) {
      const member = room.members.find((m) => m.username === db.profile.username);
      if (member) {
        member.xp = db.profile.xp;
        member.weeklyXp = db.profile.weeklyXp;
        member.weeklyGamePoints = db.profile.weeklyGamePoints;
      }
    }
    saveDb(db);
    return sendJson(res, 200, {
      xp: db.profile.xp,
      weeklyXp: db.profile.weeklyXp,
      weeklyGamePoints: db.profile.weeklyGamePoints,
      streakDays: db.profile.streakDays,
      room,
      stats: db.stats
    });
  }

  if (req.method === "POST" && pathname === "/api/ai/chat") {
    const activeLevel = body.level || db.profile.level;
    const result = await generateTutorReply({
      message: body.message || "",
      history: body.history || [],
      level: activeLevel,
      subject: body.subject || "",
      profile: db.profile
    });

    // Automatically save Stacey's generated flashcards to the student's deck
    let autoSavedCount = 0;
    let savedDeckTitle = "";
    if (Array.isArray(result.suggestedFlashcards) && result.suggestedFlashcards.length > 0) {
      let deck = db.decks.find((d) => d.level === activeLevel);
      if (!deck) {
        deck = {
          id: "deck-" + Date.now(),
          title: `${body.subject || "Stacey"} Study Deck`,
          level: activeLevel,
          subject: body.subject || "General",
          cards: []
        };
        db.decks.unshift(deck);
      }
      for (const item of result.suggestedFlashcards) {
        if (item?.front && item?.back) {
          deck.cards.push({
            id: "c-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
            front: String(item.front).trim(),
            back: String(item.back).trim(),
            confidence: 2
          });
          autoSavedCount += 1;
        }
      }
      savedDeckTitle = deck.title;
      saveDb(db);
    }

    return sendJson(res, 200, {
      ...result,
      autoSavedCount,
      savedDeckTitle,
      decks: db.decks
    });
  }

  if (req.method === "POST" && pathname === "/api/ai/summarize") {
    const result = summarizeNoteContent(body.content || "", body.title || "Study Note");
    let autoSavedCount = 0;
    if (body.autoSave && Array.isArray(result.generatedCards) && result.generatedCards.length > 0) {
      let deck = db.decks.find((d) => d.level === db.profile.level);
      if (!deck) {
        deck = {
          id: "deck-" + Date.now(),
          title: `${body.title || "Notes"} Deck`,
          level: db.profile.level,
          subject: "Notes",
          cards: []
        };
        db.decks.unshift(deck);
      }
      for (const item of result.generatedCards) {
        deck.cards.push({
          id: "c-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
          front: item.front,
          back: item.back,
          confidence: 2
        });
        autoSavedCount += 1;
      }
      saveDb(db);
    }
    return sendJson(res, 200, { ...result, autoSavedCount, decks: db.decks });
  }

  return sendJson(res, 404, { error: "API route not found" });
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname === "/healthz") {
      return sendJson(res, 200, { ok: true, app: "xytrox-learn" });
    }

    if (pathname.startsWith("/api/")) {
      return await handleApi(req, res, pathname);
    }

    let filePath = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end("Forbidden");
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(PUBLIC_DIR, "index.html");
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  } catch (err) {
    console.error("Server error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Xytrox Learn running at http://${HOST}:${PORT}`);
  // Automatic Sunday 8:00 PM leaderboard reset check every 60 seconds
  setInterval(() => {
    const db = loadDb();
    if (checkWeeklyLeaderboardReset(db)) {
      saveDb(db);
    }
  }, 60 * 1000);
});
