// navbar.js

import { changeLanguage, currentLang } from "./i18n.js";

const langRadios = document.querySelectorAll(
  ".navbar__language-selector input[type='radio'][name='language']",
);

langRadios.forEach((radio) => {
  if (radio.value === currentLang) {
    radio.checked = true;
  }
});

langRadios.forEach((radio) => {
  radio.addEventListener("change", async (event) => {
    const selectedLang = event.target.value;
    (await changeLanguage(selectedLang), onResize());
  });
});

// navbar

const topbar = document.querySelector(".topbar");
const navbar = document.querySelector(".navbar");
const navMainToggles = document.querySelectorAll(".navbar__main-toggle");
const navMenuToggle = document.querySelector(".navbar__menu-toggle");
const navLangSelectorToggles = document.querySelectorAll(
  ".navbar__language-selector-toggle",
);
const navMain = document.querySelector(".navbar__main");
const navMenu = document.querySelector(".navbar__menu");
const navLangSelector = document.querySelector(".navbar__language-selector");
const links = document.querySelectorAll(".navbar__menu-link");
const underline = document.querySelector(".navbar__menu-link-underline");

const navAuth = document.querySelector(".navbar__actions-auth");
const loginBtn = document.querySelector(".navbar__auth-login");
const navProf = document.querySelector(".navbar__actions-profile");
const ProfName = document.querySelector(".navbar__profile-username");

// nav hover underline

let firstMove = true;
function moveUnderline(el) {
  const rect = el.getBoundingClientRect();
  const navRect = navMain.getBoundingClientRect();

  if (firstMove || underline.style.width === "0px") {
    underline.style.transitionProperty = "width";
    underline.style.left = `${rect.left - navRect.left}px`;
    requestAnimationFrame(() => {
      underline.style.width = `${rect.width}px`;
    });
    firstMove = false;
  } else {
    underline.style.transitionProperty = "all";
    underline.style.width = `${rect.width}px`;
    underline.style.left = `${rect.left - navRect.left}px`;
  }
}

links.forEach((link) => {
  link.addEventListener("mouseenter", () => moveUnderline(link));
  link.addEventListener("focus", () => moveUnderline(link));
});

navMain.addEventListener("mouseleave", () => {
  underline.style.width = 0;
});
navMain.addEventListener("focusout", (e) => {
  if (!navMain.contains(e.relatedTarget)) {
    underline.style.width = 0;
  }
});

// navMainToggle

topbar.style.setProperty("--_topbar-block-size", `${topbar.clientHeight}px`);
navbar.style.setProperty("--_topbar-block-size", `${topbar.clientHeight}px`);

navMainToggles.forEach((toggle) => {
  toggle.addEventListener("click", function () {
    topbar.style.setProperty(
      "--_topbar-block-size",
      `${topbar.clientHeight}px`,
    );
    navbar.style.setProperty(
      "--_topbar-block-size",
      `${topbar.clientHeight}px`,
    );

    // Toggle mobile menu
    topbar.classList.add("active");
    topbar.classList.remove("hidden");
    navbar.classList.add("active");
    navMain.classList.add("active");
  });
});

navMenuToggle.addEventListener("click", function () {
  navMenuToggle.classList.toggle("active");
  navMenu.classList.toggle("active");

  if (navMain.classList.contains("links-menu")) {
    navMain.classList.remove("links-menu");
    navMain.classList.remove("active");
  } else {
    navMain.classList.add("links-menu");
  }

  navMain.classList.remove("language-selector");
  navLangSelectorToggles.forEach((toggle) => {
    toggle.classList.remove("active");
  });
  navLangSelector.classList.remove("active");
});

navLangSelectorToggles.forEach((toggle0) => {
  toggle0.addEventListener("click", function () {
    navLangSelector.style.setProperty(
      "--_navMain-left-position",
      `${navMain.getBoundingClientRect().left}px`,
    );
    document.documentElement.style.setProperty(
      "--scrollbar-inline-size",
      `${window.innerWidth - document.documentElement.clientWidth}px`,
    );

    navLangSelectorToggles.forEach((toggle) => {
      toggle.classList.toggle("active");
    });
    navLangSelector.classList.toggle("active");

    if (navMain.classList.contains("language-selector")) {
      navMain.classList.remove("language-selector");
      navMain.classList.remove("active");
    } else {
      navMain.classList.add("language-selector");
    }
    navMain.classList.remove("links-menu");
    navMenuToggle.classList.remove("active");
    navMenu.classList.remove("active");
  });
});

// Close menu when clicking outside
document.addEventListener("click", function (event) {
  const isClickInsideNav = navMain.contains(event.target);
  const isClickOnNavMainToggle = [...navMainToggles].some((el) =>
    el.contains(event.target),
  );

  if (
    !isClickInsideNav &&
    !isClickOnNavMainToggle &&
    navMain.classList.contains("active")
  ) {
    navMainToggles.forEach((toggle) => {
      toggle.classList.remove("active");
    });
    navMain.classList.remove("active", "language-selector", "links-menu");
    navMenu.classList.remove("active");
    navLangSelector.classList.remove("active");
  }
});

topbar.classList.add("active");
navbar.classList.add("active");
let lastScroll = 0;
window.addEventListener("scroll", () => {
  // background appearance
  const scrollY = window.scrollY;
  if (scrollY > 85) {
    navbar.classList.add("scrolled");
  } else {
    navbar.classList.remove("scrolled");
  }

  // scroll topbar animation
  const currentScroll = window.pageYOffset;
  topbar.style.setProperty("--_topbar-block-size", `${topbar.clientHeight}px`);
  navbar.style.setProperty("--_topbar-block-size", `${topbar.clientHeight}px`);

  if (!navMain.classList.contains("active")) {
    if (currentScroll > lastScroll && scrollY > 85) {
      // scrolling down
      topbar.addEventListener("animationend", () => {
        if (topbar.classList.contains("hidden")) {
          topbar.classList.remove("active");
          navbar.classList.remove("active");
        }
      });

      topbar.classList.add("hidden");
    } else {
      // scrolling up
      topbar.classList.add("active");
      topbar.classList.remove("hidden");
      navbar.classList.add("active");
    }
  }

  lastScroll = currentScroll;
});

// navbar login class

const mq = window.matchMedia("(max-width: 768px)");

function applyClass(e) {
  if (e.matches) {
    loginBtn.classList.remove("brand-logo");
  } else {
    loginBtn.classList.add("brand-logo");
  }
}

mq.addEventListener("change", applyClass);
applyClass(mq);

// logged in username

const token = localStorage.getItem("token");

if (token) {
  fetch("/api/me", {
    headers: { Authorization: "Bearer " + token },
  })
    .then((r) => r.json())
    .then((data) => {
      ProfName.textContent = data.username;
    });
}

// change login or profile

function updateAuthUI() {
  navProf.style.display = token ? "flex" : "none";
  navAuth.style.display = token ? "none" : "flex";
}

updateAuthUI();

// css valtozok
const mainContent = document.querySelector(".content-container");
window.addEventListener("resize", onResize);
function onResize() {
  topbar.style.setProperty("--_topbar-block-size", `${topbar.clientHeight}px`);
  navbar.style.setProperty("--_topbar-block-size", `${topbar.clientHeight}px`);
  navLangSelector.style.setProperty(
    "--_navMain-left-position",
    `${navMain.getBoundingClientRect().left}px`,
  );

  //

  document.documentElement.style.setProperty(
    "--body-padding-calc",
    `${mainContent.getBoundingClientRect().left}px`,
  );
}

document.documentElement.style.setProperty(
  "--body-padding-calc",
  `${mainContent.getBoundingClientRect().left}px`,
);

export { onResize };
