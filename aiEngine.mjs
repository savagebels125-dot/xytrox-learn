// Live AI Study Engine for Stacey (Xytrox Learn)
// Supports: (1) Gemini 2.5 Flash (optional free key), (2) Groq Llama 3.3 70B (optional free key),
// (3) Pollinations.ai 'openai-fast' (free, zero-key default), with clean fallback.

function extractFlashcardsFromReply(rawText, subject, userMessage) {
  const marker = "FLASHCARDS_JSON:";
  const idx = rawText.indexOf(marker);
  if (idx !== -1) {
    const reply = rawText.slice(0, idx).trim();
    const jsonPart = rawText.slice(idx + marker.length).trim();
    try {
      const match = jsonPart.match(/\[[\s\S]*\]/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleanCards = parsed
            .filter((c) => c && c.front && c.back)
            .slice(0, 2)
            .map((c) => ({ front: String(c.front).trim(), back: String(c.back).trim() }));
          if (cleanCards.length > 0) return { reply, cards: cleanCards };
        }
      }
    } catch {
      // ignore parse error
    }
    return {
      reply,
      cards: [
        {
          front: `${subject || "Study"}: ${userMessage.slice(0, 60)}`,
          back: reply.split("\n").slice(0, 2).join(" ").slice(0, 180)
        }
      ]
    };
  }

  return {
    reply: rawText.trim(),
    cards: [
      {
        front: `${subject || "Study"}: ${userMessage.slice(0, 60)}`,
        back: rawText.trim().split("\n").slice(0, 2).join(" ").slice(0, 180)
      }
    ]
  };
}

export function moderateStudyMessage(text) {
  const lower = String(text || "").toLowerCase();
  const distractionPatterns = [
    /\b(dating|hookup|gossip|party tonight|meme|tiktok|netflix|binge|bored let'?s chat|who'?s single|snapchat|instagram|dm me)\b/i,
    /\b(buy now|crypto|giveaway|promo code|subscribe)\b/i
  ];
  if (distractionPatterns.some((rx) => rx.test(lower))) {
    return {
      allowed: false,
      reason: "Stacey Moderator: Please keep this Study Room strictly academic. Off-topic social chat is blocked so everyone can focus."
    };
  }
  return { allowed: true };
}

export async function generateTutorReply({
  message,
  history = [],
  level,
  subject,
  profile = {}
}) {
  const studentName = profile.name || "there";
  const tier = profile.tier === "pro" ? "pro" : "free";
  const courseOfStudy = profile.courseOfStudy ? `Course of Study: ${profile.courseOfStudy}.` : "";

  const systemPrompt = `You are Stacey, a sharp, direct, highly intelligent female AI study tutor on Xytrox Learn.
Student: ${studentName} (${level === "secondary" ? "Secondary School / A-Level / AP" : "University Undergraduate"}). ${courseOfStudy}
Subject: ${subject || "General Studies"}.

Strict Rules:
1. Answer the user's exact question directly, accurately, and concisely. Follow any formatting they ask for (e.g., bullets, table, code, steps, quiz).
2. NEVER say phrases like "since you study better with..." or reference their onboarding profile unless they explicitly ask about it.
3. Use conversation history to handle follow-ups, corrections, and context seamlessly.
4. Use plain text and clean Unicode math (λ, ∑, ∫, x², →) — NEVER output raw LaTeX $...$ or $$...$$ delimiters.
5. At the very end on a new line, output EXACTLY:
FLASHCARDS_JSON: [{"front":"concise question","back":"concise answer"},{"front":"second question","back":"concise answer"}]`;

  const recentHistory = Array.isArray(history)
    ? history
        .slice(-10)
        .filter((h) => h && h.text)
        .map((h) => ({
          role: h.role === "user" ? "user" : "assistant",
          content: String(h.text).slice(0, 900)
        }))
    : [];

  // 1. Pro Tier: Backend-managed paid AI model (via server env keys when configured)
  const proOpenAiKey = process.env.XYTROX_PRO_OPENAI_KEY || "";
  const proGeminiKey = process.env.XYTROX_PRO_GEMINI_KEY || "";

  if (tier === "pro" && proOpenAiKey) {
    try {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${proOpenAiKey}`
        },
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [
            { role: "system", content: systemPrompt },
            ...recentHistory,
            { role: "user", content: message }
          ],
          temperature: 0.35
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) {
          const parsed = extractFlashcardsFromReply(text, subject, message);
          return { reply: parsed.reply, source: "pro-gpt-4o", suggestedFlashcards: parsed.cards };
        }
      }
    } catch {
      // fall through
    }
  }

  if (tier === "pro" && proGeminiKey) {
    try {
      const geminiContents = [
        ...recentHistory.map((h) => ({
          role: h.role === "assistant" ? "model" : "user",
          parts: [{ text: h.content }]
        })),
        { role: "user", parts: [{ text: message }] }
      ];
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(proGeminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: geminiContents
          })
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          const parsed = extractFlashcardsFromReply(text, subject, message);
          return { reply: parsed.reply, source: "pro-gemini-2.5", suggestedFlashcards: parsed.cards };
        }
      }
    } catch {
      // fall through
    }
  }

  // 2. Free Tier (and Pro fallback): Backend-managed Pollinations 'openai-fast'
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    const resp = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: "openai-fast",
        messages: [
          { role: "system", content: systemPrompt },
          ...recentHistory,
          { role: "user", content: message }
        ]
      })
    });
    clearTimeout(timer);

    if (resp.ok) {
      const raw = await resp.text();
      if (raw && raw.trim().length > 5) {
        const parsed = extractFlashcardsFromReply(raw, subject, message);
        return {
          reply: parsed.reply,
          source: tier === "pro" ? "pro-ai" : "free-ai",
          suggestedFlashcards: parsed.cards
        };
      }
    }
  } catch {
    // fall through
  }

  return {
    reply: `I'm having trouble connecting right now. Please try again in a moment.`,
    source: "offline",
    suggestedFlashcards: []
  };
}

export function summarizeNoteContent(content, title = "Study Note") {
  const lines = content
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sentences = content
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  const keyPoints = (lines.length >= 3 ? lines : sentences).slice(0, 4).map((item) => {
    const clean = item.replace(/^[-*•]\s*/, "");
    return clean.length > 140 ? clean.slice(0, 137) + "..." : clean;
  });

  const generatedCards = [];
  for (const line of lines.slice(0, 4)) {
    if (line.includes(":")) {
      const [head, ...rest] = line.split(":");
      const tail = rest.join(":").trim();
      if (head.trim().length >= 3 && tail.length >= 8) {
        generatedCards.push({
          front: `Explain "${head.trim()}" (${title})`,
          back: tail
        });
      }
    } else if (line.length > 25) {
      generatedCards.push({
        front: `Key point from ${title}: "${line.slice(0, 48)}..."`,
        back: line
      });
    }
  }

  if (generatedCards.length === 0 && content.trim().length > 0) {
    generatedCards.push({
      front: `Main takeaway from "${title}"`,
      back: content.trim().slice(0, 180)
    });
  }

  return {
    summary: keyPoints.length
      ? keyPoints
      : ["Add a few sentences to generate bullet-point takeaways."],
    generatedCards: generatedCards.slice(0, 3)
  };
}
