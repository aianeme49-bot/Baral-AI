// Baral AI — live weather endpoint (Vercel serverless function)
// GET /api/weather?city=Dhaka -> JSON current weather.
// Free, no API key: Open-Meteo geocoding + forecast.
// Never fabricates: unknown city / upstream failure -> honest error JSON.

// WMO weather codes -> Bengali condition text.
const CONDITIONS_BN = {
  0: "পরিষ্কার আকাশ",
  1: "প্রায় পরিষ্কার আকাশ",
  2: "আংশিক মেঘলা",
  3: "মেঘলা",
  45: "কুয়াশা",
  48: "ঘন কুয়াশা",
  51: "হালকা গুঁড়ি গুঁড়ি বৃষ্টি",
  53: "গুঁড়ি গুঁড়ি বৃষ্টি",
  55: "ঘন গুঁড়ি গুঁড়ি বৃষ্টি",
  56: "হিম গুঁড়ি বৃষ্টি",
  57: "ঘন হিম গুঁড়ি বৃষ্টি",
  61: "হালকা বৃষ্টি",
  63: "বৃষ্টি",
  65: "ভারী বৃষ্টি",
  66: "হিম বৃষ্টি",
  67: "ভারী হিম বৃষ্টি",
  71: "হালকা তুষারপাত",
  73: "তুষারপাত",
  75: "ভারী তুষারপাত",
  77: "তুষার দানা",
  80: "হালকা বৃষ্টির ঝাপটা",
  81: "বৃষ্টির ঝাপটা",
  82: "প্রবল বৃষ্টির ঝাপটা",
  85: "হালকা তুষার ঝাপটা",
  86: "তুষার ঝাপটা",
  95: "বজ্রসহ বৃষ্টি",
  96: "শিলাসহ বজ্রবৃষ্টি",
  99: "প্রবল শিলাসহ বজ্রবৃষ্টি",
};

export function conditionBn(code) {
  return CONDITIONS_BN[code] || "আকাশের অবস্থা জানা যায়নি";
}

const CACHE_MS = 10 * 60 * 1000; // short cache: 10 minutes per city
const cache = new Map(); // cityKey -> { at, data }

async function fetchJson(url, fetchImpl) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetchImpl(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error("upstream " + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

// Returns { ok:true, ...weather } or { ok:false, status, error }.
export async function getWeather(city, fetchImpl = fetch) {
  const query = String(city || "").trim() || "Dhaka";
  const key = query.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  let place;
  try {
    const geo = await fetchJson(
      "https://geocoding-api.open-meteo.com/v1/search?name=" +
        encodeURIComponent(query) +
        "&count=5&language=en&format=json",
      fetchImpl
    );
    const results = (geo && geo.results) || [];
    if (!results.length) {
      return {
        ok: false,
        status: 404,
        error: "“" + query + "” নামে কোনো শহর খুঁজে পেলাম না। শহরের নামটা ঠিক করে আবার বলুন।",
      };
    }
    // Prefer a Bangladesh match when the name matches (Baral AI's users
    // are mostly in Bangladesh; e.g. Rangpur exists in two countries).
    place =
      results.find(
        (r) =>
          r.country_code === "BD" &&
          String(r.name || "").toLowerCase().startsWith(key.split(" ")[0])
      ) || results[0];
  } catch (e) {
    return {
      ok: false,
      status: 502,
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।",
    };
  }

  let fc;
  try {
    fc = await fetchJson(
      "https://api.open-meteo.com/v1/forecast?latitude=" +
        place.latitude +
        "&longitude=" +
        place.longitude +
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
        "&timezone=auto&forecast_days=2",
      fetchImpl
    );
  } catch (e) {
    return {
      ok: false,
      status: 502,
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।",
    };
  }

  const cur = (fc && fc.current) || {};
  if (typeof cur.temperature_2m !== "number") {
    return {
      ok: false,
      status: 502,
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।",
    };
  }
  const daily = (fc && fc.daily) || {};
  const day = (i) => ({
    date: (daily.time && daily.time[i]) || "",
    condition: conditionBn(daily.weather_code && daily.weather_code[i]),
    weatherCode: (daily.weather_code && daily.weather_code[i]) ?? null,
    maxTemp: (daily.temperature_2m_max && daily.temperature_2m_max[i]) ?? null,
    minTemp: (daily.temperature_2m_min && daily.temperature_2m_min[i]) ?? null,
    rainChance:
      (daily.precipitation_probability_max &&
        daily.precipitation_probability_max[i]) ??
      null,
  });

  const data = {
    ok: true,
    city: place.name,
    country: place.country || "",
    latitude: place.latitude,
    longitude: place.longitude,
    timezone: fc.timezone || place.timezone || "",
    current: {
      temperature: cur.temperature_2m,
      feelsLike: cur.apparent_temperature ?? null,
      humidity: cur.relative_humidity_2m ?? null,
      windSpeed: cur.wind_speed_10m ?? null,
      weatherCode: cur.weather_code ?? null,
      condition: conditionBn(cur.weather_code),
      isDay: cur.is_day === 1,
      time: cur.time || "",
    },
    today: day(0),
    tomorrow: day(1),
    updatedAt: new Date().toISOString(),
    source: "Open-Meteo",
  };
  cache.set(key, { at: Date.now(), data });
  return data;
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader(
    "Cache-Control",
    status === 200
      ? "public, s-maxage=600, stale-while-revalidate=300"
      : "no-store"
  );
  res.end(JSON.stringify(obj));
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { ok: false, error: "শুধু GET চলবে।" });
  }
  let city = "";
  try {
    city = new URL(req.url, "https://baral-ai-pink.vercel.app").searchParams.get("city") || "";
  } catch (e) {
    city = (req.query && req.query.city) || "";
  }
  const data = await getWeather(city);
  if (!data.ok) return sendJson(res, data.status || 502, { ok: false, error: data.error });
  return sendJson(res, 200, data);
}
