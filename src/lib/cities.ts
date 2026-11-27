// Cities for the property form: [name, state, other names people type]. Owners can still type a city that is not here.
export type City = { name: string; state: string; aka: string[] };

const RAW: [string, string][] = [
  ["Karnataka", "Bengaluru|Bangalore|Blr, Mysuru|Mysore, Mangaluru|Mangalore, Hubballi|Hubli, Dharwad, Belagavi|Belgaum, Davanagere, Ballari|Bellary, Shivamogga|Shimoga, Tumakuru|Tumkur, Udupi, Manipal, Kalaburagi|Gulbarga, Vijayapura|Bijapur, Hassan, Mandya, Chikkamagaluru, Kolar, Ramanagara, Chitradurga, Raichur, Bidar"],
  ["Telangana", "Hyderabad|Secunderabad, Warangal, Karimnagar, Nizamabad, Khammam, Mahabubnagar"],
  ["Andhra Pradesh", "Visakhapatnam|Vizag, Vijayawada, Guntur, Tirupati, Nellore, Kurnool, Rajahmundry, Kakinada, Anantapur, Kadapa, Eluru, Ongole"],
  ["Tamil Nadu", "Chennai|Madras, Coimbatore|Kovai, Madurai, Tiruchirappalli|Trichy, Salem, Tirunelveli, Erode, Vellore, Thoothukudi|Tuticorin, Tiruppur, Hosur, Kancheepuram, Karur, Thanjavur"],
  ["Kerala", "Kochi|Cochin, Thiruvananthapuram|Trivandrum, Kozhikode|Calicut, Thrissur, Kollam, Kannur, Alappuzha, Kottayam, Palakkad, Malappuram"],
  ["Maharashtra", "Mumbai|Bombay, Pune|Poona, Navi Mumbai, Thane, Nagpur, Nashik, Aurangabad|Chhatrapati Sambhajinagar, Solapur, Kolhapur, Amravati, Pimpri-Chinchwad, Kalyan, Vasai-Virar, Mira-Bhayandar, Sangli, Satara, Latur, Nanded"],
  ["Delhi NCR", "Delhi|New Delhi, Gurugram|Gurgaon, Noida, Greater Noida, Ghaziabad, Faridabad"],
  ["Gujarat", "Ahmedabad, Surat, Vadodara|Baroda, Rajkot, Gandhinagar, Bhavnagar, Jamnagar, Anand, Bharuch"],
  ["Rajasthan", "Jaipur, Jodhpur, Udaipur, Kota, Ajmer, Bikaner, Alwar, Sikar"],
  ["Uttar Pradesh", "Lucknow, Kanpur, Varanasi|Benares, Agra, Prayagraj|Allahabad, Meerut, Bareilly, Aligarh, Gorakhpur, Mathura, Moradabad, Jhansi"],
  ["Madhya Pradesh", "Indore, Bhopal, Gwalior, Jabalpur, Ujjain, Sagar"],
  ["West Bengal", "Kolkata|Calcutta, Howrah, Durgapur, Siliguri, Asansol, Kharagpur"],
  ["Bihar", "Patna, Gaya, Muzaffarpur, Bhagalpur"],
  ["Jharkhand", "Ranchi, Jamshedpur, Dhanbad, Bokaro"],
  ["Odisha", "Bhubaneswar, Cuttack, Rourkela, Berhampur"],
  ["Chhattisgarh", "Raipur, Bhilai, Bilaspur"],
  ["Punjab", "Ludhiana, Amritsar, Jalandhar, Patiala, Mohali"],
  ["Chandigarh", "Chandigarh, Panchkula"],
  ["Haryana", "Ambala, Hisar, Panipat, Karnal, Rohtak, Sonipat"],
  ["Uttarakhand", "Dehradun, Haridwar, Roorkee, Haldwani"],
  ["Himachal Pradesh", "Shimla, Solan"],
  ["Jammu and Kashmir", "Jammu, Srinagar"],
  ["Assam", "Guwahati, Dibrugarh, Silchar"],
  ["Goa", "Panaji|Panjim, Margao, Vasco da Gama"],
  ["Puducherry", "Puducherry|Pondicherry"],
  ["Other Northeast", "Imphal, Shillong, Agartala, Aizawl, Itanagar, Kohima, Gangtok"],
];

export const CITIES: City[] = RAW.flatMap(([state, list]) =>
  list.split(", ").map((entry) => {
    const [name, ...aka] = entry.split("|");
    return { name, state, aka };
  }),
);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();

/** Cities that match what was typed: names starting with it first, then names or other names containing it. Empty search lists the first few. */
export function findCities(q: string, limit = 8): City[] {
  const n = norm(q);
  if (!n) return CITIES.slice(0, limit);
  const score = (c: City): number => {
    const names = [c.name, ...c.aka].map(norm);
    if (names.some((x) => x === n)) return 0;
    if (names.some((x) => x.startsWith(n))) return 1;
    if (names.some((x) => x.split(" ").some((w) => w.startsWith(n)))) return 2;
    if (names.some((x) => x.includes(n))) return 3;
    return 9;
  };
  return CITIES.map((c) => [c, score(c)] as const).filter(([, s]) => s < 9).sort((a, b) => a[1] - b[1]).slice(0, limit).map(([c]) => c);
}

/** True if this exact text is a city in the list (or one of its other names). */
export const isKnownCity = (q: string): boolean => findCities(q, 1).some((c) => [c.name, ...c.aka].some((x) => norm(x) === norm(q)));
