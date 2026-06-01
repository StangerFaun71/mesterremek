//register.js
import { initI18n } from "./i18n.js";

const form = document.getElementById("reg-form");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const fd = new FormData(form);

  const firstname = (fd.get("firstname") || "").toString().trim();
  const lastname = (fd.get("lastname") || "").toString().trim();
  const email = (fd.get("email") || "").toString().trim();
  const password = (fd.get("password") || "").toString();
  const confirmPassword = (fd.get("confirm-password") || "").toString();

  if (!firstname || !lastname || !email || !password || !confirmPassword) {
    alert("Please fill in all fields.");
    return;
  }

  if (password !== confirmPassword) {
    alert("Passwords do not match");
    return;
  }

  const { score, level } = scorePassword(password);
  if (level !== "good" && level !== "strong") {
    alert("Password must be at least 'Good' strength to register");
    return;
  }

  const body = {
    username: `${firstname} ${lastname}`,
    email,
    password,
    confirmPassword,
  };

  let res;
  let json;

  try {
    res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    json = await res.json().catch(() => ({}));
  } catch (err) {
    alert("Network error. Please try again.");
    return;
  }

  if (!res.ok) {
    alert(json.error || "Register failed");
    return;
  }

  if (json.token) localStorage.setItem("token", json.token);
  if (json.user) localStorage.setItem("user", JSON.stringify(json.user));

  alert("Registered and logged in");
  location.href = "/html";
});

document.addEventListener("click", (e) => {
  const btn = e.target.closest(".password-toggle[data-target]");
  if (!btn) return;

  const id = btn.getAttribute("data-target");
  const input = document.getElementById(id);
  if (!input) return;

  const show = input.type === "password";
  input.type = show ? "text" : "password";
});

/* erosseg csik */

const passwordInput = document.getElementById("password");
const strengthWrap = document.querySelector(".pw-strength");
const strengthFill = document.getElementById("pw-strength-fill");
const strengthLabel = document.getElementById("pw-strength-label");
const strengthBar = document.getElementById("pw");

function scorePassword(pw) {
  if (!pw) return { score: 0, level: "-" };

  let score = 0;

  score += Math.min(40, pw.length * 5);

  const hasLower = /[a-z]/.test(pw);
  const hasUpper = /[A-Z]/.test(pw);
  const hasNumber = /\d/.test(pw);
  const hasSpecial = /[^A-Za-z0-9]/.test(pw);

  score += hasLower ? 15 : 0;
  score += hasUpper ? 15 : 0;
  score += hasNumber ? 15 : 0;
  score += hasSpecial ? 15 : 0;

  score = Math.max(0, Math.min(100, score));

  let level = "weak";
  if (score >= 75) {
    level = "strong";
  } else if (score >= 50) {
    level = "good";
  } else if (score >= 25) {
    level = "fair";
  }

  return { score, level };
}

function updateStrengthUI() {
  if (
    !passwordInput ||
    !strengthWrap ||
    !strengthFill ||
    !strengthLabel ||
    !strengthBar
  )
    return;

  const { score, level } = scorePassword(passwordInput.value);

  strengthFill.style.width = `${score}%`;
  strengthLabel.setAttribute(
    "data-i18n",
    `auth.form.password_strength_${level}`,
  );
  initI18n();
  strengthWrap.dataset.level = level;
}

if (passwordInput) {
  passwordInput.addEventListener("input", updateStrengthUI);
  updateStrengthUI();
}
