import type { Part } from "./types";

// Telling the owner, before and after an action, when it sends a WhatsApp message (or when one goes out by itself).
export const wanotes = {
  paymentRejectedTold: {
    en: "Marked not received. {amt} is back on {name}'s dues. {name} was told on WhatsApp.",
    kn: "ಸಿಕ್ಕಿಲ್ಲ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ. {amt} ಮತ್ತೆ {name} ಅವರ dues ಗೆ ಸೇರಿದೆ. {name} ಅವರಿಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗಿದೆ.",
    te: "అందలేదు అని గుర్తించాం. {amt} మళ్లీ {name} dues లో చేరింది. {name} కు WhatsApp లో చెప్పాం.",
    hi: "नहीं मिला दर्ज किया गया। {amt} फिर से {name} के dues में जुड़ गया। {name} को WhatsApp पर बताया गया।",
  },
  paymentRejectedNotTold: {
    en: "Marked not received. {amt} is back on {name}'s dues. {name} could not be reached on WhatsApp: please call them.",
    kn: "ಸಿಕ್ಕಿಲ್ಲ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ. {amt} ಮತ್ತೆ {name} ಅವರ dues ಗೆ ಸೇರಿದೆ. {name} ಅವರನ್ನು WhatsApp ನಲ್ಲಿ ತಲುಪಲಾಗಲಿಲ್ಲ: ದಯವಿಟ್ಟು ಕರೆ ಮಾಡಿ.",
    te: "అందలేదు అని గుర్తించాం. {amt} మళ్లీ {name} dues లో చేరింది. {name} ను WhatsApp లో చేరుకోలేకపోయాం: దయచేసి కాల్ చేయండి.",
    hi: "नहीं मिला दर्ज किया गया। {amt} फिर से {name} के dues में जुड़ गया। {name} तक WhatsApp पर नहीं पहुँच सके: कृपया फ़ोन करें।",
  },
  setRefundDoneTold: {
    en: "Refund of {amt} recorded. The tenant was told on WhatsApp.",
    kn: "{amt} ಹಿಂತಿರುಗಿಸಿರುವುದು ದಾಖಲಾಗಿದೆ. Tenant ಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗಿದೆ.",
    te: "{amt} తిరిగి ఇచ్చినట్లు నమోదైంది. Tenant కు WhatsApp లో చెప్పాం.",
    hi: "{amt} लौटाना दर्ज हो गया। Tenant को WhatsApp पर बताया गया।",
  },
  noticeConfirm: {
    en: "{n} tenants who are staying will be told on WhatsApp that the rent agreement changed. Continue?",
    kn: "ಈಗಿರುವ {n} Tenants ಗೆ Rent agreement ಬದಲಾದ ಬಗ್ಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗುತ್ತದೆ. ಮುಂದುವರಿಯಬೇಕೇ?",
    te: "ఇప్పుడున్న {n} Tenants కు Rent agreement మారిన విషయం WhatsApp లో చెబుతాం. కొనసాగాలా?",
    hi: "अभी रह रहे {n} Tenants को WhatsApp पर बताया जाएगा कि Rent agreement बदल गया है। आगे बढ़ें?",
  },
  waNoteWelcome: {
    en: "As soon as you add them, a welcome message with their My PG link goes to the tenant on WhatsApp.",
    kn: "ನೀವು ಸೇರಿಸಿದ ತಕ್ಷಣ, Tenant ಗೆ ಅವರ My PG link ಇರುವ ಸ್ವಾಗತ ಸಂದೇಶ WhatsApp ನಲ್ಲಿ ಹೋಗುತ್ತದೆ.",
    te: "మీరు చేర్చగానే, Tenant కు వారి My PG link తో స్వాగత సందేశం WhatsApp లో వెళ్తుంది.",
    hi: "आपके जोड़ते ही Tenant को उनके My PG link के साथ स्वागत संदेश WhatsApp पर चला जाता है।",
  },
  waNoteBank: {
    en: "Tenants whose payment is not found, or came short, are told on WhatsApp. Receipts go to the tenants whose payment is confirmed.",
    kn: "Payment ಸಿಗದ ಅಥವಾ ಕಡಿಮೆ ಬಂದ Tenants ಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗುತ್ತದೆ. Payment confirm ಆದ Tenants ಗೆ Receipt ಹೋಗುತ್ತದೆ.",
    te: "Payment కనిపించని లేదా తక్కువగా వచ్చిన Tenants కు WhatsApp లో చెబుతాం. Payment confirm అయిన Tenants కు Receipt వెళ్తుంది.",
    hi: "जिन Tenants का payment नहीं मिला या कम आया, उन्हें WhatsApp पर बताया जाता है। जिनका payment confirm हुआ, उन्हें Receipt जाती है।",
  },
  waConfirmBank: {
    en: "Run the check? Tenants whose payment is not found or came short will be told on WhatsApp, and receipts go to the tenants whose payment is confirmed.",
    kn: "Check ಮಾಡಬೇಕೇ? Payment ಸಿಗದ ಅಥವಾ ಕಡಿಮೆ ಬಂದ Tenants ಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗುತ್ತದೆ, confirm ಆದವರಿಗೆ Receipt ಹೋಗುತ್ತದೆ.",
    te: "Check చేయాలా? Payment కనిపించని లేదా తక్కువగా వచ్చిన Tenants కు WhatsApp లో చెబుతాం, confirm అయిన వారికి Receipt వెళ్తుంది.",
    hi: "Check चलाएँ? जिन Tenants का payment नहीं मिला या कम आया उन्हें WhatsApp पर बताया जाएगा, और confirm वालों को Receipt जाएगी।",
  },
  bcToldLine: {
    en: "{told} tenants told on WhatsApp, {receipts} receipts sent.",
    kn: "{told} Tenants ಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗಿದೆ, {receipts} Receipts ಕಳುಹಿಸಲಾಗಿದೆ.",
    te: "{told} Tenants కు WhatsApp లో చెప్పాం, {receipts} Receipts పంపాం.",
    hi: "{told} Tenants को WhatsApp पर बताया गया, {receipts} Receipts भेजी गईं।",
  },
  waNoteRepairFwd: {
    en: "The tenant is told on WhatsApp that someone has been asked to look at it.",
    kn: "ಯಾರೋ ಅದನ್ನು ನೋಡಲು ಹೇಳಲಾಗಿದೆ ಎಂದು Tenant ಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗುತ್ತದೆ.",
    te: "ఎవరినో దాన్ని చూడమని అడిగారని Tenant కు WhatsApp లో చెబుతాం.",
    hi: "Tenant को WhatsApp पर बताया जाता है कि किसी से इसे देखने को कहा गया है।",
  },
  waNoteRepairClose: {
    en: "The tenant is told on WhatsApp that it is closed. If the cost is above your limit, you are told too.",
    kn: "ಅದು ಮುಗಿದಿದೆ ಎಂದು Tenant ಗೆ WhatsApp ನಲ್ಲಿ ತಿಳಿಸಲಾಗುತ್ತದೆ. ವೆಚ್ಚ ನಿಮ್ಮ ಮಿತಿಗಿಂತ ಹೆಚ್ಚಿದ್ದರೆ ನಿಮಗೂ ತಿಳಿಸಲಾಗುತ್ತದೆ.",
    te: "అది ముగిసిందని Tenant కు WhatsApp లో చెబుతాం. ఖర్చు మీ పరిమితి కంటే ఎక్కువైతే మీకూ చెబుతాం.",
    hi: "Tenant को WhatsApp पर बताया जाता है कि यह बंद हो गया। खर्च आपकी सीमा से ज़्यादा हो तो आपको भी बताया जाता है।",
  },
  waNoteMoveOut: {
    en: "The tenant gets a WhatsApp reminder 2 days before they leave, with what they owe or what comes back.",
    kn: "Tenant ಹೋಗುವ 2 ದಿನ ಮೊದಲು, ಅವರು ಕೊಡಬೇಕಾದ ಅಥವಾ ಹಿಂತಿರುಗುವ ಮೊತ್ತದೊಂದಿಗೆ WhatsApp ನೆನಪು ಹೋಗುತ್ತದೆ.",
    te: "Tenant వెళ్ళడానికి 2 రోజుల ముందు, వారు కట్టాల్సిన లేదా తిరిగి వచ్చే మొత్తంతో WhatsApp గుర్తు వెళ్తుంది.",
    hi: "Tenant के जाने से 2 दिन पहले, उन्हें क्या देना है या क्या वापस आएगा, इसके साथ WhatsApp याद दिलाया जाता है।",
  },
  waNoteReceipt: {
    en: "When the payment is confirmed, the receipt goes to the tenant on WhatsApp.",
    kn: "Payment confirm ಆದಾಗ Receipt Tenant ಗೆ WhatsApp ನಲ್ಲಿ ಹೋಗುತ್ತದೆ.",
    te: "Payment confirm అయినప్పుడు Receipt Tenant కు WhatsApp లో వెళ్తుంది.",
    hi: "Payment confirm होते ही Receipt Tenant को WhatsApp पर चली जाती है।",
  },
  waAutoTitle: { en: "What tenants and leads get on WhatsApp", kn: "Tenants ಮತ್ತು Leads ಗೆ WhatsApp ನಲ್ಲಿ ಏನು ಸಿಗುತ್ತದೆ", te: "Tenants మరియు Leads కు WhatsApp లో ఏమి వస్తుంది", hi: "Tenants और Leads को WhatsApp पर क्या मिलता है" },
  waAutoSub: {
    en: "These go out by themselves or as soon as you do the action next to them. You are told on each screen.",
    kn: "ಇವು ತಾನಾಗಿಯೇ ಅಥವಾ ಅದರ ಪಕ್ಕದ ಕೆಲಸ ಮಾಡಿದ ತಕ್ಷಣ ಹೋಗುತ್ತವೆ. ಪ್ರತಿ screen ನಲ್ಲಿ ನಿಮಗೆ ತಿಳಿಸಲಾಗುತ್ತದೆ.",
    te: "ఇవి వాటంతట అవే లేదా వాటి పక్కన ఉన్న పని చేయగానే వెళ్తాయి. ప్రతి screen లో మీకు చెబుతాం.",
    hi: "ये अपने आप, या उसके बगल का काम करते ही चले जाते हैं। हर screen पर आपको बताया जाता है।",
  },
} satisfies Part;
