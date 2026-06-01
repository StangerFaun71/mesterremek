// app.js

import { initI18n, changeLanguage, currentLang } from "./i18n.js";

document.addEventListener("DOMContentLoaded", async () => {
  await initI18n();

  const langSelector = document.getElementById("languageSelect");
  if (langSelector) {
    langSelector.value = currentLang;

    langSelector.addEventListener("change", (e) => {
      const selectedLang = e.target.value;
      changeLanguage(selectedLang);
    });
  }
});
