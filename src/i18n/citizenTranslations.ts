export type CitizenLanguage = 'en' | 'te' | 'hi';

export interface CitizenTranslations {
  langName: string;
  htmlLang: string;
  portalBadge: string;
  noLoginNote: string;
  heading: string;
  supportingText: string;
  helplineNotice: string;
  channelGroupLabel: string;
  channelPortalTitle: string;
  channelPortalBadge: string;
  channelWhatsAppTitle: string;
  channelTelegramTitle: string;
  channelComingSoonBadge: string;
  whatsappUnavailableTitle: string;
  whatsappUnavailableBody: string;
  telegramUnavailableTitle: string;
  telegramUnavailableBody: string;
  useWebPortalCta: string;
  requiredHint: string;
  whatTitle: string;
  whatHelper: string;
  whatPlaceholder: string;
  speakBtnStart: string;
  speakBtnStop: string;
  speakListening: string;
  speakError: string;
  whereTitle: string;
  whereHelper: string;
  wherePlaceholder: string;
  shareLocationBtn: string;
  shareLocationBusy: string;
  locationShared: string;
  locationRemove: string;
  locationDeniedNote: string;
  locationMissingNote: string;
  optionalToggle: string;
  optionalHint: string;
  peopleLabel: string;
  peoplePlaceholder: string;
  vulnerableLabel: string;
  vulnerablePlaceholder: string;
  photoLabel: string;
  photoButton: string;
  photoRemove: string;
  photoPrivacyNote: string;
  phoneLabel: string;
  phonePlaceholder: string;
  phonePrivacyNote: string;
  submitBtn: string;
  submitBusy: string;
  validationWhatRequired: string;
  validationImageType: string;
  validationImageSize: string;
  submitNetworkError: string;
  confirmHeading: string;
  confirmRefPrefix: string;
  confirmVerificationNotice: string;
  confirmSubmittedLabel: string;
  confirmLocationLabel: string;
  confirmNextStepsNote: string;
  submitAnotherBtn: string;
  reassuranceFooter: string;
}

export const CITIZEN_TRANSLATIONS: Record<CitizenLanguage, CitizenTranslations> = {
  en: {
    langName: 'English',
    htmlLang: 'en',
    portalBadge: 'Emergency Flood Reporting',
    noLoginNote: 'No registration needed',
    heading: 'Are you affected by flooding? We are here to help.',
    supportingText: 'Tell us what happened and where you need help.',
    helplineNotice: 'If someone faces immediate danger of drowning or live wires, also call 112.',
    channelGroupLabel: 'Choose reporting option',
    channelPortalTitle: 'Citizen Web Portal',
    channelPortalBadge: 'Working now',
    channelWhatsAppTitle: 'WhatsApp',
    channelTelegramTitle: 'Telegram',
    channelComingSoonBadge: 'Coming soon',
    whatsappUnavailableTitle: 'WhatsApp reporting is coming soon',
    whatsappUnavailableBody:
      'WhatsApp is not connected yet and messages sent on WhatsApp are not monitored right now. Please use the Citizen Web Portal form below so emergency teams receive your report immediately.',
    telegramUnavailableTitle: 'Telegram reporting is coming soon',
    telegramUnavailableBody:
      'Telegram integration is not connected yet and Telegram messages are not monitored right now. Please use the Citizen Web Portal form below so emergency teams receive your report immediately.',
    useWebPortalCta: 'Use Citizen Web Portal Now',
    requiredHint: 'Only emergency description is strictly required. You can submit even without exact GPS.',
    whatTitle: 'WHAT IS HAPPENING?',
    whatHelper: 'Write in your own words (water level, trapped people, medical need).',
    whatPlaceholder: 'Water has entered my house. My family needs help.',
    speakBtnStart: 'Speak (Voice Input)',
    speakBtnStop: 'Stop Listening',
    speakListening: 'Listening… speak clearly into your microphone.',
    speakError: 'Voice input could not start. Please type your message above.',
    whereTitle: 'WHERE DO YOU NEED HELP?',
    whereHelper: 'Enter nearby road, colony, bridge, or share GPS if safe.',
    wherePlaceholder: 'Enter your area, street or nearby landmark.',
    shareLocationBtn: 'Share My Current Location',
    shareLocationBusy: 'Getting GPS Location…',
    locationShared: 'GPS location attached',
    locationRemove: 'Remove GPS',
    locationDeniedNote: 'Location permission was not granted. You can still type your area or submit without it.',
    locationMissingNote: 'If you are unsure of the exact location, submit anyway and coordinators will follow up.',
    optionalToggle: 'Add more details (optional)',
    optionalHint: 'People count, elderly/children, photo, or phone callback',
    peopleLabel: 'Number of people affected',
    peoplePlaceholder: 'e.g., 4',
    vulnerableLabel: 'Elderly, children, or people needing special assistance',
    vulnerablePlaceholder: 'e.g., 1 elderly person',
    photoLabel: 'Photo evidence of flooding',
    photoButton: 'Choose or Take Photo',
    photoRemove: 'Remove photo',
    photoPrivacyNote: 'Photos help coordinators understand severity.',
    phoneLabel: 'Contact phone number (private)',
    phonePlaceholder: 'e.g., +91 98XXXXXXXX',
    phonePrivacyNote: 'Kept private for authorised emergency coordinators only.',
    submitBtn: 'Submit Emergency Report',
    submitBusy: 'Submitting Report…',
    validationWhatRequired: 'Please describe what is happening (at least 5 characters) before submitting.',
    validationImageType: 'Please select an image file (JPG, PNG, or WebP).',
    validationImageSize: 'Photo is larger than 10 MB. Please choose a smaller image.',
    submitNetworkError: 'Could not save your report right now. Please check your connection, retry, or call 112.',
    confirmHeading: 'Your report has been received.',
    confirmRefPrefix: 'Your reference number is:',
    confirmVerificationNotice:
      'Your report may require verification. Submitting a report does not guarantee immediate rescue dispatch.',
    confirmSubmittedLabel: 'Time received',
    confirmLocationLabel: 'Location noted',
    confirmNextStepsNote: 'Please keep your phone accessible if you provided a callback number.',
    submitAnotherBtn: 'Submit Another Report',
    reassuranceFooter: 'Emergency coordinators review reports continuously. Personal phone numbers are never shared publicly.',
  },
  te: {
    langName: 'తెలుగు',
    htmlLang: 'te',
    portalBadge: 'అత్యవసర వరద సహాయ నివేదిక',
    noLoginNote: 'రిజిస్ట్రేషన్ అవసరం లేదు',
    heading: 'మీరు వరదల వల్ల ప్రభావితమయ్యారా? మేము సహాయం చేయడానికి ఇక్కడ ఉన్నాము.',
    supportingText: 'ఏం జరిగిందో మరియు మీకు ఎక్కడ సహాయం కావాలో మాకు తెలియజేయండి.',
    helplineNotice: 'నీటిలో మునిగిపోయే ప్రమాదం లేదా విద్యుత్ తీగల ప్రమాదం ఉంటే, దయచేసి 112 కు కూడా కాల్ చేయండి.',
    channelGroupLabel: 'నివేదించే పద్ధతిని ఎంచుకోండి',
    channelPortalTitle: 'సిటిజెన్ వెబ్ పోర్టల్',
    channelPortalBadge: 'ఇప్పుడు పనిచేస్తోంది',
    channelWhatsAppTitle: 'WhatsApp',
    channelTelegramTitle: 'Telegram',
    channelComingSoonBadge: 'త్వరలో వస్తుంది',
    whatsappUnavailableTitle: 'WhatsApp ద్వారా నివేదించడం త్వరలో వస్తుంది',
    whatsappUnavailableBody:
      'WhatsApp ఇంకా కనెక్ట్ కాలేదు మరియు ప్రస్తుతం అక్కడ పంపే సందేశాలు పర్యవేక్షించబడటం లేదు. సహాయక బృందాలకు మీ నివేదిక వెంటనే అందడానికి దయచేసి కింది సిటిజెన్ వెబ్ పోర్టల్ ఉపయోగించండి.',
    telegramUnavailableTitle: 'Telegram ద్వారా నివేదించడం త్వరలో వస్తుంది',
    telegramUnavailableBody:
      'Telegram ఇంకా కనెక్ట్ కాలేదు మరియు ప్రస్తుతం అక్కడ పంపే సందేశాలు పర్యవేక్షించబడటం లేదు. సహాయక బృందాలకు మీ నివేదిక వెంటనే అందడానికి దయచేసి కింది సిటిజెన్ వెబ్ పోర్టల్ ఉపయోగించండి.',
    useWebPortalCta: 'ఇప్పుడే సిటిజెన్ వెబ్ పోర్టల్ ఉపయోగించండి',
    requiredHint: 'ఏమి జరుగుతోందో వివరించడం మాత్రమే తప్పనిసరి. ఖచ్చితమైన GPS లేకపోయినా మీరు పంపవచ్చు.',
    whatTitle: 'ఏమి జరుగుతోంది?',
    whatHelper: 'నీటి మట్టం, చిక్కుకున్న వ్యక్తులు లేదా వైద్య అవసరాన్ని మీ మాటల్లో రాయండి.',
    whatPlaceholder: 'మా ఇంట్లోకి నీరు వచ్చింది. మా కుటుంబానికి సహాయం కావాలి.',
    speakBtnStart: 'మాట్లాడి నమోదు చేయండి',
    speakBtnStop: 'వినడం ఆపండి',
    speakListening: 'వింటోంది… దయచేసి స్పష్టంగా మాట్లాడండి.',
    speakError: 'వాయిస్ ఇన్‌పుట్ ప్రారంభం కాలేదు. దయచేసి పై బాక్స్‌లో టైప్ చేయండి.',
    whereTitle: 'మీకు ఎక్కడ సహాయం కావాలి?',
    whereHelper: 'మీ ప్రాంతం, వీధి, వంతెన లేదా సమీపంలోని గుర్తు పేరు రాయండి.',
    wherePlaceholder: 'మీ ప్రాంతం, వీధి లేదా సమీపంలోని గుర్తును నమోదు చేయండి.',
    shareLocationBtn: 'నా ప్రస్తుత స్థానాన్ని పంచుకోండి',
    shareLocationBusy: 'GPS స్థానం తీసుకుంటోంది…',
    locationShared: 'GPS స్థానం జతచేయబడింది',
    locationRemove: 'GPS తొలగించు',
    locationDeniedNote: 'లొకేషన్ అనుమతి లభించలేదు. మీరు మీ ప్రాంతాన్ని టైప్ చేయవచ్చు లేదా లొకేషన్ లేకుండానే పంపవచ్చు.',
    locationMissingNote: 'ఖచ్చితమైన స్థలం తెలియకపోయినా పంపండి; సహాయక అధికారులు వివరాలు తెలుసుకుంటారు.',
    optionalToggle: 'మరిన్ని వివరాలు జోడించండి (ఐచ్ఛికం)',
    optionalHint: 'వ్యక్తుల సంఖ్య, వృద్ధులు/పిల్లలు, ఫోటో లేదా ఫోన్ నంబర్',
    peopleLabel: 'ప్రభావితమైన వ్యక్తుల సంఖ్య',
    peoplePlaceholder: 'ఉదా: 4',
    vulnerableLabel: 'వృద్ధులు, పిల్లలు లేదా ప్రత్యేక సహాయం అవసరమైనవారు',
    vulnerablePlaceholder: 'ఉదా: 1 వృద్ధులు',
    photoLabel: 'వరద పరిస్థితి ఫోటో',
    photoButton: 'ఫోటో ఎంచుకోండి లేదా తీయండి',
    photoRemove: 'ఫోటో తొలగించు',
    photoPrivacyNote: 'పరిస్థితి తీవ్రతను తెలుసుకోవడానికి ఫోటో సహాయపడుతుంది.',
    phoneLabel: 'సంప్రదింపు ఫోన్ నంబర్ (గోప్యంగా ఉంటుంది)',
    phonePlaceholder: 'ఉదా: +91 98XXXXXXXX',
    phonePrivacyNote: 'అధికృత సహాయక సమన్వయకర్తలకు మాత్రమే కనిపిస్తుంది.',
    submitBtn: 'అత్యవసర నివేదిక పంపండి',
    submitBusy: 'నివేదిక పంపుతోంది…',
    validationWhatRequired: 'దయచేసి పంపే ముందు ఏమి జరుగుతోందో (కనీసం 5 అక్షరాలు) వివరించండి.',
    validationImageType: 'దయచేసి ఫోటో ఫైల్ (JPG, PNG, WebP) మాత్రమే ఎంచుకోండి.',
    validationImageSize: 'ఫోటో పరిమాణం 10 MB కంటే ఎక్కువ ఉంది. చిన్న ఫోటోను ఎంచుకోండి.',
    submitNetworkError: 'ప్రస్తుతం మీ నివేదికను సేవ్ చేయలేకపోయాము. ఇంటర్నెట్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి లేదా 112 కు కాల్ చేయండి.',
    confirmHeading: 'మీ నివేదిక స్వీకరించబడింది.',
    confirmRefPrefix: 'మీ రిఫరెన్స్ నంబర్:',
    confirmVerificationNotice:
      'మీ నివేదికకు అధికారుల తనిఖీ అవసరం కావచ్చు. నివేదిక పంపిన వెంటనే రక్షణ బృందం వస్తుందని హామీ లేదు.',
    confirmSubmittedLabel: 'అందిన సమయం',
    confirmLocationLabel: 'నమోదైన స్థలం',
    confirmNextStepsNote: 'మీరు ఫోన్ నంబర్ ఇచ్చినట్లయితే దయచేసి ఫోన్ అందుబాటులో ఉంచండి.',
    submitAnotherBtn: 'మరో నివేదిక పంపండి',
    reassuranceFooter: 'అత్యవసర సమన్వయకర్తలు నివేదికలను నిరంతరం సమీక్షిస్తారు. వ్యక్తిగత ఫోన్ నంబర్లు బహిర్గతం చేయబడవు.',
  },
  hi: {
    langName: 'हिन्दी',
    htmlLang: 'hi',
    portalBadge: 'आपातकालीन बाढ़ सहायता रिपोर्ट',
    noLoginNote: 'पंजीकरण की आवश्यकता नहीं',
    heading: 'क्या आप बाढ़ से प्रभावित हैं? हम आपकी मदद के लिए यहाँ हैं।',
    supportingText: 'हमें बताएं कि क्या हुआ है और आपको कहाँ मदद चाहिए।',
    helplineNotice: 'यदि डूबने या बिजली के तारों का तुरंत खतरा हो, तो कृपया 112 पर भी कॉल करें।',
    channelGroupLabel: 'रिपोर्ट भेजने का माध्यम चुनें',
    channelPortalTitle: 'नागरिक वेब पोर्टल',
    channelPortalBadge: 'अभी सक्रिय',
    channelWhatsAppTitle: 'WhatsApp',
    channelTelegramTitle: 'Telegram',
    channelComingSoonBadge: 'जल्द आ रहा है',
    whatsappUnavailableTitle: 'WhatsApp से रिपोर्टिंग जल्द आ रही है',
    whatsappUnavailableBody:
      'WhatsApp अभी जुड़ा नहीं है और इस पर भेजे गए संदेशों की निगरानी अभी नहीं हो रही है। आपकी रिपोर्ट तुरंत सहायता टीम तक पहुंचे, इसके लिए कृपया नीचे दिए नागरिक वेब पोर्टल का उपयोग करें।',
    telegramUnavailableTitle: 'Telegram से रिपोर्टिंग जल्द आ रही है',
    telegramUnavailableBody:
      'Telegram बॉट अभी जुड़ा नहीं है और इस पर भेजे गए संदेशों की निगरानी अभी नहीं हो रही है। आपकी रिपोर्ट तुरंत सहायता टीम तक पहुंचे, इसके लिए कृपया नीचे दिए नागरिक वेब पोर्टल का उपयोग करें।',
    useWebPortalCta: 'अभी नागरिक वेब पोर्टल का उपयोग करें',
    requiredHint: 'केवल समस्या का विवरण भरना आवश्यक है। सटीक GPS न होने पर भी आप रिपोर्ट भेज सकते हैं।',
    whatTitle: 'क्या हो रहा है?',
    whatHelper: 'अपने शब्दों में लिखें (पानी कितना है, कितने लोग फंसे हैं, क्या मदद चाहिए)।',
    whatPlaceholder: 'मेरे घर में पानी घुस गया है। मेरे परिवार को मदद की ज़रूरत है।',
    speakBtnStart: 'बोलकर लिखें (आवाज़ से)',
    speakBtnStop: 'सुनना बंद करें',
    speakListening: 'सुन रहे हैं… कृपया स्पष्ट रूप से बोलें।',
    speakError: 'आवाज़ से लिखना शुरू नहीं हो सका। कृपया ऊपर बॉक्स में टाइप करें।',
    whereTitle: 'आपको कहाँ मदद चाहिए?',
    whereHelper: 'अपना क्षेत्र, गली, पुल या पास की पहचान लिखें, या GPS साझा करें।',
    wherePlaceholder: 'अपना इलाका, गली या नज़दीकी पहचान बताएं।',
    shareLocationBtn: 'मेरा वर्तमान स्थान साझा करें',
    shareLocationBusy: 'GPS स्थान प्राप्त हो रहा है…',
    locationShared: 'GPS स्थान जोड़ा गया',
    locationRemove: 'GPS हटाएं',
    locationDeniedNote: 'लोकेशन की अनुमति नहीं मिली। आप फिर भी अपना इलाका लिख सकते हैं या बिना लोकेशन के भेज सकते हैं।',
    locationMissingNote: 'यदि सटीक स्थान पता नहीं है, तब भी भेजें — सहायता टीम आगे जानकारी लेगी।',
    optionalToggle: 'अधिक विवरण जोड़ें (वैकल्पिक)',
    optionalHint: 'प्रभावित लोगों की संख्या, बुजुर्ग/बच्चे, फ़ोटो या फ़ोन नंबर',
    peopleLabel: 'प्रभावित लोगों की संख्या',
    peoplePlaceholder: 'जैसे: 4',
    vulnerableLabel: 'बुजुर्ग, बच्चे या विशेष सहायता वाले लोग',
    vulnerablePlaceholder: 'जैसे: 1 बुजुर्ग व्यक्ति',
    photoLabel: 'बाढ़ की स्थिति की फ़ोटो',
    photoButton: 'फ़ोटो चुनें या खींचें',
    photoRemove: 'फ़ोटो हटाएं',
    photoPrivacyNote: 'फ़ोटो से स्थिति की गंभीरता समझने में मदद मिलती है।',
    phoneLabel: 'संपर्क फ़ोन नंबर (निजी)',
    phonePlaceholder: 'जैसे: +91 98XXXXXXXX',
    phonePrivacyNote: 'केवल अधिकृत सहायता समन्वयकों के लिए निजी रखा जाता है।',
    submitBtn: 'आपातकालीन रिपोर्ट भेजें',
    submitBusy: 'रिपोर्ट भेजी जा रही है…',
    validationWhatRequired: 'कृपया भेजने से पहले बताएं कि क्या हो रहा है (कम से कम 5 अक्षर)।',
    validationImageType: 'कृपया केवल फ़ोटो फ़ाइल (JPG, PNG, या WebP) चुनें।',
    validationImageSize: 'फ़ोटो 10 MB से बड़ी है। कृपया छोटी फ़ोटो चुनें।',
    submitNetworkError: 'आपकी रिपोर्ट अभी सुरक्षित नहीं हो सकी। इंटरनेट जांचकर दोबारा प्रयास करें या 112 पर कॉल करें।',
    confirmHeading: 'आपकी रिपोर्ट प्राप्त हो गई है।',
    confirmRefPrefix: 'आपकी संदर्भ संख्या (रेफरेंस नंबर) है:',
    confirmVerificationNotice:
      'आपकी रिपोर्ट की जांच की आवश्यकता हो सकती है। रिपोर्ट भेजने का अर्थ तुरंत बचाव दल के पहुंचने की गारंटी नहीं है।',
    confirmSubmittedLabel: 'प्राप्त समय',
    confirmLocationLabel: 'दर्ज स्थान',
    confirmNextStepsNote: 'यदि आपने फ़ोन नंबर दिया है तो कृपया फ़ोन चालू रखें।',
    submitAnotherBtn: 'एक और रिपोर्ट भेजें',
    reassuranceFooter: 'आपातकालीन समन्वयक लगातार रिपोर्ट देखते हैं। आपका फ़ोन नंबर सार्वजनिक नहीं किया जाता।',
  },
};
