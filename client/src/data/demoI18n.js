const EN = {
  pickerKicker: 'Easy story demo',
  pickerTitle: 'Watch how CarePilot works',
  pickerSubAdmin: 'You are {role}. You can open every demo. Full story changes roles for you. Just press Next.',
  pickerSubRole: 'You are {role}. This demo is only for your job. Read each step. Press Next when ready.',
  close: 'Close',
  pickStory: 'Pick a story',
  yourDemo: 'Your demo',
  footnoteAdmin: 'Password@123 · patient / pulm / medical / admin @carepilot.local · Full story switches roles for you',
  footnoteRole: 'Staying signed in as {role}. Press Next to follow along.',
  stepOf: 'Step {current} of {total}',
  exit: 'Exit',
  pleaseWait: 'Please wait... signing in as {role}',
  signedIn: 'Signed in:',
  lookHere: 'Look here',
  whatToDo: 'What to do',
  back: 'Back',
  otherStories: 'Other stories',
  finishDemo: 'Finish demo',
  next: 'Next →',
  viewingAs: 'Viewing as {role}',
  guest: 'Guest',
  flowSick: 'Sick',
  flowSuggest: 'Suggest',
  flowBook: 'Book',
  flowDoctor: 'Doctor',
  flowMedicine: 'Medicine',
  flowPay: 'Pay',
}

const HI = {
  pickerKicker: 'आसान स्टोरी डेमो',
  pickerTitle: 'देखें CarePilot कैसे काम करता है',
  pickerSubAdmin: 'आप {role} हैं। सभी डेमो खोल सकते हैं। Full story आपके लिए role बदलती है। Next दबाएँ।',
  pickerSubRole: 'आप {role} हैं। यह डेमो केवल आपके काम के लिए है। हर स्टेप पढ़ें। Next दबाएँ।',
  close: 'बंद',
  pickStory: 'कहानी चुनें',
  yourDemo: 'आपका डेमो',
  footnoteAdmin: 'Password@123 · patient / pulm / medical / admin @carepilot.local · Full story roles बदलती है',
  footnoteRole: '{role} के रूप में साइन इन। Next दबाकर आगे बढ़ें।',
  stepOf: 'चरण {current} / {total}',
  exit: 'बाहर',
  pleaseWait: 'कृपया प्रतीक्षा... {role} के रूप में साइन इन',
  signedIn: 'साइन इन:',
  lookHere: 'यहाँ देखें',
  whatToDo: 'क्या करें',
  back: 'पीछे',
  otherStories: 'अन्य कहानियाँ',
  finishDemo: 'डेमो समाप्त',
  next: 'अगला →',
  viewingAs: '{role} के रूप में',
  guest: 'अतिथि',
  flowSick: 'बीमार',
  flowSuggest: 'सुझाव',
  flowBook: 'बुक',
  flowDoctor: 'डॉक्टर',
  flowMedicine: 'दवा',
  flowPay: 'भुगतान',
}

const TA = {
  pickerKicker: 'எளிய story demo',
  pickerTitle: 'CarePilot எப்படி வேலை செய்கிறது பாருங்கள்',
  pickerSubAdmin: 'நீங்கள் {role}. எல்லா demo-வும் திறக்கலாம். Full story roles மாற்றும். Next அழுத்துங்கள்.',
  pickerSubRole: 'நீங்கள் {role}. இந்த demo உங்கள் job-க்கு மட்டும். ஒவ்வொரு step-யும் படியுங்கள். Next அழுத்துங்கள்.',
  close: 'மூடு',
  pickStory: 'story தேர்வு',
  yourDemo: 'உங்கள் demo',
  footnoteAdmin: 'Password@123 · patient / pulm / medical / admin @carepilot.local · Full story roles மாற்றும்',
  footnoteRole: '{role} ஆக signed in. Next அழுத்தி தொடருங்கள்.',
  stepOf: 'படி {current} / {total}',
  exit: 'வெளியேறு',
  pleaseWait: 'காத்திருங்கள்... {role} ஆக sign in',
  signedIn: 'Signed in:',
  lookHere: 'இங்கே பாருங்கள்',
  whatToDo: 'என்ன செய்ய',
  back: 'பின்',
  otherStories: 'வேறு stories',
  finishDemo: 'Demo முடி',
  next: 'அடுத்து →',
  viewingAs: '{role} ஆக',
  guest: 'விருந்தினர்',
  flowSick: 'நோய்',
  flowSuggest: 'பரிந்துரை',
  flowBook: 'பதிவு',
  flowDoctor: 'மருத்துவர்',
  flowMedicine: 'மருந்து',
  flowPay: 'கட்டணம்',
}

const DICT = { en: EN, hi: HI, ta: TA }

export function getDemoI18n(lang) {
  return DICT[lang] || DICT.en
}

export function dt(key, lang, vars = {}) {
  let text = getDemoI18n(lang)[key] || DICT.en[key] || key
  Object.entries(vars).forEach(([k, v]) => {
    text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), v)
  })
  return text
}
