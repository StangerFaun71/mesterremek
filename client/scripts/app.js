// app.js

import { initI18n } from "./i18n.js";
initI18n();

// slide in
document.addEventListener("DOMContentLoaded", () => {
  const slideInElementes = document.querySelectorAll(".slide-in");

  slideInElementes.forEach((element, index) => {
    element.style.animationDelay = `${index * 0.2}s`;
  });
});

// logo animation
const brandElements = document.querySelectorAll(".brand-animate");

brandElements.forEach((brandElement) => {
  const icon = brandElement.querySelector(".brand-logo .brand-logo__icon");
  let isAnimating = false;

  function logoAnimation() {
    if (isAnimating) return;
    isAnimating = true;

    icon.classList.add("animation");

    icon.addEventListener(
      "animationend",
      () => {
        icon.classList.remove("animation");
        isAnimating = false;
      },
      { once: true },
    );
  }

  brandElement.addEventListener("mouseenter", logoAnimation);
  brandElement.addEventListener("focus", logoAnimation);
});

// view animation
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("animate");
      } else {
        entry.target.classList.remove("animate");
      }
    });
  },
  {
    threshold: 0.1, // hany szazaleknal lathato
  },
);

document.querySelectorAll(".view-animation").forEach((el) => {
  observer.observe(el);
});

// css valtozok

window.addEventListener("resize", onResize);
function onResize() {
  document.documentElement.style.setProperty(
    "--scrollbar-inline-size",
    `${window.innerWidth - document.documentElement.clientWidth}px`,
  );
}

document.documentElement.style.setProperty(
  "--scrollbar-inline-size",
  `${window.innerWidth - document.documentElement.clientWidth}px`,
);
