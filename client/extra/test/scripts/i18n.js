// i18n.js

let currentLang = localStorage.getItem("lang") || "en";

async function loadLanguageFile(lang) {
  const response = await fetch(`./locales/${lang}.json`);

  if (!response.ok) {
    console.error(`Failed to load locale file for ${lang}`);
    return {};
  }
  return await response.json();
}

function applyTranslations(translations) {
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.getAttribute("data-i18n");
    const keys = key.split(".");

    let text = translations;
    for (const k of keys) {
      text = text?.[k];
    }

    if (text) element.textContent = text;
  });
}

async function changeLanguage(lang) {
  currentLang = lang;
  localStorage.setItem("lang", lang);

  const translations = await loadLanguageFile(lang);
  applyTranslations(translations);
}

async function initI18n() {
  const translations = await loadLanguageFile(currentLang);
  applyTranslations(translations);
}

export { initI18n, changeLanguage, currentLang };
