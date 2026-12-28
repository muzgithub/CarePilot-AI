import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'carepilot_lang'

const EN = {
  "langName": "English",
  "language": "Language",
  "home": "Home",
  "symptoms": "Symptoms",
  "visits": "Visits",
  "medicines": "Medicines",
  "payments": "Payments",
  "more": "More",
  "pharmacy": "Pharmacy",
  "prescriptions": "Prescriptions",
  "patients": "Patients",
  "doctors": "Doctors",
  "doctorDesk": "Doctor desk",
  "todayBoard": "Today board",
  "analytics": "Analytics",
  "logOut": "Log out",
  "demo": "▶ Demo",
  "journeyProgress": "Care journey",
  "booked": "Booked",
  "visit": "Visit",
  "rx": "Rx",
  "paid": "Paid",
  "reschedule": "Reschedule",
  "cancel": "Cancel",
  "downloadInvoice": "Download invoice PDF",
  "downloadCareReport": "Download care report PDF",
  "pendingFees": "Pending fees",
  "lowStock": "Low stock",
  "unread": "Unread",
  "waitingQueue": "Waiting queue",
  "completeAndRx": "Complete visit → Issue Rx",
  "calendar": "Calendar",
  "list": "List",
  "hello": "Hello",
  "signIn": "Sign in",
  "continue": "Continue",
  "newPatient": "I am a new patient",
  "landingTagline": "AI care navigation - voice symptoms, Suggest & book, doctor visit, pharmacy, payments, lab images, and care report PDF. Never a disease diagnosis.",
  "askAi": "Ask AI",
  "close": "Close",
  "messages": "Messages",
  "myJourney": "My journey",
  "labReports": "Lab reports",
  "orderMedicines": "Order medicines",
  "findDoctor": "Find a doctor",
  "reminders": "Reminders",
  "quickActions": "Quick actions",
  "aiScoreboard": "AI scoreboard",
  "patientJourney": "Patient journey",
  "symptomForms": "Symptom forms",
  "systemStatus": "System status",
  "lightMode": "Switch to light mode",
  "darkMode": "Switch to dark mode",
  "uploadLab": "Upload lab report",
  "uploadScanRx": "Upload prescription scan",
  "extractReady": "Extracted content",
  "careReport": "Care report",
  "suggestDoctor": "Suggest another doctor",
  "suggestAndBook": "Suggest & book visit",
  "email": "Email",
  "password": "Password",
  "payBills": "Pay bills",
  "newPrescription": "New prescription",
  "loading": "Loading...",
  "save": "Save",
  "submit": "Submit",
  "back": "Back",
  "theme": "Theme",
  "priorReportsUnlocked": "Prior lab reports unlocked (referral)",
  "priorReportsLocked": "Prior labs locked until another doctor refers this patient to you",
  "register": "Register",
  "forgotPassword": "Forgot password?",
  "giveMedicines": "Give medicines",
  "selectPatient": "Select patient",
  "issue": "Issue",
  "search": "Search",
  "filter": "Filter",
  "status": "Status",
  "notes": "Notes",
  "reason": "Reason",
  "bookNow": "Also book a visit",
  "noData": "No data yet",
  "saveDraft": "Save draft",
  "viewDetail": "View detail",
  "backToWebsite": "← Back to hospital website",
  "changePassword": "Change password",
  "nextStep": "Next step",
  "dismiss": "Dismiss"
}

const HI = {
  "langName": "हिन्दी",
  "language": "भाषा",
  "home": "होम",
  "symptoms": "लक्षण",
  "visits": "विज़िट",
  "medicines": "दवाएँ",
  "payments": "भुगतान",
  "more": "और",
  "pharmacy": "फार्मेसी",
  "prescriptions": "प्रिस्क्रिप्शन",
  "patients": "मरीज़",
  "doctors": "डॉक्टर",
  "doctorDesk": "डॉक्टर डेस्क",
  "todayBoard": "आज का बोर्ड",
  "analytics": "विश्लेषण",
  "logOut": "लॉग आउट",
  "demo": "▶ डेमो",
  "journeyProgress": "देखभाल यात्रा",
  "booked": "बुक",
  "visit": "विज़िट",
  "rx": "Rx",
  "paid": "भुगतान",
  "reschedule": "फिर से समय",
  "cancel": "रद्द",
  "downloadInvoice": "इनवॉइस PDF",
  "downloadCareReport": "केयर रिपोर्ट PDF",
  "pendingFees": "बकाया शुल्क",
  "lowStock": "कम स्टॉक",
  "unread": "अपठित",
  "waitingQueue": "प्रतीक्षा कतार",
  "completeAndRx": "विज़िट पूर्ण → Rx",
  "calendar": "कैलेंडर",
  "list": "सूची",
  "hello": "नमस्ते",
  "signIn": "साइन इन",
  "continue": "जारी रखें",
  "newPatient": "मैं नया मरीज़ हूँ",
  "landingTagline": "AI केयर नेविगेशन - लक्षण, सुझाव व बुकिंग, डॉक्टर विज़िट, फार्मेसी, भुगतान, लैब इमेज और केयर रिपोर्ट PDF। यह निदान नहीं है।",
  "askAi": "AI से पूछें",
  "close": "बंद",
  "messages": "संदेश",
  "myJourney": "मेरी यात्रा",
  "labReports": "लैब रिपोर्ट",
  "orderMedicines": "दवा ऑर्डर",
  "findDoctor": "डॉक्टर खोजें",
  "reminders": "रिमाइंडर",
  "quickActions": "त्वरित कार्य",
  "aiScoreboard": "AI स्कोरबोर्ड",
  "patientJourney": "मरीज़ यात्रा",
  "symptomForms": "लक्षण फ़ॉर्म",
  "systemStatus": "सिस्टम स्थिति",
  "lightMode": "लाइट मोड",
  "darkMode": "डार्क मोड",
  "uploadLab": "लैब रिपोर्ट अपलोड",
  "uploadScanRx": "स्कैन Rx अपलोड",
  "extractReady": "निकाला गया पाठ",
  "careReport": "केयर रिपोर्ट",
  "suggestDoctor": "दूसरे डॉक्टर का सुझाव",
  "suggestAndBook": "सुझाव + बुकिंग",
  "email": "ईमेल",
  "password": "पासवर्ड",
  "payBills": "बिल चुकाएँ",
  "newPrescription": "नया प्रिस्क्रिप्शन",
  "loading": "लोड हो रहा है...",
  "save": "सेव",
  "submit": "जमा करें",
  "back": "वापस",
  "theme": "थीम",
  "priorReportsUnlocked": "पिछली लैब रिपोर्ट खुली (referral)",
  "priorReportsLocked": "रेफ़रल के बिना पिछली लैब लॉक",
  "register": "रजिस्टर",
  "forgotPassword": "पासवर्ड भूल गए?",
  "giveMedicines": "दवा दें",
  "selectPatient": "मरीज़ चुनें",
  "issue": "जारी करें",
  "search": "खोज",
  "filter": "फ़िल्टर",
  "status": "स्थिति",
  "notes": "नोट्स",
  "reason": "कारण",
  "bookNow": "विज़िट भी बुक करें",
  "noData": "अभी कोई डेटा नहीं",
  "saveDraft": "ड्राफ्ट सेव",
  "viewDetail": "विवरण देखें",
  "backToWebsite": "← अस्पताल वेबसाइट पर वापस",
  "changePassword": "पासवर्ड बदलें",
  "nextStep": "अगला कदम",
  "dismiss": "बंद करें"
}

const TA = {
  "langName": "தமிழ்",
  "language": "மொழி",
  "home": "முகப்பு",
  "symptoms": "அறிகுறிகள்",
  "visits": "சந்திப்புகள்",
  "medicines": "மருந்துகள்",
  "payments": "கட்டணம்",
  "more": "மேலும்",
  "pharmacy": "மருந்தகம்",
  "prescriptions": "மருந்துச்சீட்டு",
  "patients": "நோயாளிகள்",
  "doctors": "மருத்துவர்கள்",
  "doctorDesk": "மருத்துவர் மேசை",
  "todayBoard": "இன்றைய பலகை",
  "analytics": "பகுப்பாய்வு",
  "logOut": "வெளியேறு",
  "demo": "▶ டெமோ",
  "journeyProgress": "பராமரிப்பு பயணம்",
  "booked": "முன்பதிவு",
  "visit": "சந்திப்பு",
  "rx": "Rx",
  "paid": "செலுத்தப்பட்டது",
  "reschedule": "நேரம் மாற்று",
  "cancel": "ரத்து",
  "downloadInvoice": "இன்வாய்ஸ் PDF",
  "downloadCareReport": "பராமரிப்பு அறிக்கை PDF",
  "pendingFees": "நிலுவை கட்டணம்",
  "lowStock": "குறைந்த இருப்பு",
  "unread": "படிக்காதவை",
  "waitingQueue": "காத்திருப்பு வரிசை",
  "completeAndRx": "சந்திப்பு முடி → Rx",
  "calendar": "நாட்காட்டி",
  "list": "பட்டியல்",
  "hello": "வணக்கம்",
  "signIn": "உள்நுழை",
  "continue": "தொடரவும்",
  "newPatient": "நான் புதிய நோயாளி",
  "landingTagline": "AI பராமரிப்பு வழிகாட்டி - அறிகுறிகள், பரிந்துரை & பதிவு, மருத்துவர் சந்திப்பு, மருந்தகம், கட்டணம், ஆய்வக படங்கள் மற்றும் அறிக்கை PDF. இது நோயறிதல் அல்ல.",
  "askAi": "AI கேளுங்கள்",
  "close": "மூடு",
  "messages": "செய்திகள்",
  "myJourney": "என் பயணம்",
  "labReports": "ஆய்வக அறிக்கைகள்",
  "orderMedicines": "மருந்து ஆர்டர்",
  "findDoctor": "மருத்துவர் தேடு",
  "reminders": "நினைவூட்டல்கள்",
  "quickActions": "விரைவு செயல்கள்",
  "aiScoreboard": "AI மதிப்பெண்",
  "patientJourney": "நோயாளி பயணம்",
  "symptomForms": "அறிகுறி படிவங்கள்",
  "systemStatus": "கணினி நிலை",
  "lightMode": "வெளிச்சம்",
  "darkMode": "இருள்",
  "uploadLab": "ஆய்வக அறிக்கை பதிவேற்று",
  "uploadScanRx": "மருந்துச்சீட்டு ஸ்கேன்",
  "extractReady": "பிரித்தெடுத்த உள்ளடக்கம்",
  "careReport": "பராமரிப்பு அறிக்கை",
  "suggestDoctor": "மற்ற மருத்துவரை பரிந்துரை",
  "suggestAndBook": "பரிந்துரை + பதிவு",
  "email": "மின்னஞ்சல்",
  "password": "கடவுச்சொல்",
  "payBills": "கட்டணம் செலுத்து",
  "newPrescription": "புதிய மருந்துச்சீட்டு",
  "loading": "ஏற்றுகிறது...",
  "save": "சேமி",
  "submit": "சமர்ப்பி",
  "back": "பின்",
  "theme": "தீம்",
  "priorReportsUnlocked": "முந்தைய ஆய்வக அறிக்கைகள் திறந்தன (referral)",
  "priorReportsLocked": "பரிந்துரை இல்லாமல் முந்தைய ஆய்வகம் பூட்டப்பட்டது",
  "register": "பதிவு",
  "forgotPassword": "கடவுச்சொல் மறந்துவிட்டதா?",
  "giveMedicines": "மருந்து கொடு",
  "selectPatient": "நோயாளியைத் தேர்வு",
  "issue": "வழங்கு",
  "search": "தேடல்",
  "filter": "வடிகட்டி",
  "status": "நிலை",
  "notes": "குறிப்புகள்",
  "reason": "காரணம்",
  "bookNow": "சந்திப்பும் பதிவு செய்",
  "noData": "இன்னும் தரவு இல்லை",
  "saveDraft": "வரைவு சேமி",
  "viewDetail": "விவரம் காண்",
  "backToWebsite": "← மருத்துவமனை தளத்திற்கு திரும்ப",
  "changePassword": "கடவுச்சொல்லை மாற்று",
  "nextStep": "அடுத்த படி",
  "dismiss": "மூடு"
}

const DICT = { en: EN, hi: HI, ta: TA }

const LanguageContext = createContext(null)

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved && DICT[saved]) return saved
    } catch {
      /* ignore */
    }
    return 'en'
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, lang)
      document.documentElement.lang = lang === 'hi' ? 'hi' : lang === 'ta' ? 'ta' : 'en'
    } catch {
      /* ignore */
    }
  }, [lang])

  const setLang = useCallback((next) => {
    if (DICT[next]) setLangState(next)
  }, [])

  const t = useCallback(
    (key) => {
      const table = DICT[lang] || DICT.en
      return table[key] || DICT.en[key] || key
    },
    [lang],
  )

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      languages: [
        { code: 'en', label: EN.langName },
        { code: 'hi', label: HI.langName },
        { code: 'ta', label: TA.langName },
      ],
    }),
    [lang, setLang, t],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider')
  return ctx
}

export function LanguageSelect({ className = '' }) {
  const { lang, setLang, languages, t } = useLanguage()
  return (
    <label className={`cp-lang-select ${className}`.trim()}>
      <span className="sr-only">{t('language')}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        aria-label={t('language')}
      >
        {languages.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Map English nav labels from roleHome.js to i18n keys. */
const NAV_LABEL_KEYS = {
  Home: 'home',
  Symptoms: 'symptoms',
  Visits: 'visits',
  Medicines: 'medicines',
  Payments: 'payments',
  Pharmacy: 'pharmacy',
  Prescriptions: 'prescriptions',
  Patients: 'patients',
  Doctors: 'doctors',
  'Doctor desk': 'doctorDesk',
  'Today board': 'todayBoard',
  Analytics: 'analytics',
  'My journey': 'myJourney',
  'Lab reports': 'labReports',
  Reports: 'labReports',
  'Order medicines': 'orderMedicines',
  'Find a doctor': 'findDoctor',
  Reminders: 'reminders',
  Messages: 'messages',
  'Patient journey': 'patientJourney',
  'Quick actions': 'quickActions',
  'AI scoreboard': 'aiScoreboard',
  'Symptom forms': 'symptomForms',
  'System status': 'systemStatus',
}

export function translateNavLabel(label, t) {
  const key = NAV_LABEL_KEYS[label]
  return key ? t(key) : label
}
