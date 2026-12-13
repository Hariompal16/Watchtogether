const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export function getYouTubeVideoId(value) {
  if (!value?.trim()) return null;
  const input = value.trim();
  if (VIDEO_ID.test(input)) return input;
  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    let id = null;
    if (host === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0];
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (url.pathname === "/watch") id = url.searchParams.get("v");
      else if (/^\/(embed|shorts)\//.test(url.pathname))
        id = url.pathname.split("/")[2];
    }
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}
let apiPromise;
export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-youtube-iframe-api]");
    const complete = () =>
      window.YT?.Player
        ? resolve(window.YT)
        : reject(new Error("YouTube IFrame API did not initialize."));
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      complete();
    };
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.dataset.youtubeIframeApi = "true";
      script.onerror = () =>
        reject(new Error("Unable to load the YouTube IFrame API."));
      document.head.append(script);
    }
  });
  return apiPromise;
}
