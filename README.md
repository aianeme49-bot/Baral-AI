**[বড়াল AI](https://baral-ai-pink.vercel.app/)**

# বড়াল AI — Backend Router

Baral AI-এর পেছনের অংশ (backend)। মানুষ প্রশ্ন করলে এই Router একে একে
চারটা free AI সেবা চেষ্টা করে — একটা ব্যস্ত বা সীমায় পৌঁছালে পরেরটা
নিজে থেকে চলবে, মানুষ টেরই পাবে না।

```
[বড়াল AI UI] ──▶ [POST /api/chat] ──▶ [Router / Policy]
                                          │
                       ┌──────────────────┼──────────────────┐
                       ▼                  ▼                  ▼
                   [Gemini]           [Gemma]             [Groq] ──▶ [OpenRouter]
                   (Primary)     (একই Google key)       (Fast/Alt)    (Fallback)
```

## কোন কোন model (free)

| ধাপ | সেবা | Model (default) | Key |
|---|---|---|---|
| 1 | Gemini | `gemini-3.5-flash-lite` | `GEMINI_API_KEY` |
| 2 | Gemma | `gemma-4-31b-it` | একই `GEMINI_API_KEY` |
| 3 | Groq | `openai/gpt-oss-120b` | `GROQ_API_KEY` |
| 4 | OpenRouter | `google/gemma-4-31b-it:free` | `OPENROUTER_API_KEY` |

Model বদলাতে চাইলে Vercel-এ `GEMINI_MODEL`, `GEMMA_MODEL`, `GROQ_MODEL`,
`OPENROUTER_MODEL` নামে Environment Variable বসালেই হবে — code বদলাতে হবে না।
Free model-এর নাম/সীমা সময়ে সময়ে বদলায়, তাই এই ব্যবস্থা রাখা হয়েছে।

## Vercel-এ deploy করা (free)

1. [vercel.com](https://vercel.com)-এ ঢুকে **Add New → Project** চাপো।
2. এই `baral-ai-router` ফোল্ডারটা upload করো (বা GitHub-এ রেখে import করো)।
   Framework Preset: **Other**। Build command লাগবে না।
3. Deploy হওয়ার আগে (বা পরে) **Settings → Environment Variables**-এ গিয়ে
   তিনটা key বসাও:
   - `GEMINI_API_KEY` — Google AI Studio থেকে পাওয়া key
   - `GROQ_API_KEY` — Groq থেকে পাওয়া key
   - `OPENROUTER_API_KEY` — OpenRouter থেকে পাওয়া key
4. Key বসানোর পর **Deployments → Redeploy** করো (key কার্যকর হতে redeploy লাগে)।
5. Deploy হলে একটা ঠিকানা পাবে, যেমন `https://baral-ai-router.vercel.app` —
   ওটা খুললেই পরীক্ষা পেজ আসবে, সেখানে কথা বলে দেখতে পারবে।

## পরীক্ষা করা (test)

- ব্রাউজারে `https://তোমার-ঠিকানা.vercel.app/api/chat` খুললে health তথ্য দেখাবে:
  কোন সেবা configured আছে কি নেই (key দেখাবে না, শুধু হ্যাঁ/না)।
- পরীক্ষা পেজে জিজ্ঞেস করো: `তুমি কে`, `কে তৈরি করেছে`, `vat khaba`,
  `মুই বরিশাল থাইকা কইতাছি` — উত্তর ঠিক আসে কিনা দেখো।
- উত্তরের নিচে ছোট করে লেখা থাকবে কোন সেবা উত্তর দিল (gemini/gemma/groq/openrouter)।

নিজের কম্পিউটারে logic পরীক্ষা (আসল key ছাড়াই, mock দিয়ে):

```bash
node test/router.test.mjs
```

## API ব্যবহার

```
POST /api/chat
Content-Type: application/json

{ "message": "তুমি কে" }
```
অথবা আগের কথা সহ:
```json
{ "messages": [
  { "role": "user", "content": "আমার নাম শিমুল" },
  { "role": "assistant", "content": "বাহ, শিমুল!" },
  { "role": "user", "content": "আমার নাম কী বললাম?" }
] }
```

উত্তর:
```json
{ "reply": "...", "provider": "gemini", "model": "gemini-3.5-flash-lite" }
```

## নিরাপত্তা (Security) — খুব জরুরি

- **API key কখনো কারো সঙ্গে share কোরো না** — চ্যাটে, screenshot-এ, code-এ, কোথাও না।
- Key শুধু Vercel-এর **Environment Variables**-এ থাকবে। পেজের ভিতরে (browser-এ)
  key রাখলে যে কেউ দেখে নিতে পারবে — এই project-এ key server-এই থাকে।
- Key ফাঁস হয়ে গেছে মনে হলে সেই সেবার সাইটে গিয়ে key মুছে নতুন key বানাও,
  তারপর Vercel-এ নতুনটা বসিয়ে redeploy করো।
- `.env` ফাইল কখনো GitHub-এ তুলবে না (`.gitignore`-এ বাদ দেওয়া আছে)।

---

## English summary

Deploy-ready Vercel project for the Baral AI backend router.
`POST /api/chat` tries Gemini → Gemma (same Google key) → Groq → OpenRouter,
falling through automatically on rate limits (429), timeouts, or 5xx errors.
Keys live only in Vercel Environment Variables (`GEMINI_API_KEY`, `GROQ_API_KEY`,
`OPENROUTER_API_KEY`); model names are overridable via `*_MODEL` env vars.
Deploy: import the folder into Vercel (Framework: Other, no build command),
add the three keys under Settings → Environment Variables, redeploy, then open
the site to use the built-in Bengali test page. `GET /api/chat` returns health JSON.
Never share API keys anywhere.
# বড়াল AI (Baral AI 1.0)

**[বড়াল AI](https://baral-ai-pink.vercel.app/)** — শিমুল বড়ালের তৈরি বাংলা ভাষার AI সহকারী। বাংলাদেশের আঞ্চলিক ভাষায় কথা বলে।

- 🌐 লাইভ ওয়েবসাইট: [বড়াল AI](https://baral-ai-pink.vercel.app/)
- 👨‍💻 নির্মাতা: শিমুল বড়াল (Shimul Baral)
- ✨ বৈশিষ্ট্য: আঞ্চলিক ভাষা, Banglish, ব্যাকরণ, কবিতা

---

