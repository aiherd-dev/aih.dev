const video = document.querySelector(".recovery-video video");
const chapters = document.querySelector(".chapters");
for (const button of chapters.querySelectorAll("button")) {
  button.addEventListener("click", () => {
    video.currentTime = Number(button.dataset.start);
    video.scrollIntoView({block: "nearest"});
    video.play().catch(() => video.focus());
  });
}
chapters.hidden = false;
