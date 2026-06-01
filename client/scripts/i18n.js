// i18n.js

let currentLang = localStorage.getItem("lang") || "en";

async function loadLanguageFile(lang) {
  const response = await fetch(`../locales/${lang}.json`);

  if (!response.ok) {
    console.error(`Failed to load locale file for ${lang}`);
    return {};
  }
  return await response.json();
}

function getNestedTranslation(obj, key) {
  return key.split(".").reduce((acc, k) => acc?.[k], obj);
}

function applyTextTranslations(translations) {
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.getAttribute("data-i18n");
    const text = getNestedTranslation(translations, key);
    if (text) element.textContent = text;
  });
}

function applyHTMLTranslations(translations) {
  document.querySelectorAll("[data-i18n-html]").forEach((element) => {
    const key = element.getAttribute("data-i18n-html");
    const html = getNestedTranslation(translations, key);
    if (html) element.innerHTML = html;
  });
}

function applyAttributeTranslations(translations) {
  document.querySelectorAll("*").forEach((el) => {
    [...el.attributes].forEach((attr) => {
      if (
        attr.name.startsWith("data-i18n-") &&
        attr.name !== "data-i18n" &&
        attr.name !== "data-i18n-html"
      ) {
        const attrName = attr.name.replace("data-i18n-", "");
        const key = attr.value;
        const translation = getNestedTranslation(translations, key);

        if (translation) el.setAttribute(attrName, translation);
      }
    });
  });
}

function applyTranslations(translations) {
  applyTextTranslations(translations);
  applyHTMLTranslations(translations);
  applyAttributeTranslations(translations);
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
