/**
 * What each Home tile is for, in the words people type: English, everyday Hinglish / Kanglish / Tenglish, and the scripts.
 * The search box on Home narrows the tiles with these, so "kiraya", "bill", "khali" or "ಬಾಕಿ" finds the right tile.
 */
export const TILE_KEYWORDS: Record<string, string> = {
  tips: "tips tip advice advise suggestion suggestions insight insights idea ideas earn save saving profit loss money salah sujhav sujhaav fayda bachat ಸಲಹೆ ಉಳಿತಾಯ సలహా ఆదా सलाह बचत टिप्स ಟಿಪ್ಸ್ టిప్స్",
  dash: "dashboard overview summary month money income profit loss report total business status hisab hisaab nafa munafa labh dashboard लाभ मुनाफा हिसाब ಲಾಭ ಲೆಕ್ಕ లాభం లెక్క",
  today: "today tasks task todo to-do jobs job work list daily pending kaam aaj kelasa ivattu pani eroju आज काम ಇವತ್ತು ಕೆಲಸ ఈరోజు పని",
  collect: "collect collection dues due rent pending owe owes outstanding balance money paid cash upi baki baaki bakaya kiraya kiraaya bhada vasooli vasuli badige adde बाकी किराया वसूली ಬಾಕಿ ಬಾಡಿಗೆ ವಸೂಲಿ బాకీ అద్దె వసూలు",
  remind: "remind reminder reminders whatsapp message msg overdue late chase notify follow yaad nenapu gurthu याद रिमाइंडर ನೆನಪು గుర్తు",
  tenants: "tenants tenant people person residents resident guests guest room bed directory list phone kirayedar kiraydar bādigedar members किरायेदार ಬಾಡಿಗೆದಾರ అద్దెదారు",
  payments: "payments payment received receive paid pay upi cash receipt receipts rent history transaction transactions utr paisa hana dabbu पैसा भुगतान रसीद ಹಣ ರಸೀದಿ డబ్బు రసీదు",
  expenses: "expenses expense bill bills spend spent spending cost costs grocery groceries vegetables sabzi salary diesel gas electricity kharcha kharch kharchu kharchulu खर्चा खर्च बिल ಖರ್ಚು ಬಿಲ್ ఖర్చు బిల్",
  bills: "bills bill renewals renewal due annual yearly monthly licence license insurance tax electricity water internet rent lift amc subscription recurring reminder utilities kharcha bijli bil naveekarana ಬಿಲ್ ನವೀಕರಣ బిల్లు రెన్యూవల్ बिल रिन्यूअल",
  bank: "bank check statement reconcile reconciliation verify verification utr match matching fake real proof screenshot confirm bank khata बैंक स्टेटमेंट ಬ್ಯಾಂಕ್ బ్యాంక్",
  cash: "caretaker cash handover hand over held holding staff collected money warden manager nagadu nakad नकद कैश ನಗದು నగదు",
  beds: "empty beds bed vacancy vacancies vacant rooms room available free loss occupancy khali khaali bhartee ಖಾಲಿ ఖాళీ खाली",
  joiners: "new joiners joiner joining join qr add tenant admission onboarding register registration naya hosa kotta नया नए ಹೊಸ కొత్త",
  repairs: "repairs repair complaint complaints broken fix fixer plumber electrician carpenter problem issue leak geyser fan light tap marammat dikkat समस्या मरम्मत ಸಮಸ್ಯೆ ರಿಪೇರಿ సమస్య రిపేర్",
  properties: "properties property pg building buildings rooms beds floors hostel makaan मकान ಕಟ್ಟಡ భవనం",
  maintenance: "maintenance upkeep service servicing cleaning housekeeping checklist care water tank lift generator saaf safai सफाई ಸ್ವಚ್ಛ శుభ్రం",
  leads: "leads lead enquiry enquiries inquiry visit visitor prospect new tenant call booking poochtaach पूछताछ ವಿಚಾರಣೆ విచారణ",
  more: "more settings setting reports report export excel cash book cashbook electricity whatsapp announcements announcement caretakers staff help language logout password upi qr",
};

/**
 * The same for the other pages (they have no tile on Home, but the search finds them): keyed by the page's address.
 */
export const PAGE_KEYWORDS: Record<string, string> = {
  "/electricity": "electricity electric current power bill bills meter reading units unit light eb bijli bijlee karent ವಿದ್ಯುತ್ ಕರೆಂಟ್ కరెంట్ కరెంటు बिजली",
  "/reports": "reports report summary monthly income profit loss statement analytics chart graph numbers rapat ವರದಿ నివేదిక रिपोर्ट",
  "/announce": "announce announcement announcements notice notices message messages broadcast circular send everyone all tenants whatsapp ಪ್ರಕಟಣೆ ప్రకటన घोषणा संदेश",
  "/staff": "staff caretaker caretakers manager warden team employees employee salary access roles role permission permissions login ಸಿಬ್ಬಂದಿ సిబ్బంది स्टाफ़ केयरटेकर",
  "/cashbook": "cash book cashbook daily close day close register nagad nakad roj ದಿನದ ನಗದು",
  "/reminders": "reminders reminder remind dues chase send late list yaad ನೆನಪು",
  "/auto-reminders": "auto automatic automatically reminders schedule daily before due overdue quiet hours",
  "/export": "export excel csv download backup data police register police verification sheet print",
  "/settings": "settings setting profile account password upi qr payment mode notice period rules house rules email language text size alerts notifications details",
  "/help": "help support guide training how contact faq madad sahayata ಸಹಾಯ సహాయం मदद",
  "/tenants/new": "add new tenant register join admission naya kirayedar hosa kotta ಟೆನೆಂಟ್ కొత్త नया",
};
