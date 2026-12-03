const FLAGS = {
  en: '<svg width="22" height="15" viewBox="0 0 60 30" xmlns="http://www.w3.org/2000/svg"><rect width="60" height="30" fill="#012169"/><path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 L60,30 M60,0 L0,30" stroke="#C8102E" stroke-width="4"/><path d="M30,0 V30 M0,15 H60" stroke="#fff" stroke-width="10"/><path d="M30,0 V30 M0,15 H60" stroke="#C8102E" stroke-width="6"/></svg>',
  fr: '<svg width="22" height="15" viewBox="0 0 3 2" xmlns="http://www.w3.org/2000/svg"><rect width="1" height="2" fill="#002395"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#ED2939"/></svg>',
  es: '<svg width="22" height="15" viewBox="0 0 3 2" xmlns="http://www.w3.org/2000/svg"><rect width="3" height="2" fill="#AA151B"/><rect y=".5" width="3" height="1" fill="#F1BF00"/></svg>'
};

const LANG_NAMES = { en: "English", fr: "Français", es: "Español" };
const LANG_SHORT = { en: "EN", fr: "FR", es: "ES" };
let currentLang = ["en", "fr", "es"].includes(document.documentElement.lang)
  ? document.documentElement.lang
  : "en";

function setLang(lang) {
  currentLang = ["en", "fr", "es"].includes(lang) ? lang : "en";
  try { localStorage.setItem("wires_lang", currentLang); } catch (error) {}
  document.documentElement.lang = currentLang;

  const flag = document.getElementById("lang-flag");
  const name = document.getElementById("lang-name");
  if (flag) flag.innerHTML = FLAGS[currentLang];
  if (name) name.textContent = LANG_SHORT[currentLang];

  Object.keys(FLAGS).forEach((code) => {
    const dropFlag = document.getElementById(`drop-flag-${code}`);
    const option = document.getElementById(`lang-opt-${code}`);
    if (dropFlag) dropFlag.innerHTML = FLAGS[code];
    if (option) {
      option.classList.toggle("active", code === currentLang);
      option.style.display = code === currentLang ? "none" : "flex";
    }
  });

  const toggle = document.getElementById("lang-toggle");
  if (toggle) toggle.setAttribute("aria-label", `Language: ${LANG_NAMES[currentLang]}`);
  updateDemoFullscreenButtons();
}

function closeLangDrop() {
  const drop = document.getElementById("lang-drop");
  const toggle = document.getElementById("lang-toggle");
  if (drop) drop.classList.remove("open");
  if (toggle) toggle.setAttribute("aria-expanded", "false");
}

const PARTIAL_PAGES = new Set([
  "index.html",
  "try-it.html"
]);
let isNavigating = false;
let videoModal = null;
let videoModalPlayer = null;
let managedVideoObserver = null;
let managedVideoResizeTimer = 0;

function getPageName(pathname = location.pathname) {
  const cleanPath = pathname.replace(/\\/g, "/");
  const lastSegment = cleanPath.split("/").filter(Boolean).pop();
  return lastSegment && lastSegment.includes(".") ? lastSegment : "index.html";
}

function isPartialPage(url) {
  return url.origin === location.origin && PARTIAL_PAGES.has(getPageName(url.pathname));
}

function closeMobileMenu() {
  const menuButton = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".site-nav");
  nav?.classList.remove("open");
  menuButton?.setAttribute("aria-expanded", "false");
}

function updateDownloadLinks() {
  // The generated HTML already contains the correct root or language-relative URL.
}

function setActiveNavigation(url = new URL(location.href)) {
  const currentPage = getPageName(url.pathname);
  const activeHref = url.hash === "#contact" ? "#contact" : currentPage;

  document.querySelectorAll(".site-nav a").forEach((link) => {
    if (link.classList.contains("nav-cta")) return;

    const href = link.getAttribute("href") || "";
    const linkUrl = new URL(href, location.href);
    const linkPage = getPageName(linkUrl.pathname);
    const linkKey = href === "#contact" || linkUrl.hash === "#contact" ? "#contact" : linkPage;
    const active = linkKey === activeHref;

    link.classList.toggle("active", active);
    if (active) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

function scrollToPageTarget(hash) {
  if (!hash) {
    window.scrollTo({ top: 0, behavior: "auto" });
    return;
  }

  const target = document.querySelector(hash);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    window.scrollTo({ top: 0, behavior: "auto" });
  }
}

function updateDocumentMeta(nextDoc) {
  if (nextDoc.title) document.title = nextDoc.title;

  const selectors = [
    'meta[name="description"]',
    'meta[name="robots"]',
    'meta[property="og:title"]',
    'meta[property="og:description"]',
    'meta[property="og:type"]',
    'meta[property="og:url"]',
    'meta[property="og:site_name"]',
    'meta[property="og:locale"]',
    'meta[property="og:image"]',
    'meta[property="og:image:alt"]',
    'meta[name="twitter:card"]',
    'meta[name="twitter:title"]',
    'meta[name="twitter:description"]',
    'meta[name="twitter:image"]',
    'meta[name="twitter:image:alt"]'
  ];
  selectors.forEach((selector) => {
    const currentMeta = document.querySelector(selector);
    const nextMeta = nextDoc.querySelector(selector);
    if (currentMeta && nextMeta) currentMeta.setAttribute("content", nextMeta.getAttribute("content") || "");
  });

  const currentCanonical = document.querySelector('link[rel="canonical"]');
  const nextCanonical = nextDoc.querySelector('link[rel="canonical"]');
  if (currentCanonical && nextCanonical) currentCanonical.setAttribute("href", nextCanonical.getAttribute("href") || "");
}

function initDemoLoaders() {
  document.querySelectorAll("[data-demo-loader]").forEach((wrapper) => {
    if (wrapper.dataset.loaderBound === "1") return;

    const iframe = wrapper.querySelector("iframe");
    if (!iframe) return;

    const mobileBlocked = window.matchMedia("(max-width: 760px)").matches;
    const demoSrc = iframe.dataset.demoSrc || iframe.getAttribute("src");
    wrapper.dataset.loaderBound = "1";

    if (mobileBlocked) {
      iframe.removeAttribute("src");
      wrapper.classList.remove("is-loading");
      wrapper.classList.add("is-mobile-blocked");
      return;
    }

    let isReady = false;
    let pollTimer = 0;

    function onDemoReadyMessage(event) {
      if (event.source !== iframe.contentWindow) return;
      if (event.data?.type !== "wires-demo-ready") return;
      window.requestAnimationFrame(() => window.requestAnimationFrame(markReady));
    }

    const cleanup = () => {
      if (pollTimer) window.clearTimeout(pollTimer);
      window.removeEventListener("message", onDemoReadyMessage);
    };

    const markReady = () => {
      if (isReady) return;
      isReady = true;
      cleanup();
      wrapper.classList.remove("is-loading");
      wrapper.classList.add("is-ready");

      // Un clic à l'intérieur d'une <iframe> ne lui donne pas le focus clavier tout
      // seul (comportement normal des iframes, pas un bug de Wires) : sans ça, la
      // barre d'Espace (pause d'une animation dans la démo) est captée par CETTE
      // page à la place — au mieux sans effet, au pire elle fait défiler la page
      // (comportement par défaut du navigateur) ou réactive un bouton qui aurait
      // gardé le focus (ex: le bouton plein écran). Focus donné dès que la démo est
      // prête, et redonné à chaque clic à l'intérieur — même origine (allow-same-
      // origin), donc contentDocument est atteignable directement, comme le fait déjà
      // hasRenderedDemo() plus haut.
      iframe.focus();
      try {
        iframe.contentDocument?.addEventListener("mousedown", () => iframe.focus());
      } catch (error) {
        // Repli silencieux : au pire le focus initial ci-dessus suffit pour la
        // première interaction, sans ça la démo reste utilisable, juste moins
        // robuste après un clic ailleurs sur la page.
      }
    };

    const hasRenderedDemo = () => {
      try {
        const doc = iframe.contentDocument;
        if (!doc || doc.readyState === "loading") return false;
        if (doc.body?.dataset.demoReady === "1") return true;

        const canvasRoot = doc.getElementById("canvas-root");
        const renderedNodes = doc.querySelectorAll("#nodes-layer .node").length;
        const renderedCables = doc.querySelectorAll("#cables-svg .cable-visual").length;
        const images = [...doc.querySelectorAll("#nodes-layer .node img")];
        const imagesReady = images.every((img) => img.complete && img.naturalWidth > 0);

        return Boolean(canvasRoot && renderedNodes > 0 && renderedCables > 0 && imagesReady);
      } catch (error) {
        return false;
      }
    };

    const startedAt = Date.now();
    const maxWaitMs = 15000;

    const waitForDemo = () => {
      if (hasRenderedDemo()) {
        window.requestAnimationFrame(() => window.requestAnimationFrame(markReady));
        return;
      }

      if (Date.now() - startedAt > maxWaitMs) {
        markReady();
        return;
      }

      pollTimer = window.setTimeout(waitForDemo, 160);
    };

    window.addEventListener("message", onDemoReadyMessage);
    iframe.addEventListener("load", waitForDemo, { once: true });
    if (!iframe.getAttribute("src") && demoSrc) iframe.setAttribute("src", demoSrc);
    waitForDemo();
  });
}

function updateDemoFullscreenButtons() {
  const labels = {
    en: { open: "Open demo in full screen", close: "Exit full screen" },
    fr: { open: "Ouvrir la démo en plein écran", close: "Quitter le plein écran" },
    es: { open: "Abrir la demo en pantalla completa", close: "Salir de pantalla completa" }
  };
  const languageLabels = labels[currentLang] || labels.en;

  document.querySelectorAll("[data-demo-fullscreen]").forEach((button) => {
    const wrapper = button.closest("[data-demo-loader]");
    const isFullscreen = document.fullscreenElement === wrapper;
    const label = isFullscreen ? languageLabels.close : languageLabels.open;
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    button.setAttribute("aria-pressed", String(isFullscreen));
  });
}

function initDemoFullscreen() {
  document.querySelectorAll("[data-demo-fullscreen]").forEach((button) => {
    if (button.dataset.fullscreenBound === "1") return;
    const wrapper = button.closest("[data-demo-loader]");
    if (!wrapper || !document.fullscreenEnabled || !wrapper.requestFullscreen) {
      button.hidden = true;
      return;
    }

    button.dataset.fullscreenBound = "1";
    button.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement === wrapper) await document.exitFullscreen();
        else await wrapper.requestFullscreen();
      } catch (error) {
        console.warn("Wires demo full screen unavailable", error);
      }
    });
    // Un bouton natif active son clic sur la barre d'Espace — normalement utile,
    // mais l'Espace sert aussi à mettre en pause une animation DANS la démo : si ce
    // bouton a le focus pour une raison quelconque (constaté sans même l'avoir
    // cliqué), Espace ouvre/ferme le plein écran au lieu d'atteindre la démo. Un
    // clic à la souris reste le seul moyen d'activer ce bouton.
    button.addEventListener("keydown", (event) => {
      if (event.code === "Space") event.preventDefault();
    });
  });

  if (document.documentElement.dataset.demoFullscreenBound !== "1") {
    document.documentElement.dataset.demoFullscreenBound = "1";
    document.addEventListener("fullscreenchange", updateDemoFullscreenButtons);
  }
  updateDemoFullscreenButtons();
}

function initManagedFeatureVideos() {
  const videos = [...document.querySelectorAll(".feature-story video, .video-examples-section .video-link video")];
  if (managedVideoObserver) {
    managedVideoObserver.disconnect();
    managedVideoObserver = null;
  }
  if (!videos.length) return;

  const shouldManage = window.matchMedia("(max-width: 760px), (hover: none) and (pointer: coarse)").matches;
  videos.forEach((video) => {
    video.muted = true;
    video.playsInline = true;
  });

  if (!shouldManage) {
    videos.forEach((video) => {
      video.setAttribute("autoplay", "");
      video.play().catch(() => {});
    });
    return;
  }

  videos.forEach((video) => {
    video.removeAttribute("autoplay");
    video.pause();
  });

  managedVideoObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const video = entry.target;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
        videos.forEach((otherVideo) => {
          if (otherVideo !== video) otherVideo.pause();
        });
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, { rootMargin: "120px 0px", threshold: [0, 0.35, 0.65] });

  videos.forEach((video) => managedVideoObserver.observe(video));
}

function refreshPageContent() {
  updateDownloadLinks();
  setActiveNavigation();
  setLang(currentLang);
  initDemoLoaders();
  initDemoFullscreen();
  initManagedFeatureVideos();
}

async function navigatePartial(url, addHistory = true) {
  if (isNavigating) return;

  const currentUrl = new URL(location.href);
  const sameDocument = currentUrl.pathname === url.pathname && currentUrl.search === url.search;
  if (sameDocument) {
    if (addHistory && url.href !== currentUrl.href) history.pushState({ partial: true }, "", url.href);
    setActiveNavigation(url);
    scrollToPageTarget(url.hash);
    return;
  }

  const currentMain = document.querySelector("main");
  if (!currentMain) {
    location.href = url.href;
    return;
  }

  isNavigating = true;
  closeVideoModal();
  closeMobileMenu();
  closeLangDrop();
  currentMain.classList.add("is-leaving");

  try {
    const response = await fetch(url.href, { headers: { "X-Requested-With": "Wires-Partial" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const html = await response.text();
    const nextDoc = new DOMParser().parseFromString(html, "text/html");
    const nextMain = nextDoc.querySelector("main");
    const nextFooter = nextDoc.querySelector(".site-footer");
    if (!nextMain) throw new Error("Missing main element");

    updateDocumentMeta(nextDoc);
    currentMain.replaceWith(nextMain);

    const currentFooter = document.querySelector(".site-footer");
    if (currentFooter && nextFooter) currentFooter.replaceWith(nextFooter);

    if (addHistory) history.pushState({ partial: true }, "", url.href);
    refreshPageContent();
    window.dispatchEvent(new CustomEvent("wires:pageview"));
    requestAnimationFrame(() => scrollToPageTarget(url.hash));
  } catch (error) {
    location.href = url.href;
  } finally {
    isNavigating = false;
  }
}

function sizeVideoModal() {
  if (!videoModal || !videoModalPlayer) return;

  const naturalWidth = videoModalPlayer.videoWidth || 1280;
  const naturalHeight = videoModalPlayer.videoHeight || 720;
  const desiredScale = 0.75;
  const desiredWidth = naturalWidth * desiredScale;
  const desiredHeight = naturalHeight * desiredScale;
  const availableWidth = window.innerWidth - 48;
  const availableHeight = window.innerHeight - 48;
  const fitScale = Math.min(1, availableWidth / desiredWidth, availableHeight / desiredHeight);

  videoModal.style.setProperty("--video-modal-width", `${Math.round(desiredWidth * fitScale)}px`);
  videoModal.style.setProperty("--video-modal-height", `${Math.round(desiredHeight * fitScale)}px`);
}

function closeVideoModal() {
  if (!videoModal || !videoModalPlayer) return;
  videoModal.classList.remove("open");
  videoModal.setAttribute("aria-hidden", "true");
  videoModalPlayer.pause();
  videoModalPlayer.removeAttribute("src");
  videoModalPlayer.load();
}

function bindVideoModalPlayer() {
  if (!videoModalPlayer || videoModalPlayer.dataset.modalBound === "true") return;
  videoModalPlayer.addEventListener("loadedmetadata", sizeVideoModal);
  videoModalPlayer.dataset.modalBound = "true";
}

function ensureVideoModal() {
  videoModal = document.getElementById("video-modal");
  videoModalPlayer = document.getElementById("video-modal-player");

  if (videoModal && videoModalPlayer) {
    bindVideoModalPlayer();
    return true;
  }

  videoModal = document.createElement("div");
  videoModal.className = "video-modal";
  videoModal.id = "video-modal";
  videoModal.setAttribute("aria-hidden", "true");
  videoModal.innerHTML = `
    <div class="video-modal-backdrop" data-video-close></div>
    <div class="video-modal-dialog" role="dialog" aria-modal="true" aria-label="Video player">
      <button class="video-modal-close" type="button" data-video-close aria-label="Close video">x</button>
      <video id="video-modal-player" controls autoplay loop playsinline></video>
    </div>
  `;
  document.body.appendChild(videoModal);
  videoModalPlayer = document.getElementById("video-modal-player");
  bindVideoModalPlayer();
  return Boolean(videoModal && videoModalPlayer);
}

ensureVideoModal();

document.addEventListener("click", (event) => {
  const videoButton = event.target.closest("[data-video-src]");
  if (!videoButton) return;
  if (!ensureVideoModal()) return;

  sizeVideoModal();
  videoModalPlayer.src = videoButton.dataset.videoSrc;
  videoModal.classList.add("open");
  videoModal.setAttribute("aria-hidden", "false");
  videoModalPlayer.play().catch(() => {});
});

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-video-close]")) closeVideoModal();
});

window.addEventListener("resize", () => {
  if (videoModal?.classList.contains("open")) sizeVideoModal();
  if (managedVideoResizeTimer) window.clearTimeout(managedVideoResizeTimer);
  managedVideoResizeTimer = window.setTimeout(initManagedFeatureVideos, 180);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeVideoModal();
});

const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".site-nav");

menuButton?.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(open));
});

nav?.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    closeMobileMenu();
  });
});

document.getElementById("lang-toggle")?.addEventListener("click", (event) => {
  event.stopPropagation();
  const drop = document.getElementById("lang-drop");
  const open = drop?.classList.toggle("open");
  event.currentTarget.setAttribute("aria-expanded", String(open));
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("#lang-selector")) closeLangDrop();
});

document.addEventListener("click", (event) => {
  const summary = event.target.closest(".try-guide-group > summary");
  if (!summary) return;

  const currentGroup = summary.parentElement;
  currentGroup
    .closest(".try-guide-menu-list")
    ?.querySelectorAll(".try-guide-group[open]")
    .forEach((group) => {
      if (group !== currentGroup) group.removeAttribute("open");
    });
});

function trackFileDownload(link, linkUrl) {
  if (typeof window.gtag !== "function") return;

  const resolvedUrl = new URL(linkUrl, location.href);
  const fileName = link.dataset.downloadFilename || link.getAttribute("download") || resolvedUrl.pathname.split("/").pop() || "";
  const extensionIndex = fileName.lastIndexOf(".");
  const fileExtension = extensionIndex >= 0 ? fileName.slice(extensionIndex + 1).toLowerCase() : "";

  window.gtag("event", "file_download", {
    file_name: fileName,
    file_extension: fileExtension,
    link_url: resolvedUrl.href,
    link_domain: resolvedUrl.hostname || location.hostname,
    link_text: link.textContent.trim(),
    download_platform: link.dataset.downloadPlatform || "unknown",
    download_type: link.dataset.downloadType || "unknown",
    app_version: link.dataset.downloadVersion || ""
  });
}

document.addEventListener("click", (event) => {
  const directDownload = event.target.closest("a[data-direct-download]");
  if (!directDownload) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  event.preventDefault();
  trackFileDownload(directDownload, directDownload.href);

  // Fichier servi par un autre site (Cloudflare, 2026-10-18) : on y va directement. Le fetch()
  // ci-dessous partirait quand même chez lui (comptée) puis, refusé par le navigateur, se
  // rattraperait par une seconde demande (comptée aussi) : un clic, deux téléchargements.
  if (new URL(directDownload.href, location.href).origin !== location.origin) {
    // Le ticket d'abord (2026-10-29) ; sans lui, le lien d'origine.
    ticketedDownloadUrl(directDownload.href, takeTurnstileToken(1500))
      .then((href) => window.location.assign(href));
    return;
  }

  fetch(directDownload.href)
    .then((response) => {
      if (!response.ok) throw new Error(`Download failed: ${response.status}`);
      return response.blob();
    })
    .then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      const fileLink = document.createElement("a");
      fileLink.href = objectUrl;
      fileLink.download = directDownload.getAttribute("download") || "test-project.wires";
      fileLink.hidden = true;
      document.body.appendChild(fileLink);
      fileLink.click();
      fileLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    })
    .catch(() => {
      window.location.assign(directDownload.href);
    });
});

// Le ticket remis au clic (2026-10-29). Au clic sur un bouton de téléchargement,
// la page demande un ticket à la fonction Cloudflare qui sert les fichiers, puis
// lance le téléchargement avec ce ticket : la fonction sait alors que le fichier
// vient d'un vrai clic sur le site. La vérification invisible de Cloudflare
// (Turnstile) tourne au même moment, sans jamais rien afficher.
// ⚠️ Jamais bloquant : sans ticket (panne, délai dépassé, page hors du site), le
// téléchargement part quand même, avec le lien d'origine.
const WIRES_DOWNLOADS_ORIGIN = "https://wires-downloads.wires-downloads.workers.dev";
// Clé PUBLIQUE de la vérification invisible. Vide : pas de vérification, les
// clics sont comptés « non vérifiés », rien d'autre ne change.
const TURNSTILE_SITE_KEY = "0x4AAAAAAFrgOHUowEgQXwt8";
const DOWNLOAD_SOURCE_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const DOWNLOAD_SOURCE_KEY = "wires-download-source";

// La provenance du lien qui a mené au site (« ?source=email-lancement »),
// gardée le temps de la visite.
function downloadSource() {
  try {
    const fromUrl = (new URL(location.href).searchParams.get("source") || "").trim().toLowerCase();
    if (DOWNLOAD_SOURCE_PATTERN.test(fromUrl)) sessionStorage.setItem(DOWNLOAD_SOURCE_KEY, fromUrl);
    const kept = sessionStorage.getItem(DOWNLOAD_SOURCE_KEY);
    return kept && DOWNLOAD_SOURCE_PATTERN.test(kept) ? kept : null;
  } catch {
    return null;
  }
}
downloadSource();

// Le site d'où la personne est arrivée sur le nôtre (2026-11-30) : « google.com »,
// « discord.com »… ou « direct » (adresse tapée, favori, application). Seulement le
// NOM du site, jamais l'adresse de la page. Retenu à la PREMIÈRE page de la visite :
// les pages suivantes ont notre propre site pour origine.
const ARRIVAL_KEY = "wires-download-arrival";
const ARRIVAL_PATTERN = /^[a-z0-9][a-z0-9.-]{0,99}$/;
function arrivalSite() {
  try {
    let kept = sessionStorage.getItem(ARRIVAL_KEY);
    if (kept === null) {
      let host = "";
      try { host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ""; } catch {}
      host = host.replace(/^www\./, "");
      // Venue de notre propre site sans rien retenu (onglet ouvert à part) : inconnu.
      if (host !== "alkoda-wires.com") {
        kept = host || "direct";
        sessionStorage.setItem(ARRIVAL_KEY, kept);
      }
    }
    return kept && ARRIVAL_PATTERN.test(kept) ? kept : null;
  } catch {
    return null;
  }
}
arrivalSite();

// La taille de l'écran (« 1920x1080 ») et le temps passé sur la page avant le
// téléchargement, en secondes (2026-11-30). Rien d'autre.
function pageMeasures() {
  let ecran = null;
  try {
    const w = Math.round(window.screen.width), h = Math.round(window.screen.height);
    if (w > 0 && h > 0) ecran = `${w}x${h}`;
  } catch {}
  let tempsSurPage = null;
  try {
    tempsSurPage = Math.max(0, Math.round(performance.now() / 1000));
  } catch {}
  return { ecran, tempsSurPage, arrivee: arrivalSite() };
}

let turnstileApi = null;
let turnstileToken = null;

function loadTurnstile() {
  if (!TURNSTILE_SITE_KEY) return Promise.resolve(null);
  if (!turnstileApi) {
    turnstileApi = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => resolve(window.turnstile || null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return turnstileApi;
}

// Prépare un jeton de vérification (dès que la souris passe sur un bouton, ou au
// clic). Un jeton ne sert qu'une fois : le suivant est préparé à la demande.
//
// Rend { token, raison, at } (2026-11-05). Sans jeton, `raison` dit POURQUOI, et
// la fonction Cloudflare la range telle quelle : « blocked » (la vérification n'a
// pas pu se charger : bloqueur, navigateur strict), « timeout » (pas de réponse à
// temps), « error » (erreur signalée, navigateur non pris en charge). Avant, la
// page n'envoyait que « rien », et ces trois cas se confondaient avec une panne
// chez nous (`unavailable`).
function prepareTurnstileToken() {
  if (!TURNSTILE_SITE_KEY) return null;
  if (turnstileToken) return turnstileToken;
  turnstileToken = loadTurnstile().then((api) => new Promise((resolve) => {
    if (!api) {
      resolve({ token: null, raison: "blocked", at: Date.now() });
      return;
    }
    // Jamais visible : même si Cloudflare voulait poser une question, ce cadre
    // de taille nulle la cache, et la vérification échoue simplement.
    const holder = document.createElement("div");
    holder.setAttribute("aria-hidden", "true");
    holder.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;";
    document.body.appendChild(holder);
    let done = false;
    const finish = (token, raison) => {
      if (done) return;
      done = true;
      window.setTimeout(() => {
        try { api.remove(widgetId); } catch {}
        holder.remove();
      }, 0);
      const ok = typeof token === "string" && token;
      resolve({ token: ok ? token : null, raison: ok ? null : raison, at: Date.now() });
    };
    let widgetId = null;
    try {
      widgetId = api.render(holder, {
        sitekey: TURNSTILE_SITE_KEY,
        appearance: "interaction-only",
        callback: (token) => finish(token, "error"),
        "error-callback": () => finish(null, "error"),
        "timeout-callback": () => finish(null, "timeout"),
        "unsupported-callback": () => finish(null, "error")
      });
    } catch {
      finish(null, "error");
    }
    window.setTimeout(() => finish(null, "timeout"), 8000);
  }));
  // Un jeton expire au bout de cinq minutes : on n'en garde pas un plus vieux.
  const prepared = turnstileToken;
  window.setTimeout(() => {
    if (turnstileToken === prepared) turnstileToken = null;
  }, 4 * 60 * 1000);
  return turnstileToken;
}

// Prend le jeton en préparation pour CE clic, SANS encore fixer d'attente : le
// suivant clic en préparera un neuf.
function takeTurnstilePending() {
  const pending = prepareTurnstileToken();
  turnstileToken = null;
  return pending;
}

// L'attente commence ICI, au vrai départ du téléchargement (2026-11-05). Dans la
// fenêtre « e-mail facultatif », elle commençait à l'OUVERTURE de la fenêtre :
// un jeton arrivé après 2,5 s était perdu, même si le visiteur y restait 20 s.
// Un jeton de plus de quatre minutes n'est plus envoyé (il expire à cinq).
function waitForTurnstile(pending, waitMs) {
  if (!pending) return Promise.resolve(null);
  const tooLate = new Promise((resolve) => window.setTimeout(() => resolve({ token: null, raison: "timeout" }), waitMs));
  return Promise.race([pending, tooLate]).then((result) => (
    result && result.token && Date.now() - result.at > 4 * 60 * 1000 ? { token: null, raison: "timeout" } : result
  ));
}

function takeTurnstileToken(waitMs) {
  return waitForTurnstile(takeTurnstilePending(), waitMs);
}

// Le lien du fichier avec son ticket ; le lien d'origine si quoi que ce soit échoue.
async function ticketedDownloadUrl(rawUrl, tokenPromise) {
  let url;
  try {
    url = new URL(rawUrl, location.href);
  } catch {
    return rawUrl;
  }
  if (url.origin !== WIRES_DOWNLOADS_ORIGIN) return rawUrl;
  // Mesuré au clic, avant toute attente.
  const mesures = pageMeasures();
  const source = downloadSource();
  if (source) url.searchParams.set("source", source);
  try {
    const verification = tokenPromise ? await tokenPromise : null;
    const token = verification && verification.token ? verification.token : null;
    // Sans jeton, la raison ; sans vérification du tout (clé absente), rien.
    const turnstileRaison = !token && verification ? verification.raison || null : null;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    const response = await fetch(`${WIRES_DOWNLOADS_ORIGIN}/ticket`, {
      method: "POST",
      body: JSON.stringify({ fichier: decodeURIComponent(url.pathname.slice(1)), source, turnstile: token, turnstileRaison,
        ecran: mesures.ecran, tempsSurPage: mesures.tempsSurPage, arrivee: mesures.arrivee }),
      credentials: "omit",
      signal: controller.signal
    });
    window.clearTimeout(timer);
    if (response.ok) {
      const data = await response.json();
      if (data && typeof data.ticket === "string") url.searchParams.set("k", data.ticket);
    }
  } catch {
    // Le téléchargement part sans ticket.
  }
  return url.href;
}

document.addEventListener("pointerover", (event) => {
  if (event.target.closest?.("a[data-download-url], a[data-direct-download]")) prepareTurnstileToken();
});
document.addEventListener("focusin", (event) => {
  if (event.target.closest?.("a[data-download-url], a[data-direct-download]")) prepareTurnstileToken();
});

let pendingDownload = null;
let downloadSignupReturnFocus = null;

function closeDownloadSignupModal() {
  const modal = document.getElementById("download-signup-modal");
  if (!modal) return;

  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("download-signup-open");
  pendingDownload = null;

  if (downloadSignupReturnFocus?.isConnected) downloadSignupReturnFocus.focus();
  downloadSignupReturnFocus = null;
}

// Deux usages de la même fenêtre (2026-10-18) : « download » (e-mail facultatif, puis téléchargement)
// et « newsletter » (bouton Newsletter de la page : e-mail obligatoire, aucun téléchargement).
function setDownloadSignupMode(modal, mode) {
  modal.dataset.mode = mode;
  const form = modal.querySelector("[data-download-signup-form]");
  const input = modal.querySelector("[data-download-signup-email]");
  const submit = form?.querySelector('button[type="submit"]');
  if (submit) {
    if (!submit.dataset.downloadText) submit.dataset.downloadText = submit.textContent;
    submit.textContent = mode === "newsletter" ? (form.dataset.newsletterButton || submit.dataset.downloadText) : submit.dataset.downloadText;
  }
  if (input) input.required = mode === "newsletter";
}

function openNewsletterModal(button) {
  const modal = document.getElementById("download-signup-modal");
  if (!modal) return;
  pendingDownload = null;
  downloadSignupReturnFocus = button;
  setDownloadSignupMode(modal, "newsletter");
  const form = modal.querySelector("[data-download-signup-form]");
  const input = modal.querySelector("[data-download-signup-email]");
  const status = modal.querySelector("[data-download-signup-status]");
  if (form) form.reset();
  if (status) {
    status.hidden = true;
    status.textContent = "";
  }
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("download-signup-open");
  window.requestAnimationFrame(() => input?.focus());
}

function openDownloadSignupModal(downloadButton, downloadUrl) {
  const modal = document.getElementById("download-signup-modal");
  if (!modal) return false;
  setDownloadSignupMode(modal, "download");

  pendingDownload = {
    button: downloadButton,
    url: downloadUrl,
    filename: downloadButton.dataset.downloadFilename || "",
    guideHref: downloadButton.dataset.guideTarget || "",
    // La vérification invisible tourne pendant que la fenêtre est ouverte ; son
    // attente ne commence qu'au départ du téléchargement (startPendingDownload).
    token: takeTurnstilePending()
  };
  downloadSignupReturnFocus = downloadButton;

  const form = modal.querySelector("[data-download-signup-form]");
  const input = modal.querySelector("[data-download-signup-email]");
  const status = modal.querySelector("[data-download-signup-status]");
  if (form) form.reset();
  if (status) {
    status.hidden = true;
    status.textContent = "";
  }

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("download-signup-open");
  window.requestAnimationFrame(() => input?.focus());
  return true;
}

function startPendingDownload() {
  if (!pendingDownload) return;

  const { button, url, filename, guideHref, token } = pendingDownload;
  trackFileDownload(button, url);

  if (guideHref.startsWith("#")) {
    const guideUrl = new URL(guideHref, location.href);
    if (guideUrl.href !== location.href) {
      history.pushState({ partial: true }, "", guideUrl.href);
    }
    scrollToPageTarget(guideUrl.hash);
  }

  ticketedDownloadUrl(url, waitForTurnstile(token, 2500)).then((href) => {
    const fileLink = document.createElement("a");
    fileLink.href = href;
    fileLink.download = filename;
    fileLink.hidden = true;
    document.body.appendChild(fileLink);
    fileLink.click();
    fileLink.remove();
  });
}

function submitDownloadSignup(form, email) {
  const action = form.dataset.brevoAction;
  if (!action || !email) return false;

  const targetName = "brevo-download-signup-target";
  let target = document.querySelector(`iframe[name="${targetName}"]`);
  if (!target) {
    target = document.createElement("iframe");
    target.name = targetName;
    target.title = "";
    target.hidden = true;
    document.body.appendChild(target);
  }

  const submission = document.createElement("form");
  submission.method = "POST";
  submission.action = action;
  submission.target = targetName;
  submission.hidden = true;

  const fields = {
    EMAIL: email,
    email_address_check: "",
    locale: form.dataset.brevoLocale || document.documentElement.lang || "en"
  };
  // La langue de la page, enregistrée dans la fiche du contact (attribut Brevo « LANGUE », 2026-12-03) :
  // pour écrire à chaque inscrit dans sa langue. Brevo ne la garde que si le formulaire a un champ LANGUE.
  fields.LANGUE = fields.locale;

  Object.entries(fields).forEach(([name, value]) => {
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = name;
    field.value = value;
    submission.appendChild(field);
  });

  document.body.appendChild(submission);
  submission.submit();
  submission.remove();
  return true;
}

document.addEventListener("click", (event) => {
  const closeButton = event.target.closest("[data-download-signup-close]");
  if (closeButton) {
    closeDownloadSignupModal();
    return;
  }

  const newsletterButton = event.target.closest("[data-newsletter-open]");
  if (newsletterButton) {
    openNewsletterModal(newsletterButton);
    return;
  }

  const downloadButton = event.target.closest("a[data-download-url]");
  if (!downloadButton) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const downloadUrl = downloadButton.getAttribute("href") || downloadButton.dataset.downloadUrl;
  if (!downloadUrl) return;

  event.preventDefault();
  if (!openDownloadSignupModal(downloadButton, downloadUrl)) {
    ticketedDownloadUrl(downloadUrl, takeTurnstileToken(2500)).then((href) => window.location.assign(href));
  }
});

document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-download-signup-form]");
  if (!form) return;

  event.preventDefault();
  const input = form.querySelector("[data-download-signup-email]");
  const status = form.querySelector("[data-download-signup-status]");
  const hasEmail = Boolean(input?.value.trim());
  if (hasEmail && !input.checkValidity()) {
    input.reportValidity();
    return;
  }

  if (form.closest("#download-signup-modal")?.dataset.mode === "newsletter") {
    if (!hasEmail) {
      input?.reportValidity();
      return;
    }
    submitDownloadSignup(form, input.value.trim());
    if (status) {
      status.textContent = form.dataset.newsletterSubmitted || "";
      status.hidden = false;
    }
    return;
  }

  if (hasEmail) submitDownloadSignup(form, input.value.trim());
  // E-mail laissé : l'étiquette « nl=1 » le signale au comptage des téléchargements (Cloudflare).
  if (hasEmail && pendingDownload && pendingDownload.url.indexOf("https://wires-downloads.wires-downloads.workers.dev/") === 0) {
    pendingDownload.url += (pendingDownload.url.indexOf("?") === -1 ? "?" : "&") + "nl=1";
  }
  startPendingDownload();
  if (status) {
    status.textContent = hasEmail ? form.dataset.signupSubmitted : form.dataset.downloadStarted;
    status.hidden = false;
  }
});

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link) return;
  const rawHref = link.getAttribute("href").trim();
  if (!rawHref || rawHref === "#") return;
  if (location.protocol === "file:") return;
  if (link.target || link.hasAttribute("download")) return;
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const url = new URL(rawHref, location.href);
  if (!isPartialPage(url)) return;

  event.preventDefault();
  navigatePartial(url);
});

window.addEventListener("popstate", () => {
  const url = new URL(location.href);
  if (location.protocol === "file:" || !isPartialPage(url)) return;
  navigatePartial(url, false);
});

(function initStaticPage() {
  setLang(currentLang);
  refreshPageContent();
})();

window.WiresSiteRuntime = {
  refreshLanguage(lang = document.documentElement.lang) {
    setLang(lang);
    closeLangDrop();
  },
  refreshPageContent
};
