// index.js
import { initI18n } from "./i18n.js";

let categories = [];
const auctionsMap = new Map(); // id → auction object
let ws;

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
  constructor(containerId, sortFunction, limit = 4) {
    this.container = document.getElementById(containerId);
    this.sortFn = sortFunction;
    this.limit = limit;

    this.nodesMap = new Map();
    this.visibleSet = new Set();
  }

  upsert(auction) {
    const existed = auctionsMap.has(auction.id);
    auctionsMap.set(auction.id, auction);

    if (existed) {
      const node = this.nodesMap.get(auction.id);
      if (node && this.visibleSet.has(auction.id)) {
        this.updateNode(node, auction);
      }
    } else {
      this.updateDisplay();
    }
  }

  remove(id) {
    if (auctionsMap.delete(id)) {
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
    const all = Array.from(auctionsMap.values());
    const sorted = all.sort(this.sortFn);
    const toShow = sorted.slice(0, this.limit);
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
  }

  createNode(auction) {
    const tpl = document.getElementById("auction-template");
    const clone = tpl.content.cloneNode(true);
    const card = clone.querySelector(".auction-card");

    card.dataset.id = auction.id;
    card.href = `auction.html?id=${auction.id}`;
    return card;
  }

  updateNode(node, auction) {
    const cat = categories.find((c) => c.id == auction.category_id);
    const sub = cat?.subcategories?.find((s) => s.id == auction.subcategory_id);

    node
      .querySelector(".category")
      ?.setAttribute("data-i18n", `category.${cat?.name || ""}`);
    node
      .querySelector(".subcategory")
      ?.setAttribute("data-i18n", `subcategory.${sub?.name || ""}`);

    node.querySelector(".auction-card__title").textContent = auction.title;

    const imgUrl = auction.primary_image_url || "/uploads/imgplaceholder.png";
    node.querySelector(".auction-card__image").style.backgroundImage =
      `url(../assets${imgUrl})`;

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
}

// rendezes
function trendySort(a, b) {
  const timeA = a.last_bid_time ? new Date(a.last_bid_time).getTime() : 0;
  const timeB = b.last_bid_time ? new Date(b.last_bid_time).getTime() : 0;
  return timeB - timeA;
}

function featuredSort(a, b) {
  return (b.bid_count || 0) - (a.bid_count || 0);
}

function connectWebSocket() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}`;

  ws = new WebSocket(wsUrl);

  ws.onmessage = (e) => {
    const { type, payload } = JSON.parse(e.data);

    switch (type) {
      case "initial_auctions":
        payload.forEach((a) => auctionsMap.set(a.id, a));
        trendyList.updateDisplay();
        featuredList.updateDisplay();
        break;

      case "auction_created":
        trendyList.upsert(payload);
        featuredList.upsert(payload);
        break;

      case "auction_updated":
      case "auction_ended":
        const current = auctionsMap.get(payload.id) || {};
        auctionsMap.set(payload.id, { ...current, ...payload });
        trendyList.updateDisplay();
        featuredList.updateDisplay();
        break;

      case "bid_update":
        const { auction, bid } = payload;
        const auctionInMap = auctionsMap.get(auction.id);
        if (auctionInMap) {
          auctionInMap.bid_count = (auctionInMap.bid_count || 0) + 1;
          auctionInMap.current_bid = auction.current_bid;
          auctionInMap.last_bid_time = new Date().toISOString();
          Object.assign(auctionInMap, auction);
        }
        trendyList.updateDisplay();
        featuredList.updateDisplay();
        break;
      case "auction_deleted":
        trendyList.remove(payload.id);
        featuredList.remove(payload.id);
        break;
    }
  };
}

function startTimeUpdater() {
  setInterval(() => {
    [trendyList, featuredList].forEach((list) => {
      if (!list) return;

      for (let id of list.visibleSet) {
        const node = list.nodesMap.get(id);
        if (!node) continue;

        const endEl = node.querySelector(".auction-card__end-time");
        renderTimeRemaining(endEl, node.dataset.endTime);
      }
    });
  }, 10000);
}

let trendyList, featuredList;

async function init() {
  const res = await fetch("/api/categories");
  categories = await res.json();

  trendyList = new AuctionList("trendy-list", trendySort, 4);
  featuredList = new AuctionList("featured-list", featuredSort, 4);

  connectWebSocket();
  startTimeUpdater();
}

document.readyState === "loading"
  ? document.addEventListener("DOMContentLoaded", init)
  : init();
