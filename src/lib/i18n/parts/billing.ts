import type { Part } from "./types";

// What the owner pays Neravu (Settings → Billing). Plain words: the owner may read slowly.
export const billing = {
  navBilling: { en: "Billing", kn: "Billing", te: "Billing", hi: "Billing" },
  billTitle: { en: "Billing", kn: "Billing", te: "Billing", hi: "Billing" },
  billSub: { en: "What you pay Neravu. One flat price for each PG.", kn: "ನೀವು ನೆರವುಗೆ ಕೊಡುವುದು. ಪ್ರತಿ PG ಗೆ ಒಂದೇ ಬೆಲೆ.", te: "మీరు నెరవుకు చెల్లించేది. ప్రతి PG కి ఒకే ధర.", hi: "आप Neravu को क्या देते हैं। हर PG का एक ही दाम।" },
  billStateOff: { en: "Free for now", kn: "ಸದ್ಯಕ್ಕೆ ಉಚಿತ", te: "ప్రస్తుతానికి ఉచితం", hi: "अभी मुफ़्त" },
  billStateFree: { en: "Free until {date}", kn: "{date} ವರೆಗೆ ಉಚಿತ", te: "{date} వరకు ఉచితం", hi: "{date} तक मुफ़्त" },
  billStatePaid: { en: "Paid until {date}", kn: "{date} ವರೆಗೆ Pay ಮಾಡಲಾಗಿದೆ", te: "{date} వరకు చెల్లించారు", hi: "{date} तक चुकाया" },
  billStateDue: { en: "Payment due. Please pay by {date}.", kn: "Payment ಬಾಕಿ ಇದೆ. {date} ರೊಳಗೆ ಕೊಡಿ.", te: "Payment బాకీ ఉంది. {date} లోపు చెల్లించండి.", hi: "Payment बाकी है। {date} तक चुकाएँ।" },
  billStateLocked: { en: "Payment is late. Your PG is view-only until you pay.", kn: "Payment ತಡವಾಗಿದೆ. ನೀವು ಕೊಡುವವರೆಗೆ ನಿಮ್ಮ PG ನೋಡಲು ಮಾತ್ರ.", te: "Payment ఆలస్యమైంది. మీరు చెల్లించే వరకు మీ PG చూడటానికి మాత్రమే.", hi: "Payment देर से है। चुकाने तक आपका PG सिर्फ़ देखने के लिए है।" },
  billDaysLeft: { en: "{n} days left", kn: "{n} ದಿನ ಉಳಿದಿದೆ", te: "{n} రోజులు మిగిలాయి", hi: "{n} दिन बाकी" },
  billPrice: { en: "₹{price} per PG every month", kn: "ಪ್ರತಿ PG ಗೆ ತಿಂಗಳಿಗೆ ₹{price}", te: "ప్రతి PG కి నెలకు ₹{price}", hi: "हर PG का महीने का ₹{price}" },
  billNoCharge: { en: "No per-bed charges. Same price always.", kn: "ಬೆಡ್ ಪ್ರಕಾರ ಶುಲ್ಕ ಇಲ್ಲ. ಬೆಲೆ ಯಾವಾಗಲೂ ಅದೇ.", te: "బెడ్ ప్రకారం ఛార్జీ లేదు. ధర ఎప్పుడూ అదే.", hi: "बेड के हिसाब से शुल्क नहीं। दाम हमेशा वही।" },
  billYourPgs: { en: "Your PGs: {n}", kn: "ನಿಮ್ಮ PG ಗಳು: {n}", te: "మీ PG లు: {n}", hi: "आपके PG: {n}" },
  billPayFor: { en: "Pay for", kn: "ಎಷ್ಟು ತಿಂಗಳಿಗೆ ಕೊಡಬೇಕು", te: "ఎన్ని నెలలకు చెల్లించాలి", hi: "कितने महीने का चुकाना है" },
  billMonths: { en: "{n} months", kn: "{n} ತಿಂಗಳು", te: "{n} నెలలు", hi: "{n} महीने" },
  billMonth1: { en: "1 month", kn: "1 ತಿಂಗಳು", te: "1 నెల", hi: "1 महीना" },
  billPayBtn: { en: "Pay ₹{amt}", kn: "₹{amt} ಕೊಡಿ", te: "₹{amt} చెల్లించండి", hi: "₹{amt} चुकाएँ" },
  billPayNote: { en: "You pay on Razorpay with UPI or card. Your months are added as soon as it is paid.", kn: "ನೀವು Razorpay ನಲ್ಲಿ UPI ಅಥವಾ ಕಾರ್ಡ್‌ನಿಂದ ಕೊಡುತ್ತೀರಿ. ಕೊಟ್ಟ ಕೂಡಲೇ ನಿಮ್ಮ ತಿಂಗಳುಗಳು ಸೇರುತ್ತವೆ.", te: "మీరు Razorpay లో UPI లేదా కార్డుతో చెల్లిస్తారు. చెల్లించగానే మీ నెలలు కలుస్తాయి.", hi: "आप Razorpay पर UPI या कार्ड से चुकाते हैं। चुकाते ही आपके महीने जुड़ जाते हैं।" },
  billThanks: { en: "Thank you. We are adding your months. This takes a minute.", kn: "ಧನ್ಯವಾದ. ನಿಮ್ಮ ತಿಂಗಳುಗಳನ್ನು ಸೇರಿಸುತ್ತಿದ್ದೇವೆ. ಒಂದು ನಿಮಿಷ ಆಗುತ್ತದೆ.", te: "ధన్యవాదాలు. మీ నెలలను కలుపుతున్నాం. ఒక నిమిషం పడుతుంది.", hi: "धन्यवाद। हम आपके महीने जोड़ रहे हैं। एक मिनट लगेगा।" },
  billHistory: { en: "Your payments to Neravu", kn: "ನೆರವುಗೆ ನಿಮ್ಮ payments", te: "నెరవుకు మీ payments", hi: "Neravu को आपके payments" },
  billHistoryEmpty: { en: "No payments yet.", kn: "ಇನ್ನೂ payments ಇಲ್ಲ.", te: "ఇంకా payments లేవు.", hi: "अभी कोई payment नहीं।" },
  billHistoryRow: { en: "{pgs} PG × {months} months", kn: "{pgs} PG × {months} ತಿಂಗಳು", te: "{pgs} PG × {months} నెలలు", hi: "{pgs} PG × {months} महीने" },
  billNotReady: { en: "Payment is not open yet. Please try again later.", kn: "Payment ಇನ್ನೂ ತೆರೆದಿಲ್ಲ. ನಂತರ ಪ್ರಯತ್ನಿಸಿ.", te: "Payment ఇంకా తెరవలేదు. తర్వాత ప్రయత్నించండి.", hi: "Payment अभी खुला नहीं है। बाद में कोशिश करें।" },
  billNoPg: { en: "Add your PG first.", kn: "ಮೊದಲು ನಿಮ್ಮ PG ಸೇರಿಸಿ.", te: "ముందు మీ PG ని చేర్చండి.", hi: "पहले अपना PG जोड़ें।" },
  billError: { en: "Could not open payment. Please try again.", kn: "Payment ತೆರೆಯಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", te: "Payment తెరవలేకపోయాం. మళ్లీ ప్రయత్నించండి.", hi: "Payment नहीं खुला। फिर कोशिश करें।" },
} satisfies Part;
