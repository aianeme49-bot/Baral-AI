// Baral AI — live weather endpoint (Vercel serverless function)
// Village-level via multi-stage location resolver. The question is
// parsed into village / upazila / district separately (including
// district-possessive phrasing: সিলেটের জাফলং, বরিশালের পূর্ব মালুহার),
// then:
//   village (well-known place / local upazila town, else exact
//   geocoding; not found but district given -> district-centre
//   fallback card with a warning, never re-asking the district)
//   -> upazila named in the question (local list, else geocoding
//      with several English spellings, countryCode=BD)
//   -> district centre -> stored district / Dhaka default.
// Given upazila/district info is used, never re-asked.
// GET /api/weather?city=Dhaka
// GET /api/weather?q=বানারীপাড়া, Barishal
// GET /api/weather?village=X&upazila=Y&district=Z
// Free, no API key: Open-Meteo geocoding + forecast (grid forecast);
// village names Open-Meteo misses get a second chance via
// OpenStreetMap Nominatim (countrycodes=bd, cached, rate-limited,
// strict name match so a wrong same-sounding village is not shown).
// Success payloads also carry hourly[] (next 12 hours: time,
// temperature, rainChance, precipitation, weatherCode, condition)
// and daily[] (7 days: date, maxTemp, minTemp, rainChance,
// precipitationSum, weatherCode, condition) from the same
// Open-Meteo call, plus alternatives[] for same-named places
// (name/nameBn, district/districtBn, upazila/upazilaBn, division,
// country, lat, lon, label) so a frontend can offer a choice;
// an ambiguous village with no card returns those alternatives
// on the place_not_found error instead.
// Honesty: no village has its own sensor/station here — answers are
// grid forecasts for the village and surroundings, and say so (note
// only on village/upazila cards, never on a district-centre card).
// Never fabricates: unknown place -> honest error asking only for
// the district/upazila piece not already given. Bounded caches,
// in-flight dedup, capped inputs and one overall upstream deadline
// keep a warm instance and the free geocoders from being hammered.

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
  // hasOwn: a hostile/garbled code like "constructor" must not pull
  // a function off Object.prototype into the JSON response.
  return Object.prototype.hasOwnProperty.call(CONDITIONS_BN, code)
    ? CONDITIONS_BN[code] : "আকাশের অবস্থা জানা যায়নি";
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
// Coverage: 435 local entries — ALL Barisal-division upazilas plus
// major/common upazilas in every division (sadar upazilas resolve to
// the district centre; a few entries are aliases/Dhaka localities).
// Not a guaranteed-complete 495: an unlisted upazila name still goes
// through geocoding with several English spellings (see
// spellingVariants), and only then to the district centre.
const UPAZILAS = [
// Barisal division — Barishal district
["বানারীপাড়া","Banaripara",22.79,90.19,"বরিশাল","Barishal"],["উজিরপুর","Wazirpur",22.82,90.27,"বরিশাল","Barishal"],
["গৌরনদী","Gournadi",22.96,90.23,"বরিশাল","Barishal"],["আগৈলঝাড়া","Agailjhara",22.98,90.15,"বরিশাল","Barishal"],
["বাকেরগঞ্জ","Bakerganj",22.55,90.33,"বরিশাল","Barishal"],["বাবুগঞ্জ","Babuganj",22.78,90.31,"বরিশাল","Barishal"],
["মুলাদী","Muladi",22.92,90.42,"বরিশাল","Barishal"],["হিজলা","Hizla",22.98,90.56,"বরিশাল","Barishal"],
["মেহেন্দীগঞ্জ","Mehendiganj",22.82,90.55,"বরিশাল","Barishal"],
// Barguna
["আমতলী","Amtali",22.13,90.22,"বরগুনা","Barguna"],["পাথরঘাটা","Patharghata",22.05,89.97,"বরগুনা","Barguna"],
["বেতাগী","Betagi",22.28,90.17,"বরগুনা","Barguna"],["বামনা","Bamna",22.2,90.07,"বরগুনা","Barguna"],
["তালতলী","Taltali",21.98,90.23,"বরগুনা","Barguna"],
// Bhola
["দৌলতখান","Daulatkhan",22.62,90.77,"ভোলা","Bhola"],["বোরহানউদ্দিন","Borhanuddin",22.48,90.75,"ভোলা","Bhola"],
["তজুমদ্দিন","Tazumuddin",22.32,90.83,"ভোলা","Bhola"],["লালমোহন","Lalmohan",22.2,90.75,"ভোলা","Bhola"],
["চরফ্যাশন","Char Fasson",22.05,90.75,"ভোলা","Bhola"],["মনপুরা","Manpura",22.2,91.05,"ভোলা","Bhola"],
// Jhalokati
["নলছিটি","Nalchity",22.63,90.27,"ঝালকাঠি","Jhalokati"],["রাজাপুর","Rajapur",22.57,90.13,"ঝালকাঠি","Jhalokati"],
["কাঁঠালিয়া","Kathalia",22.42,90.08,"ঝালকাঠি","Jhalokati"],
// Patuakhali
["বাউফল","Bauphal",22.43,90.52,"পটুয়াখালী","Patuakhali"],["দশমিনা","Dashmina",22.42,90.58,"পটুয়াখালী","Patuakhali"],
["গলাচিপা","Galachipa",22.13,90.42,"পটুয়াখালী","Patuakhali"],["কলাপাড়া","Kalapara",21.98,90.25,"পটুয়াখালী","Patuakhali"],
["মির্জাগঞ্জ","Mirzaganj",22.28,90.25,"পটুয়াখালী","Patuakhali"],["দুমকি","Dumki",22.42,90.35,"পটুয়াখালী","Patuakhali"],
["রাঙ্গাবালী","Rangabali",22.05,90.47,"পটুয়াখালী","Patuakhali"],
// Pirojpur
["ভাণ্ডারিয়া","Bhandaria",22.48,90.07,"পিরোজপুর","Pirojpur"],["কাউখালী","Kawkhali",22.55,90.03,"পিরোজপুর","Pirojpur"],
["মঠবাড়িয়া","Mathbaria",22.28,89.97,"পিরোজপুর","Pirojpur"],["নাজিরপুর","Nazirpur",22.83,90.02,"পিরোজপুর","Pirojpur"],
["নেছারাবাদ","Nesarabad",22.75,90.08,"পিরোজপুর","Pirojpur"],["স্বরূপকাঠি","Swarupkathi",22.75,90.08,"পিরোজপুর","Pirojpur"],
["জিয়ানগর","Zianagar",22.68,89.95,"পিরোজপুর","Pirojpur"],["ইন্দুরকানি","Indurkani",22.68,89.95,"পিরোজপুর","Pirojpur"],
// Dhaka division
["সাভার","Savar",23.86,90.27,"ঢাকা","Dhaka"],["কেরানীগঞ্জ","Keraniganj",23.68,90.32,"ঢাকা","Dhaka"],
["ধামরাই","Dhamrai",23.92,90.22,"ঢাকা","Dhaka"],["দোহার","Dohar",23.62,90.13,"ঢাকা","Dhaka"],
["নবাবগঞ্জ","Nawabganj",23.67,90.17,"ঢাকা","Dhaka"],["মোহাম্মদপুর","Mohammadpur",23.77,90.36,"ঢাকা","Dhaka"],
["মিরপুর","Mirpur",23.8,90.37,"ঢাকা","Dhaka"],["উত্তরা","Uttara",23.87,90.4,"ঢাকা","Dhaka"],
["গুলিস্তান","Gulistan",23.73,90.41,"ঢাকা","Dhaka"],["মোহাখালী","Mohakhali",23.78,90.4,"ঢাকা","Dhaka"],
["কালিয়াকৈর","Kaliakair",24.07,90.22,"গাজীপুর","Gazipur"],["কাপাসিয়া","Kapasia",24.1,90.57,"গাজীপুর","Gazipur"],
["শ্রীপুর","Sreepur",24.2,90.48,"গাজীপুর","Gazipur"],["কালীগঞ্জ","Kaliganj",23.95,90.62,"গাজীপুর","Gazipur"],
["আড়াইহাজার","Araihazar",23.78,90.65,"নারায়ণগঞ্জ","Narayanganj"],["বন্দর","Bandar",23.6,90.52,"নারায়ণগঞ্জ","Narayanganj"],
["রূপগঞ্জ","Rupganj",23.78,90.53,"নারায়ণগঞ্জ","Narayanganj"],["সোনারগাঁ","Sonargaon",23.65,90.6,"নারায়ণগঞ্জ","Narayanganj"],
["মির্জাপুর","Mirzapur",24.1,90.08,"টাঙ্গাইল","Tangail"],["ঘাটাইল","Ghatail",24.48,89.98,"টাঙ্গাইল","Tangail"],
["কালিহাতী","Kalihati",24.37,89.98,"টাঙ্গাইল","Tangail"],["মধুপুর","Madhupur",24.62,90.03,"টাঙ্গাইল","Tangail"],
["সখিপুর","Sakhipur",24.32,90.17,"টাঙ্গাইল","Tangail"],["গোপালপুর","Gopalpur",24.57,89.92,"টাঙ্গাইল","Tangail"],
["ভূঞাপুর","Bhuapur",24.47,89.87,"টাঙ্গাইল","Tangail"],["দেলদুয়ার","Delduar",24.17,89.98,"টাঙ্গাইল","Tangail"],
["ধনবাড়ী","Dhanbari",24.68,89.98,"টাঙ্গাইল","Tangail"],["নাগরপুর","Nagarpur",24.05,89.88,"টাঙ্গাইল","Tangail"],
["বাসাইল","Basail",24.22,90.05,"টাঙ্গাইল","Tangail"],
["ভৈরব","Bhairab",24.05,90.98,"কিশোরগঞ্জ","Kishoreganj"],["বাজিতপুর","Bajitpur",24.22,90.95,"কিশোরগঞ্জ","Kishoreganj"],
["হোসেনপুর","Hossainpur",24.42,90.67,"কিশোরগঞ্জ","Kishoreganj"],["ইটনা","Itna",24.57,91.08,"কিশোরগঞ্জ","Kishoreganj"],
["করিমগঞ্জ","Karimganj",24.47,90.83,"কিশোরগঞ্জ","Kishoreganj"],["কটিয়াদী","Katiadi",24.3,90.83,"কিশোরগঞ্জ","Kishoreganj"],
["কুলিয়ারচর","Kuliarchar",24.17,90.88,"কিশোরগঞ্জ","Kishoreganj"],["মিঠামইন","Mithamain",24.45,91.05,"কিশোরগঞ্জ","Kishoreganj"],
["নিকলী","Nikli",24.38,90.92,"কিশোরগঞ্জ","Kishoreganj"],["পাকুন্দিয়া","Pakundia",24.33,90.7,"কিশোরগঞ্জ","Kishoreganj"],
["তাড়াইল","Tarail",24.5,90.88,"কিশোরগঞ্জ","Kishoreganj"],["অষ্টগ্রাম","Austagram",24.27,91.08,"কিশোরগঞ্জ","Kishoreganj"],
["দৌলতপুর","Daulatpur",23.98,89.8,"মানিকগঞ্জ","Manikganj"],["ঘিওর","Ghior",23.83,89.87,"মানিকগঞ্জ","Manikganj"],
["হরিরামপুর","Harirampur",23.67,90.02,"মানিকগঞ্জ","Manikganj"],["সাটুরিয়া","Saturia",23.97,90.02,"মানিকগঞ্জ","Manikganj"],
["শিবালয়","Shivalaya",23.8,89.8,"মানিকগঞ্জ","Manikganj"],["সিংগাইর","Singair",23.82,90.15,"মানিকগঞ্জ","Manikganj"],
["গজারিয়া","Gazaria",23.55,90.63,"মুন্সীগঞ্জ","Munshiganj"],["লৌহজং","Lohajang",23.43,90.42,"মুন্সীগঞ্জ","Munshiganj"],
["সিরাজদিখান","Sirajdikhan",23.58,90.38,"মুন্সীগঞ্জ","Munshiganj"],["শ্রীনগর","Sreenagar",23.55,90.28,"মুন্সীগঞ্জ","Munshiganj"],
["টঙ্গীবাড়ী","Tongibari",23.47,90.5,"মুন্সীগঞ্জ","Munshiganj"],
["বেলাবো","Belabo",24.08,90.85,"নরসিংদী","Narsingdi"],["মনোহরদী","Monohardi",24.12,90.72,"নরসিংদী","Narsingdi"],
["পলাশ","Palash",23.98,90.65,"নরসিংদী","Narsingdi"],["রায়পুরা","Raipura",24.02,90.87,"নরসিংদী","Narsingdi"],
["শিবপুর","Shibpur",24.03,90.72,"নরসিংদী","Narsingdi"],
["আলফাডাঙ্গা","Alfadanga",23.37,89.72,"ফরিদপুর","Faridpur"],["ভাঙ্গা","Bhanga",23.38,89.98,"ফরিদপুর","Faridpur"],
["বোয়ালমারী","Boalmari",23.38,89.68,"ফরিদপুর","Faridpur"],["চরভদ্রাসন","Charbhadrasan",23.62,90.05,"ফরিদপুর","Faridpur"],
["মধুখালী","Madhukhali",23.52,89.72,"ফরিদপুর","Faridpur"],["নগরকান্দা","Nagarkanda",23.48,89.9,"ফরিদপুর","Faridpur"],
["সদরপুর","Sadarpur",23.47,90.03,"ফরিদপুর","Faridpur"],["সালথা","Saltha",23.47,89.85,"ফরিদপুর","Faridpur"],
["কাশিয়ানী","Kashiani",23.22,89.88,"গোপালগঞ্জ","Gopalganj"],["কোটালীপাড়া","Kotalipara",22.97,90.02,"গোপালগঞ্জ","Gopalganj"],
["মুকসুদপুর","Muksudpur",23.33,89.95,"গোপালগঞ্জ","Gopalganj"],["টুঙ্গিপাড়া","Tungipara",22.9,89.9,"গোপালগঞ্জ","Gopalganj"],
["কালকিনি","Kalkini",23.08,90.22,"মাদারীপুর","Madaripur"],["রাজৈর","Rajoir",23.22,90.05,"মাদারীপুর","Madaripur"],
["শিবচর","Shibchar",23.35,90.17,"মাদারীপুর","Madaripur"],["ডাসার","Dasar",23.05,90.12,"মাদারীপুর","Madaripur"],
["বালিয়াকান্দি","Baliakandi",23.65,89.55,"রাজবাড়ী","Rajbari"],["গোয়ালন্দ","Goalanda",23.78,89.77,"রাজবাড়ী","Rajbari"],
["কালুখালী","Kalukhali",23.72,89.62,"রাজবাড়ী","Rajbari"],["পাংশা","Pangsha",23.78,89.42,"রাজবাড়ী","Rajbari"],
["ভেদরগঞ্জ","Bhedarganj",23.17,90.42,"শরীয়তপুর","Shariatpur"],["ডামুড্যা","Damudya",23.18,90.47,"শরীয়তপুর","Shariatpur"],
["গোসাইরহাট","Gosairhat",23.03,90.42,"শরীয়তপুর","Shariatpur"],["নড়িয়া","Naria",23.32,90.42,"শরীয়তপুর","Shariatpur"],
["জাজিরা","Zajira",23.37,90.37,"শরীয়তপুর","Shariatpur"],
// Chattogram division
["পটিয়া","Patiya",22.3,91.98,"চট্টগ্রাম","Chattogram"],["হাটহাজারী","Hathazari",22.5,91.8,"চট্টগ্রাম","Chattogram"],
["সীতাকুণ্ড","Sitakunda",22.62,91.67,"চট্টগ্রাম","Chattogram"],["মীরসরাই","Mirsharai",22.77,91.57,"চট্টগ্রাম","Chattogram"],
["রাউজান","Raozan",22.53,91.93,"চট্টগ্রাম","Chattogram"],["রাঙ্গুনিয়া","Rangunia",22.47,92.08,"চট্টগ্রাম","Chattogram"],
["বোয়ালখালী","Boalkhali",22.37,91.93,"চট্টগ্রাম","Chattogram"],["আনোয়ারা","Anwara",22.22,91.9,"চট্টগ্রাম","Chattogram"],
["বাঁশখালী","Banshkhali",22.05,91.93,"চট্টগ্রাম","Chattogram"],["সাতকানিয়া","Satkania",22.07,92.05,"চট্টগ্রাম","Chattogram"],
["লোহাগাড়া","Lohagara",22.0,92.12,"চট্টগ্রাম","Chattogram"],["ফটিকছড়ি","Fatikchhari",22.68,91.78,"চট্টগ্রাম","Chattogram"],
["সন্দ্বীপ","Sandwip",22.48,91.42,"চট্টগ্রাম","Chattogram"],["চন্দনাইশ","Chandanaish",22.22,92.05,"চট্টগ্রাম","Chattogram"],
["কর্ণফুলী","Karnaphuli",22.28,91.85,"চট্টগ্রাম","Chattogram"],
["টেকনাফ","Teknaf",20.87,92.3,"কক্সবাজার","Cox's Bazar"],["উখিয়া","Ukhiya",21.22,92.15,"কক্সবাজার","Cox's Bazar"],
["রামু","Ramu",21.43,92.1,"কক্সবাজার","Cox's Bazar"],["চকরিয়া","Chakaria",21.77,92.07,"কক্সবাজার","Cox's Bazar"],
["মহেশখালী","Maheshkhali",21.52,91.98,"কক্সবাজার","Cox's Bazar"],["কুতুবদিয়া","Kutubdia",21.82,91.85,"কক্সবাজার","Cox's Bazar"],
["পেকুয়া","Pekua",21.82,92.12,"কক্সবাজার","Cox's Bazar"],["ঈদগাঁও","Eidgaon",21.55,92.05,"কক্সবাজার","Cox's Bazar"],
["দাউদকান্দি","Daudkandi",23.53,90.72,"কুমিল্লা","Cumilla"],["মুরাদনগর","Muradnagar",23.63,90.93,"কুমিল্লা","Cumilla"],
["ব্রাহ্মণপাড়া","Brahmanpara",23.65,91.08,"কুমিল্লা","Cumilla"],["বুড়িচং","Burichang",23.58,91.13,"কুমিল্লা","Cumilla"],
["চান্দিনা","Chandina",23.5,91.0,"কুমিল্লা","Cumilla"],["দেবিদ্বার","Debidwar",23.63,91.02,"কুমিল্লা","Cumilla"],
["হোমনা","Homna",23.68,90.8,"কুমিল্লা","Cumilla"],["লাকসাম","Laksam",23.25,91.12,"কুমিল্লা","Cumilla"],
["নাঙ্গলকোট","Nangalkot",23.1,91.17,"কুমিল্লা","Cumilla"],["চৌদ্দগ্রাম","Chauddagram",23.22,91.32,"কুমিল্লা","Cumilla"],
["বরুড়া","Barura",23.42,91.07,"কুমিল্লা","Cumilla"],["মেঘনা","Meghna",23.62,90.68,"কুমিল্লা","Cumilla"],
["তিতাস","Titas",23.58,90.8,"কুমিল্লা","Cumilla"],
["আখাউড়া","Akhaura",23.87,91.2,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],["আশুগঞ্জ","Ashuganj",24.03,91.0,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],
["বাঞ্ছারামপুর","Bancharampur",23.77,90.87,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],["বিজয়নগর","Bijoynagar",24.02,91.28,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],
["কসবা","Kasba",23.75,91.13,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],["নবীনগর","Nabinagar",23.88,90.97,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],
["নাসিরনগর","Nasirnagar",24.2,91.2,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],["সরাইল","Sarail",24.08,91.12,"ব্রাহ্মণবাড়িয়া","Brahmanbaria"],
["ফরিদগঞ্জ","Faridganj",23.12,90.73,"চাঁদপুর","Chandpur"],["হাইমচর","Haimchar",23.08,90.62,"চাঁদপুর","Chandpur"],
["হাজীগঞ্জ","Hajiganj",23.25,90.85,"চাঁদপুর","Chandpur"],["কচুয়া","Kachua",23.35,90.88,"চাঁদপুর","Chandpur"],
["মতলব দক্ষিণ","Matlab Dakshin",23.35,90.72,"চাঁদপুর","Chandpur"],["মতলব উত্তর","Matlab Uttar",23.47,90.68,"চাঁদপুর","Chandpur"],
["শাহরাস্তি","Shahrasti",23.2,90.95,"চাঁদপুর","Chandpur"],
["ছাগলনাইয়া","Chhagalnaiya",23.02,91.52,"ফেনী","Feni"],["দাগনভূঞা","Daganbhuiyan",22.93,91.27,"ফেনী","Feni"],
["ফুলগাজী","Fulgazi",23.12,91.43,"ফেনী","Feni"],["পরশুরাম","Parshuram",23.2,91.43,"ফেনী","Feni"],
["সোনাগাজী","Sonagazi",22.85,91.38,"ফেনী","Feni"],
["দীঘিনালা","Dighinala",23.25,92.08,"খাগড়াছড়ি","Khagrachhari"],["মাটিরাঙ্গা","Matiranga",23.05,91.88,"খাগড়াছড়ি","Khagrachhari"],
["রামগড়","Ramgarh",22.97,91.73,"খাগড়াছড়ি","Khagrachhari"],["মানিকছড়ি","Manikchhari",22.85,91.83,"খাগড়াছড়ি","Khagrachhari"],
["পানছড়ি","Panchhari",23.28,92.0,"খাগড়াছড়ি","Khagrachhari"],["মহালছড়ি","Mahalchhari",22.95,92.02,"খাগড়াছড়ি","Khagrachhari"],
["লক্ষ্মীছড়ি","Lakshmichhari",22.85,91.92,"খাগড়াছড়ি","Khagrachhari"],["গুইমারা","Guimara",22.93,91.82,"খাগড়াছড়ি","Khagrachhari"],
["রায়পুর","Raipur",23.05,90.77,"লক্ষ্মীপুর","Lakshmipur"],["রামগঞ্জ","Ramganj",23.1,90.85,"লক্ষ্মীপুর","Lakshmipur"],
["রামগতি","Ramgati",22.65,90.85,"লক্ষ্মীপুর","Lakshmipur"],["কমলনগর","Kamalnagar",22.8,90.75,"লক্ষ্মীপুর","Lakshmipur"],
["বেগমগঞ্জ","Begumganj",22.92,91.13,"নোয়াখালী","Noakhali"],["চাটখিল","Chatkhil",23.05,91.02,"নোয়াখালী","Noakhali"],
["কোম্পানীগঞ্জ","Companiganj",22.85,91.25,"নোয়াখালী","Noakhali"],["হাতিয়া","Hatiya",22.38,91.1,"নোয়াখালী","Noakhali"],
["কবিরহাট","Kabirhat",22.87,91.23,"নোয়াখালী","Noakhali"],["সেনবাগ","Senbagh",22.95,91.22,"নোয়াখালী","Noakhali"],
["সোনাইমুড়ী","Sonaimuri",23.02,91.12,"নোয়াখালী","Noakhali"],["সুবর্ণচর","Subarnachar",22.68,91.08,"নোয়াখালী","Noakhali"],
["কাপ্তাই","Kaptai",22.5,92.22,"রাঙামাটি","Rangamati"],["বাঘাইছড়ি","Baghaichhari",23.15,92.32,"রাঙামাটি","Rangamati"],
["বরকল","Barkal",22.95,92.35,"রাঙামাটি","Rangamati"],["বিলাইছড়ি","Belaichhari",22.48,92.35,"রাঙামাটি","Rangamati"],
["জুরাছড়ি","Juraichhari",22.68,92.4,"রাঙামাটি","Rangamati"],["লংগদু","Langadu",23.03,92.2,"রাঙামাটি","Rangamati"],
["নানিয়ারচর","Naniarchar",22.88,92.18,"রাঙামাটি","Rangamati"],["রাজস্থলী","Rajasthali",22.42,92.12,"রাঙামাটি","Rangamati"],
["আলীকদম","Alikadam",21.6,92.4,"বান্দরবান","Bandarban"],["লামা","Lama",21.78,92.2,"বান্দরবান","Bandarban"],
["নাইক্ষ্যংছড়ি","Naikhongchhari",21.43,92.28,"বান্দরবান","Bandarban"],["রোয়াংছড়ি","Rowangchhari",22.2,92.35,"বান্দরবান","Bandarban"],
["রুমা","Ruma",22.05,92.42,"বান্দরবান","Bandarban"],["থানচি","Thanchi",21.8,92.43,"বান্দরবান","Bandarban"],
// Rajshahi division
["গোদাগাড়ী","Godagari",24.47,88.33,"রাজশাহী","Rajshahi"],["তানোর","Tanore",24.63,88.58,"রাজশাহী","Rajshahi"],
["মোহনপুর","Mohanpur",24.57,88.67,"রাজশাহী","Rajshahi"],["বাঘা","Bagha",24.2,88.83,"রাজশাহী","Rajshahi"],
["চারঘাট","Charghat",24.28,88.75,"রাজশাহী","Rajshahi"],["পুঠিয়া","Puthia",24.37,88.83,"রাজশাহী","Rajshahi"],
["দুর্গাপুর","Durgapur",24.47,88.77,"রাজশাহী","Rajshahi"],["বাগমারা","Bagmara",24.58,88.82,"রাজশাহী","Rajshahi"],
["পবা","Paba",24.43,88.62,"রাজশাহী","Rajshahi"],
["শেরপুর","Sherpur",24.67,89.42,"বগুড়া","Bogura"],["ধুনট","Dhunat",24.68,89.58,"বগুড়া","Bogura"],
["গাবতলী","Gabtali",24.88,89.45,"বগুড়া","Bogura"],["কাহালু","Kahalu",24.85,89.25,"বগুড়া","Bogura"],
["নন্দীগ্রাম","Nandigram",24.75,89.27,"বগুড়া","Bogura"],["সারিয়াকান্দি","Sariakandi",24.9,89.58,"বগুড়া","Bogura"],
["শিবগঞ্জ","Shibganj",24.93,89.32,"বগুড়া","Bogura"],["সোনাতলা","Sonatala",25.03,89.52,"বগুড়া","Bogura"],
["দুপচাঁচিয়া","Dupchanchia",24.92,89.22,"বগুড়া","Bogura"],["আদমদীঘি","Adamdighi",24.83,89.08,"বগুড়া","Bogura"],
["শাজাহানপুর","Shajahanpur",24.8,89.42,"বগুড়া","Bogura"],
["আক্কেলপুর","Akkelpur",24.97,89.02,"জয়পুরহাট","Joypurhat"],["কালাই","Kalai",25.07,89.2,"জয়পুরহাট","Joypurhat"],
["ক্ষেতলাল","Khetlal",25.02,89.15,"জয়পুরহাট","Joypurhat"],["পাঁচবিবি","Panchbibi",25.2,89.02,"জয়পুরহাট","Joypurhat"],
["আত্রাই","Atrai",24.6,89.02,"নওগাঁ","Naogaon"],["বদলগাছী","Badalgachhi",25.02,88.97,"নওগাঁ","Naogaon"],
["ধামইরহাট","Dhamoirhat",25.13,88.87,"নওগাঁ","Naogaon"],["মান্দা","Manda",24.78,88.72,"নওগাঁ","Naogaon"],
["মহাদেবপুর","Mahadebpur",24.92,88.75,"নওগাঁ","Naogaon"],["নিয়ামতপুর","Niamatpur",24.85,88.55,"নওগাঁ","Naogaon"],
["পত্নীতলা","Patnitala",25.03,88.77,"নওগাঁ","Naogaon"],["পোরশা","Porsha",25.12,88.47,"নওগাঁ","Naogaon"],
["রাণীনগর","Raninagar",24.77,88.97,"নওগাঁ","Naogaon"],["সাপাহার","Sapahar",25.12,88.58,"নওগাঁ","Naogaon"],
["বাগাতিপাড়া","Bagatipara",24.32,89.02,"নাটোর","Natore"],["বড়াইগ্রাম","Baraigram",24.32,89.12,"নাটোর","Natore"],
["গুরুদাসপুর","Gurudaspur",24.37,89.25,"নাটোর","Natore"],["লালপুর","Lalpur",24.18,89.22,"নাটোর","Natore"],
["নলডাঙ্গা","Naldanga",24.48,89.02,"নাটোর","Natore"],["সিংড়া","Singra",24.5,89.15,"নাটোর","Natore"],
["ভোলাহাট","Bholahat",24.83,88.17,"চাঁপাইনবাবগঞ্জ","Chapainawabganj"],["গোমস্তাপুর","Gomastapur",24.75,88.28,"চাঁপাইনবাবগঞ্জ","Chapainawabganj"],
["নাচোল","Nachole",24.73,88.43,"চাঁপাইনবাবগঞ্জ","Chapainawabganj"],["শিবগঞ্জ","Shibganj",24.68,88.17,"চাঁপাইনবাবগঞ্জ","Chapainawabganj"],
["আটঘরিয়া","Atgharia",24.12,89.32,"পাবনা","Pabna"],["বেড়া","Bera",24.08,89.62,"পাবনা","Pabna"],
["ভাঙ্গুড়া","Bhangura",24.22,89.37,"পাবনা","Pabna"],["চাটমোহর","Chatmohar",24.22,89.28,"পাবনা","Pabna"],
["ঈশ্বরদী","Ishwardi",24.13,89.07,"পাবনা","Pabna"],["সাঁথিয়া","Santhia",24.07,89.47,"পাবনা","Pabna"],
["সুজানগর","Sujanagar",23.98,89.47,"পাবনা","Pabna"],
["বেলকুচি","Belkuchi",24.28,89.72,"সিরাজগঞ্জ","Sirajganj"],["চৌহালী","Chauhali",24.27,89.87,"সিরাজগঞ্জ","Sirajganj"],
["কামারখন্দ","Kamarkhand",24.38,89.65,"সিরাজগঞ্জ","Sirajganj"],["কাজীপুর","Kazipur",24.63,89.72,"সিরাজগঞ্জ","Sirajganj"],
["রায়গঞ্জ","Raiganj",24.48,89.52,"সিরাজগঞ্জ","Sirajganj"],["শাহজাদপুর","Shahjadpur",24.17,89.58,"সিরাজগঞ্জ","Sirajganj"],
["তাড়াশ","Tarash",24.43,89.37,"সিরাজগঞ্জ","Sirajganj"],["উল্লাপাড়া","Ullahpara",24.32,89.52,"সিরাজগঞ্জ","Sirajganj"],
// Khulna division
["ডুমুরিয়া","Dumuria",22.82,89.42,"খুলনা","Khulna"],["বটিয়াঘাটা","Batiaghata",22.72,89.52,"খুলনা","Khulna"],
["দাকোপ","Dacope",22.57,89.52,"খুলনা","Khulna"],["পাইকগাছা","Paikgachha",22.58,89.33,"খুলনা","Khulna"],
["কয়রা","Koyra",22.35,89.3,"খুলনা","Khulna"],["ফুলতলা","Phultala",22.95,89.47,"খুলনা","Khulna"],
["রূপসা","Rupsa",22.82,89.6,"খুলনা","Khulna"],["তেরখাদা","Terokhada",22.95,89.68,"খুলনা","Khulna"],
["দিঘলিয়া","Dighalia",22.95,89.52,"খুলনা","Khulna"],
["চিতলমারী","Chitalmari",22.83,89.85,"বাগেরহাট","Bagerhat"],["ফকিরহাট","Fakirhat",22.75,89.75,"বাগেরহাট","Bagerhat"],
["কচুয়া","Kachua",22.68,89.92,"বাগেরহাট","Bagerhat"],["মোল্লাহাট","Mollahat",22.92,89.82,"বাগেরহাট","Bagerhat"],
["মোংলা","Mongla",22.47,89.6,"বাগেরহাট","Bagerhat"],["মোরেলগঞ্জ","Morrelganj",22.47,89.85,"বাগেরহাট","Bagerhat"],
["রামপাল","Rampal",22.65,89.67,"বাগেরহাট","Bagerhat"],["শরণখোলা","Sarankhola",22.32,89.83,"বাগেরহাট","Bagerhat"],
["আলমডাঙ্গা","Alamdanga",23.75,88.92,"চুয়াডাঙ্গা","Chuadanga"],["দামুড়হুদা","Damurhuda",23.62,88.72,"চুয়াডাঙ্গা","Chuadanga"],
["জীবননগর","Jibannagar",23.43,88.85,"চুয়াডাঙ্গা","Chuadanga"],
["অভয়নগর","Abhaynagar",23.02,89.38,"যশোর","Jashore"],["বাঘারপাড়া","Bagherpara",23.23,89.35,"যশোর","Jashore"],
["চৌগাছা","Chaugachha",23.25,89.03,"যশোর","Jashore"],["ঝিকরগাছা","Jhikargachha",23.1,89.1,"যশোর","Jashore"],
["কেশবপুর","Keshabpur",22.9,89.22,"যশোর","Jashore"],["মনিরামপুর","Manirampur",23.02,89.23,"যশোর","Jashore"],
["শার্শা","Sharsha",23.03,88.93,"যশোর","Jashore"],
["হরিণাকুণ্ডু","Harinakunda",23.65,89.05,"ঝিনাইদহ","Jhenaidah"],["কালীগঞ্জ","Kaliganj",23.42,89.17,"ঝিনাইদহ","Jhenaidah"],
["কোটচাঁদপুর","Kotchandpur",23.42,89.02,"ঝিনাইদহ","Jhenaidah"],["মহেশপুর","Maheshpur",23.35,88.95,"ঝিনাইদহ","Jhenaidah"],
["শৈলকুপা","Shailkupa",23.68,89.25,"ঝিনাইদহ","Jhenaidah"],
["ভেড়ামারা","Bheramara",24.02,89.02,"কুষ্টিয়া","Kushtia"],["দৌলতপুর","Daulatpur",24.02,88.92,"কুষ্টিয়া","Kushtia"],
["খোকসা","Khoksa",23.8,89.28,"কুষ্টিয়া","Kushtia"],["কুমারখালী","Kumarkhali",23.85,89.23,"কুষ্টিয়া","Kushtia"],
["মিরপুর","Mirpur",23.93,89.0,"কুষ্টিয়া","Kushtia"],
["মহম্মদপুর","Mohammadpur",23.42,89.62,"মাগুরা","Magura"],["শালিখা","Shalikha",23.37,89.35,"মাগুরা","Magura"],
["শ্রীপুর","Sreepur",23.58,89.48,"মাগুরা","Magura"],
["গাংনী","Gangni",23.88,88.67,"মেহেরপুর","Meherpur"],["মুজিবনগর","Mujibnagar",23.65,88.6,"মেহেরপুর","Meherpur"],
["কালিয়া","Kalia",23.02,89.63,"নড়াইল","Narail"],["লোহাগড়া","Lohagara",23.18,89.62,"নড়াইল","Narail"],
["আশাশুনি","Assasuni",22.55,89.12,"সাতক্ষীরা","Satkhira"],["দেবহাটা","Debhata",22.62,88.98,"সাতক্ষীরা","Satkhira"],
["কলারোয়া","Kalaroa",22.85,89.03,"সাতক্ষীরা","Satkhira"],["কালীগঞ্জ","Kaliganj",22.43,89.0,"সাতক্ষীরা","Satkhira"],
["শ্যামনগর","Shyamnagar",22.33,89.1,"সাতক্ষীরা","Satkhira"],["তালা","Tala",22.77,89.28,"সাতক্ষীরা","Satkhira"],
// Sylhet division
["বিয়ানীবাজার","Beanibazar",24.82,92.15,"সিলেট","Sylhet"],["গোলাপগঞ্জ","Golapganj",24.87,92.02,"সিলেট","Sylhet"],
["ফেঞ্চুগঞ্জ","Fenchuganj",24.72,91.92,"সিলেট","Sylhet"],["বালাগঞ্জ","Balaganj",24.65,91.85,"সিলেট","Sylhet"],
["বিশ্বনাথ","Bishwanath",24.85,91.72,"সিলেট","Sylhet"],["কোম্পানীগঞ্জ","Companiganj",25.05,91.75,"সিলেট","Sylhet"],
["গোয়াইনঘাট","Gowainghat",25.08,92.02,"সিলেট","Sylhet"],["জৈন্তাপুর","Jaintiapur",25.13,92.12,"সিলেট","Sylhet"],
["কানাইঘাট","Kanaighat",24.98,92.25,"সিলেট","Sylhet"],["জকিগঞ্জ","Zakiganj",24.88,92.38,"সিলেট","Sylhet"],
["ওসমানীনগর","Osmaninagar",24.65,91.95,"সিলেট","Sylhet"],
["মাধবপুর","Madhabpur",24.1,91.37,"হবিগঞ্জ","Habiganj"],["চুনারুঘাট","Chunarughat",24.2,91.52,"হবিগঞ্জ","Habiganj"],
["বাহুবল","Bahubal",24.32,91.55,"হবিগঞ্জ","Habiganj"],["নবীগঞ্জ","Nabiganj",24.57,91.52,"হবিগঞ্জ","Habiganj"],
["আজমিরীগঞ্জ","Ajmiriganj",24.57,91.32,"হবিগঞ্জ","Habiganj"],["বানিয়াচং","Baniachong",24.52,91.37,"হবিগঞ্জ","Habiganj"],
["লাখাই","Lakhai",24.35,91.32,"হবিগঞ্জ","Habiganj"],["শায়েস্তাগঞ্জ","Shayestaganj",24.28,91.47,"হবিগঞ্জ","Habiganj"],
["শ্রীমঙ্গল","Sreemangal",24.3,91.73,"মৌলভীবাজার","Moulvibazar"],["কমলগঞ্জ","Kamalganj",24.32,91.83,"মৌলভীবাজার","Moulvibazar"],
["কুলাউড়া","Kulaura",24.52,92.03,"মৌলভীবাজার","Moulvibazar"],["বড়লেখা","Barlekha",24.68,92.2,"মৌলভীবাজার","Moulvibazar"],
["রাজনগর","Rajnagar",24.5,91.87,"মৌলভীবাজার","Moulvibazar"],["জুড়ী","Juri",24.62,92.12,"মৌলভীবাজার","Moulvibazar"],
["ছাতক","Chhatak",25.03,91.7,"সুনামগঞ্জ","Sunamganj"],["জগন্নাথপুর","Jagannathpur",24.77,91.55,"সুনামগঞ্জ","Sunamganj"],
["দিরাই","Derai",24.73,91.37,"সুনামগঞ্জ","Sunamganj"],["ধর্মপাশা","Dharmapasha",24.9,91.02,"সুনামগঞ্জ","Sunamganj"],
["জামালগঞ্জ","Jamalganj",25.02,91.22,"সুনামগঞ্জ","Sunamganj"],["তাহিরপুর","Tahirpur",25.08,91.18,"সুনামগঞ্জ","Sunamganj"],
["দোয়ারাবাজার","Dowarabazar",25.07,91.52,"সুনামগঞ্জ","Sunamganj"],["বিশ্বম্ভরপুর","Bishwamvarpur",25.08,91.32,"সুনামগঞ্জ","Sunamganj"],
["শাল্লা","Sulla",24.82,91.28,"সুনামগঞ্জ","Sunamganj"],["শান্তিগঞ্জ","Shantiganj",24.97,91.38,"সুনামগঞ্জ","Sunamganj"],
["মধ্যনগর","Madhyanagar",24.98,91.08,"সুনামগঞ্জ","Sunamganj"],
// Rangpur division
["মিঠাপুকুর","Mithapukur",25.58,89.28,"রংপুর","Rangpur"],["পীরগঞ্জ","Pirganj",25.42,89.32,"রংপুর","Rangpur"],
["বদরগঞ্জ","Badarganj",25.67,89.02,"রংপুর","Rangpur"],["গঙ্গাচড়া","Gangachara",25.85,89.22,"রংপুর","Rangpur"],
["কাউনিয়া","Kaunia",25.77,89.45,"রংপুর","Rangpur"],["পীরগাছা","Pirgachha",25.67,89.47,"রংপুর","Rangpur"],
["তারাগঞ্জ","Taraganj",25.8,89.02,"রংপুর","Rangpur"],
["বিরামপুর","Birampur",25.38,89.03,"দিনাজপুর","Dinajpur"],["বীরগঞ্জ","Birganj",25.85,88.65,"দিনাজপুর","Dinajpur"],
["বোচাগঞ্জ","Bochaganj",25.8,88.52,"দিনাজপুর","Dinajpur"],["চিরিরবন্দর","Chirirbandar",25.68,88.77,"দিনাজপুর","Dinajpur"],
["ফুলবাড়ী","Phulbari",25.52,88.92,"দিনাজপুর","Dinajpur"],["ঘোড়াঘাট","Ghoraghat",25.25,89.23,"দিনাজপুর","Dinajpur"],
["হাকিমপুর","Hakimpur",25.28,89.03,"দিনাজপুর","Dinajpur"],["কাহারোল","Kaharole",25.78,88.57,"দিনাজপুর","Dinajpur"],
["খানসামা","Khansama",25.88,88.75,"দিনাজপুর","Dinajpur"],["নবাবগঞ্জ","Nawabganj",25.47,89.02,"দিনাজপুর","Dinajpur"],
["পার্বতীপুর","Parbatipur",25.65,88.92,"দিনাজপুর","Dinajpur"],["বিরল","Biral",25.63,88.55,"দিনাজপুর","Dinajpur"],
["ফুলছড়ি","Phulchhari",25.32,89.65,"গাইবান্ধা","Gaibandha"],["গোবিন্দগঞ্জ","Gobindaganj",25.13,89.38,"গাইবান্ধা","Gaibandha"],
["পলাশবাড়ী","Palashbari",25.28,89.38,"গাইবান্ধা","Gaibandha"],["সাদুল্লাপুর","Sadullapur",25.42,89.48,"গাইবান্ধা","Gaibandha"],
["সাঘাটা","Saghata",25.12,89.57,"গাইবান্ধা","Gaibandha"],["সুন্দরগঞ্জ","Sundarganj",25.47,89.62,"গাইবান্ধা","Gaibandha"],
["ভূরুঙ্গামারী","Bhurungamari",26.1,89.68,"কুড়িগ্রাম","Kurigram"],["চর রাজিবপুর","Char Rajibpur",25.45,89.72,"কুড়িগ্রাম","Kurigram"],
["চিলমারী","Chilmari",25.57,89.7,"কুড়িগ্রাম","Kurigram"],["নাগেশ্বরী","Nageshwari",25.98,89.7,"কুড়িগ্রাম","Kurigram"],
["ফুলবাড়ী","Phulbari",25.97,89.52,"কুড়িগ্রাম","Kurigram"],["রাজারহাট","Rajarhat",25.77,89.53,"কুড়িগ্রাম","Kurigram"],
["রৌমারী","Rowmari",25.57,89.83,"কুড়িগ্রাম","Kurigram"],["উলিপুর","Ulipur",25.65,89.63,"কুড়িগ্রাম","Kurigram"],
["আদিতমারী","Aditmari",26.08,89.35,"লালমনিরহাট","Lalmonirhat"],["হাতীবান্ধা","Hatibandha",26.12,89.12,"লালমনিরহাট","Lalmonirhat"],
["কালীগঞ্জ","Kaliganj",25.98,89.42,"লালমনিরহাট","Lalmonirhat"],["পাটগ্রাম","Patgram",26.33,89.02,"লালমনিরহাট","Lalmonirhat"],
["ডিমলা","Dimla",26.13,88.93,"নীলফামারী","Nilphamari"],["ডোমার","Domar",26.1,88.82,"নীলফামারী","Nilphamari"],
["জলঢাকা","Jaldhaka",25.97,88.98,"নীলফামারী","Nilphamari"],["সৈয়দপুর","Saidpur",25.78,88.9,"নীলফামারী","Nilphamari"],
["আটোয়ারী","Atwari",26.13,88.42,"পঞ্চগড়","Panchagarh"],["বোদা","Boda",26.2,88.57,"পঞ্চগড়","Panchagarh"],
["দেবীগঞ্জ","Debiganj",26.12,88.75,"পঞ্চগড়","Panchagarh"],["তেঁতুলিয়া","Tetulia",26.52,88.47,"পঞ্চগড়","Panchagarh"],
["বালিয়াডাঙ্গী","Baliadangi",26.22,88.35,"ঠাকুরগাঁও","Thakurgaon"],["হরিপুর","Haripur",25.88,88.13,"ঠাকুরগাঁও","Thakurgaon"],
["পীরগঞ্জ","Pirganj",25.85,88.37,"ঠাকুরগাঁও","Thakurgaon"],["রাণীশংকৈল","Ranisankail",25.85,88.3,"ঠাকুরগাঁও","Thakurgaon"],
// Mymensingh division
["ত্রিশাল","Trishal",24.58,90.38,"ময়মনসিংহ","Mymensingh"],["ভালুকা","Bhaluka",24.42,90.38,"ময়মনসিংহ","Mymensingh"],
["গফরগাঁও","Gaffargaon",24.42,90.55,"ময়মনসিংহ","Mymensingh"],["মুক্তাগাছা","Muktagachha",24.77,90.25,"ময়মনসিংহ","Mymensingh"],
["ঈশ্বরগঞ্জ","Ishwarganj",24.68,90.6,"ময়মনসিংহ","Mymensingh"],["নান্দাইল","Nandail",24.55,90.68,"ময়মনসিংহ","Mymensingh"],
["ফুলপুর","Phulpur",24.95,90.37,"ময়মনসিংহ","Mymensingh"],["গৌরীপুর","Gouripur",24.75,90.57,"ময়মনসিংহ","Mymensingh"],
["হালুয়াঘাট","Haluaghat",25.12,90.35,"ময়মনসিংহ","Mymensingh"],["ধোবাউড়া","Dhobaura",25.07,90.52,"ময়মনসিংহ","Mymensingh"],
["ফুলবাড়িয়া","Fulbaria",24.63,90.27,"ময়মনসিংহ","Mymensingh"],["তারাকান্দা","Tarakanda",24.82,90.42,"ময়মনসিংহ","Mymensingh"],
["বকশীগঞ্জ","Bakshiganj",25.22,89.82,"জামালপুর","Jamalpur"],["দেওয়ানগঞ্জ","Dewanganj",25.15,89.77,"জামালপুর","Jamalpur"],
["ইসলামপুর","Islampur",25.08,89.82,"জামালপুর","Jamalpur"],["মাদারগঞ্জ","Madarganj",24.9,89.73,"জামালপুর","Jamalpur"],
["মেলান্দহ","Melandah",24.98,89.85,"জামালপুর","Jamalpur"],["সরিষাবাড়ী","Sarishabari",24.73,89.83,"জামালপুর","Jamalpur"],
["দুর্গাপুর","Durgapur",25.12,90.68,"নেত্রকোণা","Netrokona"],["কলমাকান্দা","Kalmakanda",25.08,90.9,"নেত্রকোণা","Netrokona"],
["কেন্দুয়া","Kendua",24.67,90.82,"নেত্রকোণা","Netrokona"],["মদন","Madan",24.72,90.92,"নেত্রকোণা","Netrokona"],
["মোহনগঞ্জ","Mohanganj",24.87,90.98,"নেত্রকোণা","Netrokona"],["পূর্বধলা","Purbadhala",24.92,90.58,"নেত্রকোণা","Netrokona"],
["আটপাড়া","Atpara",24.77,90.87,"নেত্রকোণা","Netrokona"],["বারহাট্টা","Barhatta",24.88,90.88,"নেত্রকোণা","Netrokona"],
["খালিয়াজুরী","Khaliajuri",24.67,91.08,"নেত্রকোণা","Netrokona"],
["ঝিনাইগাতী","Jhenaigati",25.18,90.17,"শেরপুর","Sherpur"],["নকলা","Nakla",24.98,90.18,"শেরপুর","Sherpur"],
["নালিতাবাড়ী","Nalitabari",25.08,90.2,"শেরপুর","Sherpur"],["শ্রীবরদী","Sreebardi",25.2,90.07,"শেরপুর","Sherpur"],
];

// Well-known villages/places people ask by name alone. Geocoding
// often misses these small places, so they resolve locally (approx
// grid point + their upazila/district). [Bengali, English, lat, lon,
// upazilaBn, upazilaEn, districtBn, districtEn, aliases]
const PLACES = [
["বিরিশিরি","Birishiri",25.13,90.67,"দুর্গাপুর","Durgapur","নেত্রকোণা","Netrokona",[]],
["জাফলং","Jaflong",25.17,92.02,"গোয়াইনঘাট","Gowainghat","সিলেট","Sylhet",[]],
["সাজেক","Sajek",23.38,92.29,"বাঘাইছড়ি","Baghaichhari","রাঙামাটি","Rangamati",["সাজেক ভ্যালি","Sajek Valley"]],
["কুয়াকাটা","Kuakata",21.82,90.12,"কলাপাড়া","Kalapara","পটুয়াখালী","Patuakhali",[]],
["চর কুকরি মুকরি","Char Kukri Mukri",21.95,90.68,"চরফ্যাশন","Char Fasson","ভোলা","Bhola",["কুকরি মুকরি","Kukri Mukri"]],
["সেন্টমার্টিন","Saint Martin",20.63,92.32,"টেকনাফ","Teknaf","কক্সবাজার","Cox's Bazar",["সেন্ট মার্টিন","St Martin","Saint Martin Island"]],
["নিঝুম দ্বীপ","Nijhum Dwip",22.07,91.0,"হাতিয়া","Hatiya","নোয়াখালী","Noakhali",[]],
["সোনাদিয়া","Sonadia",21.5,91.9,"মহেশখালী","Maheshkhali","কক্সবাজার","Cox's Bazar",[]],
["রাতারগুল","Ratargul",25.03,91.93,"গোয়াইনঘাট","Gowainghat","সিলেট","Sylhet",[]],
["বিছনাকান্দি","Bichanakandi",25.18,91.87,"গোয়াইনঘাট","Gowainghat","সিলেট","Sylhet",["বিসনাকান্দি"]],
["ভোলাগঞ্জ","Bholaganj",25.15,91.75,"কোম্পানীগঞ্জ","Companiganj","সিলেট","Sylhet",[]],
["লালাখাল","Lalakhal",25.12,92.25,"জৈন্তাপুর","Jaintiapur","সিলেট","Sylhet",[]],
["টাঙ্গুয়ার হাওর","Tanguar Haor",25.13,91.07,"তাহিরপুর","Tahirpur","সুনামগঞ্জ","Sunamganj",[]],
["হাকালুকি হাওর","Hakaluki Haor",24.67,92.03,"বড়লেখা","Barlekha","মৌলভীবাজার","Moulvibazar",[]],
["লাউয়াছড়া","Lawachara",24.32,91.78,"কমলগঞ্জ","Kamalganj","মৌলভীবাজার","Moulvibazar",[]],
["মাধবকুণ্ড","Madhabkunda",24.63,92.22,"বড়লেখা","Barlekha","মৌলভীবাজার","Moulvibazar",[]],
["পাহাড়পুর","Paharpur",25.03,88.98,"বদলগাছী","Badalgachhi","নওগাঁ","Naogaon",[]],
["মহাস্থানগড়","Mahasthangarh",24.96,89.34,"শিবগঞ্জ","Shibganj","বগুড়া","Bogura",[]],
["ময়নামতি","Mainamati",23.43,91.12,"কুমিল্লা সদর","Cumilla Sadar","কুমিল্লা","Cumilla",[]],
["নীলগিরি","Nilgiri",21.83,92.32,"বান্দরবান সদর","Bandarban Sadar","বান্দরবান","Bandarban",[]],
["নীলাচল","Nilachal",22.18,92.25,"বান্দরবান সদর","Bandarban Sadar","বান্দরবান","Bandarban",[]],
["বগা লেক","Boga Lake",22.12,92.42,"রুমা","Ruma","বান্দরবান","Bandarban",["বগালেক"]],
["কেওক্রাডং","Keokradong",21.95,92.51,"রুমা","Ruma","বান্দরবান","Bandarban",[]],
["হিমছড়ি","Himchhari",21.32,92.05,"কক্সবাজার সদর","Cox's Bazar Sadar","কক্সবাজার","Cox's Bazar",[]],
["ইনানী","Inani",21.19,92.05,"উখিয়া","Ukhiya","কক্সবাজার","Cox's Bazar",["ইনানী বিচ","Inani Beach"]],
["পতেঙ্গা","Patenga",22.23,91.79,"","", "চট্টগ্রাম","Chattogram",[]],
];
export function findPlace(name) {
  if (!name) return null;
  for (const r of PLACES) {
    const names = [r[0], r[1], ...(r[8] || [])];
    if (names.some((n) => nameMatches(name, n, n) || comboMatches(name, n, n)))
      return { bn: r[0], en: r[1], lat: r[2], lon: r[3],
        upazilaBn: r[4], upazilaEn: r[5], districtBn: r[6], districtEn: r[7] };
  }
  return null;
}

const CACHE_MS = 10 * 60 * 1000; // 5–10 min cache per place
const NEGATIVE_CACHE_MS = 60 * 1000; // brief not-found cache (anti-hammer)
const CACHE_MAX = 500; // bounded: a warm instance must not grow forever
const TOTAL_BUDGET_MS = 20000; // whole-request upstream deadline
const cache = new Map();
const inflight = new Map(); // same-input stampede protection

function setBounded(map, key, value, max) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > max) map.delete(map.keys().next().value);
}
function cloneData(d) {
  return typeof structuredClone === "function"
    ? structuredClone(d) : JSON.parse(JSON.stringify(d));
}
function validCoords(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 &&
    !(lat === 0 && lon === 0);
}
const strOrEmpty = (v) => (typeof v === "string" ? v : "");
const numOrNull = (v) =>
  (typeof v === "number" && Number.isFinite(v) ? v : null);

// One alternative place, in the exact shape clients receive, so a
// frontend can offer a choice between same-named places and
// re-query with district/upazila (lat/lon identify the exact
// candidate). Every field is always present; unknown text is "",
// unknown coordinates are null — never invented.
export function normalizeAlternative(a) {
  const src = a && typeof a === "object" ? a : {};
  const lat = numOrNull(typeof src.lat === "number" ? src.lat
    : parseFloat(src.lat));
  const lon = numOrNull(typeof src.lon === "number" ? src.lon
    : parseFloat(src.lon));
  const out = {
    name: strOrEmpty(src.name),
    nameBn: strOrEmpty(src.nameBn),
    district: strOrEmpty(src.district),
    districtBn: strOrEmpty(src.districtBn),
    upazila: strOrEmpty(src.upazila),
    upazilaBn: strOrEmpty(src.upazilaBn),
    division: strOrEmpty(src.division),
    country: strOrEmpty(src.country),
    lat: validCoords(lat, lon) ? lat : null,
    lon: validCoords(lat, lon) ? lon : null,
    label: strOrEmpty(src.label),
  };
  if (!out.label) {
    // Keep the label in one language where possible: Bengali when
    // a Bengali name is known, English otherwise.
    const bn = Boolean(out.nameBn);
    const display = bn ? out.nameBn : out.name;
    const upazilaDisplay = bn ? (out.upazilaBn || out.upazila) : out.upazila;
    const districtDisplay = bn ? (out.districtBn || out.district) : out.district;
    const parts = [];
    const push = (p) => {
      if (p && !parts.some((x) => x.toLowerCase() === p.toLowerCase()))
        parts.push(p);
    };
    // An upazila candidate reads best with its kind named:
    // "কালীগঞ্জ উপজেলা, গাজীপুর জেলা".
    if (display && upazilaDisplay &&
        (display === upazilaDisplay || out.name === out.upazila) &&
        out.nameBn && out.districtBn) {
      push(display + " উপজেলা");
      push(districtDisplay + " জেলা");
    } else {
      push(display);
      if (upazilaDisplay !== display) push(upazilaDisplay);
      push(districtDisplay);
      if (!bn) push(out.division);
      push(bn && out.country === "Bangladesh" ? "বাংলাদেশ" : out.country);
    }
    out.label = parts.join(", ");
  }
  return out;
}
const remainingMs = (deadline, cap) =>
  (deadline ? Math.min(cap, deadline - Date.now()) : cap);

// Memoized: local-list names are normalized on every token scan.
const normCache = new Map();
const norm = (s) => {
  const key = String(s || "");
  if (key.length <= 80) {
    const hit = normCache.get(key);
    if (hit !== undefined) return hit;
  }
  const v = key.toLowerCase()
    .replace(/[।,;:!?'"()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (key.length <= 80) {
    if (normCache.size >= 2000) normCache.clear();
    normCache.set(key, v);
  }
  return v;
};

// Bengali locative/genitive suffixes so ঢাকার/বরিশালে/বানারীপাড়ায় match.
// The remainder after the place name must be a real suffix — an
// arbitrary continuation is a different place (ভোলাগঞ্জ is not ভোলা,
// সিলেটের জাফলং must not swallow জাফলং into the district token).
const NAME_SUFFIXES = new Set([
  "র", "এর", "ের", "য়", "য়ে", "ে", "তে", "এ", "য়ের", "থেকে", "হতে",
  "জেলা", "উপজেলা", "গ্রাম", "সদর",
  "r", "e", "te", "er", "theke", "sadar",
]);
function nameMatches(token, bn, en) {
  const t = norm(token);
  if (!t) return false;
  if (t === norm(en) || t === norm(bn)) return true;
  for (const name of [bn, en]) {
    const n = norm(name);
    if (n && t.startsWith(n) && NAME_SUFFIXES.has(t.slice(n.length)))
      return true;
  }
  return false;
}
// Two/three-token combo match: the whole combo must be the place name
// (Char Fasson, মতলব দক্ষিণ, কক্স বাজার), optionally with a suffix on
// the last token — never just a prefix of the first token.
function comboMatches(combo, bn, en) {
  const squash = (s) => norm(s).replace(/ /g, "");
  const c = squash(combo);
  if (!c) return false;
  for (const name of [bn, en]) {
    const n = squash(name);
    if (!n) continue;
    if (c === n) return true;
    if (c.startsWith(n) && NAME_SUFFIXES.has(c.slice(n.length))) return true;
  }
  return false;
}

// Common old/alternate spellings people actually type. Canonical
// row is returned, so responses keep one consistent name pair.
// (মহাখালী is the correct spelling; the list row has মোহাখালী.)
const NAME_ALIASES = {
  barisal: "barishal", chittagong: "chattogram", comilla: "cumilla",
  jessore: "jashore", bogra: "bogura", "cox bazar": "cox s bazar",
  "coxs bazar": "cox s bazar", "মহাখালী": "মোহাখালী",
};
function aliasCanonical(token) {
  const t = norm(token);
  if (NAME_ALIASES[t]) return NAME_ALIASES[t];
  for (const a in NAME_ALIASES)
    if (t.startsWith(a) && NAME_SUFFIXES.has(t.slice(a.length)))
      return NAME_ALIASES[a];
  return "";
}
function findLocal(list, token) {
  if (!token) return null;
  for (const row of list)
    if (nameMatches(token, row[0], row[1]) || comboMatches(token, row[0], row[1]))
      return row;
  const canon = aliasCanonical(token);
  if (canon)
    for (const row of list)
      if (nameMatches(canon, row[0], row[1]) ||
          comboMatches(canon, row[0], row[1])) return row;
  return null;
}
function findDistrict(token) {
  const r = findLocal(DISTRICTS, token);
  return r ? { bn: r[0], en: r[1], lat: r[2], lon: r[3] } : null;
}
function findUpazilaMatches(token) {
  if (!token) return [];
  let matches = UPAZILAS.filter((r) =>
    nameMatches(token, r[0], r[1]) || comboMatches(token, r[0], r[1]));
  if (!matches.length) {
    const canon = aliasCanonical(token);
    if (canon) matches = UPAZILAS.filter((r) =>
      nameMatches(canon, r[0], r[1]) || comboMatches(canon, r[0], r[1]));
  }
  return matches;
}
function findUpazila(token, districtHint) {
  if (!token) return null;
  const matches = findUpazilaMatches(token);
  if (!matches.length) return null;
  let r = matches[0];
  if (districtHint && matches.length > 1) {
    const d = findDistrict(districtHint);
    const m = matches.find((x) => d ? x[5] === d.en
      : norm(x[5]) === norm(districtHint) || norm(x[4]) === norm(districtHint));
    if (m) r = m;
  }
  return { bn: r[0], en: r[1], lat: r[2], lon: r[3], districtBn: r[4], districtEn: r[5] };
}

// Strip weather/question words from a full question, leaving place tokens.
const STRIP_WORDS = new Set(
  ("আজকে আজ আগামীকাল কাল কালকে পরশু এখন এখনকার আজকের আগামীকালের আবহাওয়া আবহাওয়া তাপমাত্রা কত ডিগ্রি বৃষ্টি বৃষ্টির সম্ভাবনা হবে হচ্ছে পড়বে হতে পারে কি কী কেমন আর ও এবং জানতে চাই বলো বলুন দাও দিন সকালে বিকালে রাতে দুপুরে হয়েছে আছে নাকি " +
    "আমার আমাদের শহর শহরে এলাকায় এলাকার " +
    "weather temperature rain will it today tomorrow now how is the a an in at of please tell me what like chance probability forecast update " +
    "abhawa abohawa abhaoa tapmatra brishti brishtir sombhabona hobe hocche porbe kemon ajke aj agamikal ekhon ekhonkar ajker agamikaler koto degree ar o ebong janate chai bolo bolun ki ache naki").split(" ")
);
function extractPlaceTokens(q) {
  return norm(q)
    .split(" ")
    .filter((w) => w && !STRIP_WORDS.has(w) && !markerKind(w));
}

// Bengali place markers, with suffixes: জেলার/জেলায়, উপজেলার/উপজেলায়,
// গ্রামের/গ্রামে/গ্রামটি, ইউনিয়নের... A long suffix (গ্রামগঞ্জ) is a name.
const MARKERS = {
  district: ["জেলা", "district", "jela"],
  upazila: ["উপজেলা", "upazila", "upojela"],
  village: ["গ্রাম", "village", "gram"],
  union: ["ইউনিয়ন", "union"],
};
function markerKind(token) {
  const t = norm(token);
  for (const kind in MARKERS)
    for (const m of MARKERS[kind])
      if (t === m || (t.startsWith(m) && t.length - m.length <= 2)) return kind;
  return "";
}
const isBengali = (s) => /[\u0980-\u09FF]/.test(String(s || ""));

// Parse a full question into village / upazila / district separately.
// "বরিশাল জেলার বানারীপাড়া উপজেলার পূর্ব মালুহার গ্রামের আবহাওয়া"
//   -> village পূর্ব মালুহার, upazila বানারীপাড়া, district বরিশাল
// "পূর্ব মালুহার, বানারীপাড়া — তাপমাত্রা কত?" -> village + upazila
// "বানারীপাড়ার আবহাওয়া" -> upazila only; "ঢাকার আবহাওয়া" -> district.
export function parsePlaceQuestion(q) {
  // Cap length/tokens: every token scans the local lists, so an
  // unbounded question is a CPU-amplification vector.
  const tokens = norm(String(q || "").slice(0, 1000)
    .replace(/[,،—–-]/g, " ")).split(" ").filter(Boolean).slice(0, 120);
  const out = { village: "", upazila: "", district: "", union: "", explicitVillage: false };
  const consumed = new Set();
  const meaningful = (i) =>
    i >= 0 && i < tokens.length && !consumed.has(i) &&
    !STRIP_WORDS.has(tokens[i]) && !markerKind(tokens[i]);
  // Pass 1: explicit markers (X জেলার, X উপজেলার, X গ্রামের...).
  for (let i = 0; i < tokens.length; i++) {
    const kind = markerKind(tokens[i]);
    if (!kind || i === 0) continue;
    if (kind === "village" || kind === "union") {
      let nameIdx = [];
      for (let j = 0; j < i; j++) if (meaningful(j)) nameIdx.push(j);
      // District/upazila-possessive before the village name
      // (সিলেটের ঝুমঝুমপুর গ্রামে, বানারীপাড়ার পূর্ব মালুহার গ্রামে):
      // that leading token is the hint, not part of the village name.
      while (nameIdx.length > 1) {
        const first = tokens[nameIdx[0]];
        const combo2 = nameIdx.length > 2
          ? first + " " + tokens[nameIdx[1]] : "";
        const d2 = combo2 ? findDistrict(combo2) : null;
        const u2 = combo2 ? findUpazila(combo2, out.district) : null;
        if (combo2 && (d2 || u2) &&
            (DISTRICTS.some((r) => comboMatches(combo2, r[0], r[1])) ||
             UPAZILAS.some((r) => comboMatches(combo2, r[0], r[1])))) {
          if (d2 && !out.district) out.district = d2.bn;
          else if (u2 && !out.upazila) out.upazila = u2.bn;
          consumed.add(nameIdx[0]); consumed.add(nameIdx[1]);
          nameIdx = nameIdx.slice(2);
          continue;
        }
        const d1 = findDistrict(first);
        const u1 = findUpazila(first, out.district);
        if (d1 && !out.district) { out.district = d1.bn; }
        else if (u1 && !out.upazila) { out.upazila = u1.bn; }
        else break;
        consumed.add(nameIdx[0]);
        nameIdx = nameIdx.slice(1);
      }
      if (nameIdx.length) {
        out[kind] = nameIdx.map((j) => tokens[j]).join(" ");
        if (kind === "village") out.explicitVillage = true;
        nameIdx.forEach((j) => consumed.add(j));
      }
      consumed.add(i);
      continue;
    }
    // district/upazila: name is the token before the marker (two tokens
    // for "Char Fasson upazila" / "বরিশাল সদর উপজেলা").
    let nameIdx = [];
    if (meaningful(i - 1)) {
      nameIdx = [i - 1];
      if (meaningful(i - 2)) {
        const combo = tokens[i - 2] + " " + tokens[i - 1];
        if (tokens[i - 1] === "সদর" || tokens[i - 1] === "sadar" ||
            findUpazila(combo) || findDistrict(combo))
          nameIdx = [i - 2, i - 1];
      }
    }
    if (nameIdx.length && !out[kind])
      out[kind] = nameIdx.map((j) => tokens[j]).join(" ");
    nameIdx.forEach((j) => consumed.add(j));
    consumed.add(i);
  }
  // Pass 2: classify remaining tokens against known upazila/district
  // names. A token matching both (শেরপুর = district + Bogura upazila)
  // is held ambiguous until another district token disambiguates it.
  const leftover = [];
  let ambiguous = null;
  for (let i = 0; i < tokens.length; i++) {
    if (!meaningful(i)) continue;
    // Well-known village/place named alone or after a district-
    // possessive (সিলেটের জাফলং): it is the village, never swallowed
    // by the district token before it.
    if (!out.village) {
      let placed = false;
      for (const len of [3, 2, 1]) {
        if (len > 1 && !meaningful(i + len - 1)) continue;
        const combo = tokens.slice(i, i + len).join(" ");
        const place = findPlace(combo);
        if (place) {
          out.village = place.bn;
          for (let j = i; j < i + len; j++) consumed.add(j);
          i += len - 1; placed = true; break;
        }
      }
      if (placed) continue;
    }
    if (meaningful(i + 1)) {
      // Combo must BE the upazila/district name (Char Fasson,
      // মতলব দক্ষিণ) — a district-possessive + village pair
      // (সিলেটের জাফলং, বরিশালের পূর্ব) must not match as a combo.
      const combo = tokens[i] + " " + tokens[i + 1];
      const cu = UPAZILAS.some((r) => comboMatches(combo, r[0], r[1]))
        ? findUpazila(combo, out.district) : null;
      const cd = (DISTRICTS.some((r) => comboMatches(combo, r[0], r[1])) ||
          aliasCanonical(combo)) ? findDistrict(combo) : null;
      if (cu && !out.upazila && !cd) {
        out.upazila = cu.bn; consumed.add(i); consumed.add(i + 1); i++; continue;
      }
      if (cd && !out.district) {
        out.district = cd.bn; consumed.add(i); consumed.add(i + 1); i++; continue;
      }
    }
    const up = findUpazila(tokens[i], out.district);
    const dist = findDistrict(tokens[i]);
    if (up && dist && up.districtEn !== dist.en && !out.upazila && !out.district) {
      ambiguous = { token: tokens[i], up, dist }; consumed.add(i); continue;
    }
    if (up && !out.upazila && (!dist || out.district)) {
      out.upazila = up.bn; consumed.add(i); continue;
    }
    if (dist && !out.district) {
      out.district = dist.bn; consumed.add(i); continue;
    }
    if ((up && out.upazila) || (dist && out.district)) { consumed.add(i); continue; }
    leftover.push(tokens[i]);
  }
  if (ambiguous) {
    const d = findDistrict(out.district);
    if (d && ambiguous.up.districtEn === d.en) out.upazila = ambiguous.up.bn;
    else if (!out.district) out.district = ambiguous.dist.bn;
    else if (!out.upazila) out.upazila = ambiguous.up.bn;
  }
  if (!out.village && leftover.length) out.village = leftover.join(" ");
  // "বরিশাল সদর আবহাওয়া" is the district centre, not a village সদর.
  if ((out.village === "সদর" || out.village === "sadar") &&
      (out.district || out.upazila)) out.village = "";
  return out;
}

// Parse input (string = city, or params object) into resolver target.
// Explicit village/upazila/district in the question always win over
// hints (city/stored district) — given info is never re-asked.
// Only plain strings (or finite numbers) are place input; arrays/
// objects from a crafted query must not become "[object Object]"
// geocoding queries. Lengths are capped for the same reason.
function cleanParam(v, max) {
  if (typeof v === "string") return v.trim().slice(0, max);
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}
export function parseWeatherInput(input) {
  const p = typeof input === "string" ? { city: input } : input || {};
  const out = {
    q: cleanParam(p.q, 500),
    city: cleanParam(p.city, 120),
    village: cleanParam(p.village, 120),
    union: cleanParam(p.union, 120),
    upazila: cleanParam(p.upazila, 120),
    district: cleanParam(p.district, 120),
    explicitVillage: !!cleanParam(p.village, 120),
  };
  if (out.q) {
    const parsed = parsePlaceQuestion(out.q);
    if (parsed.village) { out.village = parsed.village; out.explicitVillage = parsed.explicitVillage; }
    if (parsed.union && !out.union) out.union = parsed.union;
    if (parsed.upazila) out.upazila = parsed.upazila;
    if (parsed.district) out.district = parsed.district;
  }
  if (out.city) {
    const cityDistrict = findDistrict(out.city);
    if (!cityDistrict && !out.upazila && !out.district && !out.explicitVillage)
      out.village = out.city; // known foreign city (London) named in question
    if (!out.village && !out.upazila && !out.district) {
      // Bare city question: district centre, or a bare place to geocode.
      if (cityDistrict) out.district = cityDistrict.bn;
      else if (!out.q) out.village = out.city;
    } else if (cityDistrict && !out.district) {
      out.district = cityDistrict.bn; // city named in question = hint
    }
  }
  return out;
}

async function fetchJson(url, fetchImpl, opts = {}) {
  const timeoutMs = opts.timeoutMs || 9000;
  if (!(timeoutMs > 0)) throw new Error("upstream deadline exceeded");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetchImpl(url, { signal: ctrl.signal,
      headers: opts.headers || undefined });
    if (!r || !r.ok || typeof r.json !== "function")
      throw new Error("upstream " + (r && r.status));
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

// Bengali -> Latin transliteration for geocoding spelling variants
// (বানারীপাড়া -> banaripara, পূর্ব মালুহার -> purbo/purba maluhar).
const BN_CONS = { "ক":"k","খ":"kh","গ":"g","ঘ":"gh","ঙ":"ng","চ":"ch","ছ":"chh","জ":"j","ঝ":"jh","ঞ":"n","ট":"t","ঠ":"th","ড":"d","ঢ":"dh","ণ":"n","ত":"t","থ":"th","দ":"d","ধ":"dh","ন":"n","প":"p","ফ":"f","ব":"b","ভ":"bh","ম":"m","য":"j","র":"r","ল":"l","শ":"sh","ষ":"sh","স":"s","হ":"h","ড়":"r","ঢ়":"rh","য়":"y","ৎ":"t" };
const BN_VOWEL = { "অ":"o","আ":"a","ই":"i","ঈ":"i","উ":"u","ঊ":"u","ঋ":"ri","এ":"e","ঐ":"oi","ও":"o","ঔ":"ou" };
const BN_SIGN = { "া":"a","ি":"i","ী":"i","ু":"u","ূ":"u","ৃ":"ri","ে":"e","ৈ":"oi","ো":"o","ৌ":"ou","ং":"ng","ঃ":"h","ঁ":"" };
export function transliterateBn(s, inherent = true) {
  const chars = [...String(s || "")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    let next = chars[i + 1] || "";
    if (next === "়") { // nukta: ড় / ঢ় / য় as separate codepoints
      c = c === "ড" ? "ড়" : c === "ঢ" ? "ঢ়" : c === "য" ? "য়" : c;
      i++; next = chars[i + 1] || "";
    }
    if (BN_CONS[c]) {
      out += BN_CONS[c];
      if (BN_SIGN[next] !== undefined) { out += BN_SIGN[next]; i++; }
      else if (next === "্") { i++; }
      else if (inherent && i < chars.length - 1 && next !== " ") out += "o";
    } else if (BN_VOWEL[c]) out += BN_VOWEL[c];
    else if (BN_SIGN[c] !== undefined) out += BN_SIGN[c];
    else if (c !== "্" && c !== "়") out += c;
  }
  return out.replace(/\s+/g, " ").trim();
}
// Several spellings to try for one place name, best first.
export function spellingVariants(name) {
  const n = String(name || "").trim().slice(0, 120);
  if (!n) return [];
  const vars = [n];
  if (isBengali(n)) {
    const t = transliterateBn(n);
    const t2 = transliterateBn(n, false); // inherent vowel dropped: testpur
    if (t) {
      vars.push(t, t2, t.replace(/o\b/g, "a"), t2.replace(/o\b/g, "a"),
        t + "a", t2 + "a", t + " Upazila", t2 + " Upazila",
        t.replace(/ph/g, "f"), t.replace(/bh/g, "v"));
    }
  } else {
    vars.push(n + " Upazila");
  }
  return [...new Set(vars.map((v) => v.trim()).filter(Boolean))];
}

async function geocode(name, fetchImpl, countryCode, deadline) {
  const geo = await fetchJson(
    "https://geocoding-api.open-meteo.com/v1/search?name=" +
      encodeURIComponent(name) +
      "&count=5&language=en&format=json" +
      (countryCode ? "&countryCode=" + countryCode : ""),
    fetchImpl, { timeoutMs: remainingMs(deadline, 6000) }
  );
  return (geo && Array.isArray(geo.results)) ? geo.results : [];
}

// A geocoding hit only counts if its name actually matches the asked
// place (or its transliteration) — never show a fuzzy stranger.
function geoExact(cand, result) {
  const rn = norm(result && result.name);
  if (!rn) return false;
  const forms = [norm(cand), norm(transliterateBn(cand)),
    norm(transliterateBn(cand, false)),
    norm(transliterateBn(cand)).replace(/o\b/g, "a"),
    norm(transliterateBn(cand, false)).replace(/o\b/g, "a")];
  // Only a generic suffix may differ. A bare prefix is a different
  // place: asked "Purbo Maluhar", a hit named just "Purbo" (or
  // "Maluhar Para" for "Maluhar") must never count as exact.
  const GENERIC = new Set(["upazila", "village", "gram", "union",
    "town", "sadar", "city"]);
  return forms.some((f) => {
    if (!f) return false;
    if (rn === f) return true;
    if (rn.startsWith(f + " ") && GENERIC.has(rn.slice(f.length + 1)))
      return true;
    if (f.startsWith(rn + " ") && GENERIC.has(f.slice(rn.length + 1)))
      return true;
    return false;
  });
}

// Pick best geocoding result: prefer BD, then district/upazila hint
// match, then exact name match. Returns {place, alternatives}.
function pickGeocode(results, name, districtHint, upazilaHint,
  requireExact, bdContext) {
  // In BD context a clearly foreign hit is never the asked place,
  // even with an exact same name across the border. A missing
  // country_code is tolerated (unknown, not proven foreign).
  // Hits without usable coordinates are dropped, never forecast.
  let pool = (results || []).filter((r) => r &&
    validCoords(Number(r.latitude), Number(r.longitude)) &&
    (!bdContext || !r.country_code || norm(r.country_code) === "bd"));
  if (requireExact) pool = pool.filter((r) => geoExact(name, r));
  if (!pool.length) return null;
  const hintD = findDistrict(districtHint);
  const hintU = findUpazila(upazilaHint, districtHint);
  const hintNames = [norm(districtHint), hintD && norm(hintD.en), hintD && norm(hintD.bn),
    norm(upazilaHint), hintU && norm(hintU.en), hintU && norm(hintU.bn)].filter(Boolean);
  const scored = pool.map((r, i) => {
    let s = -i;
    if (r.country_code === "BD") s += 100;
    const admins = [r.admin1, r.admin2, r.admin3, r.admin4].map(norm);
    if (hintNames.some((h) => admins.some((a) => a && (a.includes(h) || h.includes(a))))) s += 50;
    if (geoExact(name, r)) s += 20;
    return { r, s };
  }).sort((a, b) => b.s - a.s);
  const best = scored[0].r;
  const sameName = pool.filter(
    (r) => norm(r.name) === norm(best.name) && r !== best
  );
  return {
    place: best,
    alternatives: sameName.slice(0, 4).map((r) => {
      const dist = findDistrict(r.admin2 || "");
      const up = r.admin3 ? findUpazila(r.admin3, r.admin2 || "") : null;
      return normalizeAlternative({
        name: strOrEmpty(r.name),
        nameBn: dist && norm(r.name) === norm(dist.en) ? dist.bn : "",
        district: strOrEmpty(r.admin2),
        districtBn: dist ? dist.bn : "",
        upazila: strOrEmpty(r.admin3),
        upazilaBn: up && norm(up.en) === norm(r.admin3) ? up.bn : "",
        division: strOrEmpty(r.admin1), country: strOrEmpty(r.country),
        lat: Number(r.latitude), lon: Number(r.longitude),
      });
    }),
  };
}

// Geocode one place trying every spelling variant. BD places are
// searched with countryCode=BD first. Returns {picked, geoError}.
async function geocodePlace(name, districtHint, upazilaHint, fetchImpl,
  bdContext, deadline) {
  let answered = false;
  const variants = spellingVariants(name);
  for (let vi = 0; vi < variants.length; vi++) {
    const variant = variants[vi];
    if (deadline && remainingMs(deadline, 6000) <= 0) break;
    let results = [];
    try {
      results = await geocode(variant, fetchImpl, bdContext ? "BD" : "",
        deadline);
      answered = true;
      // Unfiltered rescue (a BD hit whose country metadata is
      // missing) only for the two best spellings: doing it for
      // every variant doubles the call count for unknown villages
      // (measured 14 geocode calls for one Bengali village).
      if (bdContext && !results.length && vi < 2 &&
          remainingMs(deadline, 6000) > 0)
        results = await geocode(variant, fetchImpl, "", deadline);
    } catch (e) {
      break; // do not hammer a failing source with more variants
    }
    const picked = pickGeocode(results, variant, districtHint,
        upazilaHint, true, bdContext) ||
      pickGeocode(results, name, districtHint, upazilaHint, true,
        bdContext);
    if (picked) return { picked, geoError: false };
  }
  // Upstream error only when no variant ever got an answer; some
  // answered-empty variants still allow the honest ask/fallback.
  return { picked: null, geoError: !answered };
}


// ---- OpenStreetMap Nominatim (second geocoding source) ----
// Used only after Open-Meteo exact-match fails, so village names
// asked alone resolve more often. Usage policy: identify the app,
// at most ~1 request/second (serialized queue), cache results.
const NOMINATIM_UA =
  "BaralAI/1.0 (https://baral-ai-pink.vercel.app; village weather lookup)";
const NOMINATIM_CACHE_MS = 60 * 60 * 1000;
const NOMINATIM_CACHE_MAX = 500;
const NOMINATIM_QUEUE_MAX = 24; // queued+running; beyond this, fail fast
const nominatimCache = new Map();
const nominatimInflight = new Map(); // identical URL asked concurrently
let nominatimChain = Promise.resolve();
let nominatimLastAt = 0;
let nominatimPending = 0;
function nominatimSearch(url, fetchImpl, deadline) {
  const hit = nominatimCache.get(url);
  if (hit && Date.now() - hit.at < NOMINATIM_CACHE_MS)
    return Promise.resolve(hit.results);
  if (hit) nominatimCache.delete(url);
  const flying = nominatimInflight.get(url);
  if (flying) return flying;
  if (nominatimPending >= NOMINATIM_QUEUE_MAX)
    return Promise.reject(new Error("nominatim queue full"));
  nominatimPending++;
  const run = async () => {
    try {
      const wait = Math.max(0, nominatimLastAt + 1100 - Date.now());
      if (wait) {
        // Never queue past the caller's deadline.
        if (deadline && wait >= remainingMs(deadline, 8000))
          throw new Error("upstream deadline exceeded");
        await new Promise((r) => setTimeout(r, wait));
      }
      nominatimLastAt = Date.now();
      const results = await fetchJson(url, fetchImpl, {
        timeoutMs: remainingMs(deadline, 8000),
        headers: { "User-Agent": NOMINATIM_UA,
          Accept: "application/json" },
      });
      const list = Array.isArray(results) ? results : [];
      setBounded(nominatimCache, url,
        { at: Date.now(), results: list }, NOMINATIM_CACHE_MAX);
      return list;
    } finally {
      nominatimPending--;
    }
  };
  const p = nominatimChain.then(run, run);
  nominatimChain = p.then(() => {}, () => {});
  nominatimInflight.set(url, p);
  const cleanup = () => {
    if (nominatimInflight.get(url) === p) nominatimInflight.delete(url);
  };
  p.then(cleanup, cleanup);
  return p;
}

function stripGenericName(s) {
  return norm(s).replace(/\b(village|gram|upazila|union|town)\b/g, "")
    .replace(/\s+/g, " ").trim();
}
function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return dp[b.length];
}
// Name-match score for a Nominatim hit: 100 exact (any language /
// transliteration form), 80 one-letter spelling difference on a
// long name, else 0. Prefix-only matches (মালুহার vs পূর্ব মালুহার)
// never count — that is a different village.
function nominatimNameScore(name, result) {
  const forms = spellingVariants(name)
    .filter((v) => !/ upazila$/i.test(v)).map(stripGenericName)
    .filter(Boolean);
  const addr = (result && result.address) || {};
  const cands = [result && result.name,
    ...Object.values((result && result.namedetails) || {}),
    addr.village, addr.hamlet, addr.town, addr.suburb,
    addr.neighbourhood, addr.city_district]
    .filter(Boolean).map(stripGenericName).filter(Boolean);
  let best = 0;
  for (const c of cands) for (const f of forms) {
    if (c === f) best = Math.max(best, 100);
    else if (Math.min(c.length, f.length) >= 7 &&
      editDistance(c, f) <= 1) best = Math.max(best, 80);
  }
  return best;
}
// Pick a Nominatim hit only when it is clearly the asked place:
// exact/near-exact name, BD when in BD context, no conflict with a
// given district, and not ambiguous across districts with no hint.
function pickNominatim(results, name, districtHint, upazilaHint, bdContext) {
  const hintD = findDistrict(districtHint);
  const hintU = findUpazila(upazilaHint, districtHint);
  const hintNames = [norm(districtHint), hintD && norm(hintD.en),
    hintD && norm(hintD.bn), norm(upazilaHint),
    hintU && norm(hintU.en), hintU && norm(hintU.bn)].filter(Boolean);
  const scored = [];
  for (const r of results || []) {
    const addr = (r && r.address) || {};
    if (!r || !validCoords(parseFloat(r.lat), parseFloat(r.lon)))
      continue;
    if (bdContext && addr.country_code &&
      norm(addr.country_code) !== "bd") continue;
    if (bdContext && addr.country &&
      !["bangladesh", "বাংলাদেশ", "bd"].includes(norm(addr.country)))
      continue;
    const score = nominatimNameScore(name, r);
    if (!score) continue;
    const countyDistrict = findDistrict(addr.county || "") ||
      findDistrict(addr.state_district || "");
    if (hintD && countyDistrict && countyDistrict.en !== hintD.en)
      continue; // same name, wrong district — never show it
    const adminText = norm([addr.county, addr.state_district, addr.state,
      addr.municipality, addr.town, r.display_name].filter(Boolean).join(" "));
    const hintMatch = hintNames.some((h) => h && adminText.includes(h));
    let s = score + (hintMatch ? 50 : 0);
    if (r.class === "place") s += 10;
    if (["village", "hamlet", "town", "suburb", "neighbourhood"]
      .includes(r.type)) s += 5;
    scored.push({ r, s, score, hintMatch,
      county: countyDistrict ? countyDistrict.en : norm(addr.county || "") });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.s - a.s);
  const top = scored[0];
  const toAlternative = (x) => {
    const addr = x.r.address || {};
    const names = x.r.namedetails || {};
    const dist = findDistrict(addr.county || "") ||
      findDistrict(addr.state_district || "");
    const upazilaName = strOrEmpty(addr.municipality) ||
      strOrEmpty(addr.city_district);
    const up = upazilaName
      ? findUpazila(upazilaName, dist ? dist.en : "") : null;
    return normalizeAlternative({
      name: strOrEmpty(names["name:en"]) || strOrEmpty(x.r.name),
      nameBn: strOrEmpty(names["name:bn"]),
      district: dist ? dist.en : strOrEmpty(addr.county),
      districtBn: dist ? dist.bn : "",
      upazila: upazilaName,
      upazilaBn: up && norm(up.en) === norm(upazilaName) ? up.bn : "",
      division: strOrEmpty(addr.state),
      country: strOrEmpty(addr.country),
      lat: parseFloat(x.r.lat), lon: parseFloat(x.r.lon),
    });
  };
  // One-letter spelling match needs corroboration: a hint match or
  // being the only candidate.
  if (top.score < 100 && !top.hintMatch && scored.length > 1) return null;
  // Exact name in several districts and nothing to tell them apart:
  // ambiguous — honest ask beats showing the wrong village. The
  // candidates ride along so the frontend can offer the choice
  // (re-query with the chosen district/upazila) instead of a
  // dead-end error.
  const exactCounties = new Set(scored
    .filter((x) => x.score === 100 && x.county).map((x) => x.county));
  if (!hintNames.length && exactCounties.size > 1)
    return { ambiguous: true,
      alternatives: scored.filter((x) => x.score === 100)
        .slice(0, 5).map(toAlternative) };
  return {
    place: top.r,
    alternatives: scored.slice(1, 5).map(toAlternative),
  };
}
// Try spelling variants (Bengali + transliterations) on Nominatim,
// with the given upazila/district as query context when present.
async function geocodePlaceNominatim(name, districtHint, upazilaHint,
  fetchImpl, bdContext, deadline) {
  const variants = spellingVariants(name)
    .filter((v) => !/ upazila$/i.test(v)).slice(0, 4);
  const context = [upazilaHint, districtHint].filter(Boolean).join(", ");
  let geoError = false;
  for (const variant of variants) {
    if (deadline && remainingMs(deadline, 8000) <= 0) {
      geoError = true;
      break;
    }
    const q = variant + (context ? ", " + context : "") +
      (bdContext ? ", Bangladesh" : "");
    const url = "https://nominatim.openstreetmap.org/search?format=jsonv2" +
      "&limit=5&addressdetails=1&namedetails=1&accept-language=bn,en" +
      (bdContext ? "&countrycodes=bd" : "") +
      "&q=" + encodeURIComponent(q);
    let results;
    try {
      results = await nominatimSearch(url, fetchImpl, deadline);
    } catch (e) {
      geoError = true;
      break; // source down: do not hammer it with more variants
    }
    const picked = pickNominatim(results, name, districtHint,
      upazilaHint, bdContext);
    if (picked && picked.ambiguous)
      return { picked: null, geoError: false,
        ambiguousAlternatives: picked.alternatives || [] };
    if (picked) return { picked, geoError: false };
  }
  return { picked: null, geoError };
}

const HONEST_NOTE_BN = "এই গ্রাম ও আশপাশের গ্রিড পূর্বাভাস অনুযায়ী";

// Resolve an upazila name to coordinates: local list first, then
// geocoding with several English spellings (Banaripara,
// Banaripara Upazila, transliterations), countryCode=BD.
async function resolveUpazila(name, districtHint, fetchImpl, deadline) {
  const local = findUpazila(name, districtHint);
  if (local) {
    // Same upazila name in several districts (কালীগঞ্জ x4, মিরপুর x2)
    // with no district given to tell them apart: the first local
    // match is shown, but the others are listed as alternatives
    // instead of being silently hidden.
    const matches = findUpazilaMatches(name);
    const hintD = findDistrict(districtHint);
    const alternatives = (matches.length > 1 &&
        !(hintD && local.districtEn === hintD.en))
      ? matches.filter((r) => !(r[0] === local.bn &&
            r[5] === local.districtEn))
          .map((r) => normalizeAlternative({
            name: r[1], nameBn: r[0], district: r[5], districtBn: r[4],
            upazila: r[1], upazilaBn: r[0], division: "",
            country: "Bangladesh", lat: r[2], lon: r[3],
          }))
      : [];
    return { name: local.en, nameBn: local.bn, lat: local.lat, lon: local.lon,
      district: local.districtEn, districtBn: local.districtBn,
      upazila: local.en, upazilaBn: local.bn, country: "Bangladesh",
      ...(alternatives.length ? { alternatives } : {}) };
  }
  // "ঢাকা সদর" names its own district: that wins over any stored
  // district hint. Bare "সদর" falls back to the hint district.
  const sadarBase = /(^|\s)(সদর|sadar)$/.test(norm(name))
    ? findDistrict(norm(name).replace(/\s*(সদর|sadar)$/, "")) : null;
  const hintDistrict = sadarBase || findDistrict(districtHint);
  if (/(^|\s)(সদর|sadar)$/.test(norm(name)) && hintDistrict)
    return { name: hintDistrict.en + " Sadar", nameBn: hintDistrict.bn + " সদর",
      lat: hintDistrict.lat, lon: hintDistrict.lon,
      district: hintDistrict.en, districtBn: hintDistrict.bn,
      upazila: hintDistrict.en + " Sadar", upazilaBn: hintDistrict.bn + " সদর",
      country: "Bangladesh" };
  const { picked, geoError } = await geocodePlace(name, districtHint, "",
    fetchImpl, true, deadline);
  if (picked) {
    const r = picked.place;
    const dist = findDistrict(r.admin2 || "");
    return { name: strOrEmpty(r.name), nameBn: isBengali(name) ? name : "",
      lat: Number(r.latitude), lon: Number(r.longitude),
      district: strOrEmpty(r.admin2) ||
        (hintDistrict ? hintDistrict.en : ""),
      // Never pair an admin2 from one district with the Bengali
      // name of the hint district.
      districtBn: dist ? dist.bn
        : (!r.admin2 && hintDistrict ? hintDistrict.bn : ""),
      upazila: strOrEmpty(r.name), upazilaBn: isBengali(name) ? name : "",
      division: strOrEmpty(r.admin1), country: strOrEmpty(r.country),
      timezone: strOrEmpty(r.timezone),
      alternatives: picked.alternatives };
  }
  return geoError ? { upstreamError: true } : null;
}

async function resolveDistrict(name, fetchImpl, deadline) {
  const local = findDistrict(name);
  if (local)
    return { name: local.en, nameBn: local.bn, lat: local.lat, lon: local.lon,
      district: local.en, districtBn: local.bn, upazila: "", upazilaBn: "",
      country: "Bangladesh" };
  const { picked, geoError } = await geocodePlace(name, "", "",
    fetchImpl, true, deadline);
  if (picked) {
    const r = picked.place;
    const dist = findDistrict(r.admin2 || "") || findDistrict(r.name || "");
    return { name: strOrEmpty(r.name), nameBn: isBengali(name) ? name : "",
      lat: Number(r.latitude), lon: Number(r.longitude),
      district: strOrEmpty(r.admin2) || strOrEmpty(r.name),
      districtBn: dist ? dist.bn : "",
      upazila: "", upazilaBn: "", division: strOrEmpty(r.admin1),
      country: strOrEmpty(r.country), timezone: strOrEmpty(r.timezone),
      alternatives: picked.alternatives };
  }
  return geoError ? { upstreamError: true } : null;
}

// Multi-stage resolver. Fallback chain: village -> upazila -> district.
// Returns resolved place or {notFound, name} / {upstreamError}.
// A village that cannot be found falls back to the upazila named in
// the question (never re-asked), then to the district centre, each
// time with requestedPlace set so the card can warn honestly.
export async function resolvePlace(target, fetchImpl = fetch,
  deadline = Date.now() + TOTAL_BUDGET_MS) {
  const village = target.village || target.union || "";
  const upazilaName = target.upazila || "";
  const districtName = target.district || "";

  if (!village && !upazilaName && !districtName) {
    const d = findDistrict("Dhaka");
    return { name: d.en, nameBn: d.bn, lat: d.lat, lon: d.lon,
      district: d.en, districtBn: d.bn, upazila: "", upazilaBn: "",
      country: "Bangladesh", sourceLevel: "district_default" };
  }

  if (village) {
    // Well-known village/place asked by name alone (বিরিশিরি, জাফলং,
    // সাজেক, কুয়াকাটা...): local lookup wins over geocoding and over
    // any stored-district hint — its own upazila/district is shown.
    const known = findPlace(village);
    if (known)
      return { name: known.en, nameBn: known.bn, lat: known.lat, lon: known.lon,
        district: known.districtEn, districtBn: known.districtBn,
        upazila: known.upazilaEn, upazilaBn: known.upazilaBn,
        country: "Bangladesh", sourceLevel: "exact_village" };
    // The named place is itself a known upazila town (বানারীপাড়া গ্রামে
    // / bare বানারীপাড়া) and no different upazila was given: direct.
    const vUp = findUpazila(village, districtName);
    const givenUp = upazilaName ? findUpazila(upazilaName, districtName) : null;
    if (vUp && (!upazilaName || (givenUp && givenUp.en === vUp.en) ||
        norm(upazilaName) === norm(vUp.bn) || norm(upazilaName) === norm(vUp.en))) {
      const direct = await resolveUpazila(village, districtName, fetchImpl, deadline);
      if (direct && !direct.upstreamError)
        return { ...direct, sourceLevel: "exact_village" };
    }
    // Geocode the village itself (exact name match required).
    // A union is a BD administrative unit: always BD context, and
    // its card is village-level (grid note), like an explicit village.
    const bdContext = target.explicitVillage || !!target.union ||
      !!upazilaName || !!districtName;
    let { picked, geoError } = await geocodePlace(
      village, districtName, upazilaName, fetchImpl, bdContext, deadline);
    let ambiguousAlternatives = [];
    if (!picked) {
      // Second source: OpenStreetMap Nominatim knows many villages
      // Open-Meteo misses. Strict name match; see pickNominatim.
      const nom = await geocodePlaceNominatim(
        village, districtName, upazilaName, fetchImpl, bdContext,
        deadline);
      if (nom.picked) {
        const r = nom.picked.place;
        const addr = r.address || {};
        const names = r.namedetails || {};
        const dist = findDistrict(addr.county || "") ||
          findDistrict(addr.state_district || "");
        const hintDistrict = findDistrict(districtName);
        const isBd = norm(addr.country_code) === "bd" ||
          ["bangladesh", "বাংলাদেশ", "bd"].includes(norm(addr.country));
        return { name: strOrEmpty(names["name:en"]) ||
            strOrEmpty(r.name) || village,
          nameBn: strOrEmpty(names["name:bn"]) ||
            (isBengali(village) ? village : ""),
          lat: parseFloat(r.lat), lon: parseFloat(r.lon),
          district: dist ? dist.en :
            (strOrEmpty(addr.county) ||
              (hintDistrict ? hintDistrict.en : "")),
          districtBn: dist ? dist.bn
            : (!addr.county && hintDistrict ? hintDistrict.bn : ""),
          upazila: givenUp ? givenUp.en : "",
          upazilaBn: givenUp ? givenUp.bn : "",
          division: strOrEmpty(addr.state),
          country: strOrEmpty(addr.country),
          alternatives: nom.picked.alternatives,
          geocoder: "OpenStreetMap Nominatim",
          // A BD village/town hit is a village-level grid card
          // (with the honest note) even when asked by bare name;
          // a foreign city stays nearby_grid without the note.
          sourceLevel: target.explicitVillage || bdContext || isBd
            ? "exact_village" : "nearby_grid" };
      }
      if (nom.ambiguousAlternatives)
        ambiguousAlternatives = nom.ambiguousAlternatives;
      // Upstream error only if both geocoders failed; one source
      // answering "not found" still allows the honest ask/fallback.
      geoError = geoError && nom.geoError;
    }
    if (picked) {
      const r = picked.place;
      const dist = findDistrict(r.admin2 || "");
      const hintDistrict = findDistrict(districtName);
      const isBd = norm(r.country_code) === "bd" ||
        ["bangladesh", "bd"].includes(norm(r.country));
      return { name: strOrEmpty(r.name),
        nameBn: isBengali(village) ? village :
          (dist && norm(r.name) === norm(dist.en) ? dist.bn : ""),
        lat: Number(r.latitude), lon: Number(r.longitude),
        district: strOrEmpty(r.admin2) ||
          (hintDistrict ? hintDistrict.en : ""),
        districtBn: dist ? dist.bn
          : (!r.admin2 && hintDistrict ? hintDistrict.bn : ""),
        upazila: strOrEmpty(r.admin3) || (givenUp ? givenUp.en : ""),
        // Bengali upazila name only when it pairs with the English
        // one actually shown (admin3 may be a different upazila).
        upazilaBn: (givenUp && (!r.admin3 ||
            norm(r.admin3) === norm(givenUp.en) ||
            norm(r.admin3) === norm(givenUp.bn))) ? givenUp.bn : "",
        division: strOrEmpty(r.admin1), country: strOrEmpty(r.country),
        timezone: strOrEmpty(r.timezone),
        alternatives: picked.alternatives,
        sourceLevel: (target.explicitVillage || target.union || isBd)
          ? "exact_village" : "nearby_grid" };
    }
    // Village not found -> upazila named in the question.
    if (upazilaName) {
      const up = await resolveUpazila(upazilaName, districtName, fetchImpl, deadline);
      if (up && !up.upstreamError)
        return { ...up, sourceLevel: "upazila_fallback",
          requestedPlace: village, requestedKind: "village" };
      if (up && up.upstreamError && !districtName) return { upstreamError: true };
    }
    // -> district centre, still with a warning.
    if (districtName) {
      const dist = await resolveDistrict(districtName, fetchImpl, deadline);
      if (dist && !dist.upstreamError)
        return { ...dist, upazila: givenUp ? givenUp.en : upazilaName,
          upazilaBn: givenUp ? givenUp.bn : (isBengali(upazilaName) ? upazilaName : ""),
          sourceLevel: "district_default",
          requestedPlace: village, requestedKind: "village" };
      if (dist && dist.upstreamError) return { upstreamError: true };
    }
    if (geoError && !upazilaName && !districtName) return { upstreamError: true };
    // Nothing given to fall back to: honest ask (never silent
    // Dhaka). Ambiguous same-named candidates ride along so the
    // frontend can offer the choice instead of a dead end.
    return { notFound: true, name: village, givenUpazila: upazilaName,
      givenDistrict: districtName,
      ...(ambiguousAlternatives.length
        ? { alternatives: ambiguousAlternatives } : {}) };
  }

  if (upazilaName) {
    const up = await resolveUpazila(upazilaName, districtName, fetchImpl, deadline);
    if (up && !up.upstreamError)
      return { ...up, sourceLevel: "exact_village" };
    if (districtName) {
      const dist = await resolveDistrict(districtName, fetchImpl, deadline);
      if (dist && !dist.upstreamError)
        return { ...dist, sourceLevel: "district_default",
          requestedPlace: upazilaName, requestedKind: "upazila" };
    }
    if (up && up.upstreamError) return { upstreamError: true };
    return { notFound: true, name: upazilaName,
      givenUpazila: upazilaName, givenDistrict: districtName };
  }

  // District/city only: direct card, no village note.
  const dist = await resolveDistrict(districtName, fetchImpl, deadline);
  if (dist && !dist.upstreamError)
    return { ...dist, sourceLevel: "nearby_grid" };
  if (dist && dist.upstreamError) return { upstreamError: true };
  return { notFound: true, name: districtName, givenUpazila: "",
    givenDistrict: districtName };
}

// Returns { ok:true, ...weather } or { ok:false, status, code, error }.
// Bounded cache (success 10 min, not-found 60 s, upstream never),
// identical concurrent requests share one upstream run, and callers
// get a clone so mutating a result cannot poison the cache. The key
// is JSON, not a "|"-join, so crafted fields cannot collide.
export async function getWeather(input, fetchImpl = fetch) {
  const target = parseWeatherInput(input);
  const key = JSON.stringify([target.q, target.city, target.village,
    target.union, target.upazila, target.district,
    target.explicitVillage]);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.ttl || CACHE_MS))
    return cloneData(hit.data);
  if (hit) cache.delete(key);
  const flying = inflight.get(key);
  if (flying) return cloneData(await flying);
  const run = getWeatherInner(target, fetchImpl,
    Date.now() + TOTAL_BUDGET_MS);
  inflight.set(key, run);
  try {
    const data = await run;
    if (data.ok)
      setBounded(cache, key, { at: Date.now(), ttl: CACHE_MS,
        data: cloneData(data) }, CACHE_MAX);
    else if (data.code === "place_not_found")
      setBounded(cache, key, { at: Date.now(),
        ttl: NEGATIVE_CACHE_MS, data: cloneData(data) }, CACHE_MAX);
    return cloneData(data);
  } finally {
    if (inflight.get(key) === run) inflight.delete(key);
  }
}

async function getWeatherInner(target, fetchImpl, deadline) {
  const place = await resolvePlace(target, fetchImpl, deadline);
  if (place.upstreamError) {
    return { ok: false, status: 502, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" };
  }
  if (place.notFound) {
    // Never re-ask a district/upazila that was already given; ask
    // only for the piece that is still missing (or a spelling).
    const givenUp = place.givenUpazila || "";
    const givenDist = place.givenDistrict || "";
    const ask = (givenUp && givenDist)
      ? "দেওয়া উপজেলা ও জেলাতেও মেলাতে পারলাম না; নামের বানানটা " +
        "বা কাছের বড় জায়গার নাম বললে আবার খুঁজব।"
      : givenUp
        ? "“" + givenUp + "” উপজেলাতেও মেলাতে পারলাম না; কোন জেলায় " +
          "সেটা বললে সেখানকার আবহাওয়া বলে দেব।"
        : givenDist
          ? "“" + givenDist + "” জেলাতেও মেলাতে পারলাম না; কোন " +
            "উপজেলায় সেটা বললে সেখানকার আবহাওয়া বলে দেব।"
          : "কোন জেলা বা উপজেলায় সেটা বললে সেখানকার আবহাওয়া বলে দেব।";
    return { ok: false, status: 404, code: "place_not_found",
      error: "“" + place.name + "” নামে জায়গাটা খুঁজে পেলাম না, " +
        "বানিয়ে বলব না। " + ask,
      ...(Array.isArray(place.alternatives) && place.alternatives.length
        ? { alternatives: place.alternatives.slice(0, 5)
            .map(normalizeAlternative) }
        : {}) };
  }

  const lat = Number(place.lat);
  const lon = Number(place.lon);
  if (!validCoords(lat, lon)) {
    return { ok: false, status: 502, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" };
  }

  let fc;
  try {
    fc = await fetchJson(
      "https://api.open-meteo.com/v1/forecast?latitude=" +
        encodeURIComponent(lat) + "&longitude=" +
        encodeURIComponent(lon) +
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m" +
        "&hourly=temperature_2m,precipitation_probability,precipitation,weather_code" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum" +
        "&timezone=auto&forecast_days=7",
      fetchImpl, { timeoutMs: remainingMs(deadline, 9000) }
    );
  } catch (e) {
    return { ok: false, status: 502, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" };
  }

  const cur = (fc && fc.current) || {};
  if (numOrNull(cur.temperature_2m) === null) {
    return { ok: false, status: 502, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" };
  }
  const dailyRaw = (fc && fc.daily) || {};
  const hourlyRaw = (fc && fc.hourly) || {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const codeOrNull = (v) =>
    (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null);
  const day = (i) => ({
    date: strOrEmpty(arr(dailyRaw.time)[i]),
    condition: conditionBn(arr(dailyRaw.weather_code)[i]),
    weatherCode: codeOrNull(arr(dailyRaw.weather_code)[i]),
    maxTemp: numOrNull(arr(dailyRaw.temperature_2m_max)[i]),
    minTemp: numOrNull(arr(dailyRaw.temperature_2m_min)[i]),
    rainChance: numOrNull(arr(dailyRaw.precipitation_probability_max)[i]),
    precipitationSum: numOrNull(arr(dailyRaw.precipitation_sum)[i]),
  });
  // 7-day outlook; a short upstream answer stays short, never padded.
  const daily = arr(dailyRaw.time).slice(0, 7)
    .map((_, i) => day(i)).filter((d) => d.date);
  // Next 12 hours from the current local hour (Open-Meteo times
  // are local ISO strings in the place timezone, so they compare
  // lexicographically). No usable current time -> from the start;
  // hourly data entirely in the past -> empty, never relabelled.
  const hourlyTimes = arr(hourlyRaw.time);
  const curTime = strOrEmpty(cur.time);
  let hourStart = 0;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}/.test(curTime)) {
    const hourKey = curTime.slice(0, 13) + ":00";
    hourStart = hourlyTimes.findIndex(
      (t) => typeof t === "string" && t >= hourKey);
    if (hourStart < 0) hourStart = hourlyTimes.length;
  }
  const hourly = hourlyTimes.slice(hourStart, hourStart + 12)
    .map((t, j) => {
      const i = hourStart + j;
      return {
        time: strOrEmpty(t),
        temperature: numOrNull(arr(hourlyRaw.temperature_2m)[i]),
        rainChance: numOrNull(arr(hourlyRaw.precipitation_probability)[i]),
        precipitation: numOrNull(arr(hourlyRaw.precipitation)[i]),
        weatherCode: codeOrNull(arr(hourlyRaw.weather_code)[i]),
        condition: conditionBn(arr(hourlyRaw.weather_code)[i]),
      };
    }).filter((h) => h.time);

  const data = {
    ok: true,
    city: strOrEmpty(place.name),
    cityBn: strOrEmpty(place.nameBn),
    country: strOrEmpty(place.country),
    latitude: lat,
    longitude: lon,
    lat,
    lon,
    source_level: place.sourceLevel,
    resolved: {
      name: strOrEmpty(place.name),
      nameBn: strOrEmpty(place.nameBn),
      village: target.village || "",
      union: target.union || "",
      upazila: strOrEmpty(place.upazila),
      upazilaBn: strOrEmpty(place.upazilaBn),
      district: strOrEmpty(place.district),
      districtBn: strOrEmpty(place.districtBn),
      division: strOrEmpty(place.division),
      country: strOrEmpty(place.country),
      requestedPlace: strOrEmpty(place.requestedPlace),
      requestedKind: strOrEmpty(place.requestedKind),
    },
    alternatives: (Array.isArray(place.alternatives)
      ? place.alternatives : []).slice(0, 4).map(normalizeAlternative),
    // Grid/sensor note only on village/upazila cards. A district-
    // centre fallback card must not claim village surroundings;
    // its requestedPlace warning carries the honesty there.
    note: (place.sourceLevel === "exact_village" ||
      place.sourceLevel === "upazila_fallback")
      ? HONEST_NOTE_BN : "",
    timezone: strOrEmpty(fc.timezone) || strOrEmpty(place.timezone),
    current: {
      temperature: cur.temperature_2m,
      feelsLike: numOrNull(cur.apparent_temperature),
      humidity: numOrNull(cur.relative_humidity_2m),
      windSpeed: numOrNull(cur.wind_speed_10m),
      weatherCode: codeOrNull(cur.weather_code),
      condition: conditionBn(cur.weather_code),
      isDay: cur.is_day === 1 || cur.is_day === true,
      time: strOrEmpty(cur.time),
    },
    today: day(0),
    tomorrow: day(1),
    hourly,
    daily,
    units: { temperature: "°C", rainChance: "%",
      precipitation: "mm", precipitationSum: "mm", windSpeed: "km/h" },
    updatedAt: new Date().toISOString(),
    source: "Open-Meteo",
    geocoder: strOrEmpty(place.geocoder),
    attribution: place.geocoder
      ? "© OpenStreetMap contributors" : "",
  };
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
  let data;
  try {
    data = await getWeather(params);
  } catch (e) {
    // Never leak a stack or hang the function on an unexpected shape.
    return sendJson(res, 502, { ok: false, code: "upstream",
      error: "আবহাওয়ার তথ্য এখন আনা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।" });
  }
  if (!data.ok)
    return sendJson(res, data.status || 502,
      { ok: false, code: data.code || "", error: data.error,
        // Ambiguous place: candidates for a frontend choice.
        ...(Array.isArray(data.alternatives) && data.alternatives.length
          ? { alternatives: data.alternatives } : {}) });
  return sendJson(res, 200, data);
}
