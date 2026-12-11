// Country names in this module do not come from the extension `_locales` files:
// the locations API returns them in the `country_name` field, localized
// server-side by the `language` request parameter.

/**
 * Expected UI values of one supported interface language.
 */
export interface VpnLanguage {
    /**
     * Locale code stored in `settings.service.key` -> `language.selected`.
     */
    code: string;

    /**
     * Native language name shown in the Settings language dropdown.
     */
    label: string;

    /**
     * Translated `settings_title` (sidebar General link).
     */
    settingsTitle: string;

    /**
     * Translated `settings_language_label` (title of the Language row).
     */
    languageLabel: string;

    /**
     * Translated `settings_connect` (popup main button when disconnected).
     */
    connectLabel: string;

    /**
     * Translated German country name in the locations list.
     */
    germany: string;
}

/**
 * Locale preference that makes the extension follow the browser language.
 */
export const LANGUAGE_AUTO = 'auto';

/**
 * Locale code of the English interface.
 */
export const LANGUAGE_ENGLISH = 'en';

/**
 * Storage key that holds the settings object in `chrome.storage.local`.
 */
export const SETTINGS_STORAGE_KEY = 'settings.service.key';

/**
 * Settings field that stores the selected interface language.
 */
export const SELECTED_LANGUAGE_SETTING = 'language.selected';

/**
 * Supported interface languages, in the order the functional language change test checks them.
 */
export const VPN_LANGUAGES: VpnLanguage[] = [
    {
        code: 'ru',
        label: 'Русский',
        settingsTitle: 'Настройки',
        languageLabel: 'Язык',
        connectLabel: 'Подключить',
        germany: 'Германия',
    },
    {
        code: 'en',
        label: 'English',
        settingsTitle: 'Settings',
        languageLabel: 'Language',
        connectLabel: 'Connect',
        germany: 'Germany',
    },
    {
        code: 'de',
        label: 'Deutsch',
        settingsTitle: 'Einstellungen',
        languageLabel: 'Sprache',
        connectLabel: 'Verbinden',
        germany: 'Deutschland',
    },
    {
        code: 'fr',
        label: 'Français',
        settingsTitle: 'Paramètres',
        languageLabel: 'Langue',
        connectLabel: 'Se connecter',
        germany: 'Allemagne',
    },
    {
        code: 'es',
        label: 'Español',
        settingsTitle: 'Configuración',
        languageLabel: 'Idioma',
        connectLabel: 'Conectar',
        germany: 'Alemania',
    },
    {
        code: 'it',
        label: 'Italiano',
        settingsTitle: 'Impostazioni',
        languageLabel: 'Lingua',
        connectLabel: 'Connetti',
        germany: 'Germania',
    },
    {
        code: 'pt_BR',
        label: 'Português (Brasil)',
        settingsTitle: 'Configurações',
        languageLabel: 'Idioma',
        connectLabel: 'Conectar',
        germany: 'Alemanha',
    },
    {
        code: 'pt_PT',
        label: 'Português (Portugal)',
        settingsTitle: 'Definições',
        languageLabel: 'Língua',
        connectLabel: 'Ligar',
        germany: 'Alemanha',
    },
    {
        code: 'zh_CN',
        label: '简体中文',
        settingsTitle: '设置',
        languageLabel: '语言',
        connectLabel: '连接',
        germany: '德国',
    },
    {
        code: 'zh_TW',
        label: '繁體中文',
        settingsTitle: '設定',
        languageLabel: '語言',
        connectLabel: '連線',
        germany: '德國',
    },
    {
        code: 'ko',
        label: '한국어',
        settingsTitle: '설정',
        languageLabel: '언어',
        connectLabel: '연결',
        germany: '독일',
    },
    {
        code: 'ja',
        label: '日本語',
        settingsTitle: '設定',
        languageLabel: '言語',
        connectLabel: '接続する',
        germany: 'ドイツ',
    },
];

/**
 * Find the expected UI values of a supported interface language
 * @param code Locale code stored in the extension settings (e.g. 'de')
 * @returns Expected UI values of the language
 */
export function getVpnLanguage(code: string): VpnLanguage {
    const language = VPN_LANGUAGES.find((item) => item.code === code);
    if (!language) {
        throw new Error(`Unsupported VPN interface language: ${code}`);
    }
    return language;
}
