// profile

import { initI18n } from "./i18n.js";

let categories = [];
let currentUser = null;

let ws;

let myAuctionsList, myWonList;

function checkAuth() {
  const token = localStorage.getItem("token");
  if (!token) {
    window.location.href = "login.html";
    return false;
  }
  return true;
}

function logout() {
  localStorage.removeItem("token");
  window.location.href = "login.html";
}

function connectWebSocket() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}`;

  ws = new WebSocket(wsUrl);

  ws.onmessage = (e) => {
    const { type, payload } = JSON.parse(e.data);

    switch (type) {
      case "auction_created":
        if (payload.seller_id === currentUser.id) {
          myAuctionsList.upsert(payload);
        }
        break;

      case "auction_updated":
        myAuctionsList.upsert(payload);
        myWonList.updateIfExists(payload);
        break;

      case "auction_ended":
        myAuctionsList.upsert(payload);

        if (Number(payload.winner_id) === currentUser.id) {
          myWonList.upsert(payload);
        }
        break;
    }
  };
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

  initI18n();
}

function appendI18nSpan(parent, key) {
  const span = document.createElement("span");
  span.setAttribute("data-i18n", key);
  parent.appendChild(span);
}

class AuctionList {
  constructor(containerId, paginationId, isWon = false) {
    this.container = document.getElementById(containerId);
    this.paginationEl = document.getElementById(paginationId);
    this.isWon = isWon;

    this.auctionsMap = new Map();
    this.nodesMap = new Map();
    this.visibleSet = new Set();

    this.currentPage = 1;
    this.itemsPerPage = 4;
    this.totalFiltered = 0;

    this.initPaginationControls();
  }

  initPaginationControls() {
    this.prevBtn = this.paginationEl.querySelector(".pagination__prev");
    this.nextBtn = this.paginationEl.querySelector(".pagination__next");
    this.pageNumbersDiv = this.paginationEl.querySelector(
      ".pagination__numbers",
    );

    this.prevBtn.addEventListener("click", () =>
      this.goToPage(this.currentPage - 1),
    );
    this.nextBtn.addEventListener("click", () =>
      this.goToPage(this.currentPage + 1),
    );
  }

  upsert(auction) {
    const existed = this.auctionsMap.has(auction.id);
    this.auctionsMap.set(auction.id, auction);

    if (existed) {
      const node = this.nodesMap.get(auction.id);
      if (node && this.visibleSet.has(auction.id)) {
        this.updateNode(node, auction);
      }
    } else {
      this.updateDisplay();
    }
  }

  updateIfExists(auction) {
    if (this.auctionsMap.has(auction.id)) {
      this.auctionsMap.set(auction.id, auction);
      const node = this.nodesMap.get(auction.id);
      if (node && this.visibleSet.has(auction.id)) {
        this.updateNode(node, auction);
      }
    }
  }

  remove(id) {
    if (this.auctionsMap.delete(id)) {
      const node = this.nodesMap.get(id);
      if (node) {
        node.remove();
        this.nodesMap.delete(id);
        this.visibleSet.delete(id);
      }
      this.updateDisplay();
    }
  }

  updateDisplay() {
    const allAuctions = Array.from(this.auctionsMap.values());
    this.totalFiltered = allAuctions.length;

    const start = (this.currentPage - 1) * this.itemsPerPage;
    const end = start + this.itemsPerPage;
    const toShow = allAuctions.slice(start, end);
    const newVisible = new Set(toShow.map((a) => a.id));

    for (let id of this.visibleSet) {
      if (!newVisible.has(id)) {
        const node = this.nodesMap.get(id);
        if (node) node.style.display = "none";
      }
    }

    const fragment = document.createDocumentFragment();
    for (let auction of toShow) {
      let node = this.nodesMap.get(auction.id);
      if (!node) {
        node = this.createNode(auction);
        this.nodesMap.set(auction.id, node);
      }
      this.updateNode(node, auction);
      node.style.display = "";

      if (!this.visibleSet.has(auction.id)) {
        fragment.appendChild(node);
      }
    }

    while (this.container.firstChild) {
      this.container.removeChild(this.container.firstChild);
    }
    for (let auction of toShow) {
      this.container.appendChild(this.nodesMap.get(auction.id));
    }

    this.visibleSet = newVisible;
    this.updatePagination();
  }

  createNode(auction) {
    const tpl = document.getElementById("auction-template");
    const clone = tpl.content.cloneNode(true);
    const card = clone.querySelector(".auction-card");
    card.dataset.id = auction.id;
    card.href = `auction.html?id=${auction.id}`;
    card.title = auction.title;
    return card;
  }

  updateNode(node, auction) {
    let categoryName;
    let subcategoryName;
    const cat = categories.find((c) => c.id == auction.category_id);
    if (cat) {
      categoryName = cat.name;
      const sub = cat.subcategories.find((s) => s.id == auction.subcategory_id);
      if (sub) subcategoryName = sub.name;
    }

    node
      .querySelector(".category")
      .setAttribute("data-i18n", "category." + categoryName);
    node
      .querySelector(".subcategory")
      .setAttribute("data-i18n", "subcategory." + subcategoryName);

    node.querySelector(".auction-card__title").textContent = auction.title;

    const imageUrl = auction.primary_image_url || "/uploads/imgplaceholder.png";
    node.querySelector(".auction-card__image").style.backgroundImage =
      `url(../assets${imageUrl})`;

    const bidContainer = node.querySelector(".auction-card__bid-amount");
    const newBid = auction.current_bid ?? auction.starting_bid;
    const prevBid = Number(bidContainer.dataset.value);

    if (!bidContainer.dataset.value) {
      this.initOdometer(bidContainer, newBid);
    } else if (prevBid !== newBid) {
      this.updateOdometer(bidContainer, prevBid, newBid);
    }
    bidContainer.dataset.value = newBid;

    node.dataset.endTime = auction.end_time;
    const endEl = node.querySelector(".auction-card__end-time");
    renderTimeRemaining(endEl, auction.end_time);

    initI18n();
  }

  initOdometer(container, value) {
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

  updateOdometer(container, oldValue, newValue) {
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

  updatePagination() {
    const totalPages = Math.ceil(this.totalFiltered / this.itemsPerPage);

    this.prevBtn.disabled = this.currentPage === 1;
    this.nextBtn.disabled = this.currentPage === totalPages || totalPages === 0;

    this.pageNumbersDiv.innerHTML = "";

    if (totalPages <= 1) return;

    this.addPageButton(1);

    if (this.currentPage > 3) {
      this.addEllipsis();
    }

    for (
      let i = Math.max(2, this.currentPage - 1);
      i <= Math.min(totalPages - 1, this.currentPage + 1);
      i++
    ) {
      if (i === 1 || i === totalPages) continue;
      this.addPageButton(i);
    }

    if (this.currentPage < totalPages - 2) {
      this.addEllipsis();
    }

    if (totalPages > 1) {
      this.addPageButton(totalPages);
    }
  }

  addPageButton(page) {
    const btn = document.createElement("button");
    btn.className = "pagination__number";
    if (page === this.currentPage) btn.classList.add("active");
    btn.textContent = page;
    btn.addEventListener("click", () => this.goToPage(page));
    this.pageNumbersDiv.appendChild(btn);
  }

  addEllipsis() {
    const span = document.createElement("span");
    span.className = "pagination__ellipsis";
    span.textContent = "...";
    this.pageNumbersDiv.appendChild(span);
  }

  goToPage(page) {
    if (page < 1 || page > Math.ceil(this.totalFiltered / this.itemsPerPage))
      return;
    this.currentPage = page;
    this.updateDisplay();
  }

  loadInitial(auctions) {
    this.auctionsMap.clear();
    this.nodesMap.clear();
    this.visibleSet.clear();
    this.container.innerHTML = "";

    auctions.forEach((a) => this.auctionsMap.set(a.id, a));
    this.currentPage = 1;
    this.updateDisplay();
  }
}

async function fetchCategories() {
  const res = await fetch("/api/categories");
  categories = await res.json();
}

async function fetchProfile() {
  const token = localStorage.getItem("token");
  const res = await fetch("/api/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch profile");
  const data = await res.json();
  currentUser = data;

  document.getElementById("profile-username").textContent = data.username;
  document.getElementById("profile-email").textContent = data.email;
  const memberSince = new Date(data.created_at).toLocaleDateString();
  document.getElementById("profile-member-since").textContent = memberSince;
  document.getElementById("profile-auctions-count").textContent =
    data.stats.auctions;
  document.getElementById("profile-bids-count").textContent = data.stats.bids;
}

async function fetchMyAuctions() {
  const token = localStorage.getItem("token");
  const res = await fetch("/api/me/auctions", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch my auctions");
  return await res.json();
}

async function fetchMyWon() {
  const token = localStorage.getItem("token");
  const res = await fetch("/api/me/won", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to fetch won auctions");
  return await res.json();
}

function startTimeUpdater() {
  setInterval(() => {
    updateListTimes(myAuctionsList);
    updateListTimes(myWonList);
  }, 10000);
}

function updateListTimes(list) {
  if (!list) return;

  const now = Date.now();

  for (const id of list.visibleSet) {
    const node = list.nodesMap.get(id);
    if (!node) continue;

    const endTimeStr = node.dataset.endTime;
    if (!endTimeStr) continue;

    const endEl = node.querySelector(".auction-card__end-time");

    const diff = new Date(endTimeStr) - now;

    if (diff > -60000) {
      renderTimeRemaining(endEl, endTimeStr);
    }
  }
}

async function init() {
  if (!checkAuth()) return;

  document.getElementById("logout-btn").addEventListener("click", logout);

  try {
    await fetchCategories();
    await fetchProfile();

    myAuctionsList = new AuctionList(
      "my-auctions-list",
      "my-auctions-pagination",
    );
    myWonList = new AuctionList("my-won-list", "my-won-pagination", true);

    const [myAuctions, myWon] = await Promise.all([
      fetchMyAuctions(),
      fetchMyWon(),
    ]);

    myAuctionsList.loadInitial(myAuctions);
    myWonList.loadInitial(myWon);

    connectWebSocket();
    startTimeUpdater();
  } catch (err) {
    console.error("Profile init error:", err);
    if (err.message.includes("401")) {
      logout();
    }
  }
}

document.readyState === "loading"
  ? document.addEventListener("DOMContentLoaded", init)
  : init();
