const ENCOURAGING_QUOTES = [
  "Small, focused study sessions today build effortless mastery tomorrow.",
  "You don't have to know everything yet — you just have to keep showing up.",
  "Every difficult concept becomes simple once you break it into one step at a time.",
  "Consistency beats intensity. Twenty focused minutes today is a real win.",
  "Mistakes in practice are just signposts showing you where growth happens next.",
  "Your future self will thank you for the discipline you practice right now."
];

function pickNewQuote() {
  const lastIdx = Number(localStorage.getItem("xytrox_last_quote_idx") ?? -1);
  let nextIdx = Math.floor(Math.random() * ENCOURAGING_QUOTES.length);
  if (ENCOURAGING_QUOTES.length > 1 && nextIdx === lastIdx) {
    nextIdx = (nextIdx + 1) % ENCOURAGING_QUOTES.length;
  }
  localStorage.setItem("xytrox_last_quote_idx", String(nextIdx));
  return ENCOURAGING_QUOTES[nextIdx];
}

const state = {
  db: null,
  view: "dashboard",
  settingsTab: "profile", // "profile" | "account"
  roomTab: "chat", // "chat" | "leaderboard" | "games" | "browse"
  roomSearch: "",
  roomList: [],
  activeRoom: null,
  gameIndex: 0,
  gameScore: 0,
  gameDone: false,
  welcomeQuote: pickNewQuote(),
  screenMode: "app", // "landing" | "login" | "onboarding" | "loading" | "app"
  onboardStep: 1,
  onboardDraft: {
    name: "",
    username: "",
    email: "",
    password: "",
    level: "university",
    institution: "University • Year 2",
    courseOfStudy: "",
    selectedCourses: [],
    learningStyles: ["Step-by-Step Examples", "Active Recall Flashcards"],
    uninterestedTriggers: ["Long walls of text"],
    motivators: ["Seeing progress & streaks"],
    dailyGoalMinutes: 120,
    studyRhythm: "Afternoon & Evening",
    staceyTone: "Encouraging & Structured"
  },
  tutorSubject: "",
  tutorChannel: "chat", // "chat" | "voice"
  voiceStatus: "Ready to talk",
  voiceTranscript: "",
  staceyTyping: false,
  chatMessages: [
    {
      role: "ai",
      time: "Just now",
      text: "Hello! I'm **Stacey**, your academic AI tutor. Ask any course question or specify the output format you need."
    }
  ],
  activeDeckId: null,
  cardIndex: 0,
  cardFlipped: false,
  quizIndex: 0,
  quizScore: 0,
  quizAnswered: null,
  quizFinished: false,
  quizResult: null,
  activeNoteId: null,
  noteSummary: null,
  timerSeconds: 25 * 60,
  timerTotal: 25 * 60,
  timerRunning: false,
  timerInterval: null,
  activeSound: "off",
  soundVolume: 0.35
};

let audioCtx = null;
let soundNodes = [];
let melodyTimer = null;

const $ = (sel, root = document) => root.querySelector(sel);

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatMiniMarkdown(text) {
  const safe = escapeHtml(text);
  return safe
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\n/g, "<br />");
}

function showToast(msg) {
  const container = $("#toastContainer");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function closeModal() {
  const root = $("#appModalRoot");
  if (root) root.innerHTML = "";
}

function openNotificationsModal() {
  const notifs = state.db.notifications || [];
  const root = $("#appModalRoot");
  root.innerHTML = `
    <div class="modal-backdrop" id="notifModalBackdrop">
      <div class="modal-box" style="max-width:500px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <h2 class="card-title" style="font-size:1.2rem;">🔔 Notifications</h2>
          <button class="btn btn-secondary btn-sm" id="markReadBtn">Mark all read</button>
        </div>
        <div class="task-list" style="max-height:340px; overflow-y:auto;">
          ${
            notifs.length
              ? notifs
                  .map(
                    (n) => `
                <div class="task-item" style="cursor:default; flex-direction:column; align-items:flex-start; gap:4px; opacity:${n.read ? "0.65" : "1"};">
                  <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                    <strong style="font-size:0.9rem;">${escapeHtml(n.title)}</strong>
                    <span style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(n.time)}</span>
                  </div>
                  <div style="font-size:0.84rem; color:var(--text-secondary);">${escapeHtml(n.body)}</div>
                </div>`
                  )
                  .join("")
              : `<p style="color:var(--text-muted); font-size:0.88rem; margin:0;">No notifications yet.</p>`
          }
        </div>
        <div style="display:flex; justify-content:flex-end; margin-top:16px;">
          <button class="btn btn-primary btn-sm" id="closeNotifModalBtn">Close</button>
        </div>
      </div>
    </div>
  `;
  $("#closeNotifModalBtn").onclick = closeModal;
  $("#notifModalBackdrop").onclick = (e) => {
    if (e.target.id === "notifModalBackdrop") closeModal();
  };
  $("#markReadBtn").onclick = async () => {
    const res = await api("/api/notifications/read", "POST", {});
    state.db.notifications = res.notifications;
    syncHeader();
    openNotificationsModal();
  };
}

function openUpgradeProModal(featureName = "This feature") {
  const root = $("#appModalRoot");
  root.innerHTML = `
    <div class="modal-backdrop" id="proModalBackdrop">
      <div class="modal-box">
        <span class="badge" style="margin-bottom:10px;">✦ Xytrox Pro</span>
        <h2 class="page-title" style="font-size:1.35rem; margin-bottom:8px;">Upgrade to Xytrox Pro</h2>
        <p class="page-subtitle" style="margin-bottom:14px; line-height:1.5;">
          <strong>${escapeHtml(featureName)}</strong> requires <strong>Xytrox Pro</strong>.
        </p>
        <ul style="margin:0 0 16px; padding-left:18px; color:var(--text-secondary); font-size:0.9rem; line-height:1.6;">
          <li>Stacey Feminine Voice Call</li>
          <li>Paid High-Reliability AI Model</li>
          <li>Or earn Pro free for 1 week by topping the Weekly Leaderboard!</li>
        </ul>
        <div style="display:flex; gap:10px; justify-content:flex-end;">
          <button class="btn btn-secondary btn-sm" id="closeProModalBtn">Maybe Later</button>
          <button class="btn btn-primary btn-sm" id="confirmUpgradeProBtn">✦ Upgrade to Pro</button>
        </div>
      </div>
    </div>
  `;
  $("#closeProModalBtn").onclick = closeModal;
  $("#proModalBackdrop").onclick = (e) => {
    if (e.target.id === "proModalBackdrop") closeModal();
  };
  $("#confirmUpgradeProBtn").onclick = async () => {
    const res = await api("/api/profile", "POST", { tier: "pro" });
    state.db.profile = res.profile;
    closeModal();
    showToast("Upgraded to Xytrox Pro!");
    render();
  };
}

function openMemberProfileModal(member) {
  const root = $("#appModalRoot");
  root.innerHTML = `
    <div class="modal-backdrop" id="memberModalBackdrop">
      <div class="modal-box">
        <div style="display:flex; align-items:center; gap:14px; margin-bottom:14px;">
          <div class="profile-avatar-lg" style="width:60px; height:60px; font-size:1.4rem; margin:0;">
            ${member.avatarUrl ? `<img src="${member.avatarUrl}" alt="${escapeHtml(member.name)}" class="avatar-img" />` : escapeHtml((member.name || "S").charAt(0).toUpperCase())}
          </div>
          <div>
            <h2 class="card-title" style="font-size:1.2rem;">${escapeHtml(member.name || member.username)}</h2>
            <div style="color:var(--purple-300); font-size:0.86rem; font-weight:600;">@${escapeHtml(member.username)}</div>
          </div>
        </div>
        <p style="font-size:0.9rem; color:var(--text-secondary); margin:0 0 14px;">
          ${escapeHtml(member.bio || "Focused student on Xytrox Learn.")}
        </p>
        <div class="recap-grid" style="margin-bottom:16px;">
          <div class="recap-item"><div class="recap-label">Education</div><div class="recap-val">${escapeHtml(member.level === "secondary" ? "Secondary School" : member.courseOfStudy || "University")}</div></div>
          <div class="recap-item"><div class="recap-label">Weekly XP</div><div class="recap-val">⚡ ${member.weeklyXp || 0} XP</div></div>
        </div>
        <div style="display:flex; justify-content:flex-end;">
          <button class="btn btn-primary btn-sm" id="closeMemberModalBtn">Close</button>
        </div>
      </div>
    </div>
  `;
  $("#closeMemberModalBtn").onclick = closeModal;
  $("#memberModalBackdrop").onclick = (e) => {
    if (e.target.id === "memberModalBackdrop") closeModal();
  };
}

async function api(url, method = "GET", body = null) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `API ${res.status}`);
  return data;
}

function renderAvatarInner(profile) {
  if (profile?.avatarUrl) {
    return `<img src="${profile.avatarUrl}" alt="${escapeHtml(profile.name)}" class="avatar-img" />`;
  }
  return escapeHtml((profile?.name || "A").charAt(0).toUpperCase());
}

/* ---------------- CALMING FOCUS SOUNDS & NON-DISTRACTING MELODY ---------------- */
function stopFocusSound() {
  if (melodyTimer) {
    clearInterval(melodyTimer);
    melodyTimer = null;
  }
  soundNodes.forEach((n) => {
    try {
      n.stop?.();
      n.disconnect?.();
    } catch {
      // ignore
    }
  });
  soundNodes = [];
}

function startFocusSound(type, volume = 0.35) {
  stopFocusSound();
  if (type === "off") return;

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!audioCtx) audioCtx = new AudioContextClass();
  if (audioCtx.state === "suspended") audioCtx.resume();

  const masterGain = audioCtx.createGain();
  masterGain.gain.value = volume * 0.4;
  masterGain.connect(audioCtx.destination);
  soundNodes.push(masterGain);

  if (type === "melody") {
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    let step = 0;
    const playNote = () => {
      if (!audioCtx || state.activeSound !== "melody") return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const env = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = notes[(step * 2 + (step % 3)) % notes.length];
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.18, now + 0.15);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
      osc.connect(env);
      env.connect(masterGain);
      osc.start(now);
      osc.stop(now + 2.2);
      step += 1;
    };
    playNote();
    melodyTimer = setInterval(playNote, 1900);
  } else if (type === "rain" || type === "brown") {
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (type === "brown") {
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      } else {
        data[i] = white * 0.45;
      }
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = type === "rain" ? 1100 : 340;

    noise.connect(filter);
    filter.connect(masterGain);
    noise.start();
    soundNodes.push(noise, filter);
  } else if (type === "lofi") {
    const freqs = [220, 277.18, 329.63, 415.3];
    freqs.forEach((f) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      g.gain.value = 0.08;
      osc.connect(g);
      g.connect(masterGain);
      osc.start();
      soundNodes.push(osc, g);
    });
  }
}

function syncHeader() {
  const p = state.db.profile;
  $("#streakValue").textContent = `${p.streakDays}d streak`;
  $("#xpValue").textContent = `${p.xp.toLocaleString()} XP`;
  $("#avatarInitial").innerHTML = renderAvatarInner(p);
  $("#topbarTrackLabel").textContent = `${p.level === "secondary" ? "Secondary School" : p.courseOfStudy || "University"} • ${p.tier === "pro" ? "Pro" : "Free"}`;
  document.documentElement.setAttribute("data-theme", p.theme || "dark");

  const unread = (state.db.notifications || []).filter((n) => !n.read).length;
  const badge = $("#notifBadge");
  if (badge) {
    badge.textContent = unread;
    badge.classList.toggle("hidden", unread === 0);
  }
}

function getLevelCourses() {
  const p = state.db.profile;
  const all = state.db.courses[p.level] || [];
  if (Array.isArray(p.selectedCourses) && p.selectedCourses.length > 0) {
    const set = new Set(p.selectedCourses.map((c) => c.toLowerCase()));
    const filtered = all.filter((c) => set.has(c.title.toLowerCase()));
    if (filtered.length > 0) return filtered;
  }
  return all;
}

function getLevelDecks() {
  const lvl = state.db.profile.level;
  return state.db.decks.filter((d) => d.level === lvl);
}

function getLevelTasks() {
  const lvl = state.db.profile.level;
  return state.db.tasks.filter((t) => t.level === lvl);
}

/* ---------------- EXPERIENCE OVERLAY (LANDING / LOGIN / 9-STEP ONBOARDING / LOADER) ---------------- */
function renderExperience() {
  const overlay = $("#experienceOverlay");
  if (state.screenMode === "app") {
    overlay.classList.add("hidden");
    overlay.innerHTML = "";
    return;
  }
  overlay.classList.remove("hidden");

  if (state.screenMode === "landing") renderLanding(overlay);
  else if (state.screenMode === "login") renderLoginScreen(overlay);
  else if (state.screenMode === "onboarding") renderOnboarding(overlay);
  else if (state.screenMode === "loading") renderDynamicLoader(overlay);
}

function renderLanding(overlay) {
  overlay.innerHTML = `
    <div class="aurora-bg">
      <div class="aurora-orb aurora-orb-1"></div>
      <div class="aurora-orb aurora-orb-2"></div>
      <div class="aurora-orb aurora-orb-3"></div>
    </div>

    <div class="landing-center">
      <div class="mascot-float" aria-hidden="true">
        <svg viewBox="0 0 120 120" fill="none">
          <defs>
            <linearGradient id="mascotBody" x1="16" y1="12" x2="104" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#c084fc" />
              <stop offset="55%" stop-color="#8b5cf6" />
              <stop offset="100%" stop-color="#5b21b6" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="14" r="6" fill="#e9d5ff" />
          <path d="M60 20V30" stroke="#c4b5fd" stroke-width="4" stroke-linecap="round" />
          <rect x="22" y="30" width="76" height="66" rx="28" fill="url(#mascotBody)" />
          <rect x="34" y="46" width="52" height="30" rx="14" fill="#130d26" />
          <circle cx="48" cy="61" r="5" fill="#c084fc" />
          <circle cx="72" cy="61" r="5" fill="#c084fc" />
          <path d="M52 84C56 88 64 88 68 84" stroke="#f5f3ff" stroke-width="3.5" stroke-linecap="round" />
        </svg>
      </div>

      <span class="badge">✦ Xytrox Learn</span>
      <h1 class="landing-headline" style="margin-top:14px;">
        Welcome to <span class="gradient-text">Xytrox Learn</span>
      </h1>
      <p class="landing-sub" style="margin-bottom:28px;">
        Your personalised AI study companion for Secondary School &amp; University.
        Meet <strong>Stacey</strong>, earn real progress, and study at <span id="rotatingWord" style="color:var(--purple-300); font-weight:700;">your own pace.</span>
      </p>

      <div style="display:flex; gap:12px; flex-wrap:wrap; justify-content:center;">
        <button class="btn btn-primary" id="startOnboardingBtn" style="padding:13px 26px; font-size:0.98rem;">
          Get Started →
        </button>
        <button class="btn btn-secondary" id="goLoginBtn" style="padding:13px 22px;">
          Log In
        </button>
      </div>
    </div>
  `;

  const phrases = ["your own pace.", "your style.", "your goals."];
  let idx = 0;
  const wordEl = $("#rotatingWord", overlay);
  const phraseTimer = setInterval(() => {
    if (state.screenMode !== "landing" || !document.body.contains(wordEl)) {
      clearInterval(phraseTimer);
      return;
    }
    idx = (idx + 1) % phrases.length;
    wordEl.textContent = phrases[idx];
  }, 2200);

  $("#startOnboardingBtn", overlay).onclick = () => {
    clearInterval(phraseTimer);
    state.onboardStep = 1;
    state.screenMode = "onboarding";
    renderExperience();
  };

  $("#goLoginBtn", overlay).onclick = () => {
    clearInterval(phraseTimer);
    state.screenMode = "login";
    renderExperience();
  };
}

function openForgotPasswordModal(defaultEmail = "") {
  const root = $("#appModalRoot");
  root.innerHTML = `
    <div class="modal-backdrop" id="forgotModalBackdrop">
      <div class="modal-box" style="max-width:440px;">
        <span class="badge" style="margin-bottom:10px;">🔐 Password Recovery</span>
        <h2 class="page-title" style="font-size:1.35rem; margin-bottom:6px;">Forgot Password?</h2>
        <p class="page-subtitle" style="margin-bottom:14px;">Enter the email you used to register. We will send your password to that address.</p>
        <form id="forgotForm" style="display:flex; flex-direction:column; gap:10px;">
          <input type="email" id="forgotEmailInput" class="input" placeholder="Registered email..." value="${escapeHtml(defaultEmail)}" required />
          <div style="display:flex; gap:10px; justify-content:flex-end;">
            <button type="button" class="btn btn-secondary btn-sm" id="closeForgotBtn">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm">Send Password to Email</button>
          </div>
        </form>
        <div id="forgotResultBox" style="margin-top:12px;"></div>
      </div>
    </div>
  `;
  $("#closeForgotBtn").onclick = closeModal;
  $("#forgotModalBackdrop").onclick = (e) => {
    if (e.target.id === "forgotModalBackdrop") closeModal();
  };
  $("#forgotForm").onsubmit = async (e) => {
    e.preventDefault();
    const box = $("#forgotResultBox");
    try {
      const res = await api("/api/auth/forgot-password", "POST", {
        email: $("#forgotEmailInput").value.trim()
      });
      box.innerHTML = `
        <div class="quote-banner" style="margin:0; font-style:normal;">
          <strong>✓ Sent to ${escapeHtml(res.email)}</strong><br />
          <span style="font-size:0.82rem;">${escapeHtml(res.previewMessage)}</span>
        </div>`;
    } catch (err) {
      box.innerHTML = `<div style="color:#f87171; font-size:0.85rem;">${escapeHtml(err.message)}</div>`;
    }
  };
}

function renderLoginScreen(overlay) {
  const quote = pickNewQuote();
  overlay.innerHTML = `
    <div class="aurora-bg">
      <div class="aurora-orb aurora-orb-1"></div>
      <div class="aurora-orb aurora-orb-2"></div>
    </div>
    <div class="onboard-card" style="max-width:450px;">
      <span class="badge" style="margin-bottom:10px;">✦ Xytrox Learn</span>
      <h2 class="page-title" style="font-size:1.5rem; margin-bottom:10px;">Log In to Your Workspace</h2>
      <div class="quote-banner" style="margin-bottom:16px;">"${escapeHtml(quote)}"</div>
      <form id="loginForm" style="display:flex; flex-direction:column; gap:12px;">
        <input type="text" id="loginEmail" class="input" placeholder="Email or @username" value="${escapeHtml(state.db?.profile?.email || "")}" required />
        <input type="password" id="loginPassword" class="input" placeholder="Password" required />
        <div style="display:flex; justify-content:flex-end;">
          <button type="button" id="forgotPasswordBtn" style="background:none; border:none; color:var(--purple-300); font-size:0.82rem; font-weight:600; cursor:pointer; padding:0;">Forgot Password?</button>
        </div>
        <button type="submit" class="btn btn-primary" style="margin-top:4px;">Log In →</button>
      </form>
      <div style="display:flex; justify-content:space-between; margin-top:16px;">
        <button class="btn btn-secondary btn-sm" id="backToLandingBtn">← Welcome</button>
        <button class="btn btn-secondary btn-sm" id="newAccountBtn">New 9-Step Setup</button>
      </div>
    </div>
  `;

  $("#forgotPasswordBtn", overlay).onclick = () => {
    openForgotPasswordModal($("#loginEmail", overlay).value.trim());
  };

  $("#loginForm", overlay).onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api("/api/auth/login", "POST", {
        email: $("#loginEmail", overlay).value.trim(),
        password: $("#loginPassword", overlay).value
      });
      state.db.profile = res.profile;
      if (!state.db.profile.onboarded) {
        await api("/api/profile", "POST", { onboarded: true });
        state.db.profile.onboarded = true;
      }
      state.welcomeQuote = pickNewQuote();
      state.screenMode = "loading";
      renderExperience();
    } catch (err) {
      showToast(err.message);
    }
  };

  $("#backToLandingBtn", overlay).onclick = () => {
    state.screenMode = "landing";
    renderExperience();
  };

  $("#newAccountBtn", overlay).onclick = () => {
    state.onboardStep = 1;
    state.screenMode = "onboarding";
    renderExperience();
  };
}

function renderOnboarding(overlay) {
  const s = state.onboardStep;
  const d = state.onboardDraft;
  const pct = Math.round((s / 9) * 100);

  const courseOptions =
    d.level === "secondary"
      ? ["Higher Mathematics", "Cell Biology & Genetics", "Mechanics & Waves", "Chemistry", "Modern World History", "English Literature"]
      : ["Data Structures & Algorithms", "Linear Algebra & Eigenvalues", "Cognitive Neuroscience", "Macroeconomic Policy", "Organic Chemistry", "Constitutional Law"];

  let stepHtml = "";

  if (s === 1) {
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">Create your student account</h2>
      <p class="page-subtitle" style="margin-bottom:16px;">Your @username identifies you in Study Rooms, and your email is used for password recovery.</p>
      <div style="display:flex; flex-direction:column; gap:10px;">
        <input type="text" id="obNameInput" class="input" placeholder="First name (e.g., Maya, Jordan, Alex)..." value="${escapeHtml(d.name)}" autofocus />
        <input type="text" id="obUsernameInput" class="input" placeholder="Username (e.g., maya_cs)..." value="${escapeHtml(d.username)}" />
        <input type="email" id="obEmailInput" class="input" placeholder="Registered email (e.g., maya@xytrox.edu)..." value="${escapeHtml(d.email)}" />
        <input type="password" id="obPasswordInput" class="input" placeholder="Create password (min 6 chars)..." value="${escapeHtml(d.password)}" />
      </div>
    `;
  } else if (s === 2) {
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">What is your level of education?</h2>
      <p class="page-subtitle" style="margin-bottom:8px;">This tailors your curriculum, quiz difficulty, and Study Room matching.</p>
      <div class="choice-grid">
        <button class="choice-chip ${d.level === "secondary" ? "selected" : ""}" data-pick-level="secondary">
          <div style="font-weight:700;">🏫 Secondary School</div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">High School, GCSE, A-Level, IB, or AP</div>
        </button>
        <button class="choice-chip ${d.level === "university" ? "selected" : ""}" data-pick-level="university">
          <div style="font-weight:700;">🎓 University / College</div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">Undergraduate, STEM, Humanities, or Seminar</div>
        </button>
      </div>
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${
          d.level === "university"
            ? `<input type="text" id="obCourseStudyInput" class="input" placeholder="What is your Course of Study / Major? (e.g., Computer Science, Medicine)..." value="${escapeHtml(d.courseOfStudy)}" />`
            : ""
        }
        <input type="text" id="obInstInput" class="input" placeholder="Year or grade (e.g., Year 12 / Year 2)..." value="${escapeHtml(d.institution)}" />
      </div>
    `;
  } else if (s === 3) {
    const customSelected = d.selectedCourses.filter((c) => !courseOptions.includes(c));
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">Which courses are you taking?</h2>
      <p class="page-subtitle" style="margin-bottom:8px;">Only the courses you pick or add here will appear under My Courses.</p>
      <div class="choice-grid">
        ${[...courseOptions, ...customSelected]
          .map(
            (c) => `<button class="choice-chip ${d.selectedCourses.includes(c) ? "selected" : ""}" data-toggle-course="${escapeHtml(c)}">${escapeHtml(c)}</button>`
          )
          .join("")}
      </div>
      <div style="display:flex; gap:8px;">
        <input type="text" id="obCustomCourse" class="input" placeholder="Add your own course..." />
        <button type="button" class="btn btn-secondary btn-sm" id="obAddCourseBtn">Add</button>
      </div>
    `;
  } else if (s === 4) {
    const styles = [
      "Step-by-Step Examples",
      "Active Recall Flashcards",
      "Socratic Questioning",
      "Visual Intuition & Analogies",
      "Timed Practice Quizzes",
      "Condensing Lecture Notes"
    ];
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">How do you study best?</h2>
      <p class="page-subtitle" style="margin-bottom:8px;">Pick all methods that help concepts click fastest for you.</p>
      <div class="choice-grid">
        ${styles
          .map(
            (st) => `<button class="choice-chip ${d.learningStyles.includes(st) ? "selected" : ""}" data-toggle-style="${escapeHtml(st)}">${escapeHtml(st)}</button>`
          )
          .join("")}
      </div>
    `;
  } else if (s === 5) {
    const triggers = [
      "Long walls of text",
      "Passive reading without interaction",
      "Not knowing where to start",
      "Getting stuck with nobody to ask",
      "Studying in silence / no background sound",
      "Phone & social media distractions"
    ];
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">What makes you uninterested in studying?</h2>
      <p class="page-subtitle" style="margin-bottom:8px;">Helps shape your study environment and focus tools.</p>
      <div class="choice-grid">
        ${triggers
          .map(
            (tr) => `<button class="choice-chip ${d.uninterestedTriggers.includes(tr) ? "selected" : ""}" data-toggle-trigger="${escapeHtml(tr)}">${escapeHtml(tr)}</button>`
          )
          .join("")}
      </div>
    `;
  } else if (s === 6) {
    const motivators = [
      "Seeing progress & streaks",
      "Short bite-sized sessions (10–25m)",
      "Real-world examples & analogies",
      "Instant feedback & quizzes",
      "Calming background sounds",
      "Clear exam countdowns"
    ];
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">What makes you want to study?</h2>
      <p class="page-subtitle" style="margin-bottom:8px;">Select what keeps your momentum going.</p>
      <div class="choice-grid">
        ${motivators
          .map(
            (mv) => `<button class="choice-chip ${d.motivators.includes(mv) ? "selected" : ""}" data-toggle-motivator="${escapeHtml(mv)}">${escapeHtml(mv)}</button>`
          )
          .join("")}
      </div>
    `;
  } else if (s === 7) {
    const tones = [
      "Encouraging & Structured",
      "Direct & Concise",
      "Socratic (Guide me with hints)",
      "Deep & Rigorous"
    ];
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">Daily goal &amp; Stacey's coaching style</h2>
      <p class="page-subtitle" style="margin-bottom:8px;">You can edit all of these anytime under Settings → Account.</p>
      <div class="choice-grid">
        ${tones
          .map(
            (tn) => `<button class="choice-chip ${d.staceyTone === tn ? "selected" : ""}" data-pick-tone="${escapeHtml(tn)}">${escapeHtml(tn)}</button>`
          )
          .join("")}
      </div>
      <div class="grid-2">
        <select id="obGoalSelect" class="select">
          ${[45, 90, 120, 180].map((g) => `<option value="${g}" ${d.dailyGoalMinutes === g ? "selected" : ""}>Daily Goal: ${g} mins</option>`).join("")}
        </select>
        <select id="obRhythmSelect" class="select">
          ${["Morning Focus", "Afternoon & Evening", "Late Night Study"].map((r) => `<option value="${r}" ${d.studyRhythm === r ? "selected" : ""}>Rhythm: ${r}</option>`).join("")}
        </select>
      </div>
    `;
  } else if (s === 8) {
    const displayName = d.name.trim() || "Student";
    const handle = "@" + (d.username.trim() || displayName).toLowerCase().replace(/[^a-z0-9_]/g, "");
    stepHtml = `
      <h2 class="page-title" style="font-size:1.45rem;">Recap of Your Personalised Setup</h2>
      <p class="page-subtitle" style="margin-bottom:10px;">Review everything you picked before we build your workspace.</p>
      <div class="recap-grid">
        <div class="recap-item"><div class="recap-label">Name &amp; Handle</div><div class="recap-val">${escapeHtml(displayName)} (${escapeHtml(handle)})</div></div>
        <div class="recap-item"><div class="recap-label">Education</div><div class="recap-val">${d.level === "secondary" ? "Secondary School" : `University${d.courseOfStudy ? ` • ${escapeHtml(d.courseOfStudy)}` : ""}`} (${escapeHtml(d.institution)})</div></div>
        <div class="recap-item"><div class="recap-label">My Courses</div><div class="recap-val">${escapeHtml(d.selectedCourses.length ? d.selectedCourses.join(", ") : "None selected")}</div></div>
        <div class="recap-item"><div class="recap-label">How You Study Best</div><div class="recap-val">${escapeHtml(d.learningStyles.join(", "))}</div></div>
        <div class="recap-item"><div class="recap-label">Avoids (Disengagement)</div><div class="recap-val">${escapeHtml(d.uninterestedTriggers.join(", "))}</div></div>
        <div class="recap-item"><div class="recap-label">What Motivates You</div><div class="recap-val">${escapeHtml(d.motivators.join(", "))}</div></div>
        <div class="recap-item"><div class="recap-label">Daily Goal &amp; Rhythm</div><div class="recap-val">${d.dailyGoalMinutes} mins • ${escapeHtml(d.studyRhythm)}</div></div>
        <div class="recap-item"><div class="recap-label">Stacey's Tone</div><div class="recap-val">${escapeHtml(d.staceyTone)}</div></div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" data-jump-step="1">Edit Name</button>
        <button class="btn btn-secondary btn-sm" data-jump-step="3">Edit Courses</button>
        <button class="btn btn-secondary btn-sm" data-jump-step="5">Edit Triggers</button>
      </div>
    `;
  } else if (s === 9) {
    const firstName = d.name.trim() || "Student";
    stepHtml = `
      <div style="text-align:center; padding:14px 0;">
        <span class="badge" style="margin-bottom:12px;">✦ All Set</span>
        <h1 class="page-title" style="font-size:2rem; margin-bottom:10px;">
          Welcome to Xytrox Learn, <span class="gradient-text">${escapeHtml(firstName)}</span>!
        </h1>
        <p class="page-subtitle" style="max-width:480px; margin:0 auto 22px; line-height:1.6;">
          Your personalised <strong>${d.level === "secondary" ? "Secondary School" : d.courseOfStudy || "University"}</strong> workspace and your AI tutor <strong>Stacey</strong> are ready to launch.
        </p>
      </div>
    `;
  }

  overlay.innerHTML = `
    <div class="aurora-bg">
      <div class="aurora-orb aurora-orb-1"></div>
      <div class="aurora-orb aurora-orb-2"></div>
    </div>
    <div class="onboard-card">
      <div class="onboard-step-header">
        <span class="badge">Step ${s} of 9</span>
        <span style="font-size:0.8rem; color:var(--text-muted); font-weight:600;">${pct}% Complete</span>
      </div>
      <div class="progress-track" style="margin-bottom:20px;">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>

      ${stepHtml}

      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:24px; gap:12px;">
        <button class="btn btn-secondary" id="obBackBtn">${s === 1 ? "← Welcome" : "← Back"}</button>
        <button class="btn btn-primary" id="obNextBtn">${s === 9 ? "Launch My Workspace →" : s === 8 ? "Confirm &amp; Continue →" : "Continue →"}</button>
      </div>
    </div>
  `;

  if (s === 1) {
    $("#obNameInput", overlay).oninput = (e) => (d.name = e.target.value);
    $("#obUsernameInput", overlay).oninput = (e) => (d.username = e.target.value);
    $("#obEmailInput", overlay).oninput = (e) => (d.email = e.target.value);
    $("#obPasswordInput", overlay).oninput = (e) => (d.password = e.target.value);
  }
  if (s === 2) {
    overlay.querySelectorAll("[data-pick-level]").forEach((btn) => {
      btn.onclick = () => {
        d.level = btn.dataset.pickLevel;
        d.institution = d.level === "secondary" ? "Secondary School • Year 12" : "University • Year 2";
        d.selectedCourses = [];
        renderOnboarding(overlay);
      };
    });
    const csInput = $("#obCourseStudyInput", overlay);
    if (csInput) csInput.oninput = (e) => (d.courseOfStudy = e.target.value);
    $("#obInstInput", overlay).oninput = (e) => (d.institution = e.target.value);
  }
  if (s === 3) {
    overlay.querySelectorAll("[data-toggle-course]").forEach((btn) => {
      btn.onclick = () => {
        const c = btn.dataset.toggleCourse;
        d.selectedCourses = d.selectedCourses.includes(c)
          ? d.selectedCourses.filter((x) => x !== c)
          : [...d.selectedCourses, c];
        renderOnboarding(overlay);
      };
    });
    $("#obAddCourseBtn", overlay).onclick = () => {
      const val = $("#obCustomCourse", overlay).value.trim();
      if (val && !d.selectedCourses.includes(val)) {
        d.selectedCourses.push(val);
        renderOnboarding(overlay);
      }
    };
  }
  if (s === 4) {
    overlay.querySelectorAll("[data-toggle-style]").forEach((btn) => {
      btn.onclick = () => {
        const st = btn.dataset.toggleStyle;
        d.learningStyles = d.learningStyles.includes(st)
          ? d.learningStyles.filter((x) => x !== st)
          : [...d.learningStyles, st];
        renderOnboarding(overlay);
      };
    });
  }
  if (s === 5) {
    overlay.querySelectorAll("[data-toggle-trigger]").forEach((btn) => {
      btn.onclick = () => {
        const tr = btn.dataset.toggleTrigger;
        d.uninterestedTriggers = d.uninterestedTriggers.includes(tr)
          ? d.uninterestedTriggers.filter((x) => x !== tr)
          : [...d.uninterestedTriggers, tr];
        renderOnboarding(overlay);
      };
    });
  }
  if (s === 6) {
    overlay.querySelectorAll("[data-toggle-motivator]").forEach((btn) => {
      btn.onclick = () => {
        const mv = btn.dataset.toggleMotivator;
        d.motivators = d.motivators.includes(mv)
          ? d.motivators.filter((x) => x !== mv)
          : [...d.motivators, mv];
        renderOnboarding(overlay);
      };
    });
  }
  if (s === 7) {
    overlay.querySelectorAll("[data-pick-tone]").forEach((btn) => {
      btn.onclick = () => {
        d.staceyTone = btn.dataset.pickTone;
        renderOnboarding(overlay);
      };
    });
    $("#obGoalSelect", overlay).onchange = (e) => (d.dailyGoalMinutes = Number(e.target.value));
    $("#obRhythmSelect", overlay).onchange = (e) => (d.studyRhythm = e.target.value);
  }
  if (s === 8) {
    overlay.querySelectorAll("[data-jump-step]").forEach((btn) => {
      btn.onclick = () => {
        state.onboardStep = Number(btn.dataset.jumpStep);
        renderOnboarding(overlay);
      };
    });
  }

  $("#obBackBtn", overlay).onclick = () => {
    if (s === 1) {
      state.screenMode = "landing";
      renderExperience();
    } else {
      state.onboardStep -= 1;
      renderOnboarding(overlay);
    }
  };

  $("#obNextBtn", overlay).onclick = async () => {
    if (s < 9) {
      if (s === 1 && !d.name.trim()) d.name = "Alex";
      state.onboardStep += 1;
      renderOnboarding(overlay);
    } else {
      const cleanName = d.name.trim() || "Alex";
      const cleanUsername = (d.username.trim() || cleanName).toLowerCase().replace(/[^a-z0-9_]/g, "");
      const payload = {
        ...d,
        name: cleanName,
        username: cleanUsername,
        email: d.email.trim() || `${cleanUsername}@xytrox.edu`,
        password: d.password.trim() || "Password123",
        courseOfStudy: d.courseOfStudy.trim(),
        loggedIn: true,
        onboarded: true
      };
      const res = await api("/api/profile", "POST", payload);
      state.db.profile = res.profile;
      if (res.courses) state.db.courses = res.courses;
      state.welcomeQuote = pickNewQuote();
      state.chatMessages = [
        {
          role: "ai",
          time: "Just now",
          text: `Hello **${res.profile.name}**! I'm **Stacey**, your academic AI tutor. Ask any course question or specify the output format you need.`
        }
      ];
      state.screenMode = "loading";
      renderExperience();
    }
  };
}

function renderDynamicLoader(overlay) {
  const p = state.db.profile;
  const stages = [
    `Personalising Xytrox Learn for ${p.name}...`,
    `Loading your selected courses...`,
    `Connecting Stacey AI & Study Room...`,
    `Ready to launch!`
  ];

  overlay.innerHTML = `
    <div class="aurora-bg">
      <div class="aurora-orb aurora-orb-1"></div>
      <div class="aurora-orb aurora-orb-2"></div>
    </div>
    <div class="loader-wrap">
      <div class="orbital-loader">
        <div class="orbital-ring"></div>
        <div class="orbital-ring orbital-ring-2"></div>
        <div class="orbital-core">X</div>
      </div>
      <h2 class="page-title" style="margin-bottom:8px;">Building Your Study OS</h2>
      <p class="page-subtitle" id="loaderStatusText" style="min-height:24px; margin-bottom:20px;">${escapeHtml(stages[0])}</p>
      <div class="progress-track" style="height:10px; max-width:340px; margin:0 auto;">
        <div class="progress-fill" id="loaderBar" style="width:12%"></div>
      </div>
      <div id="loaderPct" style="margin-top:10px; font-size:0.82rem; font-weight:700; color:var(--purple-300);">12%</div>
    </div>
  `;

  let step = 0;
  let pct = 12;
  const iv = setInterval(() => {
    pct = Math.min(100, pct + 22);
    step = Math.min(stages.length - 1, step + 1);
    const bar = $("#loaderBar", overlay);
    const txt = $("#loaderStatusText", overlay);
    const pctEl = $("#loaderPct", overlay);
    if (bar) bar.style.width = `${pct}%`;
    if (txt) txt.textContent = stages[step];
    if (pctEl) pctEl.textContent = `${pct}%`;

    if (pct >= 100) {
      clearInterval(iv);
      setTimeout(() => {
        state.screenMode = "app";
        renderExperience();
        render();
      }, 360);
    }
  }, 480);
}

/* ---------------- MAIN APP ROUTER ---------------- */
function render() {
  if (!state.db) return;
  syncHeader();

  document.querySelectorAll(".nav-item, .mb-nav-btn").forEach((item) => {
    item.classList.toggle("active", item.dataset.view === state.view);
  });

  const root = $("#appContent");
  switch (state.view) {
    case "dashboard":
      renderDashboard(root);
      break;
    case "tutor":
      renderTutor(root);
      break;
    case "flashcards":
      renderFlashcards(root);
      break;
    case "quiz":
      renderQuiz(root);
      break;
    case "notes":
      renderNotes(root);
      break;
    case "progress":
      renderProgress(root);
      break;
    case "community":
      renderCommunity(root);
      break;
    case "focus":
      renderFocus(root);
      break;
    case "profile":
      renderProfile(root);
      break;
    case "settings":
      renderSettings(root);
      break;
  }
}

/* ---------------- DASHBOARD (WITH 4 HORIZONTAL QUICK-ACTION BOXES AFTER CHECKLIST) ---------------- */
function renderDashboard(root) {
  const p = state.db.profile;
  const courses = getLevelCourses();
  const tasks = getLevelTasks();
  const doneCount = tasks.filter((t) => t.done).length;
  const totalWeekMins = state.db.weeklyHours.reduce((acc, d) => acc + d.minutes, 0);
  const maxMins = Math.max(...state.db.weeklyHours.map((d) => d.minutes), 30);

  root.innerHTML = `
    <div class="quote-banner">✦ "${escapeHtml(state.welcomeQuote)}"</div>

    <div class="hero-banner">
      <div>
        <div class="hero-kicker">${escapeHtml(p.institution)}${p.courseOfStudy ? ` • ${escapeHtml(p.courseOfStudy)}` : ""}</div>
        <h1 class="hero-title">Welcome back, ${escapeHtml(p.name)} 👋</h1>
        <p class="hero-desc">All XP and course mastery are earned from your real study sessions.</p>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button class="btn btn-primary" id="heroTutorBtn">✦ Ask Stacey</button>
        <button class="btn btn-secondary" id="heroProgressBtn">◔ Full Progress</button>
      </div>
    </div>

    <div class="grid-3" style="margin-bottom:20px;">
      <div class="card card-interactive">
        <div class="recap-label">Earned XP</div>
        <div style="font-family:var(--font-display); font-size:1.7rem; font-weight:800; margin-top:4px;">⚡ ${p.xp.toLocaleString()}</div>
      </div>
      <div class="card card-interactive">
        <div class="recap-label">Checklist</div>
        <div style="font-family:var(--font-display); font-size:1.7rem; font-weight:800; margin-top:4px;">${doneCount} / ${tasks.length}</div>
      </div>
      <div class="card card-interactive">
        <div class="recap-label">Weekly Focus</div>
        <div style="font-family:var(--font-display); font-size:1.7rem; font-weight:800; margin-top:4px;">${(totalWeekMins / 60).toFixed(1)} hrs</div>
      </div>
    </div>

    <div class="grid-dashboard">
      <div style="display:flex; flex-direction:column; gap:20px;">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">My Courses</h2>
            <span class="badge">${courses.length} Enrolled</span>
          </div>
          <div class="grid-2">
            ${courses
              .map(
                (c) => `
              <div class="card" style="padding:14px; background:var(--bg-elevated);">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                  <strong style="font-size:0.92rem;">${escapeHtml(c.title)}</strong>
                  <span class="badge">${c.progress}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${c.progress}%"></div>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Today's Study Checklist</h2>
            <span class="badge">+25 XP</span>
          </div>
          <form id="addTaskForm" style="display:flex; gap:8px; margin-bottom:14px;">
            <input type="text" id="newTaskInput" class="input" placeholder="Add a study task..." required />
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>
          <div class="task-list">
            ${tasks
              .map(
                (t) => `
              <div class="task-item ${t.done ? "done" : ""}" data-task-id="${escapeHtml(t.id)}">
                <span class="task-check">${t.done ? "✓" : ""}</span>
                <div style="flex:1;">
                  <div class="task-title">${escapeHtml(t.title)}</div>
                  <div class="task-sub">${escapeHtml(t.subject)} • ${escapeHtml(t.duration)}</div>
                </div>
              </div>`
              )
              .join("")}
          </div>
        </section>
      </div>

      <section class="card" style="align-self:start;">
        <div class="card-header">
          <h2 class="card-title">Study Momentum</h2>
          <span class="badge">🔥 ${p.streakDays}d</span>
        </div>
        <div class="chart-bars">
          ${state.db.weeklyHours
            .map((d) => {
              const pct = d.minutes > 0 ? Math.max(12, Math.round((d.minutes / maxMins) * 100)) : 6;
              return `
                <div class="chart-col">
                  <div class="chart-bar" style="height:${pct}%" data-mins="${d.minutes}m"></div>
                  <span class="chart-label">${escapeHtml(d.day)}</span>
                </div>`;
            })
            .join("")}
        </div>
      </section>
    </div>

    <!-- 4 Horizontal Quick-Action Boxes After Today's Study Checklist -->
    <div class="quick-boxes-row" aria-label="Quick study tools">
      <button class="quick-box" data-jump-view="notes">
        <span class="quick-box-icon">⬆</span>
        <strong style="font-size:0.98rem;">Upload Notes</strong>
        <span style="font-size:0.8rem; color:var(--text-secondary);">Import .png, .jpg, .doc, .pdf or .txt</span>
      </button>
      <button class="quick-box" data-jump-view="focus">
        <span class="quick-box-icon">◷</span>
        <strong style="font-size:0.98rem;">Focus Mode</strong>
        <span style="font-size:0.8rem; color:var(--text-secondary);">Pomodoro timer &amp; calming melodies</span>
      </button>
      <button class="quick-box" data-jump-view="quiz">
        <span class="quick-box-icon">◈</span>
        <strong style="font-size:0.98rem;">Practice Quiz</strong>
        <span style="font-size:0.8rem; color:var(--text-secondary);">Pass 50%+ to earn real XP</span>
      </button>
      <button class="quick-box" data-jump-view="flashcards">
        <span class="quick-box-icon">▤</span>
        <strong style="font-size:0.98rem;">Flashcards</strong>
        <span style="font-size:0.8rem; color:var(--text-secondary);">Review cards auto-saved by Stacey</span>
      </button>
    </div>
  `;

  $("#heroTutorBtn").onclick = () => {
    state.view = "tutor";
    render();
  };
  $("#heroProgressBtn").onclick = () => {
    state.view = "progress";
    render();
  };

  root.querySelectorAll("[data-jump-view]").forEach((box) => {
    box.onclick = () => {
      state.view = box.dataset.jumpView;
      render();
    };
  });

  $("#addTaskForm").onsubmit = async (e) => {
    e.preventDefault();
    const input = $("#newTaskInput");
    const title = input.value.trim();
    if (!title) return;
    const res = await api("/api/tasks", "POST", {
      title,
      subject: courses[0]?.title || "General",
      level: p.level,
      duration: "20 min"
    });
    state.db.tasks.unshift(res.task);
    showToast("Task added");
    render();
  };

  root.querySelectorAll("[data-task-id]").forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.taskId;
      const res = await api("/api/tasks/toggle", "POST", { id });
      const target = state.db.tasks.find((t) => t.id === id);
      if (target) target.done = res.task.done;
      state.db.profile.xp = res.xp;
      if (res.streakDays !== undefined) state.db.profile.streakDays = res.streakDays;
      if (res.courses) state.db.courses = res.courses;
      if (res.stats) state.db.stats = res.stats;
      showToast(res.task.done ? "Task completed! +25 XP" : "Task unchecked (-25 XP)");
      render();
    };
  });
}

/* ---------------- COMPREHENSIVE PROGRESS PAGE ---------------- */
function renderProgress(root) {
  const p = state.db.profile;
  const st = state.db.stats || {};
  const courses = getLevelCourses();
  const avgMastery = courses.length
    ? Math.round(courses.reduce((a, c) => a + c.progress, 0) / courses.length)
    : 0;
  const quizAcc = st.totalQuizQuestions
    ? Math.round((st.totalQuizCorrect / st.totalQuizQuestions) * 100)
    : 0;
  const totalWeekMins = state.db.weeklyHours.reduce((a, d) => a + d.minutes, 0);
  const maxMins = Math.max(...state.db.weeklyHours.map((d) => d.minutes), 30);
  const rank = p.xp >= 1000 ? "Scholar III" : p.xp >= 400 ? "Scholar II" : p.xp >= 100 ? "Scholar I" : "Apprentice";

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Comprehensive Progress</h1>
        <p class="page-subtitle">Detailed analytics of everything you've earned across courses, quizzes, flashcards, and focus.</p>
      </div>
      <span class="badge">Rank: ${rank}</span>
    </div>

    <div class="grid-3" style="margin-bottom:20px;">
      <div class="card">
        <div class="recap-label">Overall Mastery</div>
        <div style="font-family:var(--font-display); font-size:1.8rem; font-weight:800; margin-top:4px;">${avgMastery}%</div>
        <div class="progress-track" style="margin-top:8px;"><div class="progress-fill" style="width:${avgMastery}%"></div></div>
      </div>
      <div class="card">
        <div class="recap-label">Quiz Accuracy</div>
        <div style="font-family:var(--font-display); font-size:1.8rem; font-weight:800; margin-top:4px;">${quizAcc}%</div>
        <div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">${st.quizzesPassed || 0} passed / ${st.quizzesTaken || 0} taken</div>
      </div>
      <div class="card">
        <div class="recap-label">Active Recall &amp; Focus</div>
        <div style="font-family:var(--font-display); font-size:1.8rem; font-weight:800; margin-top:4px;">${st.flashcardsReviewed || 0} cards</div>
        <div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">${totalWeekMins}m logged • ${st.tasksCompleted || 0} tasks done</div>
      </div>
    </div>

    <div class="grid-dashboard">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Course-by-Course Breakdown</h2>
          <span class="badge">${courses.length} Courses</span>
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          ${courses
            .map(
              (c) => `
            <div style="background:var(--bg-elevated); padding:14px; border-radius:12px; border:1px solid var(--border-subtle);">
              <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
                <strong>${escapeHtml(c.title)}</strong>
                <span class="badge">${c.progress}% • ${escapeHtml(c.mastery)}</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${c.progress}%"></div></div>
            </div>`
            )
            .join("")}
        </div>
      </section>

      <div style="display:flex; flex-direction:column; gap:20px;">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Weekly Focus Distribution</h2>
            <span class="badge">${(totalWeekMins / 60).toFixed(1)} hrs</span>
          </div>
          <div class="chart-bars">
            ${state.db.weeklyHours
              .map((d) => {
                const pct = d.minutes > 0 ? Math.max(12, Math.round((d.minutes / maxMins) * 100)) : 6;
                return `
                  <div class="chart-col">
                    <div class="chart-bar" style="height:${pct}%" data-mins="${d.minutes}m"></div>
                    <span class="chart-label">${escapeHtml(d.day)}</span>
                  </div>`;
              })
              .join("")}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">Earned Activity Log</h2>
          </div>
          <div class="task-list">
            ${
              (st.activityLog || []).length
                ? st.activityLog
                    .slice(0, 6)
                    .map(
                      (a) => `
                  <div class="task-item" style="cursor:default;">
                    <div style="flex:1;">
                      <div class="task-title">${escapeHtml(a.label)}</div>
                      <div class="task-sub">${escapeHtml(a.time)}</div>
                    </div>
                    <span class="badge">${a.xp > 0 ? `+${a.xp} XP` : "0 XP"}</span>
                  </div>`
                    )
                    .join("")
                : `<p style="color:var(--text-muted); font-size:0.88rem; margin:0;">Complete a task, pass a quiz, or log focus time to build your activity log.</p>`
            }
          </div>
        </section>
      </div>
    </div>
  `;
}

/* ---------------- SOCIAL PROFILE (PROFILE PICS + THOUGHTS) ---------------- */
function renderProfile(root) {
  const p = state.db.profile;
  const handle = "@" + (p.username || p.name || "student").toLowerCase().replace(/[^a-z0-9_]/g, "");
  const courses = getLevelCourses();
  const thoughts = state.db.thoughts || [];

  root.innerHTML = `
    <div class="card profile-card-shell">
      <div class="profile-cover"></div>
      <div class="profile-body">
        <div class="profile-top-row">
          <div class="profile-avatar-lg">${renderAvatarInner(p)}</div>
          <button class="btn btn-primary btn-sm" id="editFromProfileBtn">Profile Settings</button>
        </div>

        <h1 class="page-title" style="font-size:1.55rem;">${escapeHtml(p.name)}</h1>
        <div style="color:var(--purple-300); font-size:0.88rem; font-weight:600;">
          ${escapeHtml(handle)} • ${escapeHtml(p.level === "secondary" ? "Secondary School" : p.courseOfStudy || "University")}
        </div>
        <p style="color:var(--text-secondary); font-size:0.92rem; margin:10px 0 0;">
          ${escapeHtml(p.bio || "Focused on mastering my courses one session at a time.")}
        </p>

        <div class="profile-stats-bar">
          <div class="profile-stat-item"><strong>⚡ ${p.xp.toLocaleString()}</strong><span>Earned XP</span></div>
          <div class="profile-stat-item"><strong>🔥 ${p.streakDays} days</strong><span>Streak</span></div>
          <div class="profile-stat-item"><strong>📚 ${courses.length}</strong><span>Courses</span></div>
          <div class="profile-stat-item"><strong>💭 ${thoughts.length}</strong><span>Thoughts</span></div>
        </div>
      </div>
    </div>

    <div class="grid-dashboard">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Study Thoughts</h2>
          <span class="badge">Personal Feed</span>
        </div>
        <form id="thoughtForm" style="display:flex; gap:8px; margin-bottom:14px;">
          <input type="text" id="thoughtInput" class="input" placeholder="Share a quick study thought, win, or reflection..." maxlength="280" required />
          <button type="submit" class="btn btn-primary btn-sm">Post</button>
        </form>
        <div class="task-list">
          ${
            thoughts.length
              ? thoughts
                  .map(
                    (th) => `
                <div class="thought-card">
                  <div>
                    <div style="font-size:0.92rem; line-height:1.45;">${escapeHtml(th.text)}</div>
                    <div style="font-size:0.74rem; color:var(--text-muted); margin-top:4px;">${escapeHtml(handle)} • ${escapeHtml(th.time)}</div>
                  </div>
                  <button class="btn btn-secondary btn-sm delete-thought-btn" data-th-id="${escapeHtml(th.id)}">✕</button>
                </div>`
                  )
                  .join("")
              : `<p style="color:var(--text-muted); font-size:0.88rem; margin:0;">No thoughts posted yet. Share what you're learning today!</p>`
          }
        </div>
      </section>

      <div style="display:flex; flex-direction:column; gap:14px;">
        <div class="card">
          <div class="recap-label">How I Study Best</div>
          <div class="recap-val">${escapeHtml((p.learningStyles || []).join(", ") || "Step-by-Step Examples")}</div>
        </div>
        <div class="card">
          <div class="recap-label">What Motivates Me</div>
          <div class="recap-val">${escapeHtml((p.motivators || []).join(", ") || "Seeing progress & streaks")}</div>
        </div>
      </div>
    </div>
  `;

  $("#editFromProfileBtn").onclick = () => {
    state.settingsTab = "profile";
    state.view = "settings";
    render();
  };

  $("#thoughtForm").onsubmit = async (e) => {
    e.preventDefault();
    const val = $("#thoughtInput").value.trim();
    if (!val) return;
    const res = await api("/api/thoughts", "POST", { text: val });
    state.db.thoughts = res.thoughts;
    showToast("Thought posted!");
    render();
  };

  root.querySelectorAll(".delete-thought-btn").forEach((btn) => {
    btn.onclick = async () => {
      const res = await api("/api/thoughts/delete", "POST", { id: btn.dataset.thId });
      state.db.thoughts = res.thoughts;
      render();
    };
  });
}

/* ---------------- STUDY ROOM (SEARCH, JOIN, ADD USERS, MEMBER PROFILES, WEEKLY RESET LEADERBOARD) ---------------- */
async function refreshRoomList(q = "") {
  const res = await api(`/api/study-rooms?q=${encodeURIComponent(q)}`);
  state.roomList = res.rooms || [];
  if (res.leaderboardMeta) state.db.leaderboardMeta = res.leaderboardMeta;
}

async function ensureJoinedRoom(roomId = null, course = null) {
  const targetCourse = course || state.db.profile.courseOfStudy || getLevelCourses()[0]?.title || "General Study";
  const res = await api("/api/study-room/join", "POST", { roomId, course: targetCourse });
  state.activeRoom = res.room;
  if (res.studyRooms) state.db.studyRooms = res.studyRooms;
  await refreshRoomList(state.roomSearch);
}

function renderCommunity(root) {
  if (!state.activeRoom) {
    root.innerHTML = `<div class="card">Loading Study Rooms...</div>`;
    ensureJoinedRoom().then(() => render());
    return;
  }

  const p = state.db.profile;
  const room = state.activeRoom;
  const members = room.members || [];
  const totalWithStacey = members.length + 1;
  const meta = state.db.leaderboardMeta || {};

  let tabBody = "";

  if (state.roomTab === "browse") {
    tabBody = `
      <div class="card" style="display:flex; flex-direction:column; gap:14px;">
        <form id="roomSearchForm" style="display:flex; gap:8px; flex-wrap:wrap;">
          <input type="text" id="roomSearchInput" class="input" style="flex:1; min-width:200px;" placeholder="Search rooms by course or topic..." value="${escapeHtml(state.roomSearch)}" />
          <button type="submit" class="btn btn-primary btn-sm">🔍 Search</button>
          <button type="button" class="btn btn-secondary btn-sm" id="createCourseRoomBtn">+ Create / Join</button>
        </form>

        <div class="task-list">
          ${
            state.roomList.length
              ? state.roomList
                  .map(
                    (r) => `
                <div class="card" style="padding:14px; background:var(--bg-elevated);">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div>
                      <strong>${escapeHtml(r.name)}</strong>
                      <div style="font-size:0.78rem; color:var(--text-muted);">${r.members.length}/10 Students + Stacey</div>
                    </div>
                    <button class="btn btn-primary btn-sm join-room-btn" data-join-id="${escapeHtml(r.id)}" ${r.members.length >= 10 && !r.members.some((m) => m.username === p.username) ? "disabled" : ""}>
                      ${r.id === room.id ? "Active" : r.members.length >= 10 ? "Full (10/10)" : "Join Free Room"}
                    </button>
                  </div>
                  ${
                    r.members.length
                      ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;">
                          ${r.members
                            .map(
                              (m) => `<button type="button" class="badge view-member-btn" data-room-id="${escapeHtml(r.id)}" data-uname="${escapeHtml(m.username)}" style="cursor:pointer;">@${escapeHtml(m.username)}</button>`
                            )
                            .join("")}
                        </div>`
                      : ""
                  }
                </div>`
                  )
                  .join("")
              : `<p style="color:var(--text-muted); font-size:0.88rem;">No rooms matched "${escapeHtml(state.roomSearch)}". Click <strong>+ Create / Join</strong> to open one!</p>`
          }
        </div>
      </div>
    `;
  } else if (state.roomTab === "chat") {
    tabBody = `
      <div class="card" style="display:flex; flex-direction:column; gap:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span style="font-size:0.82rem; color:var(--text-muted);">Members:</span>
            ${members
              .map(
                (m) => `<button type="button" class="badge view-member-btn" data-room-id="${escapeHtml(room.id)}" data-uname="${escapeHtml(m.username)}" style="cursor:pointer;">@${escapeHtml(m.username)}</button>`
              )
              .join("")}
          </div>
          <span class="badge">${members.length}/10 Students + Stacey (${totalWithStacey}/11)</span>
        </div>

        <form id="addMemberForm" style="display:flex; gap:8px; flex-wrap:wrap;">
          <input type="text" id="addMemberInput" class="input-sm" style="max-width:240px;" placeholder="Add peer by @username..." required />
          <button type="submit" class="btn btn-secondary btn-sm">+ Add to Room</button>
        </form>

        <div style="display:flex; flex-direction:column; gap:10px; max-height:340px; overflow-y:auto;" id="roomFeed">
          ${room.messages
            .map(
              (m) => `
            <div class="room-msg">
              <div class="room-avatar">
                ${m.isStacey ? "S" : m.avatarUrl ? `<img src="${m.avatarUrl}" alt="${escapeHtml(m.name)}" class="avatar-img" />` : escapeHtml((m.name || "S").charAt(0).toUpperCase())}
              </div>
              <div style="flex:1;">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  ${
                    m.isStacey
                      ? `<strong style="font-size:0.9rem;">Stacey (AI)</strong>`
                      : `<button type="button" class="view-member-btn" data-room-id="${escapeHtml(room.id)}" data-uname="${escapeHtml(m.username)}" style="background:none; border:none; padding:0; color:var(--text-primary); font-weight:700; font-size:0.9rem; cursor:pointer;">@${escapeHtml(m.username)}</button>`
                  }
                  <span class="badge">${escapeHtml(m.badge)}</span>
                  <span style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(m.time)}</span>
                </div>
                <div style="font-size:0.9rem; color:var(--text-secondary); margin-top:4px; line-height:1.45;">${formatMiniMarkdown(m.text)}</div>
              </div>
            </div>`
            )
            .join("")}
        </div>

        <form id="studyRoomForm" style="display:flex; gap:10px;">
          <input type="text" id="studyRoomInput" class="input" placeholder="Ask a course question or tag @stacey (strictly academic)..." required />
          <button type="submit" class="btn btn-primary">Send</button>
        </form>
      </div>
    `;
  } else if (state.roomTab === "leaderboard") {
    const sorted = [...members].sort((a, b) => (b.weeklyXp || 0) - (a.weeklyXp || 0));
    tabBody = `
      <div class="card" style="display:flex; flex-direction:column; gap:14px;">
        <div class="quote-banner" style="margin-bottom:0; font-style:normal;">
          🏆 <strong>Weekly Prize:</strong> Resets automatically every <strong>Sunday at 8:00 PM</strong>. #1 in Weekly XP earns <strong>Xytrox Pro</strong> for the next week!
        </div>

        ${
          meta.lastWeekWinner
            ? `<div style="font-size:0.84rem; color:var(--purple-300);">Last week's Pro winner: <strong>@${escapeHtml(meta.lastWeekWinner.username)}</strong> (${meta.lastWeekWinner.weeklyXp} Weekly XP)</div>`
            : ""
        }

        <div class="task-list">
          ${sorted
            .map(
              (m, idx) => `
            <div class="leaderboard-row">
              <span class="rank-num">${idx + 1}</span>
              <div class="room-avatar">${m.avatarUrl ? `<img src="${m.avatarUrl}" alt="${escapeHtml(m.name)}" class="avatar-img" />` : escapeHtml((m.name || "S").charAt(0).toUpperCase())}</div>
              <div style="flex:1;">
                <button type="button" class="view-member-btn" data-room-id="${escapeHtml(room.id)}" data-uname="${escapeHtml(m.username)}" style="background:none; border:none; padding:0; color:var(--text-primary); font-weight:700; cursor:pointer;">@${escapeHtml(m.username)}</button>
                <div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(m.name)}</div>
              </div>
              <span class="badge">⚡ ${m.weeklyXp || 0} Weekly XP</span>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
  } else {
    const questions = (state.db.quizzes[p.level] || []).slice(0, 3);
    if (state.gameDone) {
      tabBody = `
        <div class="card" style="text-align:center; padding:32px 20px;">
          <span class="badge" style="margin-bottom:10px;">Weekly Sprint Complete</span>
          <h2 class="page-title" style="margin-bottom:8px;">Score: ${state.gameScore} / ${questions.length}</h2>
          <p class="page-subtitle" style="margin-bottom:18px;">Your Weekly XP: <strong>${p.weeklyXp || 0} XP</strong></p>
          <button class="btn btn-primary" id="replayGameBtn">↻ Play Again</button>
        </div>
      `;
    } else {
      const gq = questions[state.gameIndex];
      tabBody = `
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Weekly Academic Sprint</h2>
            <span class="badge">Question ${state.gameIndex + 1} / ${questions.length}</span>
          </div>
          <p style="font-weight:700; font-size:1.05rem; margin-bottom:12px;">${escapeHtml(gq.question)}</p>
          <div class="quiz-options">
            ${gq.options.map((o, idx) => `<button class="quiz-option game-opt" data-gopt="${idx}">${escapeHtml(o)}</button>`).join("")}
          </div>
        </div>
      `;
    }
  }

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">${escapeHtml(room.name)}</h1>
        <p class="page-subtitle">Course-matched room (max 10 students + Stacey). Click any @username to view their profile.</p>
      </div>
    </div>

    <div class="settings-tabs">
      <button class="mode-pill ${state.roomTab === "chat" ? "active" : ""}" data-rtab="chat">💬 Study Chat</button>
      <button class="mode-pill ${state.roomTab === "browse" ? "active" : ""}" data-rtab="browse">🔍 Search &amp; Join Rooms</button>
      <button class="mode-pill ${state.roomTab === "leaderboard" ? "active" : ""}" data-rtab="leaderboard">🏆 Weekly Leaderboard</button>
      <button class="mode-pill ${state.roomTab === "games" ? "active" : ""}" data-rtab="games">🎮 Weekly Games</button>
    </div>

    ${tabBody}
  `;

  root.querySelectorAll("[data-rtab]").forEach((btn) => {
    btn.onclick = async () => {
      state.roomTab = btn.dataset.rtab;
      if (state.roomTab === "browse") await refreshRoomList(state.roomSearch);
      render();
    };
  });

  root.querySelectorAll(".view-member-btn").forEach((btn) => {
    btn.onclick = () => {
      const targetRoom =
        (btn.dataset.roomId === room.id ? room : null) ||
        state.db.studyRooms?.[btn.dataset.roomId] ||
        state.roomList.find((r) => r.id === btn.dataset.roomId);
      const member = (targetRoom?.members || []).find((m) => m.username === btn.dataset.uname);
      if (member) openMemberProfileModal(member);
    };
  });

  if (state.roomTab === "browse") {
    $("#roomSearchForm").onsubmit = async (e) => {
      e.preventDefault();
      state.roomSearch = $("#roomSearchInput").value.trim();
      await refreshRoomList(state.roomSearch);
      render();
    };
    $("#createCourseRoomBtn").onclick = async () => {
      const q = $("#roomSearchInput").value.trim() || p.courseOfStudy || "General Study";
      await ensureJoinedRoom(null, q);
      state.roomTab = "chat";
      showToast(`Joined ${state.activeRoom.name}`);
      render();
    };
    root.querySelectorAll(".join-room-btn").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await ensureJoinedRoom(btn.dataset.joinId, null);
          state.roomTab = "chat";
          showToast(`Joined ${state.activeRoom.name}`);
          render();
        } catch (err) {
          showToast(err.message);
        }
      };
    });
  } else if (state.roomTab === "chat") {
    const feed = $("#roomFeed");
    if (feed) feed.scrollTop = feed.scrollHeight;
    $("#addMemberForm").onsubmit = async (e) => {
      e.preventDefault();
      const uname = $("#addMemberInput").value.trim();
      if (!uname) return;
      try {
        const res = await api("/api/study-room/add-member", "POST", { roomId: room.id, username: uname });
        state.activeRoom = res.room;
        if (res.studyRooms) state.db.studyRooms = res.studyRooms;
        showToast(`Added @${uname.replace(/^@/, "")} to room`);
        render();
      } catch (err) {
        showToast(err.message);
      }
    };
    $("#studyRoomForm").onsubmit = async (e) => {
      e.preventDefault();
      const val = $("#studyRoomInput").value.trim();
      if (!val) return;
      try {
        const res = await api("/api/study-room", "POST", { roomId: room.id, text: val });
        state.activeRoom = res.room;
        render();
      } catch (err) {
        showToast(err.message);
        await ensureJoinedRoom(room.id, null);
        render();
      }
    };
  } else if (state.roomTab === "games") {
    if (state.gameDone) {
      $("#replayGameBtn").onclick = () => {
        state.gameIndex = 0;
        state.gameScore = 0;
        state.gameDone = false;
        render();
      };
    } else {
      const questions = (state.db.quizzes[p.level] || []).slice(0, 3);
      root.querySelectorAll(".game-opt").forEach((btn) => {
        btn.onclick = async () => {
          const chosen = Number(btn.dataset.gopt);
          if (chosen === questions[state.gameIndex].correctIndex) {
            state.gameScore += 1;
          }
          if (state.gameIndex + 1 < questions.length) {
            state.gameIndex += 1;
            render();
          } else {
            const pts = state.gameScore * 20;
            const res = await api("/api/study-room/game", "POST", { roomId: room.id, points: pts });
            state.db.profile.xp = res.xp;
            state.db.profile.weeklyXp = res.weeklyXp;
            state.db.profile.weeklyGamePoints = res.weeklyGamePoints;
            if (res.room) state.activeRoom = res.room;
            if (res.stats) state.db.stats = res.stats;
            state.gameDone = true;
            showToast(pts > 0 ? `Earned +${pts} Weekly XP!` : "0 pts — try again!");
            render();
          }
        };
      });
    }
  }
}

/* ---------------- STACEY AI (PROFESSIONAL CHAT & PRO-TIER FEMININE VOICE) ---------------- */
function pickFemaleVoice() {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const preferredNames = [
    "Microsoft Aria",
    "Microsoft Jenny",
    "Microsoft Zira",
    "Samantha",
    "Victoria",
    "Karen",
    "Google US English",
    "Google UK English Female",
    "Female"
  ];
  for (const name of preferredNames) {
    const match = voices.find((v) => v.name.toLowerCase().includes(name.toLowerCase()) && v.lang.startsWith("en"));
    if (match) return match;
  }
  return voices.find((v) => v.lang.startsWith("en")) || voices[0] || null;
}

function speakAsStacey(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const clean = text.replace(/\*\*/g, "").replace(/\*/g, "").replace(/`/g, "");
  const utter = new SpeechSynthesisUtterance(clean);
  const femaleVoice = pickFemaleVoice();
  if (femaleVoice) utter.voice = femaleVoice;
  utter.rate = 1.0;
  utter.pitch = 1.18;
  utter.onstart = () => {
    state.voiceStatus = "Stacey is speaking...";
    if (state.view === "tutor" && state.tutorChannel === "voice") render();
  };
  utter.onend = () => {
    state.voiceStatus = "Ready to talk";
    if (state.view === "tutor" && state.tutorChannel === "voice") render();
  };
  window.speechSynthesis.speak(utter);
}

function renderTutor(root) {
  const p = state.db.profile;
  const isPro = p.tier === "pro";
  const courses = getLevelCourses();
  if (!state.tutorSubject && courses.length) {
    state.tutorSubject = courses[0].title;
  }

  root.innerHTML = `
    <div class="tutor-layout">
      <div class="stacey-header">
        <div style="display:flex; align-items:center; gap:12px;">
          <div class="stacey-avatar">S<span class="status-dot"></span></div>
          <div>
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-family:var(--font-display); font-weight:800; font-size:1.08rem;">Stacey</span>
              <span class="badge">${isPro ? "Pro AI" : "Free AI"}</span>
            </div>
            <div style="font-size:0.8rem; color:var(--text-secondary);">Academic AI Tutor • Auto-saves flashcards</div>
          </div>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button class="btn btn-sm ${state.tutorChannel === "chat" ? "btn-primary" : "btn-secondary"}" id="switchChatBtn">💬 Chat</button>
          <button class="btn btn-sm ${state.tutorChannel === "voice" ? "btn-primary" : "btn-secondary"}" id="switchVoiceBtn">📞 Voice ${isPro ? "" : "(Pro)"}</button>
          <select id="tutorSubjectSelect" class="select" style="width:auto; min-width:165px;">
            ${courses.map((c) => `<option value="${escapeHtml(c.title)}" ${c.title === state.tutorSubject ? "selected" : ""}>${escapeHtml(c.title)}</option>`).join("")}
          </select>
        </div>
      </div>

      ${
        state.tutorChannel === "voice"
          ? isPro
            ? `
          <div class="voice-stage">
            <div class="voice-orb ${state.voiceStatus.includes("Listening") ? "listening" : state.voiceStatus.includes("speaking") ? "speaking" : ""}">S</div>
            <div>
              <h2 class="card-title" style="font-size:1.25rem;">Stacey Voice Call (Pro)</h2>
              <p class="page-subtitle" id="voiceStatusText">${escapeHtml(state.voiceStatus)}</p>
            </div>
            ${
              state.voiceTranscript
                ? `<div style="max-width:540px; background:var(--bg-elevated); border:1px solid var(--border-subtle); border-radius:12px; padding:12px 16px; font-size:0.9rem; color:var(--text-secondary);">${formatMiniMarkdown(state.voiceTranscript)}</div>`
                : ""
            }
            <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
              <button class="btn btn-primary" id="startMicBtn">🎙 Speak to Stacey</button>
              <button class="btn btn-secondary" id="stopVoiceBtn">🔇 Stop Audio</button>
            </div>
            <form id="voiceFallbackForm" style="display:flex; gap:8px; width:100%; max-width:480px; margin-top:8px;">
              <input type="text" id="voiceTextInput" class="input" placeholder="Or type here and Stacey will speak back..." />
              <button type="submit" class="btn btn-secondary btn-sm">Ask</button>
            </form>
          </div>`
            : `
          <div class="voice-stage">
            <div class="voice-orb" style="opacity:0.75;">🔒</div>
            <h2 class="card-title" style="font-size:1.28rem;">Stacey Feminine Voice Call is a Pro Feature</h2>
            <p class="page-subtitle" style="max-width:440px;">
              Upgrade to <strong>Xytrox Pro</strong> to unlock Stacey's feminine voice call and our Pro-tier AI model.
            </p>
            <button class="btn btn-primary" id="upgradeProVoiceBtn">✦ Upgrade to Pro</button>
          </div>`
          : `
        <div class="chat-box" id="chatBox" style="min-height:430px;">
          ${state.chatMessages
            .map(
              (m) => `
            <div class="msg ${m.role === "user" ? "msg-user" : "msg-ai"}">
              ${formatMiniMarkdown(m.text)}
              ${
                m.autoSavedCount
                  ? `<div><span class="auto-save-pill">✦ Auto-saved ${m.autoSavedCount} flashcards</span></div>`
                  : ""
              }
              <div style="font-size:0.68rem; opacity:0.65; margin-top:6px;">${m.role === "ai" ? "Stacey" : "You"} • ${escapeHtml(m.time || "Now")}</div>
            </div>`
            )
            .join("")}
          ${
            state.staceyTyping
              ? `<div class="msg msg-ai"><div class="typing-dots"><span></span><span></span><span></span></div></div>`
              : ""
          }
        </div>

        <form class="chat-form" id="chatForm">
          <input type="text" id="chatInput" class="input" placeholder="Ask Stacey a question..." required />
          <button type="submit" class="btn btn-primary">Send ↑</button>
        </form>`
      }
    </div>
  `;

  $("#switchChatBtn").onclick = () => {
    window.speechSynthesis?.cancel();
    state.tutorChannel = "chat";
    render();
  };
  $("#switchVoiceBtn").onclick = () => {
    if (!isPro) {
      openUpgradeProModal("Stacey Feminine Voice Call");
      return;
    }
    state.tutorChannel = "voice";
    render();
  };
  $("#tutorSubjectSelect").onchange = (e) => (state.tutorSubject = e.target.value);

  async function sendTutorMessage(text, speakReply = false) {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const historySnapshot = state.chatMessages.slice(-10);
    state.chatMessages.push({ role: "user", time: nowTime, text });
    state.staceyTyping = true;
    if (speakReply) state.voiceStatus = "Stacey is thinking...";
    render();

    try {
      const res = await api("/api/ai/chat", "POST", {
        message: text,
        history: historySnapshot,
        level: state.db.profile.level,
        subject: state.tutorSubject
      });
      state.staceyTyping = false;
      if (res.decks) state.db.decks = res.decks;
      state.chatMessages.push({
        role: "ai",
        time: nowTime,
        text: res.reply,
        autoSavedCount: res.autoSavedCount || 0,
        savedDeckTitle: res.savedDeckTitle || ""
      });
      if (res.autoSavedCount > 0) showToast(`Auto-saved ${res.autoSavedCount} flashcards`);
      if (speakReply) {
        state.voiceTranscript = res.reply;
        speakAsStacey(res.reply);
      }
      render();
    } catch {
      state.staceyTyping = false;
      state.voiceStatus = "Ready to talk";
      state.chatMessages.push({ role: "ai", time: nowTime, text: "Connection error. Please try again." });
      render();
    }
  }

  if (state.tutorChannel === "chat") {
    const chatBox = $("#chatBox");
    chatBox.scrollTop = chatBox.scrollHeight;
    $("#chatForm").onsubmit = (e) => {
      e.preventDefault();
      const val = $("#chatInput").value.trim();
      if (!val) return;
      sendTutorMessage(val, false);
    };
  } else if (!isPro) {
    $("#upgradeProVoiceBtn").onclick = async () => {
      const res = await api("/api/profile", "POST", { tier: "pro" });
      state.db.profile = res.profile;
      showToast("Upgraded to Xytrox Pro! Voice Call unlocked.");
      render();
    };
  } else {
    $("#stopVoiceBtn").onclick = () => {
      window.speechSynthesis?.cancel();
      state.voiceStatus = "Ready to talk";
      render();
    };
    $("#voiceFallbackForm").onsubmit = (e) => {
      e.preventDefault();
      const val = $("#voiceTextInput").value.trim();
      if (!val) return;
      sendTutorMessage(val, true);
    };
    $("#startMicBtn").onclick = () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        showToast("Voice mic not supported here — type below to hear Stacey speak!");
        return;
      }
      const rec = new SpeechRec();
      rec.lang = "en-US";
      state.voiceStatus = "Listening...";
      render();
      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript || "";
        if (spoken) {
          state.voiceTranscript = `You: "${spoken}"`;
          sendTutorMessage(spoken, true);
        }
      };
      rec.onerror = () => {
        state.voiceStatus = "Ready to talk";
        showToast("Mic unavailable — type below instead.");
        render();
      };
      rec.start();
    };
  }
}

/* ---------------- FLASHCARDS ---------------- */
function renderFlashcards(root) {
  const decks = getLevelDecks();
  if (!decks.length) {
    root.innerHTML = `<div class="card">No flashcard decks found for this level yet.</div>`;
    return;
  }
  if (!state.activeDeckId || !decks.some((d) => d.id === state.activeDeckId)) {
    state.activeDeckId = decks[0].id;
    state.cardIndex = 0;
    state.cardFlipped = false;
  }

  const deck = decks.find((d) => d.id === state.activeDeckId);
  const cards = deck.cards;
  const card = cards[state.cardIndex % Math.max(cards.length, 1)];

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Smart Flashcards</h1>
        <p class="page-subtitle">Includes cards auto-saved by Stacey. Click or press Space to flip.</p>
      </div>
      <select id="deckSelect" class="select" style="width:auto; min-width:220px;">
        ${decks.map((d) => `<option value="${escapeHtml(d.id)}" ${d.id === deck.id ? "selected" : ""}>${escapeHtml(d.title)} (${d.cards.length})</option>`).join("")}
      </select>
    </div>

    ${
      card
        ? `
      <div class="card" style="padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <span class="badge">${escapeHtml(deck.subject)}</span>
          <span style="font-size:0.84rem; color:var(--text-secondary);">Card ${(state.cardIndex % cards.length) + 1} of ${cards.length}</span>
        </div>

        <div class="flashcard-stage">
          <div class="flashcard-3d ${state.cardFlipped ? "flipped" : ""}" id="flashcard3d">
            <div class="flashcard-face">
              <span class="flashcard-side-label">Question / Prompt</span>
              <div class="flashcard-text">${escapeHtml(card.front)}</div>
            </div>
            <div class="flashcard-face flashcard-back">
              <span class="flashcard-side-label">Answer / Explanation</span>
              <div class="flashcard-text">${escapeHtml(card.back)}</div>
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin-top:14px;">
          <button class="btn btn-secondary btn-sm rate-btn" data-conf="1">1 • Again</button>
          <button class="btn btn-secondary btn-sm rate-btn" data-conf="2">2 • Hard</button>
          <button class="btn btn-primary btn-sm rate-btn" data-conf="4">3 • Good (+15 XP)</button>
          <button class="btn btn-primary btn-sm rate-btn" data-conf="5">4 • Easy (+15 XP)</button>
        </div>
      </div>`
        : ""
    }

    <div class="card" style="margin-top:20px;">
      <div class="card-header">
        <h2 class="card-title">Add New Card to "${escapeHtml(deck.title)}"</h2>
      </div>
      <form id="addCardForm" class="grid-2">
        <input type="text" id="cardFrontInput" class="input" placeholder="Front (Question or term)..." required />
        <input type="text" id="cardBackInput" class="input" placeholder="Back (Answer or formula)..." required />
        <div>
          <button type="submit" class="btn btn-primary btn-sm">+ Add Flashcard</button>
        </div>
      </form>
    </div>
  `;

  $("#deckSelect").onchange = (e) => {
    state.activeDeckId = e.target.value;
    state.cardIndex = 0;
    state.cardFlipped = false;
    render();
  };

  const fc = $("#flashcard3d");
  if (fc) {
    fc.onclick = () => {
      state.cardFlipped = !state.cardFlipped;
      fc.classList.toggle("flipped", state.cardFlipped);
    };
  }

  root.querySelectorAll(".rate-btn").forEach((btn) => {
    btn.onclick = async () => {
      const conf = Number(btn.dataset.conf);
      const res = await api("/api/decks/review", "POST", {
        deckId: deck.id,
        cardId: card.id,
        confidence: conf
      });
      state.db.profile.xp = res.xp;
      if (res.streakDays !== undefined) state.db.profile.streakDays = res.streakDays;
      if (res.courses) state.db.courses = res.courses;
      if (res.stats) state.db.stats = res.stats;
      state.cardIndex = (state.cardIndex + 1) % cards.length;
      state.cardFlipped = false;
      showToast("Reviewed! +15 XP");
      render();
    };
  });

  $("#addCardForm").onsubmit = async (e) => {
    e.preventDefault();
    const front = $("#cardFrontInput").value.trim();
    const back = $("#cardBackInput").value.trim();
    if (!front || !back) return;
    const res = await api("/api/decks/card", "POST", { deckId: deck.id, front, back });
    deck.cards.push(...res.added);
    showToast("Flashcard added!");
    render();
  };
}

/* ---------------- ADAPTIVE QUIZ ---------------- */
function renderQuiz(root) {
  const lvl = state.db.profile.level;
  const questions = state.db.quizzes[lvl] || [];
  if (!questions.length) {
    root.innerHTML = `<div class="card">No quiz questions available.</div>`;
    return;
  }

  if (state.quizFinished) {
    const pct = Math.round((state.quizScore / questions.length) * 100);
    const passed = state.quizResult?.passed;
    const earned = state.quizResult?.earnedXp || 0;
    root.innerHTML = `
      <div class="card" style="text-align:center; padding:36px 24px;">
        <span class="badge" style="margin-bottom:12px;">${passed ? "✓ Quiz Passed" : "✕ Needs Review"}</span>
        <h1 class="page-title" style="margin-bottom:8px;">You scored ${state.quizScore} / ${questions.length} (${pct}%)</h1>
        <p class="page-subtitle" style="margin-bottom:22px;">
          ${
            passed
              ? `Great work! You earned <strong>+${earned} XP</strong>.`
              : `Score at least 50% to pass and earn XP. <strong>0 XP awarded</strong> — review and try again!`
          }
        </p>
        <button class="btn btn-primary" id="retakeQuizBtn">↻ Retake Quiz</button>
      </div>
    `;
    $("#retakeQuizBtn").onclick = () => {
      state.quizIndex = 0;
      state.quizScore = 0;
      state.quizAnswered = null;
      state.quizFinished = false;
      state.quizResult = null;
      render();
    };
    return;
  }

  const q = questions[state.quizIndex];
  const progressPct = Math.round(((state.quizIndex + 1) / questions.length) * 100);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Adaptive Practice Quiz</h1>
        <p class="page-subtitle">Pass (50%+) to earn XP and course progress.</p>
      </div>
      <span class="badge">Question ${state.quizIndex + 1} of ${questions.length}</span>
    </div>

    <div class="card">
      <div class="progress-track" style="margin-bottom:18px;">
        <div class="progress-fill" style="width:${progressPct}%"></div>
      </div>

      <span class="badge" style="margin-bottom:10px;">${escapeHtml(q.subject)}</span>
      <h2 class="card-title" style="font-size:1.18rem; margin-bottom:12px;">${escapeHtml(q.question)}</h2>

      <div class="quiz-options">
        ${q.options
          .map((opt, idx) => {
            let cls = "quiz-option";
            if (state.quizAnswered !== null) {
              if (idx === q.correctIndex) cls += " correct";
              else if (idx === state.quizAnswered) cls += " wrong";
            }
            return `<button class="${cls}" data-opt="${idx}" ${state.quizAnswered !== null ? "disabled" : ""}>${escapeHtml(opt)}</button>`;
          })
          .join("")}
      </div>

      ${
        state.quizAnswered !== null
          ? `
        <div style="background:var(--bg-elevated); border:1px solid var(--border-strong); border-radius:12px; padding:14px; margin-top:12px;">
          <strong>${state.quizAnswered === q.correctIndex ? "✓ Correct!" : "✕ Not quite."}</strong>
          <p style="margin:6px 0 0; color:var(--text-secondary); font-size:0.9rem;">${escapeHtml(q.explanation)}</p>
        </div>
        <div style="margin-top:16px; display:flex; justify-content:flex-end;">
          <button class="btn btn-primary" id="nextQuestionBtn">${state.quizIndex + 1 < questions.length ? "Next Question →" : "Finish Quiz"}</button>
        </div>`
          : ""
      }
    </div>
  `;

  root.querySelectorAll("[data-opt]").forEach((btn) => {
    btn.onclick = () => {
      const chosen = Number(btn.dataset.opt);
      state.quizAnswered = chosen;
      if (chosen === q.correctIndex) state.quizScore += 1;
      render();
    };
  });

  const nextBtn = $("#nextQuestionBtn");
  if (nextBtn) {
    nextBtn.onclick = async () => {
      if (state.quizIndex + 1 < questions.length) {
        state.quizIndex += 1;
        state.quizAnswered = null;
        render();
      } else {
        const res = await api("/api/quiz/submit", "POST", {
          score: state.quizScore,
          total: questions.length
        });
        state.db.profile.xp = res.totalXp;
        if (res.streakDays !== undefined) state.db.profile.streakDays = res.streakDays;
        if (res.courses) state.db.courses = res.courses;
        if (res.stats) state.db.stats = res.stats;
        state.quizResult = res;
        state.quizFinished = true;
        showToast(res.passed ? `Quiz passed! +${res.earnedXp} XP` : "Quiz failed — 0 XP earned");
        render();
      }
    };
  }
}

/* ---------------- PROFESSIONAL & CONCISE NOTES & UPLOADS ---------------- */
function renderNotes(root) {
  const notes = state.db.notes;
  if (!state.activeNoteId && notes.length) {
    state.activeNoteId = notes[0].id;
  }
  const active = notes.find((n) => n.id === state.activeNoteId) || notes[0];

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Notes &amp; Uploads</h1>
        <p class="page-subtitle">Structured lecture notes &amp; study files (.png, .jpg, .doc, .docx, .pdf, .txt, .md).</p>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
          <input type="file" id="noteFileInput" accept=".png,.jpg,.jpeg,.doc,.docx,.pdf,.txt,.md" style="display:none;" multiple />
          ⬆ Upload File
        </label>
        <button class="btn btn-primary btn-sm" id="newNoteBtn">+ New Note</button>
      </div>
    </div>

    <div class="grid-dashboard">
      <div class="card">
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
          ${notes
            .map(
              (n) => `<button class="btn btn-sm ${active && n.id === active.id ? "btn-primary" : "btn-secondary"}" data-note-id="${escapeHtml(n.id)}">${escapeHtml(n.title)}</button>`
            )
            .join("")}
        </div>

        ${
          active?.imageData
            ? `<div style="margin-bottom:12px;"><img src="${active.imageData}" alt="${escapeHtml(active.title)}" style="max-width:100%; max-height:200px; border-radius:10px; border:1px solid var(--border-subtle);" /></div>`
            : ""
        }

        <form id="noteForm" style="display:flex; flex-direction:column; gap:10px;">
          <input type="text" id="noteTitleInput" class="input" value="${escapeHtml(active?.title || "")}" placeholder="Note title..." required />
          <textarea id="noteContentInput" class="textarea" rows="8" placeholder="Write or paste concise lecture notes...">${escapeHtml(active?.content || "")}</textarea>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="btn btn-secondary btn-sm">Save Note</button>
            <button type="button" class="btn btn-primary btn-sm" id="summarizeNoteBtn">✦ Summarize &amp; Create Flashcards</button>
          </div>
        </form>
      </div>

      <div class="card" style="align-self:start;">
        <div class="card-header">
          <h2 class="card-title">Key Takeaways</h2>
          <span class="badge">Auto-Flashcards</span>
        </div>
        ${
          state.noteSummary
            ? `
          <ul style="margin:0 0 14px; padding-left:18px; color:var(--text-secondary); font-size:0.9rem; line-height:1.55;">
            ${state.noteSummary.summary.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
          </ul>
          <div class="auto-save-pill">✦ Auto-saved ${state.noteSummary.autoSavedCount || 0} flashcards</div>`
            : `<p style="color:var(--text-muted); font-size:0.88rem; margin:0;">Select a note and click <strong>Summarize &amp; Create Flashcards</strong> to distill key points.</p>`
        }
      </div>
    </div>
  `;

  $("#noteFileInput").onchange = async (e) => {
    const allowedExts = [".png", ".jpg", ".jpeg", ".doc", ".docx", ".pdf", ".txt", ".md"];
    const files = e.target.files;
    if (!files?.length) return;

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const ext = allowedExts.find((x) => lower.endsWith(x));
      if (!ext) {
        showToast(`Unsupported file "${file.name}".`);
        continue;
      }

      const title = file.name.replace(/\.[^/.]+$/, "");
      let content = "";
      let imageData = null;

      if (ext === ".png" || ext === ".jpg" || ext === ".jpeg") {
        imageData = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });
        content = `Image note: ${file.name} (${Math.round(file.size / 1024)} KB).`;
      } else if (ext === ".txt" || ext === ".md") {
        content = await file.text();
      } else {
        content = `Document: ${file.name} (${Math.round(file.size / 1024)} KB).`;
      }

      const res = await api("/api/notes", "POST", {
        title,
        subject: getLevelCourses()[0]?.title || "Uploaded Note",
        content,
        imageData,
        fileMeta: { name: file.name, ext, size: file.size }
      });
      state.db.notes.unshift(res.note);
      state.activeNoteId = res.note.id;
      showToast(`Uploaded "${file.name}"`);
    }
    state.noteSummary = null;
    render();
  };

  root.querySelectorAll("[data-note-id]").forEach((btn) => {
    btn.onclick = () => {
      state.activeNoteId = btn.dataset.noteId;
      state.noteSummary = null;
      render();
    };
  });

  $("#newNoteBtn").onclick = async () => {
    const res = await api("/api/notes", "POST", {
      title: "New Study Note",
      subject: getLevelCourses()[0]?.title || "General",
      content: ""
    });
    state.db.notes.unshift(res.note);
    state.activeNoteId = res.note.id;
    state.noteSummary = null;
    render();
  };

  $("#noteForm").onsubmit = async (e) => {
    e.preventDefault();
    const res = await api("/api/notes", "POST", {
      id: active?.id,
      title: $("#noteTitleInput").value.trim(),
      content: $("#noteContentInput").value
    });
    if (active) Object.assign(active, res.note);
    showToast("Note saved!");
    render();
  };

  $("#summarizeNoteBtn").onclick = async () => {
    const content = $("#noteContentInput").value;
    const title = $("#noteTitleInput").value;
    const res = await api("/api/ai/summarize", "POST", { content, title, autoSave: true });
    state.noteSummary = res;
    if (res.decks) state.db.decks = res.decks;
    if (res.autoSavedCount > 0) showToast(`Auto-saved ${res.autoSavedCount} flashcards!`);
    render();
  };
}

/* ---------------- FOCUS TIMER + NON-DISTRACTING MELODY & CALMING SOUNDS ---------------- */
function renderFocus(root) {
  const mins = String(Math.floor(state.timerSeconds / 60)).padStart(2, "0");
  const secs = String(state.timerSeconds % 60).padStart(2, "0");
  const radius = 96;
  const circumference = 2 * Math.PI * radius;
  const progress = state.timerTotal > 0 ? state.timerSeconds / state.timerTotal : 0;
  const dashOffset = circumference * (1 - progress);

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Deep Focus Timer</h1>
        <p class="page-subtitle">Choose a focus interval and calming background melody or ambient sound.</p>
      </div>
    </div>

    <div class="card" style="max-width:580px; margin:0 auto; text-align:center;">
      <div style="display:flex; justify-content:center; gap:8px; margin-bottom:12px;">
        <button class="btn btn-sm ${state.timerTotal === 1500 ? "btn-primary" : "btn-secondary"} preset-btn" data-mins="25">25m Pomodoro</button>
        <button class="btn btn-sm ${state.timerTotal === 3000 ? "btn-primary" : "btn-secondary"} preset-btn" data-mins="50">50m Deep Work</button>
        <button class="btn btn-sm ${state.timerTotal === 600 ? "btn-primary" : "btn-secondary"} preset-btn" data-mins="10">10m Sprint</button>
      </div>

      <div class="timer-ring-wrap">
        <svg class="timer-svg" viewBox="0 0 220 220">
          <defs>
            <linearGradient id="timerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#a855f7" />
              <stop offset="100%" stop-color="#6d28d9" />
            </linearGradient>
          </defs>
          <circle cx="110" cy="110" r="${radius}" fill="none" stroke="var(--bg-elevated)" stroke-width="12" />
          <circle cx="110" cy="110" r="${radius}" fill="none" stroke="url(#timerGrad)" stroke-width="12"
            stroke-linecap="round" stroke-dasharray="${circumference}" stroke-dashoffset="${dashOffset}" />
        </svg>
        <div class="timer-display" id="timerDisplay">${mins}:${secs}</div>
      </div>

      <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
        <button class="btn btn-primary" id="toggleTimerBtn">${state.timerRunning ? "Pause" : "Start Focus"}</button>
        <button class="btn btn-secondary" id="resetTimerBtn">Reset</button>
        <button class="btn btn-secondary" id="logFocusBtn">✓ Log 25m (+50 XP)</button>
      </div>

      <div style="margin-top:22px; padding-top:16px; border-top:1px solid var(--border-subtle);">
        <div class="recap-label" style="margin-bottom:8px;">Calming Study Sounds &amp; Melodies</div>
        <div class="sound-pills">
          ${[
            { id: "off", label: "🔇 Off" },
            { id: "melody", label: "🎵 Gentle Melody" },
            { id: "rain", label: "🌧 Soft Rain" },
            { id: "brown", label: "🌊 Brown Noise" },
            { id: "lofi", label: "🎹 Ambient Pad" }
          ]
            .map(
              (snd) => `<button class="mode-pill ${state.activeSound === snd.id ? "active" : ""}" data-sound="${snd.id}">${snd.label}</button>`
            )
            .join("")}
        </div>
        <div style="display:flex; align-items:center; justify-content:center; gap:10px; margin-top:8px;">
          <span style="font-size:0.78rem; color:var(--text-muted);">Volume</span>
          <input type="range" id="soundVolumeSlider" min="0.05" max="1" step="0.05" value="${state.soundVolume}" style="width:140px; accent-color:var(--purple-500);" />
        </div>
      </div>
    </div>
  `;

  root.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.onclick = () => {
      clearInterval(state.timerInterval);
      state.timerRunning = false;
      const m = Number(btn.dataset.mins);
      state.timerTotal = m * 60;
      state.timerSeconds = m * 60;
      render();
    };
  });

  $("#toggleTimerBtn").onclick = () => {
    if (state.timerRunning) {
      clearInterval(state.timerInterval);
      state.timerRunning = false;
      render();
    } else {
      state.timerRunning = true;
      state.timerInterval = setInterval(() => {
        if (state.timerSeconds > 0) {
          state.timerSeconds -= 1;
          if (state.view === "focus") render();
        } else {
          clearInterval(state.timerInterval);
          state.timerRunning = false;
          showToast("Focus session complete!");
          render();
        }
      }, 1000);
      render();
    }
  };

  $("#resetTimerBtn").onclick = () => {
    clearInterval(state.timerInterval);
    state.timerRunning = false;
    state.timerSeconds = state.timerTotal;
    render();
  };

  $("#logFocusBtn").onclick = async () => {
    const res = await api("/api/focus/log", "POST", { minutes: 25 });
    state.db.weeklyHours = res.weeklyHours;
    state.db.profile.xp = res.xp;
    if (res.streakDays !== undefined) state.db.profile.streakDays = res.streakDays;
    if (res.stats) state.db.stats = res.stats;
    showToast(`Logged 25m focus! +${res.earnedXp} XP`);
    render();
  };

  root.querySelectorAll("[data-sound]").forEach((btn) => {
    btn.onclick = () => {
      state.activeSound = btn.dataset.sound;
      startFocusSound(state.activeSound, state.soundVolume);
      showToast(state.activeSound === "off" ? "Sound muted" : `Playing ${btn.textContent.trim()}`);
      render();
    };
  });

  $("#soundVolumeSlider").oninput = (e) => {
    state.soundVolume = Number(e.target.value);
    if (state.activeSound !== "off") {
      startFocusSound(state.activeSound, state.soundVolume);
    }
  };
}

/* ---------------- SETTINGS (PROFILE SETTINGS + ACCOUNT WITH EDITABLE ONBOARDING OPTIONS) ---------------- */
function renderSettings(root) {
  const p = state.db.profile;

  let tabContent = "";

  if (state.settingsTab === "profile") {
    tabContent = `
      <form class="card" id="profileSettingsForm" style="max-width:660px; display:flex; flex-direction:column; gap:14px;">
        <h2 class="card-title">Profile Settings &amp; Public Identity</h2>
        <div style="display:flex; align-items:center; gap:14px;">
          <div class="profile-avatar-lg" style="width:64px; height:64px; font-size:1.5rem;">${renderAvatarInner(p)}</div>
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
            <input type="file" id="avatarUploadInput" accept=".png,.jpg,.jpeg" style="display:none;" />
            ⬆ Upload Profile Photo
          </label>
        </div>
        <div class="grid-2">
          <div>
            <label class="recap-label">First Name</label>
            <input type="text" id="setName" class="input" value="${escapeHtml(p.name)}" required />
          </div>
          <div>
            <label class="recap-label">Unique @Username</label>
            <input type="text" id="setUsername" class="input" value="${escapeHtml(p.username || "")}" placeholder="e.g., maya_cs" required />
          </div>
        </div>
        <div>
          <label class="recap-label">Profile Bio</label>
          <input type="text" id="setBio" class="input" value="${escapeHtml(p.bio || "")}" placeholder="Your study motto..." />
        </div>
        <button type="submit" class="btn btn-primary" style="align-self:flex-start;">Save Profile Settings</button>
      </form>
    `;
  } else {
    tabContent = `
      <div style="display:flex; flex-direction:column; gap:18px; max-width:720px;">
        <div class="card" style="display:flex; justify-content:space-between; align-items:center; gap:14px; flex-wrap:wrap;">
          <div>
            <h2 class="card-title">Plan &amp; AI Tier (${p.tier === "pro" ? "Xytrox Pro" : "Free Tier"})</h2>
            <p class="page-subtitle">
              ${
                p.tier === "pro"
                  ? "Pro Tier active: Paid AI model &amp; Stacey Feminine Voice Call unlocked."
                  : "Free Tier active: Free AI model. Upgrade to Pro for paid AI &amp; Stacey Voice Call."
              }
            </p>
          </div>
          <button type="button" class="btn ${p.tier === "pro" ? "btn-secondary" : "btn-primary"} btn-sm" id="toggleTierBtn">
            ${p.tier === "pro" ? "Switch to Free Tier" : "✦ Upgrade to Pro"}
          </button>
        </div>

        <form class="card" id="accountPrefsForm" style="display:flex; flex-direction:column; gap:14px;">
          <h2 class="card-title">Onboarding Preferences (Editable)</h2>
          <div class="grid-2">
            <div>
              <label class="recap-label">Education Level</label>
              <select id="accLevel" class="select">
                <option value="secondary" ${p.level === "secondary" ? "selected" : ""}>Secondary School</option>
                <option value="university" ${p.level === "university" ? "selected" : ""}>University / College</option>
              </select>
            </div>
            <div>
              <label class="recap-label">Course of Study / Major</label>
              <input type="text" id="accCourseStudy" class="input" value="${escapeHtml(p.courseOfStudy || "")}" placeholder="e.g., Computer Science" />
            </div>
          </div>
          <div>
            <label class="recap-label">Enrolled Courses (comma-separated)</label>
            <input type="text" id="accCoursesList" class="input" value="${escapeHtml((p.selectedCourses || []).join(", "))}" placeholder="e.g., Data Structures & Algorithms, Linear Algebra" />
          </div>
          <div>
            <label class="recap-label">How You Study Best</label>
            <input type="text" id="accLearningStyles" class="input" value="${escapeHtml((p.learningStyles || []).join(", "))}" />
          </div>
          <div>
            <label class="recap-label">What Makes You Uninterested</label>
            <input type="text" id="accTriggers" class="input" value="${escapeHtml((p.uninterestedTriggers || []).join(", "))}" />
          </div>
          <div>
            <label class="recap-label">What Motivates You</label>
            <input type="text" id="accMotivators" class="input" value="${escapeHtml((p.motivators || []).join(", "))}" />
          </div>
          <div class="grid-3">
            <div>
              <label class="recap-label">Daily Goal (mins)</label>
              <input type="number" id="accGoal" class="input" min="15" max="480" value="${Number(p.dailyGoalMinutes || 120)}" />
            </div>
            <div>
              <label class="recap-label">Study Rhythm</label>
              <select id="accRhythm" class="select">
                ${["Morning Focus", "Afternoon & Evening", "Late Night Study"]
                  .map((r) => `<option value="${r}" ${p.studyRhythm === r ? "selected" : ""}>${r}</option>`)
                  .join("")}
              </select>
            </div>
            <div>
              <label class="recap-label">Stacey Tone</label>
              <select id="accTone" class="select">
                ${["Encouraging & Structured", "Direct & Concise", "Socratic (Guide me with hints)", "Deep & Rigorous"]
                  .map((t) => `<option value="${t}" ${p.staceyTone === t ? "selected" : ""}>${t}</option>`)
                  .join("")}
              </select>
            </div>
          </div>
          <button type="submit" class="btn btn-primary" style="align-self:flex-start;">Save Account Preferences</button>
        </form>

        <form class="card" id="changePasswordForm" style="display:flex; flex-direction:column; gap:12px;">
          <h2 class="card-title">Change Password</h2>
          <div class="grid-3">
            <input type="password" id="currPassInput" class="input" placeholder="Current password" required />
            <input type="password" id="newPassInput" class="input" placeholder="New password (min 6)" required />
            <input type="password" id="confirmPassInput" class="input" placeholder="Confirm new password" required />
          </div>
          <button type="submit" class="btn btn-secondary btn-sm" style="align-self:flex-start;">Update Password</button>
        </form>

        <div class="card" style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
          <div>
            <strong>Session &amp; Appearance</strong>
            <div style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(p.email || "student@xytrox.edu")}</div>
          </div>
          <div style="display:flex; gap:10px;">
            <button type="button" class="btn btn-secondary btn-sm" id="settingsThemeBtn">Toggle Dark / Light</button>
            <button type="button" class="btn btn-secondary btn-sm" id="logoutBtn">Log Out</button>
          </div>
        </div>
      </div>
    `;
  }

  root.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Settings</h1>
        <p class="page-subtitle">Manage your public profile identity, account preferences, and plan tier.</p>
      </div>
    </div>

    <div class="card" style="max-width:720px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; gap:14px; flex-wrap:wrap;">
      <div>
        <strong>Xy Chat Verification Code (6-Digit)</strong>
        <div style="font-size:0.8rem; color:var(--text-muted); margin-top:2px;">
          Enter this 6-digit code in <strong>Xy Chat</strong> to verify <strong>@${escapeHtml(p.username || "student")}</strong> for Scholar &amp; Pro perks.
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span id="xyChatCodeDisplay" style="font-family:var(--font-display); font-size:1.25rem; font-weight:800; letter-spacing:0.18em; padding:6px 14px; border-radius:10px; background:var(--bg-elevated); border:1px solid var(--border-strong); color:var(--purple-300);">
          ${escapeHtml(p.xyChatCode || "------")}
        </span>
        <button type="button" class="btn btn-secondary btn-sm" id="copyXyCodeBtn">Copy</button>
        <button type="button" class="btn btn-primary btn-sm" id="regenXyCodeBtn">↻ New Code</button>
      </div>
    </div>

    <div class="settings-tabs">
      <button class="mode-pill ${state.settingsTab === "profile" ? "active" : ""}" data-stab="profile">👤 Profile Settings</button>
      <button class="mode-pill ${state.settingsTab === "account" ? "active" : ""}" data-stab="account">⚙ Account &amp; Preferences</button>
    </div>

    ${tabContent}
  `;

  $("#copyXyCodeBtn").onclick = async () => {
    const code = state.db.profile.xyChatCode || "";
    if (navigator.clipboard && code) {
      await navigator.clipboard.writeText(code).catch(() => {});
    }
    showToast(`Copied 6-digit code: ${code}`);
  };

  $("#regenXyCodeBtn").onclick = async () => {
    const res = await api("/api/integration/xy-chat/code", "POST", {});
    state.db.profile = res.profile;
    if (res.notifications) state.db.notifications = res.notifications;
    showToast(`New 6-digit code generated: ${res.xyChatCode}`);
    render();
  };

  root.querySelectorAll("[data-stab]").forEach((btn) => {
    btn.onclick = () => {
      state.settingsTab = btn.dataset.stab;
      render();
    };
  });

  if (state.settingsTab === "profile") {
    $("#avatarUploadInput").onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const res = await api("/api/profile", "POST", { avatarUrl: reader.result });
        state.db.profile = res.profile;
        showToast("Profile photo updated!");
        render();
      };
      reader.readAsDataURL(file);
    };

    $("#profileSettingsForm").onsubmit = async (e) => {
      e.preventDefault();
      const res = await api("/api/profile", "POST", {
        name: $("#setName").value.trim() || "Alex",
        username: $("#setUsername").value.trim(),
        bio: $("#setBio").value.trim()
      });
      state.db.profile = res.profile;
      showToast("Profile settings saved!");
      render();
    };
  } else {
    $("#toggleTierBtn").onclick = async () => {
      const nextTier = p.tier === "pro" ? "free" : "pro";
      const res = await api("/api/profile", "POST", { tier: nextTier });
      state.db.profile = res.profile;
      showToast(`Switched to ${nextTier === "pro" ? "Xytrox Pro" : "Free Tier"}`);
      render();
    };

    $("#accountPrefsForm").onsubmit = async (e) => {
      e.preventDefault();
      const splitList = (val) =>
        val
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);

      const res = await api("/api/profile", "POST", {
        level: $("#accLevel").value,
        courseOfStudy: $("#accCourseStudy").value.trim(),
        selectedCourses: splitList($("#accCoursesList").value),
        learningStyles: splitList($("#accLearningStyles").value),
        uninterestedTriggers: splitList($("#accTriggers").value),
        motivators: splitList($("#accMotivators").value),
        dailyGoalMinutes: Number($("#accGoal").value || 120),
        studyRhythm: $("#accRhythm").value,
        staceyTone: $("#accTone").value
      });
      state.db.profile = res.profile;
      if (res.courses) state.db.courses = res.courses;
      state.activeRoom = null;
      showToast("Onboarding preferences updated!");
      render();
    };

    $("#changePasswordForm").onsubmit = async (e) => {
      e.preventDefault();
      const currentPassword = $("#currPassInput").value;
      const newPassword = $("#newPassInput").value;
      const confirmPassword = $("#confirmPassInput").value;
      if (newPassword !== confirmPassword) {
        showToast("New passwords do not match.");
        return;
      }
      try {
        const res = await api("/api/auth/change-password", "POST", { currentPassword, newPassword });
        if (res.notifications) state.db.notifications = res.notifications;
        $("#changePasswordForm").reset();
        showToast("Password updated successfully!");
        syncHeader();
      } catch (err) {
        showToast(err.message);
      }
    };

    $("#settingsThemeBtn").onclick = async () => {
      const nextTheme = state.db.profile.theme === "dark" ? "light" : "dark";
      const res = await api("/api/profile", "POST", { theme: nextTheme });
      state.db.profile = res.profile;
      render();
    };

    $("#logoutBtn").onclick = async () => {
      stopFocusSound();
      const res = await api("/api/auth/logout", "POST", {});
      state.db.profile = res.profile;
      state.screenMode = "login";
      showToast("Logged out");
      renderExperience();
    };
  }
}

/* ---------------- PWA SERVICE WORKER & INSTALL PROMPT ---------------- */
let deferredInstallPrompt = null;

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = $("#installAppBtn");
  if (btn) btn.classList.remove("hidden");
});

/* ---------------- INIT & GLOBAL EVENTS ---------------- */
async function init() {
  const installBtn = $("#installAppBtn");
  if (installBtn) {
    installBtn.onclick = async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installBtn.classList.add("hidden");
    };
  }

  state.db = await api("/api/state");
  syncHeader();

  document.querySelectorAll(".nav-item, .mb-nav-btn").forEach((btn) => {
    btn.onclick = () => {
      state.view = btn.dataset.view;
      $("#sidebar").classList.remove("open");
      render();
    };
  });

  $("#avatarInitial").onclick = () => {
    state.view = "profile";
    $("#sidebar").classList.remove("open");
    render();
  };

  $("#notifBtn").onclick = () => {
    openNotificationsModal();
  };

  $("#themeToggleBtn").onclick = async () => {
    const nextTheme = state.db.profile.theme === "dark" ? "light" : "dark";
    const res = await api("/api/profile", "POST", { theme: nextTheme });
    state.db.profile = res.profile;
    render();
  };

  $("#mobileMenuBtn").onclick = () => {
    $("#sidebar").classList.toggle("open");
  };

  window.addEventListener("keydown", (e) => {
    if (state.view === "flashcards" && e.code === "Space" && document.activeElement.tagName !== "INPUT") {
      e.preventDefault();
      state.cardFlipped = !state.cardFlipped;
      const fc = $("#flashcard3d");
      if (fc) fc.classList.toggle("flipped", state.cardFlipped);
    }
  });

  if (state.db.profile.loggedIn === false) {
    state.screenMode = "login";
    renderExperience();
  } else if (!state.db.profile.onboarded) {
    state.screenMode = "landing";
    renderExperience();
  } else {
    state.screenMode = "app";
    renderExperience();
    render();
  }
}

init();
