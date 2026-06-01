// ==============================
// app.js — multilingual handler
// ==============================

// ------------------------------
// 1. Configuration and constants
// ------------------------------

// The language that will be used if nothing else is available.
const defaultLang = "en";

// The list of languages we actually support (important for safety).
// These must match the filenames inside the /locales/ folder.
const supported = ["en", "hu"];

// A small cache object to store already-loaded translation JSONs,
// so we don't re-download the same language file multiple times.
const cache = {};

// ---------------------------------------------------
// 2. Determine which language should be used at start
// ---------------------------------------------------

function getSavedLang() {
  // Option 1: Check if the URL has a language prefix (like /en/ or /hu/).
  // This is useful if the site later adds language-based URLs.
  const urlLang = new URL(location).pathname.split("/")[1];
  if (supported.includes(urlLang)) return urlLang;

  // Option 2: Check what language was last saved by the user in localStorage.
  const storedLang = localStorage.getItem("lang");
  if (storedLang && supported.includes(storedLang)) return storedLang;

  // Option 3: Fallback to browser preference (e.g. 'en-US' → 'en').
  const browserLang = navigator.language.split("-")[0];
  if (supported.includes(browserLang)) return browserLang;

  // Option 4: Default to English if all else fails.
  return defaultLang;
}

// This variable will hold the currently active language code.
let currentLang = getSavedLang();

// ------------------------------------
// 3. Load and cache translation files
// ------------------------------------

async function loadLocale(lang) {
  // If already loaded, return from memory.
  if (cache[lang]) return cache[lang];

  // Otherwise, fetch the corresponding JSON file from /locales/.
  const res = await fetch(`locales/${lang}.json`);
  if (!res.ok) throw new Error("Failed to load locale: " + lang);

  // Parse JSON and store it in our cache.
  const json = await res.json();
  cache[lang] = json;
  return json;
}

// ---------------------------------------------
// 4. Utility: find a key in a nested JSON object
// ---------------------------------------------
//
// Example:
// t('nav.home', locale) → locale.nav.home
//
function t(key, locale, options = {}) {
  // Split the key by dots (.) to navigate through nested objects.
  const parts = key.split(".");

  // Start from the root of the JSON.
  let node = locale;

  // Go through each level, e.g. "nav" → then "home".
  for (const p of parts) {
    if (!node) return undefined;
    node = node[p];
  }

  // If we found a string, replace placeholders like {{name}}.
  if (typeof node === "string") {
    return interpolate(node, options);
  }

  // Otherwise, return whatever we found (might be an object, like plural forms).
  return node;
}

// ----------------------------------------
// 5. Utility: replace placeholders in text
// ----------------------------------------
//
// Example: "Hello, {{name}}!" + {name:"Levente"} → "Hello, Levente!"
//
function interpolate(str, opts = {}) {
  return str.replace(/\{\{(\s*[\w]+\s*)\}\}/g, (_, key) => {
    const cleanKey = key.trim();
    return sanitize(String(opts[cleanKey] ?? ""));
  });
}

// -----------------------------------
// 6. Utility: very small sanitizer
// -----------------------------------
//
// This prevents HTML injection when we insert text into the DOM.
// It replaces <, >, & with safe versions.
//
function sanitize(str) {
  return str.replace(
    /[&<>]/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
      }[c])
  );
}

// -------------------------------------------------------
// 7. Utility: pick plural form based on the active locale
// -------------------------------------------------------
//
// For example: 1 item → "one", 3 items → "other".
//
function choosePluralForm(count, lang) {
  const rules = new Intl.PluralRules(lang);
  return rules.select(count); // returns 'one', 'other', etc.
}

// ---------------------------------------------
// 8. Apply translations to all DOM elements
// ---------------------------------------------
//
// This is the main function that updates visible text.
//
async function applyTranslations(lang) {
  // Load the correct locale file (JSON).
  const locale = await loadLocale(lang);

  // Update HTML tag attributes for accessibility and SEO.
  document.documentElement.lang = lang;
  document.documentElement.dir = ["ar", "he", "fa"].includes(lang)
    ? "rtl"
    : "ltr";

  // Update <title> and meta description dynamically.
  const titleEl = document.getElementById("title");
  const metaDesc = document.getElementById("meta-desc");

  if (titleEl) titleEl.textContent = t("meta.title", locale) || "";
  if (metaDesc) metaDesc.content = t("meta.description", locale) || "";

  // Find every element with the attribute [data-i18n].
  // Example in HTML: <h1 data-i18n="greeting" data-i18n-options='{"name":"Levente"}'></h1>
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");

    // Try to read optional replacements like {"name": "Levente"}.
    let opts = {};
    const raw = el.getAttribute("data-i18n-options");
    if (raw) {
      try {
        opts = JSON.parse(raw);
      } catch {
        /* ignore errors */
      }
    }

    // We can inject extra dynamic data here (like date or price) later.
    // But for now, we only handle text placeholders.
    el.innerHTML = t(key, locale, opts) || `[${key}]`;
  });

  // Handle pluralization separately.
  document.querySelectorAll("[data-i18n-plural]").forEach((el) => {
    const key = el.getAttribute("data-i18n-plural");
    const count = Number(el.getAttribute("data-i18n-count") || 0);
    const pluralCategory = choosePluralForm(count, lang);

    const pluralSet = t(key, locale);
    const template = pluralSet?.[pluralCategory] || pluralSet?.other || "";
    const rendered = interpolate(template, { count });

    el.textContent = rendered;
  });

  // Save language preference for next visit.
  localStorage.setItem("lang", lang);
  currentLang = lang;
}

// -------------------------------------------------
// 9. Initialization: runs when the page first loads
// -------------------------------------------------
document.addEventListener("DOMContentLoaded", async () => {
  const select = document.getElementById("lang");

  // If we have a <select> element for languages, set it to current language.
  if (select) {
    select.value = currentLang;

    // When user changes it, load the new language file and apply.
    select.addEventListener("change", async (e) => {
      const newLang = e.target.value;
      await applyTranslations(newLang);
    });
  }

  // Apply initial language right away.
  try {
    await applyTranslations(currentLang);
  } catch (err) {
    console.error(err);
    // If something fails, try default fallback language.
    if (currentLang !== defaultLang) applyTranslations(defaultLang);
  }
});
