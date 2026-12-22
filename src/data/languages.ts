export type ScriptDirection = 'ltr' | 'rtl';

export interface LanguageMetadata {
  code: string; // App language code (e.g., 'en', 'hi', 'kn', 'ar')
  bcp47: string; // BCP-47 tag (e.g., 'en-IN', 'kn-IN', 'ar-SA')
  name: string; // English name
  nativeName: string; // Native script display name
  group: 'indian' | 'global';
  dir: ScriptDirection;
  notoFont?: string; // Google Fonts family name for dynamic loading
  isScheduledIndian?: boolean;
}

/**
 * All 22 Scheduled Indian Languages (Eighth Schedule of the Constitution of India)
 * + Indian English
 */
export const INDIAN_LANGUAGES: LanguageMetadata[] = [
  { code: 'en', bcp47: 'en-IN', name: 'English (India)', nativeName: 'English', group: 'indian', dir: 'ltr', isScheduledIndian: false },
  { code: 'hi', bcp47: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
  { code: 'bn', bcp47: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Bengali', isScheduledIndian: true },
  { code: 'te', bcp47: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Telugu', isScheduledIndian: true },
  { code: 'mr', bcp47: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
  { code: 'ta', bcp47: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Tamil', isScheduledIndian: true },
  { code: 'ur', bcp47: 'ur-IN', name: 'Urdu', nativeName: 'اردو', group: 'indian', dir: 'rtl', notoFont: 'Noto Nastaliq Urdu', isScheduledIndian: true },
  { code: 'gu', bcp47: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Gujarati', isScheduledIndian: true },
  { code: 'kn', bcp47: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Kannada', isScheduledIndian: true },
  { code: 'ml', bcp47: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Malayalam', isScheduledIndian: true },
  { code: 'or', bcp47: 'or-IN', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Oriya', isScheduledIndian: true },
  { code: 'pa', bcp47: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Gurmukhi', isScheduledIndian: true },
  { code: 'as', bcp47: 'as-IN', name: 'Assamese', nativeName: 'অসমীয়া', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Bengali', isScheduledIndian: true },
  { code: 'mai', bcp47: 'mai-IN', name: 'Maithili', nativeName: 'मैथिली', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
  { code: 'sat', bcp47: 'sat-IN', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Ol Chiki', isScheduledIndian: true },
  { code: 'ks', bcp47: 'ks-IN', name: 'Kashmiri', nativeName: 'कॉशुर / کٲشُر', group: 'indian', dir: 'rtl', notoFont: 'Noto Sans Arabic', isScheduledIndian: true },
  { code: 'ne', bcp47: 'ne-IN', name: 'Nepali', nativeName: 'नेपाली', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
  { code: 'kok', bcp47: 'kok-IN', name: 'Konkani', nativeName: 'कोंकणी', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
  { code: 'sd', bcp47: 'sd-IN', name: 'Sindhi', nativeName: 'سنڌي', group: 'indian', dir: 'rtl', notoFont: 'Noto Sans Arabic', isScheduledIndian: true },
  { code: 'doi', bcp47: 'doi-IN', name: 'Dogri', nativeName: 'डोगरी', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
  { code: 'mni', bcp47: 'mni-IN', name: 'Manipuri (Meitei)', nativeName: 'মৈতৈলোন্ / ꯃꯩꯇꯩꯂꯣꯟ', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Meetei Mayek', isScheduledIndian: true },
  { code: 'brx', bcp47: 'brx-IN', name: 'Bodo', nativeName: 'बरʼ', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
  { code: 'sa', bcp47: 'sa-IN', name: 'Sanskrit', nativeName: 'संस्कृतम्', group: 'indian', dir: 'ltr', notoFont: 'Noto Sans Devanagari', isScheduledIndian: true },
];

/**
 * 100+ Global Visitor Languages (BCP-47)
 */
export const GLOBAL_LANGUAGES: LanguageMetadata[] = [
  { code: 'en-US', bcp47: 'en-US', name: 'English (US)', nativeName: 'English (US)', group: 'global', dir: 'ltr' },
  { code: 'en-GB', bcp47: 'en-GB', name: 'English (UK)', nativeName: 'English (UK)', group: 'global', dir: 'ltr' },
  { code: 'fr', bcp47: 'fr-FR', name: 'French', nativeName: 'Français', group: 'global', dir: 'ltr' },
  { code: 'es', bcp47: 'es-ES', name: 'Spanish', nativeName: 'Español', group: 'global', dir: 'ltr' },
  { code: 'de', bcp47: 'de-DE', name: 'German', nativeName: 'Deutsch', group: 'global', dir: 'ltr' },
  { code: 'ja', bcp47: 'ja-JP', name: 'Japanese', nativeName: '日本語', group: 'global', dir: 'ltr', notoFont: 'Noto Sans JP' },
  { code: 'ar', bcp47: 'ar-SA', name: 'Arabic', nativeName: 'العربية', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Arabic' },
  { code: 'zh-CN', bcp47: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文', group: 'global', dir: 'ltr', notoFont: 'Noto Sans SC' },
  { code: 'zh-TW', bcp47: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '繁體中文', group: 'global', dir: 'ltr', notoFont: 'Noto Sans TC' },
  { code: 'ko', bcp47: 'ko-KR', name: 'Korean', nativeName: '한국어', group: 'global', dir: 'ltr', notoFont: 'Noto Sans KR' },
  { code: 'pt', bcp47: 'pt-BR', name: 'Portuguese (Brazil)', nativeName: 'Português (BR)', group: 'global', dir: 'ltr' },
  { code: 'pt-PT', bcp47: 'pt-PT', name: 'Portuguese (Portugal)', nativeName: 'Português (PT)', group: 'global', dir: 'ltr' },
  { code: 'ru', bcp47: 'ru-RU', name: 'Russian', nativeName: 'Русский', group: 'global', dir: 'ltr' },
  { code: 'it', bcp47: 'it-IT', name: 'Italian', nativeName: 'Italiano', group: 'global', dir: 'ltr' },
  { code: 'nl', bcp47: 'nl-NL', name: 'Dutch', nativeName: 'Nederlands', group: 'global', dir: 'ltr' },
  { code: 'tr', bcp47: 'tr-TR', name: 'Turkish', nativeName: 'Türkçe', group: 'global', dir: 'ltr' },
  { code: 'id', bcp47: 'id-ID', name: 'Indonesian', nativeName: 'Bahasa Indonesia', group: 'global', dir: 'ltr' },
  { code: 'ms', bcp47: 'ms-MY', name: 'Malay', nativeName: 'Bahasa Melayu', group: 'global', dir: 'ltr' },
  { code: 'vi', bcp47: 'vi-VN', name: 'Vietnamese', nativeName: 'Tiếng Việt', group: 'global', dir: 'ltr' },
  { code: 'th', bcp47: 'th-TH', name: 'Thai', nativeName: 'ไทย', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Thai' },
  { code: 'fa', bcp47: 'fa-IR', name: 'Persian (Farsi)', nativeName: 'فارسی', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Arabic' },
  { code: 'he', bcp47: 'he-IL', name: 'Hebrew', nativeName: 'עברית', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Hebrew' },
  { code: 'pl', bcp47: 'pl-PL', name: 'Polish', nativeName: 'Polski', group: 'global', dir: 'ltr' },
  { code: 'uk', bcp47: 'uk-UA', name: 'Ukrainian', nativeName: 'Українська', group: 'global', dir: 'ltr' },
  { code: 'sv', bcp47: 'sv-SE', name: 'Swedish', nativeName: 'Svenska', group: 'global', dir: 'ltr' },
  { code: 'no', bcp47: 'nb-NO', name: 'Norwegian', nativeName: 'Norsk', group: 'global', dir: 'ltr' },
  { code: 'da', bcp47: 'da-DK', name: 'Danish', nativeName: 'Dansk', group: 'global', dir: 'ltr' },
  { code: 'fi', bcp47: 'fi-FI', name: 'Finnish', nativeName: 'Suomi', group: 'global', dir: 'ltr' },
  { code: 'el', bcp47: 'el-GR', name: 'Greek', nativeName: 'Ελληνικά', group: 'global', dir: 'ltr' },
  { code: 'cs', bcp47: 'cs-CZ', name: 'Czech', nativeName: 'Čeština', group: 'global', dir: 'ltr' },
  { code: 'sk', bcp47: 'sk-SK', name: 'Slovak', nativeName: 'Slovenčina', group: 'global', dir: 'ltr' },
  { code: 'hu', bcp47: 'hu-HU', name: 'Hungarian', nativeName: 'Magyar', group: 'global', dir: 'ltr' },
  { code: 'ro', bcp47: 'ro-RO', name: 'Romanian', nativeName: 'Română', group: 'global', dir: 'ltr' },
  { code: 'bg', bcp47: 'bg-BG', name: 'Bulgarian', nativeName: 'Български', group: 'global', dir: 'ltr' },
  { code: 'hr', bcp47: 'hr-HR', name: 'Croatian', nativeName: 'Hrvatski', group: 'global', dir: 'ltr' },
  { code: 'sr', bcp47: 'sr-RS', name: 'Serbian', nativeName: 'Српски', group: 'global', dir: 'ltr' },
  { code: 'sl', bcp47: 'sl-SI', name: 'Slovenian', nativeName: 'Slovenščina', group: 'global', dir: 'ltr' },
  { code: 'lt', bcp47: 'lt-LT', name: 'Lithuanian', nativeName: 'Lietuvių', group: 'global', dir: 'ltr' },
  { code: 'lv', bcp47: 'lv-LV', name: 'Latvian', nativeName: 'Latviešu', group: 'global', dir: 'ltr' },
  { code: 'et', bcp47: 'et-EE', name: 'Estonian', nativeName: 'Eesti', group: 'global', dir: 'ltr' },
  { code: 'ca', bcp47: 'ca-ES', name: 'Catalan', nativeName: 'Català', group: 'global', dir: 'ltr' },
  { code: 'eu', bcp47: 'eu-ES', name: 'Basque', nativeName: 'Euskara', group: 'global', dir: 'ltr' },
  { code: 'gl', bcp47: 'gl-ES', name: 'Galician', nativeName: 'Galego', group: 'global', dir: 'ltr' },
  { code: 'is', bcp47: 'is-IS', name: 'Icelandic', nativeName: 'Íslenska', group: 'global', dir: 'ltr' },
  { code: 'ga', bcp47: 'ga-IE', name: 'Irish', nativeName: 'Gaeilge', group: 'global', dir: 'ltr' },
  { code: 'cy', bcp47: 'cy-GB', name: 'Welsh', nativeName: 'Cymraeg', group: 'global', dir: 'ltr' },
  { code: 'mt', bcp47: 'mt-MT', name: 'Maltese', nativeName: 'Malti', group: 'global', dir: 'ltr' },
  { code: 'sq', bcp47: 'sq-AL', name: 'Albanian', nativeName: 'Shqip', group: 'global', dir: 'ltr' },
  { code: 'mk', bcp47: 'mk-MK', name: 'Macedonian', nativeName: 'Македонски', group: 'global', dir: 'ltr' },
  { code: 'bs', bcp47: 'bs-BA', name: 'Bosnian', nativeName: 'Bosanski', group: 'global', dir: 'ltr' },
  { code: 'be', bcp47: 'be-BY', name: 'Belarusian', nativeName: 'Беларуская', group: 'global', dir: 'ltr' },
  { code: 'ka', bcp47: 'ka-GE', name: 'Georgian', nativeName: 'ქართული', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Georgian' },
  { code: 'hy', bcp47: 'hy-AM', name: 'Armenian', nativeName: 'Հայերեն', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Armenian' },
  { code: 'az', bcp47: 'az-AZ', name: 'Azerbaijani', nativeName: 'Azərbaycan', group: 'global', dir: 'ltr' },
  { code: 'kk', bcp47: 'kk-KZ', name: 'Kazakh', nativeName: 'Қазақ тілі', group: 'global', dir: 'ltr' },
  { code: 'uz', bcp47: 'uz-UZ', name: 'Uzbek', nativeName: 'Oʻzbek', group: 'global', dir: 'ltr' },
  { code: 'ky', bcp47: 'ky-KG', name: 'Kyrgyz', nativeName: 'Кыргызча', group: 'global', dir: 'ltr' },
  { code: 'tg', bcp47: 'tg-TJ', name: 'Tajik', nativeName: 'Тоҷикӣ', group: 'global', dir: 'ltr' },
  { code: 'tk', bcp47: 'tk-TM', name: 'Turkmen', nativeName: 'Türkmençe', group: 'global', dir: 'ltr' },
  { code: 'mn', bcp47: 'mn-MN', name: 'Mongolian', nativeName: 'Монгол', group: 'global', dir: 'ltr' },
  { code: 'ps', bcp47: 'ps-AF', name: 'Pashto', nativeName: 'پښتو', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Arabic' },
  { code: 'ku', bcp47: 'ku-TR', name: 'Kurdish (Kurmanji)', nativeName: 'Kurdî', group: 'global', dir: 'ltr' },
  { code: 'ckb', bcp47: 'ckb-IQ', name: 'Kurdish (Sorani)', nativeName: 'کوردی', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Arabic' },
  { code: 'si', bcp47: 'si-LK', name: 'Sinhala', nativeName: 'සිංහල', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Sinhala' },
  { code: 'my', bcp47: 'my-MM', name: 'Burmese', nativeName: 'မြန်မာ', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Myanmar' },
  { code: 'km', bcp47: 'km-KH', name: 'Khmer', nativeName: 'ខ្មែរ', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Khmer' },
  { code: 'lo', bcp47: 'lo-LA', name: 'Lao', nativeName: 'ລາວ', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Lao' },
  { code: 'bo', bcp47: 'bo-CN', name: 'Tibetan', nativeName: 'བོད་ཡིག', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Tibetan' },
  { code: 'dz', bcp47: 'dz-BT', name: 'Dzongkha', nativeName: 'རྫོང་ཁ', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Tibetan' },
  { code: 'dv', bcp47: 'dv-MV', name: 'Dhivehi', nativeName: 'ދިވެހި', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Thaana' },
  { code: 'tl', bcp47: 'tl-PH', name: 'Filipino / Tagalog', nativeName: 'Filipino', group: 'global', dir: 'ltr' },
  { code: 'ceb', bcp47: 'ceb-PH', name: 'Cebuano', nativeName: 'Cebuano', group: 'global', dir: 'ltr' },
  { code: 'jv', bcp47: 'jv-ID', name: 'Javanese', nativeName: 'Basa Jawa', group: 'global', dir: 'ltr' },
  { code: 'su', bcp47: 'su-ID', name: 'Sundanese', nativeName: 'Basa Sunda', group: 'global', dir: 'ltr' },
  { code: 'sw', bcp47: 'sw-KE', name: 'Swahili', nativeName: 'Kiswahili', group: 'global', dir: 'ltr' },
  { code: 'am', bcp47: 'am-ET', name: 'Amharic', nativeName: 'አማርኛ', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Ethiopic' },
  { code: 'ti', bcp47: 'ti-ET', name: 'Tigrinya', nativeName: 'ትግርኛ', group: 'global', dir: 'ltr', notoFont: 'Noto Sans Ethiopic' },
  { code: 'om', bcp47: 'om-ET', name: 'Oromo', nativeName: 'Afaan Oromoo', group: 'global', dir: 'ltr' },
  { code: 'so', bcp47: 'so-SO', name: 'Somali', nativeName: 'Soomaali', group: 'global', dir: 'ltr' },
  { code: 'ha', bcp47: 'ha-NG', name: 'Hausa', nativeName: 'Hausa', group: 'global', dir: 'ltr' },
  { code: 'yo', bcp47: 'yo-NG', name: 'Yoruba', nativeName: 'Yorùbá', group: 'global', dir: 'ltr' },
  { code: 'ig', bcp47: 'ig-NG', name: 'Igbo', nativeName: 'Igbo', group: 'global', dir: 'ltr' },
  { code: 'zu', bcp47: 'zu-ZA', name: 'Zulu', nativeName: 'isiZulu', group: 'global', dir: 'ltr' },
  { code: 'xh', bcp47: 'xh-ZA', name: 'Xhosa', nativeName: 'isiXhosa', group: 'global', dir: 'ltr' },
  { code: 'af', bcp47: 'af-ZA', name: 'Afrikaans', nativeName: 'Afrikaans', group: 'global', dir: 'ltr' },
  { code: 'st', bcp47: 'st-ZA', name: 'Sesotho', nativeName: 'Sesotho', group: 'global', dir: 'ltr' },
  { code: 'sn', bcp47: 'sn-ZW', name: 'Shona', nativeName: 'chiShona', group: 'global', dir: 'ltr' },
  { code: 'rw', bcp47: 'rw-RW', name: 'Kinyarwanda', nativeName: 'Kinyarwanda', group: 'global', dir: 'ltr' },
  { code: 'mg', bcp47: 'mg-MG', name: 'Malagasy', nativeName: 'Malagasy', group: 'global', dir: 'ltr' },
  { code: 'ny', bcp47: 'ny-MW', name: 'Chichewa', nativeName: 'Chichewa', group: 'global', dir: 'ltr' },
  { code: 'lg', bcp47: 'lg-UG', name: 'Luganda', nativeName: 'Luganda', group: 'global', dir: 'ltr' },
  { code: 'es-MX', bcp47: 'es-MX', name: 'Spanish (Latin America)', nativeName: 'Español (LatAm)', group: 'global', dir: 'ltr' },
  { code: 'fr-CA', bcp47: 'fr-CA', name: 'French (Canada)', nativeName: 'Français (CA)', group: 'global', dir: 'ltr' },
  { code: 'ht', bcp47: 'ht-HT', name: 'Haitian Creole', nativeName: 'Kreyòl Ayisyen', group: 'global', dir: 'ltr' },
  { code: 'qu', bcp47: 'qu-PE', name: 'Quechua', nativeName: 'Runa Simi', group: 'global', dir: 'ltr' },
  { code: 'gn', bcp47: 'gn-PY', name: 'Guarani', nativeName: 'Avañeʼẽ', group: 'global', dir: 'ltr' },
  { code: 'eo', bcp47: 'eo', name: 'Esperanto', nativeName: 'Esperanto', group: 'global', dir: 'ltr' },
  { code: 'la', bcp47: 'la', name: 'Latin', nativeName: 'Latina', group: 'global', dir: 'ltr' },
  { code: 'yi', bcp47: 'yi', name: 'Yiddish', nativeName: 'ייִדיש', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Hebrew' },
  { code: 'ug', bcp47: 'ug-CN', name: 'Uyghur', nativeName: 'ئۇيغۇرچە', group: 'global', dir: 'rtl', notoFont: 'Noto Sans Arabic' },
  { code: 'lb', bcp47: 'lb-LU', name: 'Luxembourgish', nativeName: 'Lëtzebuergesch', group: 'global', dir: 'ltr' },
  { code: 'fy', bcp47: 'fy-NL', name: 'Frisian', nativeName: 'Frysk', group: 'global', dir: 'ltr' },
  { code: 'gd', bcp47: 'gd-GB', name: 'Scottish Gaelic', nativeName: 'Gàidhlig', group: 'global', dir: 'ltr' },
  { code: 'mi', bcp47: 'mi-NZ', name: 'Maori', nativeName: 'Te Reo Māori', group: 'global', dir: 'ltr' },
  { code: 'sm', bcp47: 'sm-WS', name: 'Samoan', nativeName: 'Gagana Samoa', group: 'global', dir: 'ltr' },
  { code: 'haw', bcp47: 'haw-US', name: 'Hawaiian', nativeName: 'ʻŌlelo Hawaiʻi', group: 'global', dir: 'ltr' },
  { code: 'co', bcp47: 'co-FR', name: 'Corsican', nativeName: 'Corsu', group: 'global', dir: 'ltr' },
  { code: 'tt', bcp47: 'tt-RU', name: 'Tatar', nativeName: 'Татарча', group: 'global', dir: 'ltr' },
  { code: 'ug-Latn', bcp47: 'en-AU', name: 'English (Australia)', nativeName: 'English (AU)', group: 'global', dir: 'ltr' },
  { code: 'en-CA', bcp47: 'en-CA', name: 'English (Canada)', nativeName: 'English (CA)', group: 'global', dir: 'ltr' },
];

export const ALL_LANGUAGES: LanguageMetadata[] = [...INDIAN_LANGUAGES, ...GLOBAL_LANGUAGES];

export const LANGUAGE_MAP: Record<string, LanguageMetadata> = Object.fromEntries(
  ALL_LANGUAGES.map((l) => [l.code, l]),
);

const loadedNotoFonts = new Set<string>();

export function getLanguageInfo(code: string): LanguageMetadata {
  if (LANGUAGE_MAP[code]) return LANGUAGE_MAP[code];
  const base = code.split('-')[0].toLowerCase();
  const match = ALL_LANGUAGES.find(
    (l) => l.code.toLowerCase() === code.toLowerCase() || l.code.toLowerCase() === base,
  );
  return match ?? INDIAN_LANGUAGES[0];
}

export function detectBrowserLanguage(): string {
  if (typeof navigator === 'undefined') return 'en';
  const candidates = [...(navigator.languages || []), navigator.language].filter(Boolean);
  for (const tag of candidates) {
    if (LANGUAGE_MAP[tag]) return LANGUAGE_MAP[tag].code;
    const base = tag.split('-')[0].toLowerCase();
    if (LANGUAGE_MAP[base]) return LANGUAGE_MAP[base].code;
    const byBcp = ALL_LANGUAGES.find((l) => l.bcp47.toLowerCase() === tag.toLowerCase());
    if (byBcp) return byBcp.code;
  }
  return 'en';
}

export function loadNotoFontForLanguage(lang: LanguageMetadata): void {
  if (typeof document === 'undefined' || !lang.notoFont) return;
  if (loadedNotoFonts.has(lang.notoFont)) return;

  loadedNotoFonts.add(lang.notoFont);
  const encoded = encodeURIComponent(lang.notoFont).replace(/%20/g, '+');
  const href = `https://fonts.googleapis.com/css2?family=${encoded}:wght@400;500;600;700&display=swap`;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.dataset.notoFont = lang.notoFont;
  document.head.appendChild(link);
}

export function applyDocumentLocale(code: string): LanguageMetadata {
  const lang = getLanguageInfo(code);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang.bcp47;
    document.documentElement.dir = lang.dir;
    if (lang.notoFont) {
      loadNotoFontForLanguage(lang);
      document.documentElement.style.setProperty(
        '--font-active-script',
        `"${lang.notoFont}", "Plus Jakarta Sans", system-ui, sans-serif`,
      );
    } else {
      document.documentElement.style.removeProperty('--font-active-script');
    }
  }
  return lang;
}
