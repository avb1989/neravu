import type { Part } from "./types";

export const settings = {
  settingsTitle: { en: "Settings", kn: "Settings", te: "సెట్టింగులు", hi: "Settings" },
  settingsSub: { en: "Your details and how tenants pay you.", kn: "ನಿಮ್ಮ ವಿವರಗಳು ಮತ್ತು Tenants ಹೇಗೆ Pay ಮಾಡುತ್ತಾರೆ.", te: "మీ వివరాలు మరియు Tenants ఎలా చెల్లిస్తారు.", hi: "आपकी जानकारी और Tenant कैसे Payment करें।" },
  saveSettings: { en: "Save settings", kn: "Settings ಉಳಿಸಿ", te: "సెట్టింగులు సేవ్ చేయండి", hi: "Settings सेव करें" },
  mobileNumber: { en: "Mobile number", kn: "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ", te: "మొబైల్ నంబర్", hi: "मोबाइल नंबर" },
  businessName: { en: "PG / business name", kn: "PG / ವ್ಯಾಪಾರದ ಹೆಸರು", te: "PG / వ్యాపార పేరు", hi: "PG / बिज़नेस का नाम" },
  businessNameHint: { en: "Tenants see this on pay pages and the enquiry form.", kn: "Tenants ಇದನ್ನು Payment ಪುಟ ಮತ್ತು ವಿಚಾರಣೆ ಫಾರ್ಮ್‌ನಲ್ಲಿ ನೋಡುತ್ತಾರೆ.", te: "Tenants దీన్ని Payment పేజీ, విచారణ ఫారంలో చూస్తారు.", hi: "Tenant इसे Payment पेज और पूछताछ फ़ॉर्म पर देखते हैं।" },
  upiIdLabel: { en: "UPI ID for rent", kn: "Rent ಗಾಗಿ UPI ID", te: "Rent కోసం UPI ID", hi: "Rent के लिए UPI ID" },
  upiIdHint: { en: "Tenants pay to this UPI ID (like name@okbank). Leave empty for no pay links.", kn: "Tenants ಈ UPI ID ಗೆ Pay ಮಾಡುತ್ತಾರೆ (ಉದಾ: name@okbank). Payment ಲಿಂಕ್ ಬೇಡವಾದರೆ ಖಾಲಿ ಬಿಡಿ.", te: "Tenants ఈ UPI ID కి చెల్లిస్తారు (ఉదా: name@okbank). Payment లింక్ వద్దంటే ఖాళీగా వదిలేయండి.", hi: "Tenant इस UPI ID पर देते हैं (जैसे name@okbank)। Payment लिंक नहीं चाहिए तो खाली छोड़ें।" },
  settingsSaved: { en: "Settings saved.", kn: "Settings ಉಳಿಸಲಾಗಿದೆ.", te: "సెట్టింగులు సేవ్ అయ్యాయి.", hi: "Settings सेव हुईं।" },
  appLanguage: { en: "App language", kn: "ಆ್ಯಪ್ ಭಾಷೆ", te: "యాప్ భాష", hi: "ऐप की भाषा" },
  appLanguageHint: { en: "Changes every screen. Tenants get messages in their own language.", kn: "ಎಲ್ಲಾ ಪರದೆ ಬದಲಾಗುತ್ತದೆ. Tenants ಗೆ ಅವರ ಭಾಷೆಯಲ್ಲಿ ಸಂದೇಶ.", te: "ప్రతి స్క్రీన్ మారుతుంది. Tenants కి వారి భాషలో సందేశాలు.", hi: "हर स्क्रीन बदलती है। Tenants को उनकी भाषा में मैसेज मिलते हैं।" },
  textSize: { en: "Text size", kn: "ಅಕ್ಷರದ ಗಾತ್ರ", te: "అక్షరాల పరిమాణం", hi: "अक्षर का आकार" },
  textNormal: { en: "Normal", kn: "ಸಾಮಾನ್ಯ", te: "సాధారణం", hi: "सामान्य" },
  textLarge: { en: "Large", kn: "ದೊಡ್ಡದು", te: "పెద్దది", hi: "बड़ा" },
  upiInvalid: { en: "UPI ID should look like name@bank.", kn: "UPI ID ಹೀಗಿರಬೇಕು: name@bank.", te: "UPI ID ఇలా ఉండాలి: name@bank.", hi: "UPI ID ऐसी दिखनी चाहिए: name@bank।" },
} satisfies Part;
