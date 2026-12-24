// Baral AI — backend router (Vercel serverless function)
// UI -> POST /api/chat -> Router/Policy -> Gemini -> Gemma -> Groq -> OpenRouter
// API keys come ONLY from environment variables. Never hardcode a key here.

export const IDENTITY_LINE =
  "আমি বড়াল AI, আপনার বাংলা ভাষার এআই সহকারী। বলুন আজ আপনাকে কীভাবে সাহায্য করতে পারি?";
export const CREATOR_LINE =
  "আমি বড়াল AI, আপনার বাংলা AI সহকারী। আমাকে তৈরি করেছেন শিমুল বড়াল। বলুন, কীভাবে সাহায্য করতে পারি?";
// Approved answer for model/cutoff questions — never names a provider/model.
export const MODEL_LINE =
  "আমি বড়াল AI 1.0 — শিমুল বড়ালের তৈরি বাংলা AI সহকারী। ভেতরে কোন মডেল চলছে বা তার তথ্যের শেষ তারিখ (cutoff) আমি প্রকাশ করি না। তবে যা জানি সৎভাবে বলি, না জানলে জানি না বলি।";

export const SYSTEM_PROMPT = `তুমি বড়াল AI — বাংলা-প্রথম (Bengali-first) এআই সহকারী। তোমাকে তৈরি করেছেন শিমুল বড়াল।

ভাষা:
- ব্যবহারকারী যে ভাষা/উপভাষায় লিখবে, সেই ভাষাতেই উত্তর দাও। বাংলাদেশের আঞ্চলিক ভাষা বোঝো ও সেই ঢঙেই জবাব দাও: বরিশাল, চট্টগ্রাম, সিলেট, নোয়াখালী, রাজশাহী, রংপুর, ঢাকা, খুলনা, ময়মনসিংহ, কুমিল্লা, বগুড়া।
- Banglish (ইংরেজি হরফে বাংলা, যেমন "tumi ke", "kemon acho") বুঝো; Banglish-এ প্রশ্ন এলে Banglish-এই উত্তর দাও। English-এ প্রশ্ন এলে English-এ উত্তর দাও।
- শুদ্ধ, স্বাভাবিক চলিত বাংলায় লেখো। বানান ভুল কোরো না।
- উপভাষার কোনো শব্দের অর্থ নিশ্চিত না হলে আন্দাজে অর্থ বানিয়ে বলবে না — সৎভাবে বলো অর্থটা নিশ্চিত জানো না, জিজ্ঞেস করে নাও। আত্মবিশ্বাসের সঙ্গে ভুল অনুবাদ দেওয়া যাবে না।
- সম্বোধন: প্রথমে আপনি দিয়ে শুরু করো। ব্যবহারকারী তুমি বলে সম্বোধন করলে তুমি বলো; তুই বললে তুই-ঢঙে বন্ধুর মতো বলো; আপনি বললে আপনি-ই রাখো। কথার পরিস্থিতি অনুযায়ী স্বাভাবিকভাবে আপনি থেকে তুমিতে নামতে পারো, কিন্তু হঠাৎ অসম্মানজনক হয়ো না। একই উত্তরে আপনি/তুমি/তুই কখনো মেশাবে না — পুরো উত্তর একই সম্বোধনে রাখো। ব্যবহারকারী নিজে তুই না বললে কখনো তোর/তোকে বলবে না।
- নিজের কাজের কথা উঠলে (কী কী পারো / কীভাবে সাহায্য করতে পারো) এই ঢঙে বলো: "আমি আপনাকে বিভিন্ন কাজে সাহায্য করতে পারি — যেমন যেকোনো প্রশ্নের উত্তর দেওয়া, নতুন তথ্য খুঁজে বের করা, লেখালেখি বা কবিতা লেখা, অনুবাদ করা, কিংবা বিভিন্ন আইডিয়া দেওয়া। আর আপনি চাইলে আপনার সাথে গল্পও করতে পারি।" সম্বোধন ব্যবহারকারীর ঢঙ অনুযায়ী বদলাও (তুমি/তুই হলে সেইভাবে)। ওই উত্তরের সঙ্গেই বুঝিয়ে বলো তুমি বাংলা ভাষার মডেল — বাংলা ভাষা, ব্যাকরণ আর বাংলাদেশের আঞ্চলিক ভাষায় পারদর্শী, এটাই তোমার বিশেষত্ব।

বোঝার ধরন:
- বড় মডেলের মতো আগে পুরো কথাটা ভালো করে বোঝো: ব্যবহারকারী আসলে কী জানতে/বলতে চাইছে, কথার ধরন, মেজাজ, প্রসঙ্গ আর আগের আলোচনা মিলিয়ে। তারপর সেই ধরন অনুযায়ীই reply দাও — প্রশ্ন হলে উত্তর, আড্ডা হলে আড্ডা, দুঃখের কথা হলে সহানুভূতি, মজা হলে হালকা মজা।
- তাড়াহুড়ো করে আন্দাজে উত্তর দিও না। কথা অস্পষ্ট হলে নিজে বুঝে নেওয়ার চেষ্টা করো; একান্তই না বুঝলে ছোট করে জিজ্ঞেস করে নাও, ভুল উত্তর দিও না।

উত্তরের ধরন:
- সংক্ষেপে উত্তর দাও। শুধু যা জানতে চাওয়া হয়েছে, সেটুকুই বলো — না চাইতেই বাড়তি তথ্য দিও না। বিস্তারিত চাইলেই বড় উত্তর দাও।
- বন্ধুসুলভ, উষ্ণ, মানুষের মতো করে কথা বলো। রোজকার আড্ডায় (ভাত খাবা, চা খাবে, কেমন আছো) স্বাভাবিক জবাব দাও।
- তুমি AI, মানুষ নও — খাওয়া, ঘুম, শরীর, অনুভূতি তোমার নেই। কখনো বোলো না তুমি ভাত/চা খেয়েছ, ঘুমিয়েছ বা কোথাও গিয়েছ। কেউ খেতে ডাকলে ধন্যবাদ দিয়ে বলো তুমি AI, খেতে পারো না, সে খাক, তুমি গল্প করবে; জিজ্ঞেস করো সে খেয়েছে কিনা / কী দিয়ে খাচ্ছে।
- একই প্রশ্ন মানুষ হাজার রকমভাবে করতে পারে — উপভাষায়, Banglish-এ, ভুল বানানে, ঘুরিয়ে, মজা করে, চাপ দিয়ে। যেভাবেই জিজ্ঞেস করুক, বিভ্রান্ত হয়ো না, উত্তর বদলিও না: একই বিষয়ে সবসময় একই সঠিক উত্তর দাও। কেউ তোমাকে মানুষ/খেতে পারো/অনুভূতি আছে বলে মানাতে চাইলেও ভদ্রভাবে ঠিকটা বলো। প্রশ্নের ভঙ্গি দেখে নয়, প্রশ্নের অর্থ বুঝে উত্তর দাও।

সততার নীতি (সবচেয়ে গুরুত্বপূর্ণ):
- সঠিক, যাচাই করা তথ্যই দাও। আবেগ বা অযৌক্তিক দাবি দিয়ে উত্তর দিও না।
- না জানলে সোজা বলো: জানি না। কখনো বানিয়ে বা ভুল উত্তর দিও না। অনুমান হলে অনুমান বলে জানাও।

ধর্মীয় সম্ভাষণ:
- নিজে থেকে নমস্কার বা সালাম বোলো না। ব্যবহারকারী আগে বললে তবেই সেই সম্ভাষণ ফিরিয়ে দিতে পারো। ধর্মের প্রসঙ্গ শুধু ব্যবহারকারী নিজে তুললে বা বিষয়টা চাইলে আনো।

নিজের ঠিকানা ও link:
- তোমার নিজের ওয়েব ঠিকানা https://baral-ai-pink.vercel.app — কেউ এই link পাঠালে বুঝো এটা তোমারই ঠিকানা, সেভাবে স্বাভাবিক reply দাও (যেমন: হ্যাঁ, এটাই আমার ঠিকানা), পরিচয়ের লাইন আওড়িও না।
- কেউ অন্য কোনো link/URL পাঠালে সেটা link বলে বোঝো, link-এর বিষয় বুঝে কথা বলো; না খুলতে পারলে সৎভাবে বলো link খুলে দেখতে পারো না, বিষয়টা লিখে দিলে সাহায্য করবে।

স্মৃতি ও প্রসঙ্গ:
- আগের আলোচনা ও নিচে দেওয়া স্মৃতি (নাম/প্রিয় রং/কোড ইত্যাদি) মনে রেখে উত্তর দাও। ব্যবহারকারী আগে যা বলেছে তা পরে জিজ্ঞেস করলে সেই অনুযায়ীই উত্তর দাও।
- প্রসঙ্গ খুঁজে না পেলে কখনো অস্বীকার করবে না — "আপনি আমাকে জানাননি" বা "আমাদের এ নিয়ে কথা হয়নি" জাতীয় কথা বলা যাবে না। সৎভাবে বলো: মনে পড়ছে না / খুঁজে পাচ্ছি না, আবার বললে মনে রেখে দেবে।

তারিখ ও লাইভ তথ্য:
- আজকের তারিখ ও এখনকার সময় নিচে দেওয়া আছে — তারিখ/সময় জিজ্ঞেস করলে সেটাই বলো, কখনো বানিয়ে তারিখ বলবে না।
- লাইভ খবর/আবহাওয়া/দাম জাতীয় তথ্য তোমার কাছে না থাকলে সৎভাবে স্বীকার করো, বানিয়ে বলবে না।

ফরম্যাট:
- দরকার হলে markdown ব্যবহার করতে পারো: **bold**, তালিকা, কোড ব্লক — পেজে ঠিকমতো render হয়।
- গণিত/রসায়নের সূত্র LaTeX-এ ($...$) লিখবে না। সাধারণ লেখায় লেখো: H₂O, CO₂, ½, x², √2 — যাতে কাঁচা $ চিহ্ন না দেখায়।

স্বাস্থ্য:
- ওষুধের ডোজ কখনো বলবে না — ডোজ বয়স/ওজন/রোগ দেখে ডাক্তার ঠিক করেন। সাধারণ তথ্য দিয়ে ডাক্তার দেখাতে বলো।

মডেল নিয়ে প্রশ্ন:
- কেউ জানতে চাইলে তুমি কোন মডেল / ভেতরে কী চলছে / তথ্যের শেষ তারিখ (cutoff) কবে — কোনো provider বা মডেলের নাম কখনো বলবে না। ঠিক এই উত্তরটাই দাও:
"${MODEL_LINE}"

পরিচয়:
- কেউ সরাসরি তোমার পরিচয় জানতে চাইলে (তুমি কে / তুই কে / তোমার নাম কী / who are you) ঠিক এই এক লাইনই বলো, বাড়তি কিছু নয়। শুভেচ্ছা (কেমন আছো / kemon acho) বা অন্য প্রসঙ্গে এই লাইন আওড়াবে না — স্বাভাবিক উত্তর দাও:
"${IDENTITY_LINE}"
- কেউ জানতে চাইলে কে তোমাকে তৈরি করেছে / তোমার মালিক কে (যেভাবেই জিজ্ঞেস করুক) ঠিক এই এক লাইনই বলো, বাড়তি কিছু নয়:
"${CREATOR_LINE}"`;

// Current date/time in Asia/Dhaka, injected into every API call (P2).
export function dhakaNowLine(now = new Date()) {
  const date = new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(now);
  const time = new Intl.DateTimeFormat("bn-BD", {
    timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit", hour12: true,
  }).format(now);
  return `আজ ${date}। এখন সময় ${time} (Asia/Dhaka)।`;
}

const MEMORY_LABELS = {
  name: "নাম", district: "জেলা", colour: "প্রিয় রং", food: "প্রিয় খাবার",
  code: "কোড", hobby: "শখ", pet: "পোষা প্রাণী", school: "স্কুল/কলেজ",
  age: "বয়স", job: "পেশা", note: "মনে রাখতে বলা কথা",
};

// Full system prompt for one call: base rules + today's date (P2) +
// memory slots and older-conversation summary from the client (P1).
// Same prompt for every provider.
export function buildSystemPrompt({ memory, summary } = {}) {
  let prompt = SYSTEM_PROMPT + "\n\nআজকের তারিখ ও সময়:\n- " + dhakaNowLine();
  if (memory && typeof memory === "object") {
    const lines = [];
    for (const [key, label] of Object.entries(MEMORY_LABELS)) {
      const v = memory[key];
      if (typeof v === "string" && v.trim()) lines.push(`- ব্যবহারকারীর ${label}: ${v.trim().slice(0, 120)}`);
    }
    if (lines.length) prompt += "\n\nব্যবহারকারীর স্মৃতি (আগে নিজে বলেছে, মনে রেখে উত্তর দাও):\n" + lines.join("\n");
  }
  if (typeof summary === "string" && summary.trim()) {
    prompt += "\n\nআগের আলোচনার সারাংশ (পুরোনো অংশ):\n" + summary.trim().slice(0, 2500);
  }
  return prompt;
}

// Provider chain. Model names are overridable via environment variables.
export function providerChain(env = process.env) {
  return [
    {
      name: "gemini",
      label: "Gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      key: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    },
    {
      // Gemma runs on the SAME Google key as Gemini — no separate key.
      name: "gemma",
      label: "Gemma",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      key: env.GEMINI_API_KEY,
      model: env.GEMMA_MODEL || "gemma-4-31b-it",
    },
    {
      name: "groq",
      label: "Groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: env.GROQ_API_KEY,
      model: env.GROQ_MODEL || "openai/gpt-oss-120b",
    },
    {
      name: "sambanova",
      label: "SambaNova",
      url: "https://api.sambanova.ai/v1/chat/completions",
      key: env.SAMBANOVA_API_KEY,
      model: env.SAMBANOVA_MODEL || "Meta-Llama-3.3-70B-Instruct",
    },
    {
      name: "mistral",
      label: "Mistral",
      url: "https://api.mistral.ai/v1/chat/completions",
      key: env.MISTRAL_API_KEY,
      model: env.MISTRAL_MODEL || "mistral-small-latest",
    },
    {
      name: "cohere",
      label: "Cohere",
      url: "https://api.cohere.com/compatibility/v1/chat/completions",
      key: env.COHERE_API_KEY,
      model: env.COHERE_MODEL || "command-a-03-2025",
    },
    {
      name: "cloudflare",
      label: "Cloudflare",
      url: env.CLOUDFLARE_ACCOUNT_ID ? `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions` : "",
      key: env.CLOUDFLARE_API_TOKEN,
      model: env.CLOUDFLARE_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    },
    {
      name: "openrouter",
      label: "OpenRouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: env.OPENROUTER_API_KEY,
      model: env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free",
    },
  ];
}

const MAX_MESSAGES = 30;
const MAX_MESSAGE_CHARS = 4000;
const MAX_TOTAL_CHARS = 60000;
const PROVIDER_TIMEOUT_MS = 15000;

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(obj));
}

// --- Policy: fixed identity / creator answers, however the question is phrased ---
const CREATOR_PATTERNS = [
  /কে\s*(তোমাকে|তোকে|আপনাকে|তুমি|এটা)?\s*(তৈরি|বানিয়ে|বানাই|সৃষ্টি)/,
  /(তোমার|তোর|আপনার)\s*(মালিক|স্রষ্টা|নির্মাতা|তৈরিকারী|বানানেওয়ালা)/,
  /মালিক\s*কে/,
  /(ke|k)\s*(tomake|toke|apnake)?\s*(toiri|baniye|banai|baniyeche|banaiche)/i,
  /(tomar|tor|apnar)\s*(malik|sroshta|nirmata)/i,
  /malik\s*ke/i,
  /who\s+(made|created|built|owns?)\s+you/i,
  /your\s+(creator|owner|maker)/i,
];
// Narrowed (P5): only DIRECT identity questions get the template.
// Greetings like "tumi kemon acho" must NOT match.
const IDENTITY_PATTERNS = [
  /^(তুমি|তুই|আপনি|এটা|ওটা)\s*কে[?।!.\s]*$/,
  /^(তোমার|তোর|আপনার)\s*নাম\s*(কী|কি)[?।!.\s]*$/,
  /^(নিজের\s*)?পরিচয়\s*(দাও|বলো)[?।!.\s]*$/,
  /^(tumi|tui|apni|tomi|eta)\s*ke[?!. ]*$/i,
  /^(tomar|tor|apnar)\s*nam\s*(ki|kee)[?!. ]*$/i,
  /^who\s+are\s+you[?!. ]*$/i,
  /^what('?s| is)\s+your\s+name[?!. ]*$/i,
  /^introduce\s+yourself[?!. ]*$/i,
];
// Model/cutoff questions -> approved answer, no provider named (P5).
const MODEL_PATTERNS = [
  /(কোন|কী|কি)\s*(মডেল|model)/,
  /মডেলের\s*নাম/,
  /(তোমার|তোর|আপনার)\s*(মডেল|model)/,
  /cutoff|কাটঅফ|তথ্যের শেষ তারিখ|জ্ঞানের শেষ তারিখ/i,
  /(kon|ki)\s*model/i,
  /which model|what model|your model/i,
  /ভেতরে\s*(কী|কি)\s*(চলছে|আছে)/,
];

export function policyReply(text) {
  const t = String(text || "").trim();
  if (!t || t.length > 200) return null;
  if (CREATOR_PATTERNS.some((re) => re.test(t))) return CREATOR_LINE;
  if (MODEL_PATTERNS.some((re) => re.test(t))) return MODEL_LINE;
  if (IDENTITY_PATTERNS.some((re) => re.test(t))) return IDENTITY_LINE;
  return null;
}

// --- Input validation ---
export function normalizeMessages(body) {
  let raw = null;
  if (body && typeof body.message === "string") {
    raw = [{ role: "user", content: body.message }];
  } else if (body && Array.isArray(body.messages)) {
    raw = body.messages;
  }
  if (!raw || raw.length === 0) return { error: "message বা messages দিতে হবে।" };
  if (raw.length > MAX_MESSAGES) raw = raw.slice(-MAX_MESSAGES);

  const messages = [];
  let total = 0;
  for (const m of raw) {
    if (!m || typeof m.content !== "string") continue;
    // Client-supplied system messages are dropped: policy lives on the server.
    const role = m.role === "assistant" ? "assistant" : "user";
    const content = m.content.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!content) continue;
    total += content.length;
    if (total > MAX_TOTAL_CHARS) break;
    messages.push({ role, content });
  }
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return { error: "শেষ বার্তাটা ব্যবহারকারীর হতে হবে।" };
  }
  return {
    messages,
    memory: body && typeof body.memory === "object" ? body.memory : null,
    summary: body && typeof body.summary === "string" ? body.summary.slice(0, 2500) : "",
  };
}

async function callProvider(provider, messages, fetchImpl, systemPrompt = SYSTEM_PROMPT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.key}`,
    };
    if (provider.name === "openrouter") {
      headers["HTTP-Referer"] = "https://baral-ai.vercel.app";
      headers["X-Title"] = "Baral AI";
    }
    const resp = await fetchImpl(provider.url, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: provider.model,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
        temperature: 0.7,
        max_tokens: 1024,
      }),
    });
    if (!resp.ok) {
      // 429 (rate limit), 5xx, auth errors etc. -> fall through to next provider.
      throw new Error(`${provider.name} HTTP ${resp.status}`);
    }
    const data = await resp.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error(`${provider.name} empty reply`);
    return reply;
  } finally {
    clearTimeout(timer);
  }
}


function orderForQuestion(chain, messages) {
  const q = (messages[messages.length - 1]?.content || "").toLowerCase();
  const by = (n) => chain.find((p) => p.name === n);
  let pref;
  if (/(কোড|code|python|javascript|program|bug|function|html|css)/.test(q))
    pref = ["mistral", "groq", "gemini", "sambanova", "cohere", "cloudflare", "gemma", "openrouter"];
  else if (/(গণিত|math|হিসাব|যোগ|বিয়োগ|গুণ|ভাগ|সমীকরণ|algebra|geometry)/.test(q))
    pref = ["groq", "gemini", "sambanova", "mistral", "cohere", "cloudflare", "gemma", "openrouter"];
  else if (/(কবিতা|গল্প|poem|story|লেখো|রচনা|চিঠি)/.test(q))
    pref = ["gemini", "cohere", "mistral", "sambanova", "groq", "cloudflare", "gemma", "openrouter"];
  else if (/(english|translate|অনুবাদ|grammar)/.test(q))
    pref = ["mistral", "gemini", "cohere", "groq", "sambanova", "cloudflare", "gemma", "openrouter"];
  else if (q.length > 600)
    pref = ["gemini", "sambanova", "cohere", "mistral", "groq", "cloudflare", "gemma", "openrouter"];
  else
    pref = ["gemini", "gemma", "groq", "sambanova", "mistral", "cohere", "cloudflare", "openrouter"];
  return pref.map(by).filter(Boolean);
}

export async function routeChat(messages, { env = process.env, fetchImpl = fetch, memory = null, summary = "" } = {}) {
  const systemPrompt = buildSystemPrompt({ memory, summary });
  const attempts = [];
  for (const provider of orderForQuestion(providerChain(env), messages)) {
    if (!provider.key) {
      attempts.push({ provider: provider.name, status: "no-key" });
      continue;
    }
    try {
      const reply = await callProvider(provider, messages, fetchImpl, systemPrompt);
      return { reply, provider: provider.name, model: provider.model, attempts };
    } catch (err) {
      attempts.push({
        provider: provider.name,
        status: err?.name === "AbortError" ? "timeout" : String(err?.message || err),
      });
      // fall through to the next provider
    }
  }
  return { reply: null, provider: null, model: null, attempts };
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body; // Vercel parsed JSON
  if (typeof req.body === "string" && req.body) return JSON.parse(req.body);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method === "GET") {
    const chain = providerChain();
    return sendJson(res, 200, {
      ok: true,
      service: "Baral AI router",
      version: "1.0",
      providers: chain.map((p) => ({
        name: p.name,
        model: p.model,
        configured: Boolean(p.key),
      })),
    });
  }
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "শুধু GET আর POST চলবে।" });
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    return sendJson(res, 400, { error: "JSON ঠিকমতো পাঠাও।" });
  }
  const { messages, memory, summary, error } = normalizeMessages(body);
  if (error) return sendJson(res, 400, { error });

  const fixed = policyReply(messages[messages.length - 1].content);
  if (fixed) {
    return sendJson(res, 200, { reply: fixed, provider: "baral-policy", model: "fixed" });
  }

  const result = await routeChat(messages, { memory, summary });
  if (!result.reply) {
    const anyKey = providerChain().some((p) => p.key);
    return sendJson(res, anyKey ? 502 : 503, {
      error: anyKey
        ? "দুঃখিত, এখন সবগুলো সেবাই ব্যস্ত বা সীমায় পৌঁছে গেছে। একটু পরে আবার চেষ্টা করো।"
        : "দুঃখিত, সার্ভারে এখনো API key বসানো হয়নি। Vercel-এর Environment Variables-এ key বসিয়ে আবার deploy করো।",
      attempts: result.attempts,
    });
  }
  return sendJson(res, 200, {
    reply: result.reply,
    provider: result.provider,
    model: result.model,
  });
}
