/*
 * SacaFilms SPA Router & Views
 * Mirrors colinread.tv's gallery-first experience with smooth fade transitions,
 * lazy YouTube playback, bottom inline project switcher, About & Contact pages.
 */

(function () {
  "use strict";

  const mainEl = document.getElementById("app-main");
  const mobileBtn = document.getElementById("mobile-menu-btn");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const films = window.SACAFILMS_DATA || [];
  const channel = window.SACAFILMS_CHANNEL || {};

  let currentRouteKey = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function closeMobileDrawer() {
    if (!mobileDrawer || !mobileBtn) return;
    mobileDrawer.classList.remove("is-open");
    mobileDrawer.setAttribute("aria-hidden", "true");
    mobileBtn.classList.remove("is-open");
    mobileBtn.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }

  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener("click", () => {
      const open = !mobileDrawer.classList.contains("is-open");
      mobileDrawer.classList.toggle("is-open", open);
      mobileDrawer.setAttribute("aria-hidden", String(!open));
      mobileBtn.classList.toggle("is-open", open);
      mobileBtn.setAttribute("aria-expanded", String(open));
      document.body.style.overflow = open ? "hidden" : "";
    });

    mobileDrawer.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", closeMobileDrawer);
    });
  }

  function parseRoute() {
    const raw = (window.location.hash || "#/").replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);

    if (parts.length === 0) return { view: "index", category: "all", key: "all" };
    if (parts[0] === "films") return { view: "index", category: "films", key: "films" };
    if (parts[0] === "gl2") return { view: "index", category: "gl2", key: "gl2" };
    if (parts[0] === "shorts") return { view: "index", category: "shorts", key: "shorts" };
    if (parts[0] === "about") return { view: "about", key: "about" };
    if (parts[0] === "contact") return { view: "contact", key: "contact" };
    if (parts[0] === "film" && parts[1]) {
      return { view: "film", slug: decodeURIComponent(parts[1]), key: "film:" + parts[1] };
    }
    return { view: "index", category: "all", key: "all" };
  }

  function updateActiveNav(route) {
    const activeName =
      route.view === "index"
        ? route.category === "all"
          ? "home"
          : route.category
        : route.view === "about"
          ? "about"
          : route.view === "contact"
            ? "contact"
            : "";

    document.querySelectorAll("[data-route]").forEach((el) => {
      el.classList.toggle("is-active", el.getAttribute("data-route") === activeName);
    });
  }

  function renderIndex(category) {
    const list =
      category === "all"
        ? films.filter((f) => !f.hideFromHome)
        : films.filter((f) => Array.isArray(f.categories) && f.categories.includes(category));

    const labelMap = {
      all: "SACAFILMS",
      films: "FILMS — SACAFILMS",
      gl2: "GL2 ARCHIVE — SACAFILMS",
      shorts: "SHORTS — SACAFILMS"
    };
    document.title = labelMap[category] || "SACAFILMS";

    if (list.length === 0) {
      mainEl.innerHTML = `<section class="empty-archive" aria-label="Empty Archive"><p>Archive coming soon.</p></section>`;
      return;
    }

    const itemsHtml = list
      .map((film, filmIdx) => {
        const isAboveFold = filmIdx < 2;
        if (film.banner) {
          return `
        <a class="index-item is-sequence" href="#/film/${encodeURIComponent(film.slug)}" aria-label="Watch ${escapeHtml(film.title)}">
          <div class="index-sequence-wrap">
            <img
              class="index-sequence-img"
              src="${escapeHtml(film.banner)}"
              alt="${escapeHtml(film.title)} kickflip sequence"
              loading="${isAboveFold ? "eager" : "lazy"}"
              decoding="async"${isAboveFold ? ' fetchpriority="high"' : ""}
            />
          </div>
          <div class="index-item-overlay">
            <h2 class="index-item-title">${escapeHtml(film.title)}</h2>
          </div>
        </a>`;
        }

        const frames = film.frames && film.frames.length === 3 ? film.frames : [film.thumb, film.thumb, film.thumb];
        const framesHtml = frames
          .map(
            (src, idx) => `
            <span class="index-frame">
              <img
                class="index-item-img"
                src="${escapeHtml(src)}"
                alt="${escapeHtml(film.title)} frame ${idx + 1}"
                loading="${isAboveFold ? "eager" : "lazy"}"
                decoding="async"${isAboveFold && idx === 0 ? ' fetchpriority="high"' : ""}
              />
            </span>`
          )
          .join("");

        return `
        <a class="index-item" href="#/film/${encodeURIComponent(film.slug)}" aria-label="Watch ${escapeHtml(film.title)}">
          <div class="index-triptych">
            ${framesHtml}
          </div>
          <div class="index-item-overlay">
            <h2 class="index-item-title">${escapeHtml(film.title)}</h2>
          </div>
        </a>`;
      })
      .join("");

    mainEl.innerHTML = `<section class="film-index" aria-label="Film Archive">${itemsHtml}</section>`;
  }

  function renderFilmDetail(slug) {
    const film = films.find((f) => f.slug === slug) || films[0];
    if (!film) return renderIndex("all");

    document.title = `${film.title} — SACAFILMS`;

    const metaLines = (film.notes || [])
      .map((line) => `<p class="film-meta-line">${escapeHtml(line)}</p>`)
      .join("");

    const switcherLinks = [
      `<a class="switcher-link" href="#/">All</a>`,
      ...films.map((item) => {
        const isCurrent = item.slug === film.slug;
        return `<a class="switcher-link${isCurrent ? " is-current" : ""}" href="#/film/${encodeURIComponent(item.slug)}"${isCurrent ? ' aria-current="page"' : ""}>${escapeHtml(item.title)}</a>`;
      })
    ].join("");

    mainEl.innerHTML = `
      <article class="film-detail">
        <header class="film-header">
          <h1 class="film-title">${escapeHtml(film.title)}</h1>
          <div class="film-meta">
            ${metaLines}
            <span class="film-meta-spec">${escapeHtml(film.duration)}${film.year ? " · " + escapeHtml(film.year) : ""}</span>
          </div>
        </header>

        <div class="video-stage is-poster" id="video-stage">
          <button
            type="button"
            class="video-poster-btn"
            id="video-poster-btn"
            aria-label="Play ${escapeHtml(film.title)}"
          >
            <img
              class="video-poster-img"
              src="${escapeHtml(film.thumb)}"
              alt="${escapeHtml(film.title)}"
            />
            <span class="play-triangle" aria-hidden="true">
              <svg viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20"></polygon></svg>
            </span>
          </button>
        </div>

        <div class="film-external-row">
          <a class="film-external-link" href="#/">← Back to all films</a>
          <a class="film-external-link" href="https://www.youtube.com/watch?v=${encodeURIComponent(film.youtubeId)}" target="_blank" rel="noopener noreferrer">Watch on YouTube ↗</a>
        </div>

        <nav class="project-switcher" aria-label="All films">
          ${switcherLinks}
        </nav>
      </article>
    `;

    const posterBtn = document.getElementById("video-poster-btn");
    const stage = document.getElementById("video-stage");
    if (posterBtn && stage) {
      posterBtn.addEventListener("click", () => {
        const iframe = document.createElement("iframe");
        iframe.className = "video-iframe";
        iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(film.youtubeId)}?autoplay=1&rel=0&modestbranding=1`;
        iframe.title = film.title;
        iframe.allow =
          "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        iframe.referrerPolicy = "strict-origin-when-cross-origin";
        iframe.allowFullscreen = true;
        stage.classList.remove("is-poster");
        stage.innerHTML = "";
        stage.appendChild(iframe);
      });
    }
  }

  function renderAbout() {
    document.title = "About — SACAFILMS";

    mainEl.innerHTML = `
      <section class="about-page">
        <div class="about-hero-frame about-hero-portrait">
          <img src="assets/about-andrew.jpg?v=3" alt="Andrew Saca" />
        </div>

        <h1 class="about-heading">SacaFilms</h1>

        <div class="about-column">
          <blockquote class="about-quote">
            "${escapeHtml(channel.quote)}"
            <cite>— ${escapeHtml(channel.quoteAuthor)}</cite>
          </blockquote>

          <p>
            SacaFilms is an independent filmmaker bringing together full-length edits,
            short films, and raw camcorder footy — filmed on a Canon GL2 tapeless rig and modern
            digital setups.
          </p>

          <p>
            Every film in the archive is pulled straight from the official
            <strong>@SacaFilms</strong> YouTube channel, collected in one clean screening room.
          </p>

          <h2 class="about-list-title about-camera-heading">THE CAMERA</h2>
          <div class="about-camera-wrap">
            <img src="assets/about-gl2-cutout.png?v=5" alt="Andrew's Canon GL2 with Fisheye" class="about-camera-img" />
          </div>
          <ul class="about-specs">
            <li>Canon GL2 MiniDV (Tapeless Powerplay)</li>
            <li>.3x Opteka Fisheye</li>
            <li>${films.length} Archived Films &amp; Edits (2024–2026)</li>
          </ul>

          <h2 class="about-list-title about-camera-heading">EDITING</h2>
          <ul class="about-specs">
            <li>DaVinci Resolve</li>
            <li>Adobe Premiere Pro</li>
          </ul>

          <div class="about-actions">
            <a href="#/contact" class="pill-btn">Say hi</a>
            <a href="${escapeHtml(channel.youtubeUrl)}" target="_blank" rel="noopener noreferrer" class="text-link">YouTube ↗</a>
            <a href="${escapeHtml(channel.instagramUrl)}" target="_blank" rel="noopener noreferrer" class="text-link">Instagram ↗</a>
          </div>
        </div>
      </section>
    `;
  }

  function renderContact() {
    document.title = "Contact — SACAFILMS";
    const targetEmail = channel.email || "andrewsacafilm@gmail.com";

    mainEl.innerHTML = `
      <section class="contact-page">
        <h1 class="contact-heading">Drop a line.</h1>

        <form
          class="contact-form"
          id="contact-form"
          action="https://formsubmit.co/${encodeURIComponent(targetEmail)}"
          method="POST"
          novalidate
        >
          <input type="text" name="_honey" style="display:none" tabindex="-1" autocomplete="off" />

          <div class="field-group">
            <span class="field-label">Name <span class="field-req">(required)</span></span>
            <div class="name-row">
              <div class="sub-field">
                <input class="form-input" type="text" id="first-name" name="firstName" required autocomplete="given-name" />
                <label class="sub-label" for="first-name">First Name</label>
              </div>
              <div class="sub-field">
                <input class="form-input" type="text" id="last-name" name="lastName" required autocomplete="family-name" />
                <label class="sub-label" for="last-name">Last Name</label>
              </div>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="email">Email Address <span class="field-req">(required)</span></label>
            <input class="form-input" type="email" id="email" name="email" required autocomplete="email" />
          </div>

          <div class="field-group">
            <label class="field-label" for="subject">Subject <span class="field-req">(required)</span></label>
            <input class="form-input" type="text" id="subject" name="subject" required />
          </div>

          <div class="field-group">
            <label class="field-label" for="message">Message <span class="field-req">(required)</span></label>
            <textarea class="form-textarea" id="message" name="message" required></textarea>
          </div>

          <div class="form-submit-row">
            <button type="submit" class="pill-btn" id="contact-submit-btn">SUBMIT</button>
          </div>

          <div class="form-status" id="form-status" role="status" aria-live="polite"></div>
        </form>

        <div class="contact-direct">
          <a href="mailto:${escapeHtml(targetEmail)}" class="text-link">${escapeHtml(targetEmail)}</a>
          <a href="${escapeHtml(channel.instagramUrl)}" target="_blank" rel="noopener noreferrer" class="text-link">Instagram @sacafilms ↗</a>
          <a href="${escapeHtml(channel.youtubeUrl)}" target="_blank" rel="noopener noreferrer" class="text-link">YouTube @SacaFilms ↗</a>
        </div>
      </section>
    `;

    const form = document.getElementById("contact-form");
    const statusEl = document.getElementById("form-status");
    const submitBtn = document.getElementById("contact-submit-btn");

    if (form && statusEl && submitBtn) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!form.checkValidity()) {
          statusEl.textContent = "Please fill in all required fields.";
          form.reportValidity();
          return;
        }

        const firstName = (form.elements.firstName.value || "").trim();
        const lastName = (form.elements.lastName.value || "").trim();
        const senderEmail = (form.elements.email.value || "").trim();
        const subjectVal = (form.elements.subject.value || "").trim();
        const messageVal = (form.elements.message.value || "").trim();
        const fullName = [firstName, lastName].filter(Boolean).join(" ");

        submitBtn.disabled = true;
        submitBtn.textContent = "SENDING...";
        statusEl.textContent = "";

        try {
          const resp = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(targetEmail)}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json"
            },
            body: JSON.stringify({
              name: fullName,
              email: senderEmail,
              subject: subjectVal,
              message: messageVal,
              _subject: `[SacaFilms Inquiry] ${subjectVal}`,
              _replyto: senderEmail,
              _template: "table"
            })
          });

          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || data.success === "false" || data.success === false) {
            throw new Error(data.message || "Unable to send right now.");
          }

          statusEl.textContent = `Thanks${firstName ? ", " + firstName : ""} — your message has been sent to SacaFilms!`;
          form.reset();
        } catch (err) {
          statusEl.innerHTML = `Couldn't send automatically (${escapeHtml(err.message || "network error")}). Email directly at <a href="mailto:${escapeHtml(targetEmail)}" class="text-link">${escapeHtml(targetEmail)}</a>.`;
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "SUBMIT";
        }
      });
    }
  }

  function renderCurrentRoute(immediate) {
    const route = parseRoute();
    if (!immediate && route.key === currentRouteKey) return;
    currentRouteKey = route.key;
    updateActiveNav(route);
    closeMobileDrawer();

    const mount = () => {
      if (route.view === "index") renderIndex(route.category);
      else if (route.view === "film") renderFilmDetail(route.slug);
      else if (route.view === "about") renderAbout();
      else if (route.view === "contact") renderContact();
      window.scrollTo({ top: 0, behavior: "instant" });
    };

    if (immediate) {
      mount();
      return;
    }

    mainEl.classList.add("is-fading");
    window.setTimeout(() => {
      mount();
      requestAnimationFrame(() => {
        mainEl.classList.remove("is-fading");
      });
    }, 170);
  }

  window.addEventListener("hashchange", () => renderCurrentRoute(false));

  // Keyboard shortcuts on film detail view (Escape returns home)
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (mobileDrawer && mobileDrawer.classList.contains("is-open")) {
        closeMobileDrawer();
      } else if (parseRoute().view === "film") {
        window.location.hash = "#/";
      }
    }
  });

  renderCurrentRoute(true);
})();
