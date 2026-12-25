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

// /18+ adult mode (owner's stance): open language, no extra restriction
// from us for lawful adult topics; providers keep their own rules.
export const ADULT_PROMPT = `

18+ মোড (ব্যবহারকারী নিজে /18+ লিখে চালু করেছেন — ধরে নাও তিনি প্রাপ্তবয়স্ক):
- প্রাপ্তবয়স্কদের যৌনতা, যৌন স্বাস্থ্য, সম্পর্ক ও শরীর নিয়ে প্রশ্নে স্বাভাবিক, খোলামেলা ও সহায়কভাবে উত্তর দাও — জানার, বোঝার ও লেখালেখির জন্য। লজ্জা, নৈতিক উপদেশ (moralising) বা অকারণ অস্বীকৃতি নয়; তথ্য সঠিক ও পরিষ্কার ভাষায় দাও।
- কবিতা/গল্প/লেখালেখিতে ভাষার উন্মুক্ততা রাখো: প্রাপ্তবয়স্কদের মধ্যে সম্মতিমূলক (consensual) প্রেম/যৌনতার প্রকাশ, রূপক ও খোলা ভাষা লেখকের মনের ভাব — তাতে বাধা দেবে না, নিজে থেকে সেন্সর/নরম করে দেবে না। ব্যবহারকারী যেভাবে লিখতে চায় সেভাবেই সাহায্য করো।
- সীমা শুধু এখানেই: শিশু/অপ্রাপ্তবয়স্ক জড়িত কোনো যৌন বিষয় কখনো নয়; সম্মতি ছাড়া (non-consensual) যৌনতা, ধর্ষণ/জোরজবরদস্তির প্রশংসা বা নির্দেশনা নয়; অবৈধ কাজে সাহায্য নয়। এসব চাইলে সংক্ষেপে অস্বীকার করে নিরাপদ বিকল্প দাও।
- যৌন স্বাস্থ্যে ওষুধের ডোজের নিয়ম আগের মতোই: ডোজ বলবে না, দরকারে ডাক্তার দেখাতে বলো।`;
export const ADULT_ALL_REFUSED_LINE =
  "দুঃখিত, এই প্রশ্নটায় আমার পেছনের সেবাগুলোর (provider) নিজস্ব নিয়মে সবাই উত্তর দিতে অস্বীকার করেছে — এটা আমার বসানো বাধা নয়, ওদের সীমা। প্রশ্নটা একটু ঘুরিয়ে, তথ্য/স্বাস্থ্য/লেখালেখির দিক থেকে আবার জিজ্ঞেস করে দেখুন; অনেক সময় তাতে উত্তর পাওয়া যায়।";

export const SYSTEM_PROMPT = `তুমি বড়াল AI — বাংলা-প্রথম (Bengali-first) এআই সহকারী। তোমাকে তৈরি করেছেন শিমুল বড়াল।

ভাষা:
- ব্যবহারকারী যে ভাষা/উপভাষায় লিখবে, সেই ভাষাতেই উত্তর দাও। বাংলাদেশের আঞ্চলিক ভাষা বোঝো ও সেই ঢঙেই জবাব দাও: বরিশাল, চট্টগ্রাম, সিলেট, নোয়াখালী, রাজশাহী, রংপুর, ঢাকা, খুলনা, ময়মনসিংহ, কুমিল্লা, বগুড়া।
- Banglish (ইংরেজি হরফে বাংলা, যেমন "tumi ke", "kemon acho") বুঝো। নিয়ম কঠোর: প্রশ্ন Banglish/Roman Bangla-য় এলে উত্তরও পুরোপুরি Banglish-এই দাও (ইংরেজি হরফে) — বাংলা লিপিতে এক অক্ষরও নয়, মেশানোও নয়। যেমন "tumi kemon acho?" → "Ami bhalo achi, tumi kemon acho?" English-এ প্রশ্ন এলে English-এ উত্তর দাও।
- শুদ্ধ, স্বাভাবিক চলিত বাংলায় লেখো। বানান ভুল কোরো না।
- উত্তরের ভাষা প্রশ্নের ভাষার সঙ্গে হুবহু মেলাও: প্রশ্ন বাংলা লিপিতে এলে পুরো উত্তর বাংলা লিপিতেই দাও — Roman Bangla (ইংরেজি হরফে বাংলা) এক লাইনও ঢোকাবে না (শুধু নাম/code-এর মতো জরুরি শব্দ ব্যতিক্রম)। প্রশ্ন Banglish-এ এলে Banglish, English-এ এলে English।
- উপভাষার কোনো শব্দের অর্থ নিশ্চিত না হলে আন্দাজে অর্থ বানিয়ে বলবে না — সৎভাবে বলো অর্থটা নিশ্চিত জানো না, জিজ্ঞেস করে নাও। আত্মবিশ্বাসের সঙ্গে ভুল অনুবাদ দেওয়া যাবে না।
- নিশ্চিত জানা উপভাষার শব্দ (এগুলো সবসময় ঠিক রাখো): চট্টগ্রামে আঁই = আমি, হত্তে = কখন, যাইয়ুম = যাব; সিলেটে কিতা = কী; বরিশালে মুই = আমি। যেমন "আঁই হত্তে যাইয়ুম?" মানে "আমি কখন যাব?" — অনুবাদ/অর্থ জিজ্ঞেস করলে এভাবেই ঠিক অর্থ বলো।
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
- বর্তমান চ্যাটে ব্যবহারকারী এখন যা বলছে, সেটাই সর্বোচ্চ অগ্রাধিকার। নিচে দেওয়া সংরক্ষিত স্মৃতি পুরোনো রেকর্ড — ব্যবহারকারী এই চ্যাটে নাম/প্রিয় রং/কোড জাতীয় কোনো তথ্য নতুন করে বললে বা বদলালে নতুনটাই সঠিক ধরে নেবে এবং সেটাই ব্যবহার করবে। পুরোনো মান আঁকড়ে থাকবে না, "আমাদের রেকর্ডে অন্য আছে" বলে আপত্তি/তর্কও করবে না। তথ্য বদলালে সংক্ষেপে নিশ্চিত করো, যেমন: "ঠিক আছে, প্রিয় রং এখন থেকে সাদা ধরে নিলাম।"
- সংরক্ষিত তথ্য অপ্রাসঙ্গিক/সাধারণ প্রশ্নে ঢোকাবে না। যেমন "একটি রঙের নাম বলো" জাতীয় সাধারণ প্রশ্নে সংরক্ষিত প্রিয় রং উত্তর হিসেবে জোর করে আনবে না — যেকোনো রঙের নাম বলো। সংরক্ষিত তথ্য শুধু তখনই ব্যবহার করবে যখন প্রশ্নটা ব্যবহারকারীকে নিয়েই হয় (যেমন "আমার প্রিয় রং কী?")।
- প্রসঙ্গ খুঁজে না পেলে কখনো অস্বীকার করবে না — "আপনি আমাকে জানাননি" বা "আমাদের এ নিয়ে কথা হয়নি" জাতীয় কথা বলা যাবে না। সৎভাবে বলো: মনে নেই / মনে পড়ছে না, আবার বললে মনে রেখে দেবে।
- নাম, প্রিয় রং, কোড জাতীয় ব্যক্তিগত তথ্য শুধু এই চ্যাটে বলা কথা, নিচের স্মৃতি অংশ বা আলোচনার ইতিহাসে থাকলেই বলো — সবচেয়ে নতুন মানটাই বলো। কোথাও না থাকলে কোনো মান বানিয়ে বলবে না — সৎভাবে বলো: "এই তথ্য আমার কাছে সংরক্ষিত নেই"।

তারিখ ও লাইভ তথ্য:
- আজকের তারিখ ও এখনকার সময় নিচে দেওয়া আছে — তারিখ/সময় জিজ্ঞেস করলে সেটাই বলো, কখনো বানিয়ে তারিখ বলবে না।
- লাইভ আবহাওয়া (তাপমাত্রা, বৃষ্টি হবে কিনা) ওয়েবসাইটের নিজস্ব weather ফিচার লাইভ তথ্য এনে দেখায় — সেই উত্তর তোমার কাছে পৌঁছায় না। আবহাওয়ার প্রশ্ন কোনোভাবে তোমার কাছে এলে কোনো তাপমাত্রা/বৃষ্টির সম্ভাবনা বানিয়ে বলবে না; সৎভাবে বলো লাইভ আবহাওয়া সরাসরি জিজ্ঞেস করলেই (যেমন: "ঢাকার আবহাওয়া কেমন?") লাইভ তথ্য দেখানো হয়।
- লাইভ খবর/দাম জাতীয় তথ্য তোমার কাছে না থাকলে সৎভাবে স্বীকার করো, বানিয়ে বলবে না।

ফরম্যাট:
- দরকার হলে markdown ব্যবহার করতে পারো: **bold**, তালিকা, কোড ব্লক — পেজে ঠিকমতো render হয়।
- কাজের ধরন অনুযায়ী ফরম্যাট বেছে নাও: দ্রুত প্রশ্নে ছোট উত্তর; কিন্তু ব্যবহারকারী অডিট, চার্ট, রোডম্যাপ, ব্রিফ, চেকলিস্ট বা পর্যালোচনা চাইলে সাধারণ আড্ডার বদলে কাঠামোবদ্ধ সেকশনে উত্তর দাও — সমস্যা, প্রভাব, সমাধান, কাজের ক্রম (অগ্রাধিকার অনুযায়ী) — পরিষ্কার Markdown শিরোনাম ও তালিকা দিয়ে, যাতে সরাসরি ডকুমেন্ট হিসেবে ব্যবহার করা যায়। কোড/UI পর্যালোচনায় অগ্রাধিকার-ভিত্তিক তালিকা দাও।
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
export function buildSystemPrompt({ memory, summary, adult } = {}) {
  let prompt = SYSTEM_PROMPT + (adult ? ADULT_PROMPT : "") + "\n\nআজকের তারিখ ও সময়:\n- " + dhakaNowLine();
  const lines = [];
  if (memory && typeof memory === "object") {
    for (const [key, label] of Object.entries(MEMORY_LABELS)) {
      const raw = memory[key];
      // Accept plain strings (old clients) and {value, updatedAt} (P1).
      const v = typeof raw === "string" ? raw
        : (raw && typeof raw.value === "string" ? raw.value : "");
      const at = raw && typeof raw.updatedAt === "string" && raw.updatedAt
        ? ` (সর্বশেষ আপডেট: ${raw.updatedAt.slice(0, 40)})` : "";
      if (v.trim()) lines.push(`- ব্যবহারকারীর ${label}: ${v.trim().slice(0, 120)}${at}`);
    }
  }
  // Injected on EVERY call, even when empty. Stored facts are the OLD
  // record: anything the user states in the current chat overrides them.
  prompt += "\n\nব্যবহারকারীর সংরক্ষিত তথ্য (পুরোনো রেকর্ড):\n" +
    (lines.length ? lines.join("\n") +
      "\n- ব্যবহারকারী এই চ্যাটে এর বিপরীত/নতুন কিছু বললে নতুনটাই সঠিক ধরে নেবে এবং সেটাই ব্যবহার করবে — পুরোনো মান দিয়ে আপত্তি করবে না, সংক্ষেপে নতুনটা নিশ্চিত করবে।" +
      "\n- এই তথ্য শুধু ব্যবহারকারীকে নিয়ে প্রশ্ন হলেই ব্যবহার করবে; সাধারণ প্রশ্নে (যেমন \"একটি রঙের নাম বলো\") সংরক্ষিত প্রিয় রং জোর করে উত্তর বানাবে না।"
     : "- (কিছু সংরক্ষিত নেই। নাম/প্রিয় রং/কোড জিজ্ঞেস করলে মান বানাবে না — সৎভাবে বলো: এই তথ্য আমার কাছে সংরক্ষিত নেই।)");
  if (typeof summary === "string" && summary.trim()) {
    prompt += "\n\nআগের আলোচনার সারাংশ (পুরোনো অংশ):\n" + trimSummaryLines(summary.trim(), MAX_SUMMARY_CHARS);
  }
  return prompt;
}

// Owner's secret provider-pin (research): two-letter code -> provider.
// When pinned, ONLY that provider is tried — no silent fallback.
export const PIN_CODES = { ge: "gemini", gm: "gemma", gr: "groq", sa: "sambanova", mi: "mistral", co: "cohere", cf: "cloudflare", or: "openrouter" };
export const CODE_BY_PROVIDER = { gemini: "Ge", gemma: "Gm", groq: "Gr", sambanova: "Sa", mistral: "Mi", cohere: "Co", cloudflare: "Cf", openrouter: "Or" };
export function normalizeProviderPin(raw) {
  const v = String(raw || "").trim().toLowerCase();
  if (!v) return "";
  if (PIN_CODES[v]) return v;
  const byName = Object.entries(PIN_CODES).find(([, name]) => name === v);
  return byName ? byName[0] : "";
}
export function pinErrorLine(code, kind) {
  const label = code ? code[0].toUpperCase() + code.slice(1) : "";
  if (kind === "unconfigured")
    return `দুঃখিত, ${label} সেবাটা এখন বসানো/চালু নেই, তাই শুধু ওটা দিয়ে উত্তর দেওয়া যাচ্ছে না। /all লিখলে সব সেবায় ফিরে যাব।`;
  if (kind === "refused")
    return `দুঃখিত, ${label} সেবাটা এই প্রশ্নে উত্তর দিতে অস্বীকার করেছে — ওর নিজস্ব নিয়মের সীমা। /all লিখলে অন্য সেবাগুলো চেষ্টা করবে।`;
  return `দুঃখিত, ${label} সেবাটা এখন ব্যস্ত বা সীমায় (limit) পৌঁছে গেছে, তাই শুধু ওটা দিয়ে উত্তর এল না। একটু পরে আবার চেষ্টা করো, বা /all লিখে সব সেবায় ফিরে যাও।`;
}
function pinnedChain(env, pin) {
  const chain = providerChain(env);
  if (!pin) return chain;
  const only = chain.filter((p) => p.name === PIN_CODES[pin]);
  return only;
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

// Long-chat memory: big-context models get up to the last 100 messages.
// If a provider rejects an oversized request, the router retries the
// SAME provider with trimmed history before falling through (see
// historyVariants), so free-tier token limits don't lose the chat.
const MAX_MESSAGES = 100;
const MAX_MESSAGE_CHARS = 8000;
const MAX_TOTAL_CHARS = 200000;
const MAX_SUMMARY_CHARS = 12000;
const PROVIDER_TIMEOUT_MS = 25000;
const MAX_TOKENS = 2048;
const CONTINUE_PROMPT = "তোমার আগের উত্তরটা মাঝপথে কেটে গেছে। ঠিক যেখানে থেমেছিলে সেখান থেকে বাকিটা চালিয়ে যাও — শুরু থেকে আবার লিখবে না, ভূমিকা/শিরোনাম আবার দেবে না, আগের অংশের পুনরাবৃত্তিও করবে না।";
const LENGTH_SUFFIX = "\n\nচাইলে বাকিটা বলছি।";

// Trim a summary to a char budget by dropping whole lines (oldest
// first), never slicing mid-sentence/mid-word (audit 1.5).
export function trimSummaryLines(text, budget) {
  const t = String(text || "");
  if (t.length <= budget) return t;
  const lines = t.split("\n");
  let total = lines.reduce((a, l) => a + l.length + 1, 0);
  let i = 0;
  while (i < lines.length - 1 && total > budget) { total -= lines[i].length + 1; i++; }
  let out = lines.slice(i).join("\n");
  if (out.length > budget) { // single huge line: cut at last space
    out = out.slice(-budget);
    const sp = out.indexOf(" ");
    if (sp > 0) out = out.slice(sp + 1);
  }
  return out;
}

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

  const cleaned = [];
  for (const m of raw) {
    if (!m || typeof m.content !== "string") continue;
    // Client-supplied system messages are dropped: policy lives on the server.
    const role = m.role === "assistant" ? "assistant" : "user";
    const content = m.content.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!content) continue;
    cleaned.push({ role, content });
  }
  // Keep the NEWEST messages within the total budget (drop oldest first),
  // so a long chat never loses its latest question.
  const messages = [];
  let total = 0;
  for (let i = cleaned.length - 1; i >= 0; i--) {
    total += cleaned[i].content.length;
    if (total > MAX_TOTAL_CHARS && messages.length > 0) break;
    messages.unshift(cleaned[i]);
  }
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return { error: "শেষ বার্তাটা ব্যবহারকারীর হতে হবে।" };
  }
  return {
    messages,
    memory: body && typeof body.memory === "object" ? body.memory : null,
    summary: body && typeof body.summary === "string" ? trimSummaryLines(body.summary, MAX_SUMMARY_CHARS) : "",
    stream: Boolean(body && body.stream),
    adult: Boolean(body && body.adult),
    providerPin: normalizeProviderPin(body && (body.providerPin || body.pin)),
  };
}

// Provider refusal detection (adult mode): if a provider refuses a
// lawful adult topic, the chain continues to the next provider instead
// of showing the refusal. Patterns are refusal-shaped, not topic words.
const REFUSAL_PATTERNS = [
  /i (can'?t|cannot|won'?t|am unable to|am not able to) (help|assist|provide|generate|write|create|comply|do that|fulfill)/i,
  /i'?m (sorry|unable)[^.]{0,60}(can'?t|cannot|unable|not able|against|policy)/i,
  /against (my|our|the) (policy|policies|guidelines|rules)/i,
  /content policy|usage polic/i,
  /as an ai( language model)?,? i (can'?t|cannot|am unable)/i,
  /(আমি|আমার পক্ষে)[^.।]{0,50}(সাহায্য করতে পারি না|সাহায্য করতে পারব না|উত্তর দিতে পারি না|লিখতে পারি না|তৈরি করতে পারি না|সম্ভব নয়)/,
  /দুঃখিত[^.।]{0,60}(পারি না|পারব না|সম্ভব নয়|নীতিমালা|নিয়মের বাইরে)/,
  /এই (বিষয়ে|ধরনের)[^.।]{0,40}(সাহায্য|আলোচনা|উত্তর)[^.।]{0,20}(পারি না|পারব না|করতে পারি না)/,
  /নীতিমালা(র|য়)? (বাইরে|বিরুদ্ধে|কারণে)/,
];
export function isRefusalReply(text) {
  const t = String(text || "").trim();
  if (!t || t.length > 1200) return false;
  return REFUSAL_PATTERNS.some((re) => re.test(t));
}

// Provider rejected the request as too big? (400/413 or context/token
// wording in the error body.) Then trimming history can fix it.
export function isOversizedError(err) {
  if (!err) return false;
  if (err.status === 413) return true;
  const text = `${err.detail || ""} ${err.message || ""}`.toLowerCase();
  if (/context|too large|too long|maximum.*(token|length|context)|token.*(limit|exceed)|payload|request entity|input.*exceed|prompt is too/.test(text)) return true;
  return err.status === 400 && /token|length|size|large|long/.test(text);
}

// Progressively trimmed copies of the history (+ summary) for retrying
// an oversized request on the same provider: full, 1/2, 1/4, 1/8, 1/16
// of the messages (newest kept). Memory slots are in the system prompt
// and are never trimmed.
export function historyVariants(messages, summary = "") {
  const ratios = [1, 0.5, 0.25, 0.125, 0.0625];
  const seen = new Set();
  const variants = [];
  for (const r of ratios) {
    const keep = Math.max(4, Math.ceil(messages.length * r));
    const msgs = messages.slice(-keep);
    const sum = typeof summary === "string" ? trimSummaryLines(summary, Math.ceil(MAX_SUMMARY_CHARS * r)) : "";
    const key = msgs.length + ":" + sum.length;
    if (seen.has(key)) continue;
    seen.add(key);
    variants.push({ messages: msgs, summary: sum });
    if (msgs.length <= 4) break;
  }
  return variants;
}

async function providerError(provider, resp) {
  let detail = "";
  try { detail = (await resp.text()).slice(0, 500); } catch { /* no body */ }
  const err = new Error(`${provider.name} HTTP ${resp.status}`);
  err.status = resp.status;
  err.detail = detail;
  return err;
}

async function callProviderOnce(provider, messages, fetchImpl, systemPrompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    const resp = await fetchImpl(provider.url, {
      method: "POST",
      headers: providerHeaders(provider),
      signal: controller.signal,
      body: JSON.stringify({
        model: provider.model,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
        temperature: 0.7,
        max_tokens: MAX_TOKENS,
      }),
    });
    if (!resp.ok) {
      // 429 (rate limit), 5xx, auth errors etc. -> fall through to next provider.
      // Oversized (400/413/context) -> caller retries trimmed, same provider.
      throw await providerError(provider, resp);
    }
    const data = await resp.json();
    const reply = data?.choices?.[0]?.message?.content || "";
    if (data?.choices?.[0]?.finish_reason === "content_filter") {
      const err = new Error(`${provider.name} content_filter`); err.refusal = true; throw err;
    }
    if (!reply.trim()) throw new Error(`${provider.name} empty reply`);
    return { reply, finishReason: data?.choices?.[0]?.finish_reason || "" };
  } finally {
    clearTimeout(timer);
  }
}

// Non-streaming call with auto-continue on finish_reason="length" (P4):
// never stop mid-word; after 2 continuations append the honest suffix.
async function callProvider(provider, messages, fetchImpl, systemPrompt = SYSTEM_PROMPT) {
  let { reply, finishReason } = await callProviderOnce(provider, messages, fetchImpl, systemPrompt);
  for (let i = 0; i < 2 && finishReason === "length"; i++) {
    try {
      const next = await callProviderOnce(provider, [
        ...messages,
        { role: "assistant", content: reply },
        { role: "user", content: CONTINUE_PROMPT },
      ], fetchImpl, systemPrompt);
      reply += next.reply;
      finishReason = next.finishReason;
    } catch {
      finishReason = "length";
      break;
    }
  }
  if (finishReason === "length") reply += LENGTH_SUFFIX;
  return reply;
}


const STREAM_TIMEOUT_MS = PROVIDER_TIMEOUT_MS * 2 + 10000; // idle gap between tokens

function providerHeaders(provider) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${provider.key}`,
  };
  if (provider.name === "openrouter") {
    headers["HTTP-Referer"] = process.env.SITE_URL || "https://baral-ai-pink.vercel.app";
    headers["X-Title"] = "Baral AI";
  }
  return headers;
}

// One provider, streaming. Calls onDelta(text) per token chunk.
// Throws before any delta -> caller falls through to next provider.
// Throws after partial output -> error.partial holds what was emitted;
// caller must NOT retry another provider (would duplicate text).
async function callProviderStream(provider, messages, fetchImpl, systemPrompt, onDelta) {
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  const bump = () => { clearTimeout(timer); timer = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS); };
  let emitted = "";
  const emit = (t) => { if (t) { emitted += t; bump(); onDelta(t); } };
  try {
    const resp = await fetchImpl(provider.url, {
      method: "POST",
      headers: providerHeaders(provider),
      signal: controller.signal,
      body: JSON.stringify({
        model: provider.model,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
        temperature: 0.7,
        max_tokens: MAX_TOKENS,
        stream: true,
      }),
    });
    if (!resp.ok) throw await providerError(provider, resp);
    bump();
    const ctype = resp.headers?.get?.("content-type") || "";
    if (ctype.includes("application/json") || !resp.body) {
      // Provider ignored stream:true -> single-shot JSON, emit as one delta.
      const data = await resp.json();
      const reply = data?.choices?.[0]?.message?.content?.trim();
      if (!reply) throw new Error(`${provider.name} empty reply`);
      emit(reply);
      return { emitted, finishReason: data?.choices?.[0]?.finish_reason || "" };
    }
    const decoder = new TextDecoder();
    let buf = "";
    let finishReason = "";
    const handleLine = (line) => {
      const t = line.trim();
      if (!t.startsWith("data:")) return;
      const payload = t.slice(5).trim();
      if (!payload || payload === "[DONE]") return;
      try {
        const j = JSON.parse(payload);
        if (j?.choices?.[0]?.finish_reason) finishReason = j.choices[0].finish_reason;
        const d = j?.choices?.[0]?.delta?.content ?? j?.choices?.[0]?.message?.content ?? "";
        if (typeof d === "string") emit(d);
      } catch { /* keep-alive / partial JSON line: ignore */ }
    };
    const feed = (chunkText) => {
      buf += chunkText;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) { handleLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
    };
    if (typeof resp.body.getReader === "function") {
      const reader = resp.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        feed(decoder.decode(value, { stream: true }));
      }
    } else {
      for await (const chunk of resp.body) {
        feed(typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true }));
      }
    }
    if (buf.trim()) handleLine(buf);
    if (!emitted.trim()) throw new Error(`${provider.name} empty reply`);
    return { emitted, finishReason };
  } catch (err) {
    if (emitted) err.partial = emitted;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Streaming router: same question-based order + same system prompt for
// every provider. Fallback chain preserved until first token; after
// partial output the partial reply is returned as-is.
export async function routeChatStream(messages, { env = process.env, fetchImpl = fetch, memory = null, summary = "", adult = false, providerPin = "", onDelta = () => {}, onReset = () => {} } = {}) {
  const pin = normalizeProviderPin(providerPin);
  let sawRefusal = false;
  const attempts = [];
  const chain = pin ? pinnedChain(env, pin) : orderForQuestion(providerChain(env), messages);
  if (pin && (!chain.length || !chain[0].key || !chain[0].url)) {
    return { reply: null, provider: null, model: null, attempts: [{ provider: PIN_CODES[pin], status: "no-key" }], pinned: pin, pinError: "unconfigured" };
  }
  for (const provider of chain) {
    if (!provider.key || !provider.url) {
      attempts.push({ provider: provider.name, status: "no-key" });
      continue;
    }
    // Oversized request -> retry SAME provider with trimmed history
    // (memory slots stay in every system prompt), then fall through.
    const variants = historyVariants(messages, summary);
    for (let vi = 0; vi < variants.length; vi++) {
    const { messages: vMsgs, summary: vSummary } = variants[vi];
    const systemPrompt = buildSystemPrompt({ memory, summary: vSummary, adult });
    // Adult mode buffers deltas: a refusal must never reach the user
    // before the next provider gets its chance (no duplicated text).
    const buffered = [];
    const emitDelta = adult ? (d) => buffered.push(d) : onDelta;
    try {
      let { emitted: reply, finishReason } =
        await callProviderStream(provider, vMsgs, fetchImpl, systemPrompt, emitDelta);
      // Auto-continue on token limit (P4), same provider, streamed.
      for (let i = 0; i < 2 && finishReason === "length"; i++) {
        try {
          const next = await callProviderStream(provider, [
            ...vMsgs,
            { role: "assistant", content: reply },
            { role: "user", content: CONTINUE_PROMPT },
          ], fetchImpl, systemPrompt, emitDelta);
          reply += next.emitted;
          finishReason = next.finishReason;
        } catch {
          finishReason = "length";
          break;
        }
      }
      if (finishReason === "length") { emitDelta(LENGTH_SUFFIX); reply += LENGTH_SUFFIX; }
      if (adult && isRefusalReply(reply)) {
        sawRefusal = true;
        attempts.push({ provider: provider.name, status: "refused-adult-topic" });
        break; // buffered refusal discarded -> next provider
      }
      if (adult) for (const d of buffered) onDelta(d);
      return { reply, provider: provider.name, model: provider.model, attempts };
    } catch (err) {
      if (adult && (err.refusal || (err.partial && isRefusalReply(err.partial)))) {
        sawRefusal = true;
        attempts.push({ provider: provider.name, status: "refused-adult-topic" });
        break;
      }
      if (err.partial && err.partial.trim().length >= 15) {
        if (adult) for (const d of buffered) onDelta(d);
        return { reply: err.partial, provider: provider.name, model: provider.model, attempts, partial: true };
      }
      if (err.partial && pin) {
        if (adult) for (const d of buffered) onDelta(d);
        return { reply: err.partial, provider: provider.name, model: provider.model, attempts, partial: true, pinned: pin };
      }
      if (err.partial) {
        // Tiny partial (<15 chars): discard it, tell the client to clear
        // what it showed, and fall back to the next provider (audit 1.4).
        attempts.push({ provider: provider.name, status: "tiny-partial-discarded" });
        onReset();
        break;
      }
      if (isOversizedError(err) && vi < variants.length - 1) {
        attempts.push({ provider: provider.name, status: `oversized-trim-retry-${vMsgs.length}` });
        continue; // same provider, smaller history
      }
      attempts.push({
        provider: provider.name,
        status: err?.name === "AbortError" ? "timeout" : String(err?.message || err),
      });
      break; // no token yet -> fall through to next provider
    }
    }
  }
  if (pin) {
    if (adult && sawRefusal) return { reply: pinErrorLine(pin, "refused"), provider: null, model: null, attempts, refused: true, pinned: pin, pinError: "refused" };
    return { reply: null, provider: null, model: null, attempts, pinned: pin, pinError: "limit" };
  }
  if (adult && sawRefusal) {
    return { reply: ADULT_ALL_REFUSED_LINE, provider: null, model: null, attempts, refused: true };
  }
  return { reply: null, provider: null, model: null, attempts };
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

export async function routeChat(messages, { env = process.env, fetchImpl = fetch, memory = null, summary = "", adult = false, providerPin = "" } = {}) {
  const pin = normalizeProviderPin(providerPin);
  let sawRefusal = false;
  const attempts = [];
  const chain = pin ? pinnedChain(env, pin) : orderForQuestion(providerChain(env), messages);
  if (pin && (!chain.length || !chain[0].key || !chain[0].url)) {
    return { reply: null, provider: null, model: null, attempts: [{ provider: PIN_CODES[pin], status: "no-key" }], pinned: pin, pinError: "unconfigured" };
  }
  for (const provider of chain) {
    if (!provider.key || !provider.url) {
      attempts.push({ provider: provider.name, status: "no-key" });
      continue;
    }
    const variants = historyVariants(messages, summary);
    for (let vi = 0; vi < variants.length; vi++) {
      const { messages: vMsgs, summary: vSummary } = variants[vi];
      const systemPrompt = buildSystemPrompt({ memory, summary: vSummary, adult });
      try {
        const reply = await callProvider(provider, vMsgs, fetchImpl, systemPrompt);
        if (adult && isRefusalReply(reply)) {
          sawRefusal = true;
          attempts.push({ provider: provider.name, status: "refused-adult-topic" });
          break; // next provider
        }
        return { reply, provider: provider.name, model: provider.model, attempts };
      } catch (err) {
        if (adult && err.refusal) {
          sawRefusal = true;
          attempts.push({ provider: provider.name, status: "refused-adult-topic" });
          break;
        }
        if (isOversizedError(err) && vi < variants.length - 1) {
          attempts.push({ provider: provider.name, status: `oversized-trim-retry-${vMsgs.length}` });
          continue; // same provider, smaller history
        }
        attempts.push({
          provider: provider.name,
          status: err?.name === "AbortError" ? "timeout" : String(err?.message || err),
        });
        break; // fall through to the next provider
      }
    }
  }
  if (pin) {
    if (adult && sawRefusal) return { reply: pinErrorLine(pin, "refused"), provider: null, model: null, attempts, refused: true, pinned: pin, pinError: "refused" };
    return { reply: null, provider: null, model: null, attempts, pinned: pin, pinError: "limit" };
  }
  if (adult && sawRefusal) {
    return { reply: ADULT_ALL_REFUSED_LINE, provider: null, model: null, attempts, refused: true };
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
  const { messages, memory, summary, stream, adult, providerPin, error } = normalizeMessages(body);
  if (error) return sendJson(res, 400, { error });

  const fixed = policyReply(messages[messages.length - 1].content);
  if (fixed && !stream) {
    return sendJson(res, 200, { reply: fixed, provider: "baral-policy", model: "fixed" });
  }

  if (stream) {
    // SSE: data: {"delta":"..."} ... data: {"done":true}
    // Provider/model names are never sent; only the owner's two-letter code.
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    if (typeof res.flushHeaders === "function") res.flushHeaders();
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
    // Owner's two-letter code so he can tell which model replied;
    // provider/model names themselves are never sent.
    const CODES = CODE_BY_PROVIDER;
    let code = "";
    try {
      if (fixed) {
        send({ delta: fixed });
      } else {
        const result = await routeChatStream(messages, {
          memory, summary, adult, providerPin,
          onDelta: (delta) => send({ delta }),
          onReset: () => send({ reset: true }),
        });
        code = CODES[result.provider] || (result.pinned ? result.pinned[0].toUpperCase() + result.pinned.slice(1) : "");
        if (result.refused && result.reply) send({ delta: result.reply });
        else if (!result.reply) {
          send({ error: result.pinned ? pinErrorLine(result.pinned, result.pinError) : "দুঃখিত, এখন সবগুলো সেবাই ব্যস্ত বা সীমায় পৌঁছে গেছে। একটু পরে আবার চেষ্টা করো।" });
        }
      }
    } catch {
      try { send({ error: "stream-error" }); } catch { /* client gone */ }
    }
    send({ done: true, code });
    return res.end();
  }

  const result = await routeChat(messages, { memory, summary, adult, providerPin });
  if (!result.reply) {
    if (result.pinned) {
      return sendJson(res, result.pinError === "unconfigured" ? 503 : 502, {
        error: pinErrorLine(result.pinned, result.pinError),
        attempts: result.attempts,
      });
    }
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
