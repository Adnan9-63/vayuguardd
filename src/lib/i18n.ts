export type UiLang = 'en' | 'hi';

export interface UiCopy {
  readonly skipToContent: string;
  readonly appTitle: string;
  readonly subtitle: string;
  readonly darkTheme: string;
  readonly lightTheme: string;
  readonly switchLang: string;
  readonly cityLabel: string;
  readonly dataModeLabel: string;
  readonly liveMode: string;
  readonly demoMode: string;
  readonly profileHeading: string;
  readonly roomVolumeLabel: string;
  readonly weeklyKmLabel: string;
  readonly cookingFuelLabel: string;
  readonly commuteModeLabel: string;
  readonly ventilationLabel: string;
  readonly purifierLabel: string;
  readonly sweepingLabel: string;
  readonly adultsLabel: string;
  readonly childrenLabel: string;
  readonly elderlyLabel: string;
  readonly respiratoryLabel: string;
  readonly pregnantLabel: string;
  readonly rangeHoodLabel: string;
  readonly coilLabel: string;
  readonly incenseLabel: string;
  readonly updatePlanBtn: string;
  readonly validationHeading: string;
  readonly tabsLabel: string;
  readonly tabs: readonly [string, string, string, string];
  readonly footerNote: string;
}

const EN_COPY: UiCopy = {
  skipToContent: 'Skip to main content',
  appTitle: 'VayuGuard',
  subtitle: 'Deterministic Urban Air Quality & Household Carbon Assistant',
  darkTheme: 'Switch to Dark Theme',
  lightTheme: 'Switch to Light Theme',
  switchLang: 'हिन्दी में देखें',
  cityLabel: 'Indian City',
  dataModeLabel: 'Telemetry Source',
  liveMode: 'Live Open-Meteo',
  demoMode: 'Zero-Key Demo',
  profileHeading: 'Household Exposure & Carbon Profile',
  roomVolumeLabel: 'Primary Zone Volume (m3)',
  weeklyKmLabel: 'Weekly Commute Distance (km)',
  cookingFuelLabel: 'Cooking Fuel',
  commuteModeLabel: 'Primary Commute Mode',
  ventilationLabel: 'Building Envelope',
  purifierLabel: 'Active Air Filtration',
  sweepingLabel: 'Floor Cleaning Method',
  adultsLabel: 'Adults',
  childrenLabel: 'Children',
  elderlyLabel: 'Elderly',
  respiratoryLabel: 'Asthma / Respiratory Risk',
  pregnantLabel: 'Pregnant Member',
  rangeHoodLabel: 'Ducted Range Hood (>=75% cut)',
  coilLabel: 'Mosquito Coil Indoors',
  incenseLabel: 'Incense Indoors',
  updatePlanBtn: 'Recalculate Plan',
  validationHeading: 'Please fix the following form errors:',
  tabsLabel: 'VayuGuard analysis sections',
  tabs: [
    'Air & Inversion Overview',
    'Low-Emission Daily Routine',
    'Indoor Air Lab',
    'Sustainable Swaps & Methodology',
  ],
  footerNote: 'Deterministic physics & CPCB/EPA calculations verified client/server-side. Modelled atmospheric feeds carry uncertainty versus regulatory monitors.',
};

const HI_COPY: UiCopy = {
  skipToContent: 'मुख्य सामग्री पर जाएं',
  appTitle: 'वायुगार्ड (VayuGuard)',
  subtitle: 'शहरी वायु गुणवत्ता और घरेलू कार्बन सहायक',
  darkTheme: 'डार्क थीम चुनें',
  lightTheme: 'लाइट थीम चुनें',
  switchLang: 'View in English',
  cityLabel: 'भारतीय शहर',
  dataModeLabel: 'डेटा स्रोत',
  liveMode: 'लाइव Open-Meteo',
  demoMode: 'ऑफलाइन डेमो मोड',
  profileHeading: 'घरेलू वायु और कार्बन प्रोफ़ाइल',
  roomVolumeLabel: 'कमरे का आयतन (m3)',
  weeklyKmLabel: 'साप्ताहिक यात्रा दूरी (km)',
  cookingFuelLabel: 'रसोई ईंधन',
  commuteModeLabel: 'मुख्य यात्रा साधन',
  ventilationLabel: 'घर का वेंटिलेशन स्तर',
  purifierLabel: 'एयर प्यूरीफायर',
  sweepingLabel: 'सफाई का तरीका',
  adultsLabel: 'वयस्क',
  childrenLabel: 'बच्चे',
  elderlyLabel: 'बुजुर्ग',
  respiratoryLabel: 'श्वसन / अस्थमा जोखिम',
  pregnantLabel: 'गर्भवती सदस्य',
  rangeHoodLabel: 'डक्टेड चिमनी (>=75% कमी)',
  coilLabel: 'मच्छर कॉइल उपयोग',
  incenseLabel: 'धूपबत्ती / अगरबत्ती',
  updatePlanBtn: 'योजना अपडेट करें',
  validationHeading: 'कृपया निम्न त्रुटियां सुधारें:',
  tabsLabel: 'वायुगार्ड विश्लेषण अनुभाग',
  tabs: [
    'वायु और इन्वर्जन अवलोकन',
    'कम-उत्सर्जन दैनिक दिनचर्या',
    'इनडोर एयर लैब',
    'सतत विकल्प और कार्यप्रणाली',
  ],
  footerNote: 'सभी गणनाएं नियतात्मक भौतिकी पर आधारित हैं। मॉडल डेटा वास्तविक स्टेशन मॉनिटर से भिन्न हो सकता है।',
};

export function getUiCopy(lang: UiLang): UiCopy {
  return lang === 'hi' ? HI_COPY : EN_COPY;
}
