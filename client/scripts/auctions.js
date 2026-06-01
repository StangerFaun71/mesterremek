// auctions.js

import { initI18n } from "./i18n.js";

let categories = [];

const auctionsMap = new Map();
const auctionNodes = new Map();

let catContainer, subContainer, activeCheckbox;
let minPriceInput, maxPriceInput, minSlider, maxSlider;

const listEl = document.querySelector(".auctions__list");
const sortSel = document.getElementById("sort-by");

let ws;

function connectWebSocket() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}`;

  ws = new WebSocket(wsUrl);

  ws.onmessage = (e) => {
    const { type, payload } = JSON.parse(e.data);

    switch (type) {
      case "initial_auctions":
        handleInitialAuctions(payload);
        break;
      case "auction_created":
        upsertAuction(payload);
        showNotification(payload.title);
        break;
      case "auction_updated":
        upsertAuction(payload);
        break;
      case "auction_ended":
        upsertAuction(payload);
        break;
      case "auction_deleted":
        const id = Number(payload.id);
        auctionsMap.delete(id);
        const node = auctionNodes.get(id);
        if (node) {
          node.remove();
          auctionNodes.delete(id);
        }
        visibleAuctions.delete(id);
        updateDisplay();
        updatePaginationDisplay();
        break;
    }
  };
}

// lapozas

let currentPage = 1;
let itemsPerPage = 12;
let totalFilteredAuctions = 0;
let visibleAuctions = new Set();

function updatePaginationDisplay() {
  const totalPages = Math.ceil(totalFilteredAuctions / itemsPerPage);
  const pageNumbersEl = document.getElementById("page-numbers");
  const prevBtn = document.getElementById("prev-page");
  const nextBtn = document.getElementById("next-page");

  pageNumbersEl.innerHTML = "";

  addPageNumber(1);

  const startPage = Math.max(2, currentPage - 1);
  const endPage = Math.min(totalPages - 1, currentPage + 1);

  if (startPage > 2) {
    addEllipsis();
  }

  for (let i = startPage; i <= endPage; i++) {
    addPageNumber(i);
  }

  if (endPage < totalPages - 1) {
    addEllipsis();
  }

  if (totalPages > 1) {
    addPageNumber(totalPages);
  }

  prevBtn.disabled = currentPage === 1;
  nextBtn.disabled = currentPage === totalPages || totalPages === 0;

  function addPageNumber(page) {
    if (page < 1 || page > totalPages) return;

    const pageBtn = document.createElement("button");
    pageBtn.className = "auctions__pagination__number";
    if (page === currentPage) {
      pageBtn.classList.add("active");
    }
    pageBtn.textContent = page;
    pageBtn.addEventListener("click", () => goToPage(page));
    pageNumbersEl.appendChild(pageBtn);
  }

  function addEllipsis() {
    const ellipsis = document.createElement("span");
    ellipsis.className = "auctions__pagination__ellipsis";
    ellipsis.textContent = "...";
    pageNumbersEl.appendChild(ellipsis);
  }
}

function goToPage(page) {
  if (page === currentPage) return;

  currentPage = page;
  updateDisplay();
  updatePaginationDisplay();
  // window.scrollTo(0, "smooth");
  initI18n();
}

function updateDisplay() {
  const sortedAuctions = getSortedFilteredAuctions();
  totalFilteredAuctions = sortedAuctions.length;

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const auctionsToShow = sortedAuctions.slice(startIndex, endIndex);

  const newVisibleIds = new Set(auctionsToShow.map((a) => a.id));

  for (const id of visibleAuctions) {
    if (!newVisibleIds.has(id)) {
      const node = auctionNodes.get(id);
      if (node) {
        node.style.display = "none";
      }
    }
  }

  const fragment = document.createDocumentFragment();
  for (const auction of auctionsToShow) {
    let node = auctionNodes.get(auction.id);

    if (!node) {
      node = createAuctionNode(auction);
      auctionNodes.set(auction.id, node);
    }

    updateAuctionNode(node, auction);
    node.style.display = "";

    if (!visibleAuctions.has(auction.id)) {
      fragment.appendChild(node);
    }
  }

  if (fragment.children.length > 0) {
    const listEl = document.querySelector(".auctions__list");

    for (let i = 0; i < auctionsToShow.length; i++) {
      const auction = auctionsToShow[i];
      const node = auctionNodes.get(auction.id);

      if (!visibleAuctions.has(auction.id)) {
        let insertBeforeNode = null;

        for (let j = i + 1; j < auctionsToShow.length; j++) {
          const nextAuction = auctionsToShow[j];
          const nextNode = auctionNodes.get(nextAuction.id);
          if (nextNode && nextNode.parentNode === listEl) {
            insertBeforeNode = nextNode;
            break;
          }
        }

        if (insertBeforeNode) {
          listEl.insertBefore(node, insertBeforeNode);
        } else {
          listEl.appendChild(node);
        }
      }
    }
  }

  visibleAuctions = newVisibleIds;

  updateAuctionCount();
}

function getSortedFilteredAuctions() {
  const auctions = Array.from(auctionsMap.values());

  const filtered = auctions.filter(auctionMatchesCurrentFilters);

  const mode = sortSel.value;
  return filtered.sort((a, b) => sortCompare(a, b, mode));
}

function setupPaginationListeners() {
  const itemsPerPageSelect = document.getElementById("items-per-page-select");
  if (itemsPerPageSelect) {
    itemsPerPageSelect.value = itemsPerPage.toString();
    itemsPerPageSelect.addEventListener("change", (e) => {
      itemsPerPage = parseInt(e.target.value);
      currentPage = 1;
      updateDisplay();
      updatePaginationDisplay();
    });
  }

  document.getElementById("prev-page")?.addEventListener("click", () => {
    if (currentPage > 1) {
      goToPage(currentPage - 1);
    }
  });

  document.getElementById("next-page")?.addEventListener("click", () => {
    const totalPages = Math.ceil(totalFilteredAuctions / itemsPerPage);
    if (currentPage < totalPages) {
      goToPage(currentPage + 1);
    }
  });

  const originalReapplyFilters = reapplyFilters;
  reapplyFilters = function () {
    currentPage = 1;
    originalReapplyFilters();
    updateDisplay();
    updatePaginationDisplay();
    initI18n();
  };

  sortSel?.addEventListener("change", () => {
    currentPage = 1;
    updateDisplay();
    updatePaginationDisplay();
    initI18n();
  });
}

function handleInitialAuctions(auctions) {
  auctionsMap.clear();
  auctionNodes.clear();
  visibleAuctions.clear();
  document.querySelector(".auctions__list").innerHTML = "";

  auctions.forEach((a) => {
    auctionsMap.set(a.id, a);
  });

  updateDisplay();
  updatePaginationDisplay();
  initI18n();
}

function upsertAuction(a) {
  auctionsMap.set(a.id, a);

  const node = auctionNodes.get(a.id);
  if (node) {
    updateAuctionNode(node, a);
  }

  updateDisplay();
  updatePaginationDisplay();
}

// szűrők
function reapplyFilters() {
  currentPage = 1;
  updateDisplay();
  updatePaginationDisplay();
  initI18n();
}

function auctionMatchesCurrentFilters(a) {
  const activeOnly = activeCheckbox?.checked ?? true;
  const category = getSelectedCategory();
  const subs = getCheckedSubcategories();

  const min = minPriceInput?.value;
  const max = maxPriceInput?.value;

  if (activeOnly) {
    const now = Date.now();
    if (now < Date.parse(a.start_time) || now > Date.parse(a.end_time)) {
      return false;
    }
  }

  if (category && a.category_id != category) return false;

  if (subs.length && !subs.includes(String(a.subcategory_id))) return false;

  const price = a.current_bid ?? a.starting_bid;
  if (min && price < +min) return false;
  if (max && price > +max) return false;

  return true;
}

function populateCategoryFilters() {
  catContainer = document.getElementById("category-filter");
  subContainer = document.getElementById("subcategory-filter");

  catContainer.innerHTML = "";
  subContainer.innerHTML = "";

  addCategoryRadio("", "category.All", true);
  categories.forEach((c) => addCategoryRadio(c.id, "category." + c.name));

  updateSubcategories();
}

function addCategoryRadio(value, i18nKey, checked = false) {
  const label = document.createElement("label");
  label.className = "auctions__filter-accordion__option";

  const input = document.createElement("input");
  input.type = "radio";
  input.name = "category";
  input.value = value;
  input.checked = checked;

  const span = document.createElement("span");
  span.setAttribute("data-i18n", i18nKey);

  label.append(input, span);
  catContainer.appendChild(label);

  input.addEventListener("change", () => {
    updateSubcategories();
    reapplyFilters();
  });
}

function updateSubcategories() {
  subContainer.innerHTML = "";
  const selected = getSelectedCategory();

  if (!selected || selected === "") {
    const label = document.createElement("label");
    label.className = "auctions__filter-accordion__option";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = "";
    input.checked = true;

    input.addEventListener("change", (e) => {
      if (!e.target.checked) {
        e.target.checked = true;
      }
      reapplyFilters();
    });

    const span = document.createElement("span");
    span.setAttribute("data-i18n", "subcategory.All");

    label.appendChild(input);
    label.appendChild(span);
    subContainer.appendChild(label);

    initI18n();
    return;
  }

  const cat = categories.find((c) => c.id == selected);
  if (!cat) return;

  cat.subcategories.forEach((s) => {
    const label = document.createElement("label");
    label.className = "auctions__filter-accordion__option";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = s.id;
    input.checked = true;
    input.addEventListener("change", reapplyFilters);

    const span = document.createElement("span");
    span.setAttribute("data-i18n", "subcategory." + s.name);

    label.appendChild(input);
    label.appendChild(span);
    subContainer.appendChild(label);

    initI18n();
  });
}

function getSelectedCategory() {
  return catContainer?.querySelector("input:checked")?.value ?? "";
}

function getCheckedSubcategories() {
  return [...subContainer.querySelectorAll("input:checked")]
    .map((cb) => String(cb.value))
    .filter((v) => v !== "");
}

// árcsúszka
function setupPriceSliders() {
  minPriceInput = document.getElementById("minPrice");
  maxPriceInput = document.getElementById("maxPrice");
  minSlider = document.getElementById("minSlider");
  maxSlider = document.getElementById("maxSlider");
  const clearBtn = document.getElementById("clearPrice");
  const sliderProgress = document.querySelector(".slider-progress");

  if (
    !minPriceInput ||
    !maxPriceInput ||
    !minSlider ||
    !maxSlider ||
    !sliderProgress
  )
    return;

  const minRange = 0;
  const maxRange = 50000;

  function updateProgress() {
    const min = parseInt(minSlider.value) || minRange;
    const max = parseInt(maxSlider.value) || maxRange;
    const percent1 = ((min - minRange) / (maxRange - minRange)) * 100;
    const percent2 = ((max - minRange) / (maxRange - minRange)) * 100;

    sliderProgress.style.left = percent1 + "%";
    sliderProgress.style.right = 100 - percent2 + "%";
  }

  minPriceInput.addEventListener("input", function () {
    let value = parseInt(this.value) || minRange;

    if (value < minRange) value = minRange;
    if (value > maxRange) value = maxRange;
    const maxVal = parseInt(maxPriceInput.value) || maxRange;
    if (value > maxVal) value = maxVal;

    this.value = value;
    minSlider.value = value;
    updateProgress();
    reapplyFilters();
  });

  maxPriceInput.addEventListener("input", function () {
    let value = parseInt(this.value) || maxRange;

    if (value < minRange) value = minRange;
    if (value > maxRange) value = maxRange;
    const minVal = parseInt(minPriceInput.value) || minRange;
    if (value < minVal) value = minVal;

    this.value = value;
    maxSlider.value = value;
    updateProgress();
    reapplyFilters();
  });

  minSlider.addEventListener("input", function () {
    let value = parseInt(this.value);

    if (value > parseInt(maxSlider.value)) {
      value = parseInt(maxSlider.value);
      this.value = value;
    }

    minPriceInput.value = value;
    updateProgress();
    reapplyFilters();
  });

  maxSlider.addEventListener("input", function () {
    let value = parseInt(this.value);

    if (value < parseInt(minSlider.value)) {
      value = parseInt(minSlider.value);
      this.value = value;
    }

    maxPriceInput.value = value;
    updateProgress();
    reapplyFilters();
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      minPriceInput.value = "";
      maxPriceInput.value = "";
      minSlider.value = minRange;
      maxSlider.value = maxRange;
      updateProgress();
      reapplyFilters();
    });
  }

  updateProgress();
}

// rendezes
function sortCompare(a, b, mode) {
  if (mode === "price_asc")
    return (
      (a.current_bid ?? a.starting_bid) - (b.current_bid ?? b.starting_bid)
    );

  if (mode === "price_desc")
    return (
      (b.current_bid ?? b.starting_bid) - (a.current_bid ?? a.starting_bid)
    );

  return new Date(a.end_time) - new Date(b.end_time);
}

sortSel?.addEventListener("change", () => {
  [...auctionNodes.entries()]
    .map(([id, el]) => ({ auction: auctionsMap.get(id), el }))
    .sort((a, b) => sortCompare(a.auction, b.auction, sortSel.value))
    .forEach(({ el }) => listEl.appendChild(el));
});

//

function createAuctionNode(a) {
  const tpl = document.getElementById("auction-template");
  const node = tpl.content.cloneNode(true);
  const card = node.querySelector(".auction-card");

  card.dataset.id = a.id;
  card.href = `auction.html?id=${a.id}`;
  card.title = a.title;

  updateAuctionNode(card, a);
  return card;
}

function updateAuctionNode(card, a) {
  let categoryName = "";
  let subcategoryName = "";

  try {
    const category = categories.find((cat) => cat.id === a.category_id);
    if (category) {
      categoryName = category.name;
      const subcategory = category.subcategories.find(
        (sub) => sub.id === a.subcategory_id,
      );
      if (subcategory) {
        subcategoryName = subcategory.name;
      }
    }
  } catch (e) {
    console.error("Error getting category names:", e);
  }

  const imageUrl = a.primary_image_url || "/uploads/imgplaceholder.png";

  card.querySelector(".auction-card__image").style.backgroundImage =
    `url(../assets${imageUrl})`;

  card
    .querySelector(".category")
    .setAttribute("data-i18n", "category." + categoryName);
  card
    .querySelector(".subcategory")
    .setAttribute("data-i18n", "subcategory." + subcategoryName);

  card.querySelector(".auction-card__title").textContent = a.title;

  card
    .querySelector(".auction-card__bid-label")
    .setAttribute("data-i18n", "auction-card.currentbid");

  const bidContainer = card.querySelector(".auction-card__bid-amount");
  const newBid = a.current_bid ?? a.starting_bid;
  const prevBid = Number(bidContainer.dataset.value);

  if (!bidContainer.dataset.value) {
    initOdometer(bidContainer, newBid);
  } else if (prevBid !== newBid) {
    updateOdometer(bidContainer, prevBid, newBid);
  }

  bidContainer.dataset.value = newBid;

  card.dataset.endTime = a.end_time;
  const endEl = card.querySelector(".auction-card__end-time");
  renderTimeRemaining(endEl, a.end_time);
}

function renderTimeRemaining(endEl, endTimeStr) {
  const endTime = new Date(endTimeStr);
  const now = new Date();
  const diff = endTime - now;

  endEl.innerHTML = "";

  if (diff <= 0) {
    endEl.setAttribute("data-i18n", "auction.time.ended");
    initI18n();
    return;
  }

  endEl.removeAttribute("data-i18n");

  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);

  if (days > 0) {
    endEl.append(`${days} `);
    appendI18nSpan(endEl, "auction.time.days");
  } else if (hrs > 0) {
    endEl.append(`${hrs} `);
    appendI18nSpan(endEl, "auction.time.hours");
    endEl.append(" ");
    endEl.append(`${mins % 60} `);
    appendI18nSpan(endEl, "auction.time.minutes_short");
  } else {
    endEl.append(`${mins} `);
    appendI18nSpan(endEl, "auction.time.minutes");
  }
  0;
}

function appendI18nSpan(parent, key) {
  const span = document.createElement("span");
  span.setAttribute("data-i18n", key);
  parent.appendChild(span);
}

function initOdometer(container, value) {
  const numberEl = container.querySelector(".odometer");
  numberEl.innerHTML = "";

  const digits = value.toString().replace(".", "").split("");

  digits.forEach((digit) => {
    const digitEl = document.createElement("div");
    digitEl.className = "digit";

    const span = document.createElement("span");
    for (let i = 0; i <= 9; i++) {
      const d = document.createElement("div");
      d.textContent = i;
      span.appendChild(d);
    }

    span.style.transform = `translateY(-${digit}em)`;
    digitEl.appendChild(span);
    numberEl.appendChild(digitEl);
  });
}

function updateOdometer(container, oldValue, newValue) {
  const numberEl = container.querySelector(".odometer");

  const oldDigits = oldValue.toString().replace(".", "").split("");
  const newDigits = newValue.toString().replace(".", "").split("");

  const diff = newDigits.length - oldDigits.length;
  if (diff > 0) {
    for (let i = 0; i < diff; i++) {
      const digitEl = document.createElement("div");
      digitEl.className = "digit";

      const span = document.createElement("span");
      for (let n = 0; n <= 9; n++) {
        const d = document.createElement("div");
        d.textContent = n;
        span.appendChild(d);
      }

      span.style.transform = `translateY(0em)`;
      digitEl.appendChild(span);

      numberEl.insertBefore(digitEl, numberEl.firstChild);
    }
  }

  const digitEls = numberEl.children;

  const paddedOldDigits = [
    ...Array(digitEls.length - oldDigits.length).fill("0"),
    ...oldDigits,
  ];

  newDigits.forEach((digit, i) => {
    const span = digitEls[i].querySelector("span");
    if (!span) return;

    if (paddedOldDigits[i] !== digit) {
      span.style.transition = "none";
      span.style.transform = `translateY(-${paddedOldDigits[i]}em)`;

      requestAnimationFrame(() => {
        span.style.transition = "";
        span.style.transform = `translateY(-${digit}em)`;
      });
    }
  });
}

function updateAuctionCount() {
  const el = document.getElementById("auctions__amount");
  if (el) {
    const sortedAuctions = getSortedFilteredAuctions();

    const startIndex = (currentPage - 1) * itemsPerPage + 1;
    const endIndex = Math.min(
      startIndex + itemsPerPage - 1,
      sortedAuctions.length,
    );
    const total = sortedAuctions.length;

    if (total === 0) {
      el.textContent = "0";
    } else if (total <= itemsPerPage) {
      el.textContent = total;
    } else {
      el.textContent = `${startIndex}-${endIndex} / ${total}`;
    }
  }
}

function showNotification(message) {
  const notification = document.createElement("div");
  const newAuction = document.createElement("span");
  newAuction.setAttribute("data-i18n", "notification.newAuction");
  notification.appendChild(newAuction);

  const AuctionName = document.createElement("span");
  notification.appendChild(AuctionName);
  notification.className = "notification";
  AuctionName.textContent = message;

  document.body.appendChild(notification);

  notification.addEventListener("animationend", () => {
    setTimeout(() => {
      document.body.removeChild(notification);
    }, 3000);
  });

  initI18n();
}

function startTimeUpdater() {
  setInterval(() => {
    const now = Date.now();

    for (const id of visibleAuctions) {
      const node = auctionNodes.get(id);
      if (!node) continue;

      const endTimeStr = node.dataset.endTime;
      if (!endTimeStr) continue;

      const endEl = node.querySelector(".auction-card__end-time");

      const diff = new Date(endTimeStr) - now;

      if (diff > -60000) {
        renderTimeRemaining(endEl, endTimeStr);
      }
    }
    initI18n();
  }, 10000);
}

async function init() {
  const res = await fetch("/api/categories");
  categories = await res.json();

  populateCategoryFilters();
  setupPriceSliders();
  setupPaginationListeners();

  activeCheckbox = document.getElementById("active-only");
  activeCheckbox?.addEventListener("change", reapplyFilters);

  connectWebSocket();
  startTimeUpdater();
}

document.readyState === "loading"
  ? document.addEventListener("DOMContentLoaded", init)
  : init();
