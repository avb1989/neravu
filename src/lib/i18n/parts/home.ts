import type { Part } from "./types";

export const home = {
  hsSearch: { en: "Search", kn: "Search", te: "Search", hi: "Search" },
  hsSearchPh: { en: "Search tenants", kn: "Tenants ಹುಡುಕಿ", te: "Tenants ని వెతకండి", hi: "Tenants खोजें" },
  pySearchPh: { en: "Name, UTR or amount", kn: "ಹೆಸರು, UTR ಅಥವಾ ಮೊತ್ತ", te: "పేరు, UTR లేదా మొత్తం", hi: "नाम, UTR या रकम" },
  hsMoney: { en: "Money", kn: "Money", te: "Money", hi: "Money" },
  hsMoneyS: { en: "{recv} received", kn: "{recv} ಬಂದಿದೆ", te: "{recv} వచ్చింది", hi: "{recv} आया" },
  hsComing: { en: "Dues and move-outs", kn: "ಬಾಕಿ ಮತ್ತು ಖಾಲಿ ಮಾಡುವವರು", te: "బాకీలు మరియు ఖాళీ చేసేవారు", hi: "बाकी और खाली करने वाले" },
  hsComingS: { en: "{n} owe · {m} leaving", kn: "{n} ಬಾಕಿ · {m} ಹೋಗುತ್ತಿದ್ದಾರೆ", te: "{n} బాకీ · {m} వెళ్తున్నారు", hi: "{n} बाकी · {m} जा रहे" },
  hsTaskS: { en: "{n} to do", kn: "{n} ಮಾಡಬೇಕು", te: "{n} చేయాలి", hi: "{n} करने हैं" },
  hsTenants: { en: "{n} staying · {d} with dues", kn: "{n} ಇದ್ದಾರೆ · {d} ಬಾಕಿ", te: "{n} ఉన్నారు · {d} బాకీ", hi: "{n} रह रहे · {d} बाकी" },
  hsTenantsN: { en: "{n} staying", kn: "{n} ಇದ್ದಾರೆ", te: "{n} ఉన్నారు", hi: "{n} रह रहे" },
  hsPay: { en: "{amt} this month", kn: "ಈ ತಿಂಗಳು {amt}", te: "ఈ నెల {amt}", hi: "इस महीने {amt}" },
  hsPayWait: { en: "{amt} this month · {n} to confirm", kn: "ಈ ತಿಂಗಳು {amt} · {n} confirm ಬಾಕಿ", te: "ఈ నెల {amt} · {n} confirm కావాలి", hi: "इस महीने {amt} · {n} confirm बाकी" },
  hsPayWaitN: { en: "{n} to confirm", kn: "{n} confirm ಬಾಕಿ", te: "{n} confirm కావాలి", hi: "{n} confirm बाकी" },
  hsProps: { en: "{n} · {pct}% full", kn: "{n} · {pct}% ತುಂಬಿದೆ", te: "{n} · {pct}% నిండింది", hi: "{n} · {pct}% भरा" },
  hsOpen: { en: "{n} open", kn: "{n} ತೆರೆದಿದೆ", te: "{n} తెరిచి ఉన్నాయి", hi: "{n} खुले" },
  hsClear: { en: "All clear", kn: "ಎಲ್ಲವೂ ಸರಿ", te: "అన్నీ సరే", hi: "सब ठीक" },
  hsNew: { en: "{n} new", kn: "{n} ಹೊಸದು", te: "{n} కొత్తవి", hi: "{n} नए" },
  hsPeople: { en: "{n} signed up", kn: "{n} ಜನ", te: "{n} మంది", hi: "{n} लोग" },
} satisfies Part;
