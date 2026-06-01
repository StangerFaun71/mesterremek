// login.js

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = { email: fd.get("email"), password: fd.get("password") };
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) return alert(json.error || "Login failed");
  localStorage.setItem("token", json.token);
  localStorage.setItem("user", JSON.stringify(json.user));
  // alert("Logged in");
  location.href = "/html";
});
