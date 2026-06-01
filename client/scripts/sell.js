// sell.js

import { initI18n } from "./i18n.js";

const form = document.getElementById("auction-form");
const submitBtn = document.getElementById("submit-btn");

const token = localStorage.getItem("token");
if (!token) window.location.href = "/html/login.html";

// kategoriak
const catSelect = document.getElementById("category");
let categories = [];
let subcategories = [];
async function loadCategories() {
  try {
    const res = await fetch("/api/categories");
    categories = await res.json();

    categories.forEach((cat) => {
      const option = document.createElement("option");
      option.value = cat.id;
      option.setAttribute("data-i18n", "category." + cat.name);
      catSelect.appendChild(option);
    });
    initI18n();
    if (catSelect.value) {
      updateSubcategories(catSelect.value);
    }
  } catch (error) {
    console.error("Failed to load categories:", error);
  }
}

function updateSubcategories(categoryId) {
  const subSelect = document.getElementById("subcategory");
  if (!categoryId) return;

  subSelect.innerHTML = "";

  const category = categories.find((c) => c.id == categoryId);
  if (category && category.subcategories) {
    category.subcategories.forEach((sub) => {
      const option = document.createElement("option");
      option.value = sub.id;
      option.setAttribute("data-i18n", "subcategory." + sub.name);
      subSelect.appendChild(option);
    });
  }
  initI18n();
}

catSelect.addEventListener("change", (e) => {
  updateSubcategories(e.target.value);
});

loadCategories();

// alap datumok
function pad(n) {
  return n.toString().padStart(2, "0");
}
function formatDateForInput(date) {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

const now = new Date();
const oneWeekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
document.getElementById("start_time").value = formatDateForInput(now);
document.getElementById("end_time").value = formatDateForInput(oneWeekLater);

// kepek
const fileInput = document.getElementById("file-input");
const uploadArea = document.getElementById("upload-area");
const previewsContainer = document.getElementById("previews");
let selectedFiles = [];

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

function handleFiles(files) {
  if (selectedFiles.length + files.length > 10) {
    showError("sell.errMaxImg");
    return;
  }

  const oversized = Array.from(files).some((f) => f.size > 10 * 1024 * 1024);
  if (oversized) {
    showError("sell.errOversizeImg");
    return;
  }

  for (let file of files) {
    if (
      // duplikaciok
      !selectedFiles.some(
        (f) =>
          f.name === file.name &&
          f.size === file.size &&
          f.lastModified === file.lastModified,
      )
    ) {
      selectedFiles.push(file);
      displayPreview(file);
    }
  }
}

function displayPreview(file) {
  const reader = new FileReader();
  const previewDiv = document.createElement("div");
  previewDiv.className = "preview-item";
  const img = document.createElement("img");
  reader.onload = (e) => (img.src = e.target.result);
  reader.readAsDataURL(file);

  const removeBtn = document.createElement("button");
  removeBtn.className = "remove-image";
  removeBtn.innerHTML = "✕";

  removeBtn.onclick = () => {
    selectedFiles = selectedFiles.filter((f) => f !== file);
    previewDiv.remove();
  };

  previewDiv.appendChild(img);
  previewDiv.appendChild(removeBtn);
  previewsContainer.appendChild(previewDiv);
}

// submit

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const title = document.getElementById("title").value.trim();
  const startingBid = Number(document.getElementById("starting_bid").value);
  const categoryId = document.getElementById("category").value;
  const subcategoryId = document.getElementById("subcategory").value;
  const startTime = document.getElementById("start_time").value;
  const endTime = document.getElementById("end_time").value;

  function toSQLDatetime(localString) {
    return localString.replace("T", " ") + ":00";
  }
  const startSql = toSQLDatetime(startTime);
  const endSql = toSQLDatetime(endTime);

  if (new Date(startSql) >= new Date(endSql)) {
    showError("sell.errEndBeforeStart");
    return;
  }

  if (selectedFiles.length === 0) {
    showError("sell.errNoImg");
    return;
  }

  const formData = new FormData();
  formData.append("title", title);
  formData.append(
    "description",
    document.getElementById("description").value.trim(),
  );
  formData.append("starting_bid", startingBid);
  formData.append("category_id", categoryId);
  formData.append("subcategory_id", subcategoryId);
  formData.append("start_time", startSql);
  formData.append("end_time", endSql);
  selectedFiles.forEach((file) => {
    formData.append("images", file);
  });

  submitBtn.disabled = true;
  submitBtn.firstElementChild.setAttribute("data-i18n", "sell.loading");
  initI18n();
  document.getElementById("form-error").style.display = "none";

  try {
    const response = await fetch("/api/auctions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error);
    }

    setTimeout(() => {
      window.location.href = `/html/auction.html?id=${data.id}`;
    }, 2000);
  } catch (err) {
    showError(err.message, false);
    submitBtn.disabled = false;
    submitBtn.firstElementChild.setAttribute("data-i18n", "sell.submit");
    initI18n();
  }
});

function showError(msg, i18n = true) {
  const errorDiv = document.getElementById("form-error");
  errorDiv.setAttribute("data-i18n", msg);
  errorDiv.style.display = "block";
  initI18n();
  if (!i18n) errorDiv.textContent = msg;
}
