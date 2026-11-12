import type { Part } from "./types";

// My PG as tiles: the tile names and the one-line answer under each.
export const mypg = {
  tilePay: { en: "Pay", kn: "Pay ಮಾಡಿ", te: "Pay చేయండి", hi: "Pay करें" },
  tileReceipts: { en: "Receipts", kn: "Receipts", te: "Receipts", hi: "Receipts" },
  tileRepairs: { en: "Repairs", kn: "ದುರಸ್ತಿ", te: "మరమ్మతులు", hi: "मरम्मत" },
  tileProblem: { en: "Problem", kn: "ಸಮಸ್ಯೆ", te: "సమస్య", hi: "समस्या" },
  tileLeave: { en: "Move out", kn: "ಖಾಲಿ ಮಾಡಿ", te: "ఖాళీ చేయడం", hi: "खाली करना" },
  tileManager: { en: "Manager", kn: "ಮ್ಯಾನೇಜರ್", te: "మేనేజర్", hi: "मैनेजर" },
  tilePhone: { en: "Add to phone", kn: "Phone ಗೆ ಸೇರಿಸಿ", te: "Phone లో చేర్చండి", hi: "Phone में जोड़ें" },
  tileDueAmt: { en: "{amt} due", kn: "{amt} ಬಾಕಿ", te: "{amt} బాకీ", hi: "{amt} बाकी" },
  tileAllPaid: { en: "All paid", kn: "ಎಲ್ಲಾ Pay ಆಗಿದೆ", te: "అన్నీ చెల్లించారు", hi: "सब चुकाया" },
  tileRcCount: { en: "{n} receipts", kn: "{n} receipts", te: "{n} receipts", hi: "{n} receipts" },
  tileNoneYet: { en: "None yet", kn: "ಇನ್ನೂ ಇಲ್ಲ", te: "ఇంకా లేవు", hi: "अभी कोई नहीं" },
  tileRepOpen: { en: "{n} open", kn: "{n} ತೆರೆದಿದೆ", te: "{n} తెరిచి ఉన్నాయి", hi: "{n} खुले" },
  tileRepNone: { en: "Nothing open", kn: "ಯಾವುದೂ ತೆರೆದಿಲ್ಲ", te: "ఏదీ తెరిచి లేదు", hi: "कुछ खुला नहीं" },
  tileIsFixed: { en: "Is it fixed?", kn: "ಸರಿಯಾಯಿತೇ?", te: "సరి అయిందా?", hi: "क्या ठीक हुआ?" },
  tileRepEmpty: { en: "Nothing to show. If something is broken, use Problem to tell us.", kn: "ತೋರಿಸಲು ಏನೂ ಇಲ್ಲ. ಏನಾದರೂ ಕೆಟ್ಟಿದ್ದರೆ ಸಮಸ್ಯೆ ವಿಭಾಗದಲ್ಲಿ ತಿಳಿಸಿ.", te: "చూపడానికి ఏమీ లేదు. ఏదైనా పాడైతే సమస్య విభాగంలో తెలియజేయండి.", hi: "दिखाने को कुछ नहीं। कुछ खराब हो तो समस्या में बताएं।" },
  tileProblemSub: { en: "Tell us with a photo", kn: "ಫೋಟೋದೊಂದಿಗೆ ತಿಳಿಸಿ", te: "ఫోటోతో తెలియజేయండి", hi: "फोटो के साथ बताएं" },
  tileLeaveSub: { en: "Tell us your date", kn: "ನಿಮ್ಮ ದಿನಾಂಕ ತಿಳಿಸಿ", te: "మీ తేదీ తెలియజేయండి", hi: "अपनी तारीख बताएं" },
  tileLeaving: { en: "Leaving {date}", kn: "{date} ರಂದು ಹೋಗುವಿರಿ", te: "{date} న వెళ్తున్నారు", hi: "{date} को जा रहे हैं" },
  tileAsked: { en: "Sent to the PG", kn: "PG ಗೆ ಕಳುಹಿಸಲಾಗಿದೆ", te: "PG కి పంపారు", hi: "PG को भेजा" },
  tileDepositSub: { en: "Ask for your refund", kn: "ನಿಮ್ಮ ಹಣ ವಾಪಸ್ ಕೇಳಿ", te: "మీ డబ్బు వాపసు అడగండి", hi: "अपना पैसा वापस मांगें" },
  tilePhoneSub: { en: "Open it in one tap", kn: "ಒಂದೇ ಟ್ಯಾಪ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ", te: "ఒక్క ట్యాప్‌తో తెరవండి", hi: "एक टैप में खोलें" },
  tileBack: { en: "Back", kn: "ಹಿಂದೆ", te: "వెనుకకు", hi: "वापस" },
} satisfies Part;
