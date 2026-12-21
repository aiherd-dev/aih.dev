const video = document.querySelector(".recovery-video video");
const chapters = document.querySelector(".chapters");

// The static host can answer Range with a full 200 response. A local copy of
// this small clip lets browsers seek on the first play, even on a cold cache.
async function prepareVideo() {
  try {
    const response = await fetch(video.querySelector("source").src);
    if (!response.ok) return;
    const clip = await response.blob();
    if (!video.paused || video.currentTime > 0) return;
    video.preload = "metadata";
    video.src = URL.createObjectURL(clip);
  } catch {
    // The native player still has its original MP4 source.
  }
}

if (chapters) {
  for (const button of chapters.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      video.currentTime = Number(button.dataset.start);
      video.scrollIntoView({block: "nearest"});
      video.play().catch(() => video.focus());
    });
  }
  video.addEventListener("loadedmetadata", () => { chapters.hidden = false; }, {once: true});
  prepareVideo();
} else if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      prepareVideo();
    }
  }, {rootMargin: "300px"});
  observer.observe(video);
}
