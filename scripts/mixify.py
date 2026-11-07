#!/usr/bin/env python3
"""One-off: rewrite the core business nouns in kn/te/hi translations to the everyday English word (code-mixed
style), keeping the regional connecting words. Longest forms first. Safe to re-run."""
import glob
KN = {
 'ಬಾಡಿಗೆದಾರರಿದ್ದಾರೆ':'Tenants ಇದ್ದಾರೆ','ಬಾಡಿಗೆದಾರರದ್ದು':'Tenants ಗೆ ಸೇರಿದ್ದು','ಬಾಡಿಗೆದಾರರಾಗಿ':'Tenants ಆಗಿ','ಬಾಡಿಗೆದಾರರನ್ನು':'Tenants ಅನ್ನು',
 'ಬಾಡಿಗೆದಾರರಿಗೆ':'Tenants ಗೆ','ಬಾಡಿಗೆದಾರರಿಂದ':'Tenants ಇಂದ','ಬಾಡಿಗೆದಾರರು':'Tenants','ಬಾಡಿಗೆದಾರರ':'Tenants','ಬಾಡಿಗೆದಾರ':'Tenant',
 'ಬಾಡಿಗೆಯೊಂದಿಗೆ':'Rent ಜೊತೆ','ಬಾಡಿಗೆಯನ್ನು':'Rent ಅನ್ನು','ಬಾಡಿಗೆಗಾಗಿ':'Rent ಗಾಗಿ','ಬಾಡಿಗೆಗೆ':'Rent ಗೆ','ಬಾಡಿಗೆಯ':'Rent','ಬಾಡಿಗೆ':'Rent',
 'ಪಾವತಿಯಾಗಿದೆ':'Payment ಆಗಿದೆ','ಪಾವತಿಗಳಿಲ್ಲ':'Payments ಇಲ್ಲ','ಪಾವತಿಗಳು':'Payments','ಪಾವತಿಯನ್ನು':'Payment ಅನ್ನು','ಪಾವತಿಗೆ':'Payment ಗೆ','ಪಾವತಿ':'Payment',
 'ಕೋಣೆಗಳನ್ನು':'Rooms ಅನ್ನು','ಕೋಣೆಗಳಿಲ್ಲ':'Rooms ಇಲ್ಲ','ಕೋಣೆಗಳಲ್ಲಿ':'Rooms ನಲ್ಲಿ','ಕೋಣೆಗಳಳ':'Rooms','ಕೋಣೆಗಳು':'Rooms','ಕೋಣೆಗಳ':'Rooms',
 'ಕೋಣೆಯಲ್ಲಿ':'Room ನಲ್ಲಿ','ಕೋಣೆಯೂ':'Room ಕೂಡ','ಕೋಣೆಯಿಂದ':'Room ಇಂದ','ಕೋಣೆಗೆ':'Room ಗೆ','ಕೋಣೆಯ':'Room','ಕೋಣೆ':'Room','ರೂಮ್':'Room',
 'ಠೇವಣಿಯಿಂದ':'Deposit ಇಂದ','ಠೇವಣಿ':'Deposit','ಡೆಪಾಸಿಟ್':'Deposit',
 'ನಿರ್ವಹಣೆ':'Maintenance','ವರದಿಗಳು':'Reports','ವರದಿ':'Report',
 'ರಸೀದಿಗಳೊಂದಿಗೆ':'Receipts ಜೊತೆ','ರಸೀದಿಗಳು':'Receipts','ರಸೀದಿ':'Receipt','ನಗದು':'Cash',
 'ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ':'Settings ನಲ್ಲಿ','ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ':'Settings ನಲ್ಲಿ','ಸೆಟ್ಟಿಂಗ್‌ಗಳು':'Settings','ಸೆಟ್ಟಿಂಗ್ಸ್':'Settings','ಸೆಟ್ಟಿಂಗ್':'Settings',
 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್':'Dashboard','ಬುಕಿಂಗ್':'Booking',
}
# verb forms of "pay": ಪಾವತಿಸ + ending  ->  Pay ಮಾಡ + ending
KN_VERB = ('ಪಾವತಿಸ','Pay ಮಾಡ')
TE = {
 'అద్దెదారులందరినీ':'Tenants అందరినీ','అద్దెదారులకు':'Tenants కి','అద్దెదారులను':'Tenants ని','అద్దెదారులది':'Tenants ది','అద్దెదారులు':'Tenants','అద్దెదారుల':'Tenants',
 'అద్దెదారుకు':'Tenant కి','అద్దెదారుకి':'Tenant కి','అద్దెదారును':'Tenant ని','అద్దెదారుని':'Tenant ని','అద్దెదారుది':'Tenant ది','అద్దెదారుగా':'Tenant గా','అద్దెదారు':'Tenant',
 'అద్దెకు':'Rent కి','అద్దెను':'Rent ని','అద్దెలో':'Rent లో','అద్దెతో':'Rent తో','అద్దె':'Rent',
 'చెల్లింపులు':'Payments','చెల్లింపుకు':'Payment కి','చెల్లింపును':'Payment ని','చెల్లింపు':'Payment',
 'గదులను':'Rooms ని','గదులలో':'Rooms లో','గదుల్లో':'Rooms లో','గదులో':'Rooms లో','గదులకు':'Rooms కి','గదులు':'Rooms','గదుల':'Rooms','గదిని':'Room ని','గదిలో':'Room లో','గది':'Room',
 'డిపాజిట్లు':'Deposits','డిపాజిట్':'Deposit','నిర్వహణ':'Maintenance','నివేదికలు':'Reports',
 'రసీదులతో':'Receipts తో','రసీదులు':'Receipts','రసీదు':'Receipt','నగదుతో':'Cash తో','నగదులో':'Cash లో','నగదు':'Cash','బాకీ':'pending','బకాయిలకు':'pending కి','బకాయిలు':'pending','బకాయి':'pending',
 'రిమైండర్లలో':'Reminders లో','రిమైండర్లకు':'Reminders కి','రిమైండర్లు':'Reminders','రిమైండర్':'Reminder',
 'సెట్టింగ్స్‌లో':'Settings లో','సెట్టింగ్స్':'Settings','డాష్‌బోర్డ్':'Dashboard','బుకింగ్':'Booking',
}
HI = {
 'किरायेदारों':'Tenants','किरायेदार':'Tenant','किराया':'Rent','किराये':'Rent','भुगतान':'Payment',
 'कमरों':'Rooms','कमरे':'Rooms','कमरा':'Room','डिपॉज़िट':'Deposit','रखरखाव':'Maintenance','रिपोर्ट':'Report',
 'रसीदें':'Receipts','रसीद':'Receipt','नकद':'Cash','बकाया':'बाकी','सेटिंग्स':'Settings','डैशबोर्ड':'Dashboard','बुकिंग':'Booking',
}
def apply(s, table):
    for k in sorted(table, key=len, reverse=True): s = s.replace(k, table[k])
    return s
for f in glob.glob('src/lib/i18n/parts/*.ts'):
    s = open(f).read(); o = s
    out = []
    for line in s.split('\n'):
        if True:
            import re
            def sub(m):
                lang, body = m.group(1), m.group(2)
                if lang == 'kn':
                    body = body.replace(KN_VERB[0], KN_VERB[1]); body = apply(body, KN)
                elif lang == 'te': body = apply(body, TE)
                elif lang == 'hi': body = apply(body, HI)
                return f'{lang}: "{body}"'
            line = re.sub(r'(?<![A-Za-z])(kn|te|hi): "((?:[^"\\]|\\.)*)"', sub, line)
        out.append(line)
    s = '\n'.join(out)
    if s != o: open(f, 'w').write(s)
