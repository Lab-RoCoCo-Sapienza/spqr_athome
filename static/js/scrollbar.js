/* Interactive carousel scrollbar: drag the thumb, click the rail, use the
 * mouse wheel over it, or focus it and use ← → ↑ ↓ PageUp PageDown Home End.
 *
 *   const sb = RococoScrollbar.attach(barEl, trackEl, {
 *     step: () => px,               // one card (default: first child width + gap)
 *     virtualMax: () => px,         // full scroll range if cards render lazily
 *     ensureRenderedTo: (left) => {}, // render enough cards to reach `left`
 *     renderAll: () => {},          // render everything (used by End)
 *   });
 *   sb.update();                    // call after the track's content changes
 */
(function () {
  function gapOf(track) {
    const styles = window.getComputedStyle(track);
    return parseFloat(styles.columnGap || styles.gap || "16") || 16;
  }

  function attach(bar, track, opts) {
    if (!bar || !track) return { update() {} };
    opts = opts || {};
    const thumb = bar.querySelector(".carousel-scrollbar-thumb");
    if (!thumb) return { update() {} };

    if (!track.id) track.id = "carousel-track-" + Math.random().toString(36).slice(2, 8);
    bar.setAttribute("role", "scrollbar");
    bar.setAttribute("tabindex", "0");
    bar.setAttribute("aria-controls", track.id);
    bar.setAttribute("aria-orientation", "horizontal");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.removeAttribute("aria-hidden");

    const step =
      opts.step ||
      function () {
        const card = track.firstElementChild;
        if (!card) return track.clientWidth * 0.8;
        return card.getBoundingClientRect().width + gapOf(track);
      };
    const realMax = () => Math.max(0, track.scrollWidth - track.clientWidth);
    const maxScroll = () => (opts.virtualMax ? opts.virtualMax() : realMax());
    const ensure = (left) => {
      if (opts.ensureRenderedTo) opts.ensureRenderedTo(left);
    };

    function fraction() {
      const max = maxScroll();
      return max <= 0 ? 0 : Math.min(1, Math.max(0, track.scrollLeft / max));
    }

    function update() {
      const max = maxScroll();
      bar.hidden = max <= 0;
      if (max <= 0) return;
      const barW = bar.clientWidth;
      const thumbW = Math.max(36, Math.min(barW, (track.clientWidth / (max + track.clientWidth)) * barW));
      const frac = fraction();
      thumb.style.width = thumbW + "px";
      thumb.style.transform = "translateX(" + frac * (barW - thumbW) + "px)";
      bar.setAttribute("aria-valuenow", String(Math.round(frac * 100)));
    }

    function seekTo(frac, instant) {
      const target = Math.min(1, Math.max(0, frac)) * maxScroll();
      ensure(target);
      track.scrollTo({ left: target, behavior: instant ? "instant" : "smooth" });
      update();
    }

    function scrollByAmount(delta, instant) {
      ensure(track.scrollLeft + Math.max(0, delta));
      track.scrollBy({ left: delta, behavior: instant ? "instant" : "smooth" });
    }

    // —— Mouse / touch: drag the thumb or click anywhere on the rail ——
    let dragging = false;
    let grabOffset = 0;

    function fracFromPointer(clientX) {
      const rect = bar.getBoundingClientRect();
      const span = rect.width - thumb.getBoundingClientRect().width;
      return span <= 0 ? 0 : (clientX - rect.left - grabOffset) / span;
    }

    bar.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      bar.focus({ preventScroll: true });
      const t = thumb.getBoundingClientRect();
      const onThumb = e.clientX >= t.left && e.clientX <= t.right;
      // Keep the grab point under the pointer; on the rail, centre the thumb on it.
      grabOffset = onThumb ? e.clientX - t.left : t.width / 2;
      dragging = true;
      bar.classList.add("is-dragging");
      track.style.scrollSnapType = "none";
      bar.setPointerCapture(e.pointerId);
      seekTo(fracFromPointer(e.clientX), true);
    });

    bar.addEventListener("pointermove", (e) => {
      if (dragging) seekTo(fracFromPointer(e.clientX), true);
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      bar.classList.remove("is-dragging");
      track.style.scrollSnapType = "";
    }
    bar.addEventListener("pointerup", endDrag);
    bar.addEventListener("pointercancel", endDrag);
    bar.addEventListener("lostpointercapture", endDrag);

    // —— Mouse wheel over the bar scrolls the cards sideways ——
    bar.addEventListener(
      "wheel",
      (e) => {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!delta) return;
        e.preventDefault();
        scrollByAmount(delta, true);
      },
      { passive: false }
    );

    // —— Keyboard (on the bar, or on the focused track itself) ——
    function onKey(e) {
      const s = step();
      const page = Math.max(s, Math.floor(track.clientWidth / s) * s);
      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
          scrollByAmount(s);
          break;
        case "ArrowLeft":
        case "ArrowUp":
          scrollByAmount(-s);
          break;
        case "PageDown":
          scrollByAmount(page);
          break;
        case "PageUp":
          scrollByAmount(-page);
          break;
        case "Home":
          seekTo(0, false);
          break;
        case "End":
          if (opts.renderAll) opts.renderAll();
          seekTo(1, false);
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    }
    bar.addEventListener("keydown", onKey);
    track.addEventListener("keydown", (e) => {
      if (e.target === track) onKey(e);
    });

    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return { update: update };
  }

  window.RococoScrollbar = { attach: attach };
})();
