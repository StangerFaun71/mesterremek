// auth.js

// glint animation

const glintContainer = document.querySelector(".auth-inline-end");

document.addEventListener("mousemove", (e) => {
  const rect = glintContainer.getBoundingClientRect();
  const y = e.clientY - rect.top;
  const percent = y / rect.height;

  glintContainer.style.setProperty("--_glint-pos", percent);
});
