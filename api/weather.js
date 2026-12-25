// Baral AI — live weather endpoint (Vercel serverless function)
// Village-level via multi-stage location resolver:
//   1. local/custom geo lookup (known villages/upazilas/districts)
//   2. Open-Meteo geocoding (count=5, prefer country_code BD)
//   3. upazila/district centroid fallback
//   4. stored district / Dhaka default
// GET /api/weather?city=Dhaka
// GET /api/weather?q=বানারীপাড়া, Barishal
// GET /api/weather?village=X&upazila=Y&district=Z
// Free, no API key: Open-Meteo geocoding + forecast (grid forecast).
// Honesty: no village has its own sensor/station here — answers are
// grid forecasts for the village and surroundings, and say so.
// Never fabricates: unknown place -> honest error asking district/upazila.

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

// ---- local/custom geo lookup ----
// [Bengali, English, lat, lon] — district centroids (approx).
const DISTRICTS = [
["ঢাকা","Dhaka",23.81,90.41],["গাজীপুর","Gazipur",24.0,90.42],["নারায়ণগঞ্জ","Narayanganj",23.62,90.5],
["টাঙ্গাইল","Tangail",24.25,89.92],["কিশোরগঞ্জ","Kishoreganj",24.43,90.78],["মানিকগঞ্জ","Manikganj",23.86,90.0],
["মুন্সীগঞ্জ","Munshiganj",23.54,90.53],["নরসিংদী","Narsingdi",23.92,90.72],["ফরিদপুর","Faridpur",23.61,89.84],
["গোপালগঞ্জ","Gopalganj",23.0,89.83],["মাদারীপুর","Madaripur",23.16,90.19],["রাজবাড়ী","Rajbari",23.76,89.64],
["শরীয়তপুর","Shariatpur",23.24,90.43],["চট্টগ্রাম","Chattogram",22.36,91.78],["কক্সবাজার","Cox's Bazar",21.43,92.01],
["কুমিল্লা","Cumilla",23.46,91.18],["ব্রাহ্মণবাড়িয়া","Brahmanbaria",23.96,91.11],["চাঁদপুর","Chandpur",23.23,90.66],
["ফেনী","Feni",23.02,91.4],["খাগড়াছড়ি","Khagrachhari",23.12,91.98],["লক্ষ্মীপুর","Lakshmipur",22.94,90.84],
["নোয়াখালী","Noakhali",22.87,91.1],["রাঙামাটি","Rangamati",22.65,92.18],["বান্দরবান","Bandarban",22.2,92.22],
["রাজশাহী","Rajshahi",24.37,88.6],["বগুড়া","Bogura",24.85,89.37],["জয়পুরহাট","Joypurhat",25.1,89.02],
["নওগাঁ","Naogaon",24.8,88.94],["নাটোর","Natore",24.42,89.0],["চাঁপাইনবাবগঞ্জ","Chapainawabganj",24.6,88.27],
["পাবনা","Pabna",24.01,89.24],["সিরাজগঞ্জ","Sirajganj",24.45,89.71],["খুলনা","Khulna",22.85,89.54],
["বাগেরহাট","Bagerhat",22.65,89.79],["চুয়াডাঙ্গা","Chuadanga",23.64,88.84],["যশোর","Jashore",23.17,89.21],
["ঝিনাইদহ","Jhenaidah",23.55,89.17],["কুষ্টিয়া","Kushtia",23.9,89.12],["মাগুরা","Magura",23.49,89.42],
["মেহেরপুর","Meherpur",23.76,88.63],["নড়াইল","Narail",23.17,89.5],["সাতক্ষীরা","Satkhira",22.72,89.07],
["বরিশাল","Barishal",22.7,90.35],["বরগুনা","Barguna",22.16,90.13],["ভোলা","Bhola",22.69,90.65],
["ঝালকাঠি","Jhalokati",22.64,90.2],["পটুয়াখালী","Patuakhali",22.36,90.33],["পিরোজপুর","Pirojpur",22.58,89.97],
["সিলেট","Sylhet",24.9,91.87],["হবিগঞ্জ","Habiganj",24.38,91.42],["মৌলভীবাজার","Moulvibazar",24.48,91.78],
["সুনামগঞ্জ","Sunamganj",25.07,91.4],["রংপুর","Rangpur",25.74,89.27],["দিনাজপুর","Dinajpur",25.63,88.64],
["গাইবান্ধা","Gaibandha",25.33,89.54],["কুড়িগ্রাম","Kurigram",25.81,89.64],["লালমনিরহাট","Lalmonirhat",25.92,89.45],
["নীলফামারী","Nilphamari",25.93,88.86],["পঞ্চগড়","Panchagarh",26.34,88.55],["ঠাকুরগাঁও","Thakurgaon",26.03,88.47],
["ময়মনসিংহ","Mymensingh",24.75,90.4],["জামালপুর","Jamalpur",24.94,89.94],["নেত্রকোণা","Netrokona",24.88,90.73],
["শেরপুর","Sherpur",25.02,90.02],
];
// [Bengali, English, lat, lon, districtBn, districtEn] — known upazilas.
const UPAZILAS = [
["বানারীপাড়া","Banaripara",22.79,90.19,"বরিশাল","Barishal"],
["উজিরপুর","Wazirpur",22.82,90.27,"বরিশাল","Barishal"],
["গৌরনদী","Gournadi",22.96,90.23,"বরিশাল","Barishal"],
["আগৈলঝাড়া","Agailjhara",22.98,90.15,"বরিশাল","Barishal"],
["বাকেরগঞ্জ","Bakerganj",22.55,90.33,"বরিশাল","Barishal"],
["বাবুগঞ্জ","Babuganj",22.78,90.31,"বরিশাল","Barishal"],
["মুলাদী","Muladi",22.92,90.42,"বরিশাল","Barishal"],
["হিজলা","Hizla",22.98,90.56,"বরিশাল","Barishal"],
["মেহেন্দীগঞ্জ","Mehendiganj",22.82,90.55,"বরিশাল","Barishal"],
["সাভার","Savar",23.86,90.27,"ঢাকা","Dhaka"],
["কেরানীগঞ্জ","Keraniganj",23.68,90.32,"ঢাকা","Dhaka"],
["মোহাম্মদপুর","Mohammadpur",23.77,90.36,"ঢাকা","Dhaka"],
["মিরপুর","Mirpur",23.8,90.37,"ঢাকা","Dhaka"],
["উত্তরা","Uttara",23.87,90.4,"ঢাকা","Dhaka"],
["গুলিস্তান","Gulistan",23.73,90.41,"ঢাকা","Dhaka"],
["মোহাখালী","Mohakhali",23.78,90.4,"ঢাকা","Dhaka"],
];

const CACHE_MS = 10 * 60 * 1000; // 5–10 min cache per place
const cache = new Map();

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[।,;:!?'"()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Bengali locative/genitive suffixes so ঢাকার/বরিশালে/বানারীপাড়ায় match.
function nameMatches(token, bn, en) {
  const t = norm(token);
  if (!t) return false;
  if (t === norm(en) || t === norm(bn)) return true;
  // token starts with the place name (ঢাকার, বরিশালে, banariparar...)
  if (bn && t.startsWith(norm(bn))) return true;
  if (en && t.startsWith(norm(en))) return true;
  return false;
}

function findLocal(list, token) {
  if (!token) return null;
  for (const row of list) if (nameMatches(token, row[0], row[1])) return row;
  return null;
}
function findDistrict(token) {
  const r = findLocal(DISTRICTS, token);
  return r ? { bn: r[0], en: r[1], lat: r[2], lon: r[3] } : null;
}
function findUpazila(token) {
  const r = findLocal(UPAZILAS, token);
  return r
    ? { bn: r[0], en: r[1], lat: r[2], lon: r[3], districtBn: r[4], districtEn: r[5] }
    : null;
}

// Strip weather/question words from a full question, leaving place tokens.
const STRIP_WORDS = new Set(
  ("আজকে আজ আগামীকাল কাল এখন আবহাওয়া আবহাওয়া তাপমাত্রা কত ডিগ্রি বৃষ্টি হবে হচ্ছে পড়বে হতে পারে কি কেমন " +
    "আমার আমাদের গ্রাম গ্রামে গ্রামের শহর শহরে জেলা উপজেলা ইউনিয়ন এলাকায় এলাকার " +
    "weather temperature rain will it today tomorrow now how is the in at of village district upazila " +
    "abhawa abohawa abhaoa tapmatra brishti hobe hocche porbe kemon ajke aj agamikal ekhon koto degree gram grame").split(" ")
);
function extractPlaceTokens(q) {
  return norm(q)
    .split(" ")
    .filter((w) => w && !STRIP_WORDS.has(w));
}

// Parse input (string = city, or params object) into resolver target.
export function parseWeatherInput(input) {
  const p = typeof input === "string" ? { city: input } : input || {};
  const out = {
    q: String(p.q || "").trim(),
    city: String(p.city || "").trim(),
    village: String(p.village || "").trim(),
    union: String(p.union || "").trim(),
    upazila: String(p.upazila || "").trim(),
    district: String(p.district || "").trim(),
  };
  if (out.q && !out.village) {
    // "বানারীপাড়া, Barishal" -> village + district hint;
    // full question -> place tokens after stripping weather words,
    // minus any known city/district token (that becomes the hint).
    const parts = out.q.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1 && extractPlaceTokens(parts[0]).length && !out.city) {
      out.village = extractPlaceTokens(parts[0]).join(" ") || parts[0];
      if (!out.district) out.district = parts.slice(1).join(", ");
    } else {
      const tokens = extractPlaceTokens(out.q).filter((t) => {
        if (out.city && nameMatches(t, "", out.city)) return false;
        const d = findDistrict(t);
        if (d && (out.city || out.district)) {
          if (!out.district) out.district = d.en;
          return false;
        }
        return true;
      });
      if (tokens.length) out.village = tokens.join(" ");
      if (out.village && out.city && !out.district && findDistrict(out.city))
        out.district = out.city;
    }
  }
  return out;
}

async function fetchJson(url, fetchImpl) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000); // 8–10s timeout
  try {
    const r = await fetchImpl(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error("upstream " + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

async function geocode(name, fetchImpl) {
  const geo = await fetchJson(
    "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(name) +
      "&count=5&language=en&format=json",
    fetchImpl
  );
  return (geo && geo.results) || [];
}

// Pick best geocoding result: prefer BD, then district/upazila hint match,
// then exact name match. Returns {place, alternatives} for disambiguation.
function pickGeocode(results, name, districtHint, upazilaHint) {
  if (!results.length) return null;
  const hintD = findDistrict(districtHint);
  const hintNames = [norm(districtHint), hintD && norm(hintD.en), hintD && norm(hintD.bn),
    norm(upazilaHint)].filter(Boolean);
  const scored = results.map((r, i) => {
    let s = -i;
    if (r.country_code === "BD") s += 100;
    const admins = [r.admin1, r.admin2, r.admin3, r.admin4].map(norm);
    if (hintNames.some((h) => admins.some((a) => a && (a.includes(h) || h.includes(a))))) s += 50;
    if (nameMatches(name, "", r.name) || norm(r.name) === norm(name)) s += 20;
    return { r, s };
  }).sort((a, b) => b.s - a.s);
  const best = scored[0].r;
  const sameName = results.filter(
    (r) => norm(r.name) === norm(best.name) && r !== best
  );
  return {
    place: best,
    alternatives: sameName.map((r) => ({
      name: r.name, district: r.admin2 || "", division: r.admin1 || "",
      country: r.country || "",
    })),
  };
}

const HONEST_NOTE_BN = "এই গ্রাম ও আশপাশের গ্রিড পূর্বাভাস অনুযায়ী";

// Multi-stage resolver. Returns resolved place or {notFound, name}.
export async function resolvePlace(target, fetchImpl = fetch) {
  const districtHint = target.district || "";
  const upazilaHint = target.upazila || "";
  const placeName = target.village || target.union || target.city || "";
  const hintDistrict = findDistrict(districtHint);

  if (!placeName && !upazilaHint && !districtHint) {
    const d = findDistrict("Dhaka");
    return { name: d.en, nameBn: d.bn, lat: d.lat, lon: d.lon,
      district: d.en, districtBn: d.bn, upazila: "", country: "Bangladesh",
      sourceLevel: "district_default" };
  }

  // Stage 1: local/custom lookup (village/upazila, then district).
  const localUp = findUpazila(placeName) || findUpazila(upazilaHint);
  if (localUp && (!hintDistrict || hintDistrict.en === localUp.districtEn)) {
    return { name: localUp.en, nameBn: localUp.bn, lat: localUp.lat, lon: localUp.lon,
      district: localUp.districtEn, districtBn: localUp.districtBn,
      upazila: localUp.en, upazilaBn: localUp.bn, country: "Bangladesh",
      sourceLevel: "exact_village" };
  }
  const localDist = findDistrict(placeName);
  if (localDist && (!target.village || extractPlaceTokens(placeName).length === 1)) {
    return { name: localDist.en, nameBn: localDist.bn, lat: localDist.lat, lon: localDist.lon,
      district: localDist.en, districtBn: localDist.bn, upazila: "",
      country: "Bangladesh", sourceLevel: "nearby_grid" };
  }

  // Stage 2: Open-Meteo geocoding, count=5, prefer BD + hint match.
  // Try each place token too (full-question leftovers may hold the village).
  const candidates = [];
  if (placeName) candidates.push(placeName);
  for (const t of extractPlaceTokens(placeName)) if (!candidates.includes(t)) candidates.push(t);
  let geoError = false;
  for (const cand of candidates) {
    let results = [];
    try {
      results = await geocode(cand, fetchImpl);
    } catch (e) {
      geoError = true;
      break;
    }
    const picked = pickGeocode(results, cand, districtHint, upazilaHint);
    if (picked) {
      const r = picked.place;
      const exact = norm(r.name) === norm(cand) || nameMatches(cand, "", r.name);
      const dist = findDistrict(r.admin2 || "");
      return { name: r.name, nameBn: dist && norm(r.name) === norm(dist.en) ? dist.bn : "",
        lat: r.latitude, lon: r.longitude,
        district: r.admin2 || (hintDistrict ? hintDistrict.en : ""),
        districtBn: dist ? dist.bn : (hintDistrict ? hintDistrict.bn : ""),
        upazila: r.admin3 || "", division: r.admin1 || "",
        country: r.country || "", timezone: r.timezone || "",
        alternatives: picked.alternatives,
        sourceLevel: exact && target.village ? "exact_village" : "nearby_grid" };
    }
  }

  // Stage 3: upazila/district centroid fallback (only with a real hint —
  // never silently substitute Dhaka for an unknown village).
  if (localUp) {
    return { name: localUp.en, nameBn: localUp.bn, lat: localUp.lat, lon: localUp.lon,
      district: localUp.districtEn, districtBn: localUp.districtBn,
      upazila: localUp.en, upazilaBn: localUp.bn, country: "Bangladesh",
      sourceLevel: "upazila_fallback", requestedPlace: placeName };
  }
  if (upazilaHint) {
    try {
      const picked = pickGeocode(await geocode(upazilaHint, fetchImpl), upazilaHint, districtHint, "");
      if (picked) {
        const r = picked.place;
        return { name: r.name, nameBn: "", lat: r.latitude, lon: r.longitude,
          district: r.admin2 || (hintDistrict ? hintDistrict.en : ""),
          districtBn: hintDistrict ? hintDistrict.bn : "",
          upazila: r.name, division: r.admin1 || "", country: r.country || "",
          sourceLevel: "upazila_fallback", requestedPlace: placeName };
      }
    } catch (e) { geoError = true; }
  }
  if (hintDistrict) {
    return { name: hintDistrict.en, nameBn: hintDistrict.bn,
      lat: hintDistrict.lat, lon: hintDistrict.lon,
      district: hintDistrict.en, districtBn: hintDistrict.bn, upazila: upazilaHint,
      country: "Bangladesh", sourceLevel: "district_default",
      requestedPlace: placeName };
  }
  if (districtHint && !hintDistrict) {
    // District given but not in local list: geocode it as fallback centre.
    try {
      const picked = pickGeocode(await geocode(districtHint, fetchImpl), districtHint, "", "");
      if (picked) {
        const r = picked.place;
        return { name: r.name, nameBn: "", lat: r.latitude, lon: r.longitude,
          district: r.admin2 || r.name, districtBn: "", upazila: upazilaHint,
          division: r.admin1 || "", country: r.country || "",
          sourceLevel: "district_default", requestedPlace: placeName };
      }
    } catch (e) { geoError = true; }
  }

  if (geoError) return { upstreamError: true };
  return { notFound: true, name: placeName || upazilaHint || districtHint };
}

// Returns { ok:true, ...weather } or { ok:false, status, code, error }.
export async function getWeather(input, fetchImpl = fetch) {
  const target = parseWeatherInput(input);
  const key = norm([target.q, target.city, target.village, target.union,
    target.upazila, target.district].join("|"));
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  const place = await resolvePlace(target, fetchImpl);
  if (place.upstreamError) {
    return { ok: false, status: 502, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" };
  }
  if (place.notFound) {
    return { ok: false, status: 404, code: "place_not_found",
      error: "“" + place.name + "” নামে জায়গাটা খুঁজে পেলাম না, বানিয়ে বলব না। " +
        "কোন জেলা বা উপজেলায় সেটা বললে সেখানকার আবহাওয়া বলে দেব।" };
  }

  let fc;
  try {
    fc = await fetchJson(
      "https://api.open-meteo.com/v1/forecast?latitude=" + place.lat +
        "&longitude=" + place.lon +
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
        "&timezone=auto&forecast_days=2",
      fetchImpl
    );
  } catch (e) {
    return { ok: false, status: 502, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" };
  }

  const cur = (fc && fc.current) || {};
  if (typeof cur.temperature_2m !== "number") {
    return { ok: false, status: 502, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" };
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
        daily.precipitation_probability_max[i]) ?? null,
  });

  const data = {
    ok: true,
    city: place.name,
    cityBn: place.nameBn || "",
    country: place.country || "",
    latitude: place.lat,
    longitude: place.lon,
    lat: place.lat,
    lon: place.lon,
    source_level: place.sourceLevel,
    resolved: {
      name: place.name,
      nameBn: place.nameBn || "",
      village: target.village || "",
      union: target.union || "",
      upazila: place.upazila || "",
      upazilaBn: place.upazilaBn || "",
      district: place.district || "",
      districtBn: place.districtBn || "",
      division: place.division || "",
      country: place.country || "",
      requestedPlace: place.requestedPlace || "",
    },
    alternatives: place.alternatives || [],
    note: HONEST_NOTE_BN,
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
      ? "public, s-maxage=300, stale-while-revalidate=300"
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
  let params = {};
  try {
    const sp = new URL(req.url, "https://baral-ai-pink.vercel.app").searchParams;
    for (const k of ["q", "city", "village", "union", "upazila", "district"])
      params[k] = sp.get(k) || "";
  } catch (e) {
    params = req.query || {};
  }
  const data = await getWeather(params);
  if (!data.ok)
    return sendJson(res, data.status || 502,
      { ok: false, code: data.code || "", error: data.error });
  return sendJson(res, 200, data);
}
