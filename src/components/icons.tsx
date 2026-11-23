import type { ReactNode } from "react";

/**
 * Neravu's icon set. Every icon is drawn on one 24-point grid with the same rounded line, a soft tint behind the shape and one
 * saffron detail, so the screens look like one product. Each one is a plain picture of the thing it means (a house, a bell,
 * a receipt, a wrench) so that it is understood without reading. The words beside it always stay.
 * `tint` is the soft filled area, `d` the navy lines, `a` the saffron detail.
 */
type Def = { tint?: string; d: string[]; a?: string[]; dots?: string[] };

const GEAR =
  "M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z";
const PERSON = ["M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M5 20.5a7 7 0 0 1 14 0"];

export const ICONS = {
  home: { tint: "M4.5 11 12 4.5 19.5 11v8.5a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z", d: ["M3 11.5 12 4l9 7.5", "M5.5 10v9.5A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V10"], a: ["M10 21v-4.5a2 2 0 0 1 4 0V21"] },
  building: { tint: "M5 5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v16H5z", d: ["M5 21V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v16", "M14 10h4a1 1 0 0 1 1 1v10", "M3 21h18", "M8 8h3M8 12h3M8 16h3"], a: ["M16.5 14h.01M16.5 17.5h.01"] },
  people: { tint: "M12 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM5 20.5a7 7 0 0 1 14 0z", d: PERSON, a: ["M17.5 6.4a2.6 2.6 0 0 1 0 4.8", "M20.5 19.5c0-1.9-.9-3.5-2.4-4.3"] },
  user: { tint: "M12 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM5 20.5a7 7 0 0 1 14 0z", d: PERSON },
  userplus: { tint: "M10.5 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM3.5 20.5a7 7 0 0 1 14 0z", d: ["M10.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M3.5 20.5a7 7 0 0 1 14 0"], a: ["M19 7.5v5M16.5 10h5"] },
  staff: { tint: "M12 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM5 20.5a7 7 0 0 1 14 0z", d: PERSON, a: ["M12 14.6l-1.3 1.7 1.3 3.2 1.3-3.2z"] },
  card: { tint: "M3.5 7.5h17V17h-17z", d: ["M4.5 6.5h15A1.5 1.5 0 0 1 21 8v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V8a1.5 1.5 0 0 1 1.5-1.5z", "M3 10.5h18"], a: ["M6.5 15h3"] },
  receipt: { tint: "M6 3.5h12V21l-3-2-3 2-3-2-3 2z", d: ["M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2z", "M9 8h6M9 11.5h6"], a: ["M9 15h3"] },
  coin: { tint: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"], a: ["M9.2 8h5.6M9.2 11h5.6M9.2 8h1.3a2.5 2.5 0 0 1 0 5H9.2l5 4"] },
  cash: { tint: "M3.5 7h17v10h-17z", d: ["M4 7h16a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"], a: ["M12 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z", "M6.5 12h.01M17.5 12h.01"] },
  bank: { tint: "M5 9.5h14V20H5z", d: ["M3.5 9.5 12 4l8.5 5.5", "M5 9.5h14", "M6.5 12.5V17M10 12.5V17M14 12.5V17M17.5 12.5V17", "M4 20h16"], a: ["M12 7.2h.01"] },
  wallet: { tint: "M4 8.5h16V19H4z", d: ["M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3", "M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z"], a: ["M16.5 13.5h.01"] },
  bulb: { tint: "M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3z", d: ["M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3z", "M9.5 20.5h5"], a: ["M10 17.5v1.5h4v-1.5"] },
  bolt: { tint: "M13 3 5 13.5h6L10 21l9-11h-6.5z", d: ["M13 3 5 13.5h6L10 21l9-11h-6.5z"] },
  phone: { tint: "M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 4.5 5.5a2 2 0 0 1 2-2z", d: ["M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"], a: ["M14 4.5a5.5 5.5 0 0 1 5.5 5.5", "M14 8a2 2 0 0 1 2 2"] },
  smartphone: { tint: "M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5z", d: ["M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5z"], a: ["M10.5 17.5h3"] },
  alert: { tint: "M12 4 2.8 19.5h18.4z", d: ["M10.3 4.9 2.9 17.6a1.5 1.5 0 0 0 1.3 2.3h15.6a1.5 1.5 0 0 0 1.3-2.3L13.7 4.9a1.9 1.9 0 0 0-3.4 0z"], a: ["M12 9.5v4", "M12 16.6h.01"] },
  alertchat: { tint: "M4 5.5h16v10H12.5L8 19.5v-4H4z", d: ["M5.5 4.5h13A1.5 1.5 0 0 1 20 6v8.5a1.5 1.5 0 0 1-1.5 1.5h-6L8 19.5V16H5.5A1.5 1.5 0 0 1 4 14.5V6a1.5 1.5 0 0 1 1.5-1.5z"], a: ["M12 8.3v3", "M12 13.4h.01"] },
  chat: { tint: "M4 5.5h16v10H12.5L8 19.5v-4H4z", d: ["M5.5 4.5h13A1.5 1.5 0 0 1 20 6v8.5a1.5 1.5 0 0 1-1.5 1.5h-6L8 19.5V16H5.5A1.5 1.5 0 0 1 4 14.5V6a1.5 1.5 0 0 1 1.5-1.5z"], a: ["M8.5 10.3h.01M12 10.3h.01M15.5 10.3h.01"] },
  wrench: { tint: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z", d: ["M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"], a: ["M5.6 18.4h.01"] },
  chart: { tint: "M6 13h2.5v7H6zM10.8 6h2.5v14h-2.5zM15.6 10h2.5v10h-2.5z", d: ["M4 20.5h16", "M6.5 20.5V13.5M12 20.5V6.5M17.5 20.5v-10"], a: ["M4.5 9.5 9 6l3.5 2.5L19 4"] },
  grid: { tint: "M4 4h6v6H4z", d: ["M5 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M15 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z", "M5 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z"], a: ["M15 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z"] },
  book: { tint: "M5 5.5a1 1 0 0 1 1-1h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z", d: ["M5 18V5.5a1 1 0 0 1 1-1h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z", "M5 18a2 2 0 0 1 2-2h12"], a: ["M9.5 8h5M9.5 8c2.2 0 2.4 3 0 3h-.7l3 3"] },
  bell: { tint: "M6 9a6 6 0 1 1 12 0c0 6 2 7.5 2 7.5H4S6 15 6 9z", d: ["M6 9a6 6 0 1 1 12 0c0 6 2 7.5 2 7.5H4S6 15 6 9z"], a: ["M10 19.5a2 2 0 0 0 4 0"] },
  bellclock: { tint: "M5.5 9a5.5 5.5 0 1 1 11 0c0 5 1.8 6.5 1.8 6.5H3.7S5.5 14 5.5 9z", d: ["M5.5 9a5.5 5.5 0 1 1 11 0c0 5 1.8 6.5 1.8 6.5H3.7S5.5 14 5.5 9z", "M9.5 18.5a2 2 0 0 0 3.2.6"], a: ["M18 12.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z", "M18 14.2V16l1.3.9"] },
  download: { d: ["M5 19.5h14", "M7 11.5v3M17 11.5v3"], a: ["M12 4v11", "M7.8 10.8 12 15l4.2-4.2"] },
  gear: { d: [GEAR], a: ["M12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z"] },
  help: { tint: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"], a: ["M9.5 9.6a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1.9-1.1 1.7", "M12 16.8h.01"] },
  megaphone: { tint: "M4 9.5v5h3l7 4.5V5L7 9.5z", d: ["M4 9.5v5h3l7 4.5V5L7 9.5z", "M7 14.5l1 4.5h2.5l-1-3.7"], a: ["M17.5 9a4 4 0 0 1 0 6"] },
  globe: { tint: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M3.5 12h17"], a: ["M12 3c2.5 2.4 3.8 5.4 3.8 9S14.5 18.6 12 21c-2.5-2.4-3.8-5.4-3.8-9S9.5 5.4 12 3z"] },
  checkcircle: { tint: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"], a: ["M8.3 12.3l2.5 2.5 5-5.3"] },
  xcircle: { tint: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"], a: ["M9 9l6 6M15 9l-6 6"] },
  key: { tint: "M8 7.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z", d: ["M8 15.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M11.2 12.5H20M17 12.5v3M20 12.5V15"], a: ["M7 11.5h.01"] },
  door: { tint: "M6 3.5h8.5V21H6z", d: ["M5 21V4a1 1 0 0 1 1-1h8.5a1 1 0 0 1 1 1v17", "M3 21h18"], a: ["M17.5 9.5 20 12l-2.5 2.5M20 12h-4", "M12 12h.01"] },
  calendar: { tint: "M4 6.5h16V20H4z", d: ["M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z", "M4 10h16", "M8 3.5v4M16 3.5v4"], a: ["M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17h.01M12 17h.01"] },
  clock: { tint: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", d: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"], a: ["M12 7.5V12l3 2"] },
  camera: { tint: "M4 8h3.5l1.5-2.5h6L16.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z", d: ["M4 8h3.5l1.5-2.5h6L16.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"], a: ["M12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"] },
  image: { tint: "M3.5 6h17v12h-17z", d: ["M4 5.5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z", "M3.5 16.5 9 11l4 4 2.5-2.5 5 5"], a: ["M8 8.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"] },
  video: { tint: "M2.5 7.5h13v9h-13z", d: ["M4 6.5h10a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5z", "M15.5 10.5 21 7.5v9l-5.5-3"], a: ["M6 10.5h.01"] },
  folder: { tint: "M3.5 6.5h6l2 2.5h9v10h-17z", d: ["M4 6.5h5.5l2 2.5h8.5a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1z"], a: ["M3 11.5h18"] },
  mic: { tint: "M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z", d: ["M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3z", "M6 11a6 6 0 0 0 12 0"], a: ["M12 17v3.5M9 20.5h6"] },
  search: { tint: "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z", d: ["M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z"], a: ["M15.5 15.5 20.5 20.5"] },
  bed: { tint: "M3.5 14h17v4h-17z", d: ["M3 18V6.5", "M3 14h18v4", "M21 14v-2.5A2.5 2.5 0 0 0 18.5 9H11v5"], a: ["M7 12.2a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"] },
  plus: { d: ["M12 5v14M5 12h14"] },
  broom: { tint: "M7 12.5h8l1.5 3.5-1 5H7l-1-5z", d: ["M14.5 3.5l-3.7 8.8", "M7 12.5h8l1.5 3.5-1 5H7l-1-5z"], a: ["M9.5 16.5v3.5M12.5 16.5v3.5"] },
  droplet: { tint: "M12 3.5s6 6.2 6 10.5a6 6 0 0 1-12 0c0-4.3 6-10.5 6-10.5z", d: ["M12 3.5s6 6.2 6 10.5a6 6 0 0 1-12 0c0-4.3 6-10.5 6-10.5z"], a: ["M9.2 14.6a3 3 0 0 0 2.4 2.6"] },
  bug: { tint: "M12 8a4 4 0 0 1 4 4v2.5a4 4 0 0 1-8 0V12a4 4 0 0 1 4-4z", d: ["M12 8a4 4 0 0 1 4 4v2.5a4 4 0 0 1-8 0V12a4 4 0 0 1 4-4z", "M9 8.5 7.5 6M15 8.5 16.5 6", "M8 12H4.5M16 12h3.5M8.5 16 6 18M15.5 16l2.5 2"], a: ["M12 9.5v9"] },
  bucket: { tint: "M5 8h14l-1.6 11a1.5 1.5 0 0 1-1.5 1.3H8.1a1.5 1.5 0 0 1-1.5-1.3z", d: ["M5 8h14l-1.6 11a1.5 1.5 0 0 1-1.5 1.3H8.1a1.5 1.5 0 0 1-1.5-1.3z", "M4.5 8c0-1.4 3.4-2.5 7.5-2.5s7.5 1.1 7.5 2.5"], a: ["M9 12.5v4M12 12.5v4M15 12.5v4"] },
  pin: { tint: "M12 21s6-5.6 6-10.5a6 6 0 0 0-12 0C6 15.4 12 21 12 21z", d: ["M12 21s6-5.6 6-10.5a6 6 0 0 0-12 0C6 15.4 12 21 12 21z"], a: ["M12 8.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"] },
  pencil: { tint: "M4 20l1-4.2L16.5 4.3a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.2 19z", d: ["M4 20l1-4.2L16.5 4.3a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.2 19z"], a: ["M14.5 6.3l3.2 3.2"] },
  file: { tint: "M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z", d: ["M7 3.5h7l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z", "M14 3.5V8h4"], a: ["M9 14h6M9 17h4"] },
} satisfies Record<string, Def>;

export type IconName = keyof typeof ICONS;
export const isIconName = (n: string): n is IconName => n in ICONS;

/** The icon, in the colour of the text around it, with the saffron detail. */
export function AppIcon({ name, className = "h-5 w-5", title }: { name: IconName; className?: string; title?: string }) {
  const def = ICONS[name] as Def;
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" strokeLinecap="round" strokeLinejoin="round" shapeRendering="geometricPrecision" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {def.tint && <path d={def.tint} fill="currentColor" opacity="0.22" stroke="none" />}
      {def.d.map((p, i) => (
        <path key={i} d={p} stroke="currentColor" strokeWidth="2" />
      ))}
      {def.a?.map((p, i) => (
        <path key={`a${i}`} d={p} stroke="var(--icon-accent, #f59000)" strokeWidth="2.3" />
      ))}
    </svg>
  );
}

/** WhatsApp's line-art logo: the speech bubble with the handset inside. Colour comes from the text colour. */
export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z" />
      <path d="M9.1 7.8c-.5 0-1.1.6-1.1 1.4 0 2.9 2.7 5.6 5.7 5.8.8 0 1.4-.6 1.4-1.1l-1.7-1.1-.9.7a5 5 0 0 1-2.4-2.4l.7-.9-1.1-1.7a.7.7 0 0 0-.6-.7z" />
    </svg>
  );
}

/**
 * Where the code still passes an emoji (task kinds, today groups, setup tiles), draw the matching icon instead.
 * Anything not listed is shown as it was, so nothing disappears.
 */
const EMOJI: Record<string, IconName> = {
  "🏠": "home", "🏢": "building", "🧑": "user", "👤": "user", "🙋": "userplus", "👮": "staff", "🧑‍🔧": "wrench", "🤝": "people",
  "💳": "wallet", "💰": "coin", "💵": "cash", "🏦": "bank", "🧾": "receipt", "⚡": "bolt", "📞": "phone", "📱": "smartphone",
  "🚩": "alertchat", "⚠️": "alert", "⚠": "alert", "🛠️": "wrench", "🔧": "wrench", "🧹": "broom", "🔑": "key", "🚪": "door",
  "🔔": "bell", "⏰": "clock", "💬": "chat", "📣": "megaphone", "🌐": "globe", "✅": "checkcircle", "❌": "xcircle",
  "📷": "camera", "🖼️": "image", "🎥": "video", "📁": "folder", "🎤": "mic", "🎙": "mic", "🔍": "search",
  "🚱": "droplet", "🪳": "bug", "🪣": "bucket", "📌": "pin", "✍️": "pencil", "📄": "file", "📅": "calendar", "🛏️": "bed",
};

/** An emoji (or already an icon name) shown as a Neravu icon. */
export function Glyph({ g, className = "h-6 w-6" }: { g: string; className?: string }): ReactNode {
  const key = isIconName(g) ? g : EMOJI[g.trim()];
  if (!key) return <span className="text-xl leading-none">{g}</span>;
  // Big icons sit on a soft navy tile with a thin ring, so the picture stays crisp and easy to find; small ones stay inline.
  const big = /\bh-(6|7|8|9|10|12)\b/.test(className);
  const icon = <AppIcon name={key} className={className} />;
  return big ? (
    <span className="inline-flex items-center justify-center rounded-2xl bg-brand-50 p-2 shadow-[inset_0_0_0_1px_rgba(30,58,138,0.10)]">{icon}</span>
  ) : (
    icon
  );
}
