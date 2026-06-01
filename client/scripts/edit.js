// edit.js

import { initI18n } from "./i18n.js";

const auctionId = new URLSearchParams(window.location.search).get("id");
if (!auctionId) {
  alert("Missing auction id");
  throw new Error("No auction id");
}

function getToken() {
  return localStorage.getItem("token");
}
function getCurrentUser() {
  const token = getToken();
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return null;
  }
}

const form = document.getElementById("edit-auction-form");
const titleInput = document.getElementById("title");
const descInput = document.getElementById("description");
const categorySelect = document.getElementById("category");
const subcategorySelect = document.getElementById("subcategory");
const startingBidInput = document.getElementById("starting_bid");
const startTimeInput = document.getElementById("start_time");
const endTimeInput = document.getElementById("end_time");
const fileInput = document.getElementById("new-images");
const uploadArea = document.getElementById("upload-area");
const previewsContainer = document.getElementById("previews");
const deleteBtn = document.getElementById("delete-auction-btn");
const statusEl = document.getElementById("status-message");
const submitBtn = document.getElementById("submit-btn");

let categories = [];
let auction = null;
let originalExistingImages = [];
let imagesToDelete = new Set();
let selectedFiles = [];

async function loadCategories() {
  const res = await fetch("/api/categories");
  categories = await res.json();
  populateCategories();
}

function populateCategories() {
  categorySelect.innerHTML = "";
  categories.forEach((cat) => {
    const option = document.createElement("option");
    option.value = cat.id;
    option.textContent = cat.name;
    categorySelect.appendChild(option);
  });
}

categorySelect.addEventListener("change", async () => {
  const catId = categorySelect.value;
  await loadSubcategories(catId);
});

async function loadSubcategories(catId) {
  subcategorySelect.innerHTML = "";
  if (!catId) return;
  const cat = categories.find((c) => c.id == catId);
  if (cat?.subcategories) {
    cat.subcategories.forEach((sub) => {
      const option = document.createElement("option");
      option.value = sub.id;
      option.textContent = sub.name;
      subcategorySelect.appendChild(option);
    });
  }
}

function formatDateForInput(dateString) {
  const d = new Date(dateString);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

async function loadAuction() {
  const res = await fetch(`/api/auctions/${auctionId}`);
  if (!res.ok) {
    alert("Auction not found");
    return;
  }
  const data = await res.json();
  auction = data.auction;
  originalExistingImages = data.images;
  imagesToDelete.clear();

  // elado
  const user = getCurrentUser();
  if (!user || user.id !== auction.seller_id) {
    alert("You are not authorized to edit this auction");
    window.location.href = `/html/auction.html?id=${auctionId}`;
    return;
  }

  // ended
  if (auction.status == "ended") {
    alert("You cannot edit ended auctions");
    window.location.href = `/html/profile.html`;
    return;
  }

  titleInput.value = auction.title;
  descInput.value = auction.description;
  startingBidInput.value = auction.starting_bid;
  startTimeInput.value = formatDateForInput(auction.start_time);
  endTimeInput.value = formatDateForInput(auction.end_time);

  if (categories.length > 0) {
    categorySelect.value = auction.category_id;
    await loadSubcategories(auction.category_id);
    subcategorySelect.value = auction.subcategory_id;
  }

  applyEditPermissions();
  renderPreviews();
  statusEl.setAttribute("data-i18n", `auction.${auction.status}`);
}

function applyEditPermissions() {
  const isPending = auction.status === "pending";
  const isActive = auction.status === "active";

  if (!isPending && !isActive) {
    titleInput.disabled = true;
    descInput.disabled = true;
    categorySelect.disabled = true;
    subcategorySelect.disabled = true;
    startingBidInput.disabled = true;
    startTimeInput.disabled = true;
    endTimeInput.disabled = true;
    fileInput.disabled = true;
    return;
  }

  if (isActive) {
    categorySelect.disabled = true;
    subcategorySelect.disabled = true;
    startingBidInput.disabled = true;
    startTimeInput.disabled = true;
    endTimeInput.disabled = true;
  }
}

function renderPreviews() {
  previewsContainer.innerHTML = "";

  originalExistingImages
    .filter((img) => !imagesToDelete.has(img.id))
    .forEach((img) => {
      const previewDiv = document.createElement("div");
      previewDiv.className = "preview-item";

      const imgEl = document.createElement("img");
      imgEl.src = `../assets${img.image_url}`;
      imgEl.alt = "Auction image";

      const removeBtn = document.createElement("button");
      removeBtn.className = "remove-image";
      removeBtn.innerHTML = "✕";
      removeBtn.onclick = (e) => {
        e.preventDefault();
        const remainingCount =
          originalExistingImages.length -
          (imagesToDelete.size + 1) +
          selectedFiles.length;
        if (remainingCount < 1) {
          alert("Auction must have at least one image.");
          return;
        }
        imagesToDelete.add(img.id);
        renderPreviews();
      };

      previewDiv.appendChild(imgEl);
      previewDiv.appendChild(removeBtn);
      previewsContainer.appendChild(previewDiv);
    });

  selectedFiles.forEach((file, index) => {
    const reader = new FileReader();
    const previewDiv = document.createElement("div");
    previewDiv.className = "preview-item";

    const imgEl = document.createElement("img");
    reader.onload = (e) => (imgEl.src = e.target.result);
    reader.readAsDataURL(file);

    const removeBtn = document.createElement("button");
    removeBtn.className = "remove-image";
    removeBtn.innerHTML = "✕";
    removeBtn.onclick = (e) => {
      e.preventDefault();
      selectedFiles.splice(index, 1);
      renderPreviews();
    };

    previewDiv.appendChild(imgEl);
    previewDiv.appendChild(removeBtn);
    previewsContainer.appendChild(previewDiv);
  });
}

function handleFiles(files) {
  const totalAfterAdd =
    originalExistingImages.length -
    imagesToDelete.size +
    selectedFiles.length +
    files.length;
  if (totalAfterAdd > 10) {
    alert("Maximum 10 images allowed.");
    return;
  }

  const oversized = Array.from(files).some((f) => f.size > 10 * 1024 * 1024);
  if (oversized) {
    alert("Each image must be smaller than 10MB.");
    return;
  }

  for (let file of files) {
    // duplikaciok
    if (
      !selectedFiles.some(
        (f) =>
          f.name === file.name &&
          f.size === file.size &&
          f.lastModified === file.lastModified,
      )
    ) {
      selectedFiles.push(file);
    }
  }
  renderPreviews();
}

uploadArea.addEventListener("click", () => fileInput.click());

uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("drag");
});

uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("drag");
});

uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("drag");
  if (e.dataTransfer.files) {
    handleFiles(e.dataTransfer.files);
  }
});

fileInput.addEventListener("change", (e) => {
  handleFiles(e.target.files);
  fileInput.value = "";
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const remainingExisting = originalExistingImages.length - imagesToDelete.size;
  const totalImages = remainingExisting + selectedFiles.length;

  if (totalImages < 1) {
    alert("Auction must have at least one image.");
    return;
  }
  if (totalImages > 10) {
    alert("Maximum 10 images allowed.");
    return;
  }

  const formData = new FormData();

  if (!titleInput.disabled) formData.append("title", titleInput.value);
  if (!descInput.disabled) formData.append("description", descInput.value);
  if (!categorySelect.disabled)
    formData.append("category_id", categorySelect.value);
  if (!subcategorySelect.disabled)
    formData.append("subcategory_id", subcategorySelect.value || "");
  if (!startingBidInput.disabled)
    formData.append("starting_bid", startingBidInput.value);
  if (!startTimeInput.disabled)
    formData.append("start_time", startTimeInput.value);
  if (!endTimeInput.disabled) formData.append("end_time", endTimeInput.value);

  if (imagesToDelete.size > 0) {
    formData.append(
      "deleted_images",
      JSON.stringify(Array.from(imagesToDelete)),
    );
  }

  selectedFiles.forEach((file) => {
    formData.append("images", file);
  });

  submitBtn.disabled = true;
  submitBtn
    .querySelector(".btn-cta-text")
    .setAttribute("data-i18n", "edit.saving");
  initI18n();

  try {
    const res = await fetch(`/api/auctions/${auctionId}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${getToken()}` },
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "Failed to update auction");
      submitBtn.disabled = false;
      submitBtn
        .querySelector(".btn-cta-text")
        .setAttribute("data-i18n", "edit.save_button");
      initI18n();
      return;
    }

    alert("Auction updated successfully!");
    window.location.href = `/html/auctions.html`;
  } catch (e) {
    console.error(e);
    alert("Error updating auction");
    submitBtn.disabled = false;
    submitBtn
      .querySelector(".btn-cta-text")
      .setAttribute("data-i18n", "edit.save_button");
    initI18n();
  }
});

deleteBtn.addEventListener("click", async () => {
  if (
    !confirm(
      "Are you sure you want to delete this auction? This action cannot be undone.",
    )
  )
    return;

  try {
    const res = await fetch(`/api/auctions/${auctionId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${getToken()}` },
    });

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "Failed to delete auction");
      return;
    }

    alert("Auction deleted successfully!");
    window.location.href = "/html/profile.html";
  } catch (e) {
    console.error(e);
    alert("Error deleting auction");
  }
});

(async () => {
  await loadCategories();
  await loadAuction();
  initI18n();
})();
