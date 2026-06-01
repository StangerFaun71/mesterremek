// auction.js
import { initI18n } from "./i18n.js";

const auctionId = new URLSearchParams(window.location.search).get("id");

if (!auctionId) {
  alert("Missing auction id");
  throw new Error("No auction id");
}

const categoryEl = document.getElementById("auction-category");
const subcategoryEl = document.getElementById("auction-subcategory");
const titleEl = document.getElementById("auction-title");
const descEl = document.getElementById("auction-description");
const sellerEl = document.getElementById("auction-seller");
const imageEl1 = document.getElementById("auction-image-1");
const imageEl2 = document.getElementById("auction-image-2");
const imagesCounts = document.querySelectorAll(".images-count");
const currentBidEl = document.getElementById("auction-current-bid");
const startTimeEl = document.getElementById("start-time");
const endTimeEl = document.getElementById("end-time");
const createTimeEl = document.getElementById("created-at");

const minBtn = document.getElementById("min-btn");
const p10Btn = document.getElementById("p10-btn");
const p100Btn = document.getElementById("p100-btn");
const p1000Btn = document.getElementById("p1000-btn");

const countdownDaysEl = document.getElementById("countdown-days");
const countdownHoursEl = document.getElementById("countdown-hours");
const countdownMinutesEl = document.getElementById("countdown-minutes");
const countdownSecondsEl = document.getElementById("countdown-seconds");

const statusEl = document.getElementById("auction-status");
const historyCountEl = document.getElementById("bid-count");
const historyEl = document.getElementById("bid-history");
const bidForm = document.getElementById("bid-form");
const bidInput = document.getElementById("bid-input");

const modal = document.getElementById("image-viewer-modal");
const modalImage = document.getElementById("modal-main-image");
const modalClose = document.querySelector(".modal-close");
const modalPrev = document.querySelector(".modal-prev");
const modalNext = document.querySelector(".modal-next");
const currentImageIndexEl = document.getElementById("current-image-index");
const totalImagesCountEl = document.getElementById("total-images-count");
const imageThumbnails = document.querySelector(".image-thumbnails");
const auctionImageEls = document.querySelectorAll(".auction-image");
let auctionImages = [];
let currentImageIndex = 0;

let auction;
let countdownInterval = null;

function getToken() {
  return localStorage.getItem("token");
}
function getCurrentUser() {
  const token = getToken();
  if (!token) return null;

  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload;
  } catch (e) {
    return null;
  }
}

function formatDateTime(dateString) {
  const date = new Date(dateString);
  return date.toLocaleDateString("hu-HU", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function loadAuction() {
  const res = await fetch(`/api/auctions/${auctionId}`);
  if (!res.ok) {
    alert("Auction not found");
    return;
  }

  const data = await res.json();
  auction = data.auction;

  // seller? -> edit
  const currentUser = getCurrentUser();
  if (currentUser && currentUser.id === auction.seller_id) {
    window.location.href = `/html/edit.html?id=${auctionId}`;
    return;
  }

  renderAuction(data.images);
  renderBids(data.bids);
  startCountdown(data.auction.end_time);
}

async function renderAuction(imagesList) {
  const res = await fetch("/api/categories");
  let categories = await res.json();

  let categoryName = "";
  let subcategoryName = "";

  auctionImages = imagesList;

  try {
    const category = categories.find((cat) => cat.id === auction.category_id);
    if (category) {
      categoryName = category.name;
      const subcategory = category.subcategories.find(
        (sub) => sub.id === auction.subcategory_id,
      );
      if (subcategory) {
        subcategoryName = subcategory.name;
      }
    }
  } catch (e) {
    console.error("Error getting category names:", e);
  }

  categoryEl.setAttribute("data-i18n", `category.${categoryName}`);
  subcategoryEl.setAttribute("data-i18n", `subcategory.${subcategoryName}`);

  titleEl.textContent = auction.title;
  descEl.textContent = auction.description;
  statusEl.setAttribute("data-i18n", `auction.${auction.status}`);

  sellerEl.textContent = auction.seller;
  currentBidEl.textContent = auction.current_bid ?? auction.starting_bid;

  const primaryImageUrl =
    auction.primary_image_url || "/uploads/imgplaceholder.png";
  imageEl1.style.backgroundImage = `url(../assets${primaryImageUrl})`;

  if (imagesList.length > 1) {
    const secondaryImageUrl =
      imagesList[1].image_url || "/uploads/imgplaceholder.png";
    imageEl2.style.backgroundImage = `url(../assets${secondaryImageUrl})`;
  } else {
    imageEl2.style.display = "none";
  }

  imagesCounts.forEach((El) => {
    El.textContent = imagesList.length;
  });

  const minBid = calculateMinimumBid();
  bidInput.min = minBid;
  bidInput.setAttribute("placeholder", minBid);

  startTimeEl.textContent = formatDateTime(auction.start_time);
  endTimeEl.textContent = formatDateTime(auction.end_time);
  createTimeEl.textContent = formatDateTime(auction.created_at);

  initImageViewerModal();

  initI18n();
}

//

function calculateMinimumBid() {
  const base = auction.current_bid ?? auction.starting_bid;
  return Math.ceil(base * 1.05);
}

// quick add bid btns

minBtn.addEventListener("click", () => {
  const minBid = calculateMinimumBid();
  bidInput.value = minBid;
});

p10Btn.addEventListener("click", () => {
  const minBid = calculateMinimumBid();
  const currentBid = parseInt(bidInput.value) || minBid;
  bidInput.value = currentBid + 10;
});

p100Btn.addEventListener("click", () => {
  const minBid = calculateMinimumBid();
  const currentBid = parseInt(bidInput.value) || minBid;
  bidInput.value = currentBid + 100;
});

p1000Btn.addEventListener("click", () => {
  const minBid = calculateMinimumBid();
  const currentBid = parseInt(bidInput.value) || minBid;
  bidInput.value = currentBid + 1000;
});

//

function renderBids(bids) {
  historyEl.innerHTML = "";
  historyCountEl.textContent = "0";

  historyCount = 0;
  if (!bids || bids.length === 0) {
    const emptyEl = document.createElement("div");
    emptyEl.className = "no-bids";
    emptyEl.setAttribute("data-i18n", "auction.nobids");

    historyEl.appendChild(emptyEl);
    initI18n();
    return;
  }

  [...bids].reverse().forEach(addBidToHistory);
}

let historyCount = 0;
function addBidToHistory(bid) {
  const bidItem = document.createElement("div");
  bidItem.className = "bid-item";
  bidItem.innerHTML = `
        <div class="bid-info">
            <div class="bid-user">${bid.username}</div>
            <div class="bid-time">${formatDateTime(bid.created_at)}</div>
        </div>
        <div class="bid-amount">${bid.amount} USD</div>
    `;
  historyEl.prepend(bidItem);
  historyCount++;
  historyCountEl.textContent = historyCount;
}

// visszaszamlalo
function startCountdown(endTime) {
  if (countdownInterval) {
    clearInterval(countdownInterval);
  }

  function updateCountdown() {
    const now = new Date().getTime();
    const end = new Date(endTime).getTime();
    const timeLeft = end - now;

    if (timeLeft <= 0) {
      clearInterval(countdownInterval);
      countdownDaysEl.textContent = "00";
      countdownHoursEl.textContent = "00";
      countdownMinutesEl.textContent = "00";
      countdownSecondsEl.textContent = "00";

      return;
    }
    const days = Math.floor(timeLeft / (1000 * 60 * 60 * 24));
    const hours = Math.floor(
      (timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60),
    );
    const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);

    countdownDaysEl.textContent = days.toString().padStart(2, "0");
    countdownHoursEl.textContent = hours.toString().padStart(2, "0");
    countdownMinutesEl.textContent = minutes.toString().padStart(2, "0");
    countdownSecondsEl.textContent = seconds.toString().padStart(2, "0");
  }
  updateCountdown();
  countdownInterval = setInterval(updateCountdown, 1000);
}

bidForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const amount = Number(bidInput.value);

  if (!Number.isInteger(amount)) {
    showNotification("intError");
    return;
  }

  const res = await fetch(`/api/auctions/${auctionId}/bid`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
    body: JSON.stringify({ amount }),
  });

  const data = await res.json();

  if (!res.ok) {
    showNotification(data.error, true, false);
    return;
  }

  showNotification("bidSuccess", false);
  bidInput.value = "";
});

// kepnezegeto
function initImageViewerModal() {
  auctionImageEls.forEach((imgEl, index) => {
    imgEl.addEventListener("click", () => openModal(index));
  });

  modalPrev.addEventListener("click", showPrevImage);
  modalNext.addEventListener("click", showNextImage);
  modalClose.addEventListener("click", closeModal);
  modal.querySelector(".modal-overlay").addEventListener("click", closeModal);
}

function openModal(index) {
  if (auctionImages.length === 0) return;

  currentImageIndex = index;
  updateModalImage();
  modal.classList.add("active");
  document.body.style.overflow = "hidden";

  currentImageIndexEl.textContent = currentImageIndex + 1;
  totalImagesCountEl.textContent = auctionImages.length;

  if (imageThumbnails.children.length === 0) {
    generateThumbnails();
  }

  updateActiveThumbnail();
}

function closeModal() {
  modal.classList.remove("active");
  document.body.style.overflow = "";
}

function showPrevImage() {
  if (auctionImages.length <= 1) return;

  currentImageIndex =
    (currentImageIndex - 1 + auctionImages.length) % auctionImages.length;
  updateModalImage();
  updateActiveThumbnail();
}

function showNextImage() {
  if (auctionImages.length <= 1) return;

  currentImageIndex = (currentImageIndex + 1) % auctionImages.length;
  updateModalImage();
  updateActiveThumbnail();
}

function updateModalImage() {
  if (auctionImages.length === 0) return;

  const imageUrl = auctionImages[currentImageIndex].image_url;
  const fullUrl = `../assets${imageUrl}`;

  const img = new Image();
  img.onload = () => {
    modalImage.src = fullUrl;
    modalImage.alt =
      auctionImages[currentImageIndex].alt_text ||
      `Auction image ${currentImageIndex + 1}`;
  };
  img.onerror = () => {
    modalImage.src = "../assets/uploads/imgplaceholder.png";
  };
  img.src = fullUrl;

  currentImageIndexEl.textContent = currentImageIndex + 1;
}

function generateThumbnails() {
  imageThumbnails.innerHTML = "";

  auctionImages.forEach((image, index) => {
    const thumbnail = document.createElement("img");
    thumbnail.className = "thumbnail";
    if (index === currentImageIndex) {
      thumbnail.classList.add("active");
    }
    thumbnail.src = `../assets${image.image_url}`;
    thumbnail.alt = `Thumbnail ${index + 1}`;
    thumbnail.addEventListener("click", () => {
      currentImageIndex = index;
      updateModalImage();
      updateActiveThumbnail();
    });
    thumbnail.addEventListener("error", () => {
      thumbnail.src = "../assets/uploads/imgplaceholder.png";
    });
    imageThumbnails.appendChild(thumbnail);
  });
}

function updateActiveThumbnail() {
  document.querySelectorAll(".thumbnail").forEach((thumb, index) => {
    if (index === currentImageIndex) {
      thumb.classList.add("active");
    } else {
      thumb.classList.remove("active");
    }
  });
}

// üzi

function showNotification(message, error = true, i18n = true) {
  const notification = document.createElement("div");
  notification.className = "notification";

  if (error) {
    const messageLabelEl = document.createElement("span");
    notification.appendChild(messageLabelEl);
    messageLabelEl.textContent = "Error:";
  }

  const messageEl = document.createElement("span");
  notification.appendChild(messageEl);

  if (!i18n) messageEl.textContent = message;
  else {
    messageEl.setAttribute("data-i18n", "notification." + message);
  }
  document.body.appendChild(notification);

  notification.addEventListener("animationend", () => {
    setTimeout(() => {
      document.body.removeChild(notification);
    }, 3000);
  });

  initI18n();
}

function connectWebSocket() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${protocol}//${location.host}`);

  ws.onmessage = (e) => {
    const { type, payload } = JSON.parse(e.data);

    if (type === "bid_update" && payload.auction.id == auctionId) {
      auction = payload.auction;
      renderAuction(payload.auction.images);
      addBidToHistory(payload.bid);
    }

    if (type === "auction_ended" && payload.id == auctionId) {
      auction.status = "ended";
      statusEl.setAttribute("data-i18n", `auction.${auction.status}`);
    }

    if (type === "auction_updated" && payload.id == auctionId) {
      refreshAuction();
    }

    if (type === "auction_deleted" && payload.id == auctionId) {
      alert("This auction has been deleted by the seller.");
      window.location.href = "/html/auctions.html";
    }
  };
}

async function refreshAuction() {
  const res = await fetch(`/api/auctions/${auctionId}`);
  const data = await res.json();
  auction = data.auction;
  renderAuction(data.images);
  renderBids(data.bids);
}

loadAuction();
connectWebSocket();
