/* ============================================================================
   Desktop V2 — isolated polish layer (experimental preview, not live)

   Adds the brief's Group A / B / C fixes on top of the existing build without
   editing the compiled app bundle. It follows the same pattern the site
   already uses for nav.js and main-3.js: wait for the app to render, then
   adjust the DOM. Each numbered block is independent and idempotent, so a
   single change can be reverted on its own.

   Nothing here touches the scrolling architecture, the scroll-snap type, the
   section heights, the Hero or Contact typography, or anything mobile.
   ========================================================================== */
(function () {
  'use strict';

  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return [].slice.call((ctx || document).querySelectorAll(sel)); }
  function rootEl() { return document.getElementById('root'); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ==========================================================================
     A1 · keyboard scrolling
     The page scrolls inside #root (overflow:auto, snap: y mandatory) while
     body and html are overflow:hidden, so PageDown / arrows / Space / Home /
     End had no scrollable target and did nothing. A minimal handler drives
     the existing scroller; the snap behaviour itself is untouched.
     ========================================================================== */

  function isField(t) {
    if (!t || !t.tagName) return false;
    var tag = t.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'option') return true;
    if (t.isContentEditable) return true;
    return !!(t.closest && t.closest('[contenteditable="true"],[role="textbox"],[role="combobox"]'));
  }

  /* an open project lightbox is its own scroll context: leave the keys to it */
  function inOverlay(t) {
    if (t && t.closest && t.closest('.pf-lightbox,[role="dialog"]')) return true;
    var lb = $('.pf-lightbox');
    if (lb && lb.offsetParent !== null) return true;
    var modal = $('[aria-modal="true"]');
    return !!(modal && modal.offsetParent !== null);
  }

  function scrollByRoot(dy) {
    var r = rootEl();
    if (!r) return;
    r.scrollBy({ top: dy, behavior: RM.matches ? 'auto' : 'smooth' });
  }
  function scrollToRoot(y) {
    var r = rootEl();
    if (!r) return;
    r.scrollTo({ top: y, behavior: RM.matches ? 'auto' : 'smooth' });
  }

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var r = rootEl();
    if (!r) return;
    if (isField(e.target) || inOverlay(e.target)) return;

    var t = e.target;
    var onControl = !!(t && t.closest && t.closest('a[href],button,[role="button"],[role="link"]'));
    var page = (r.clientHeight || window.innerHeight) * 0.9;
    var done = true;

    switch (e.key) {
      case 'PageDown': scrollByRoot(page); break;
      case 'PageUp': scrollByRoot(-page); break;
      case 'ArrowDown': scrollByRoot(120); break;
      case 'ArrowUp': scrollByRoot(-120); break;
      case 'Home': scrollToRoot(0); break;
      case 'End': scrollToRoot(r.scrollHeight); break;
      case ' ':
      case 'Spacebar':
        /* Space activates a focused link or button; only scroll off-control */
        if (onControl) done = false;
        else scrollByRoot(e.shiftKey ? -page : page);
        break;
      default: done = false;
    }
    if (done) e.preventDefault();
  }, false);

  /* ==========================================================================
     A2 · the scroll container can take focus
     A scrollable region should be reachable and focusable; this also gives
     the browser its own native keyboard scrolling path.
     ========================================================================== */
  function focusableScroller() {
    var r = rootEl();
    if (!r || r.hasAttribute('tabindex')) return;
    r.setAttribute('tabindex', '0');
    r.setAttribute('role', 'region');
    r.setAttribute('aria-label', 'Page content');
  }

  /* ==========================================================================
     A5 · the preloader is decoration
     Its layers are masked artwork, never text, but marking it keeps assistive
     technology from announcing a loading region that is purely visual.
     ========================================================================== */
  function preloaderDecorative() {
    var pre = document.getElementById('pre');
    if (pre && !pre.hasAttribute('aria-hidden')) pre.setAttribute('aria-hidden', 'true');
  }

  /* ==========================================================================
     B1 · Latest Projects carousel: pause / play, hover and focus pause
     The carousel's own timer lives in nav.js; it exposes a small API on the
     wrapper (pause / resume / isPlaying / isTaken). This block only adds the
     control and the hover/focus behaviour.
     ========================================================================== */
  var PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.5 1.2 10 6l-7.5 4.8z" fill="currentColor"/></svg>';
  var PAUSE = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.6 1.4h2.3v9.2H2.6zM7.1 1.4h2.3v9.2H7.1z" fill="currentColor"/></svg>';

  function carouselControls() {
    var cav = $('#work .pf-cav');
    if (!cav || !cav.__cav || cav.dataset.pfControls === '1') return;
    var dots = cav.querySelector('.pf-cav-dots');
    if (!dots) return;
    cav.dataset.pfControls = '1';

    var api = cav.__cav;
    cav.setAttribute('role', 'group');
    cav.setAttribute('aria-roledescription', 'carousel');
    cav.setAttribute('aria-label', 'Cavilo campaign images');

    var btn = el('button', 'pf-cav-play');
    btn.type = 'button';
    dots.appendChild(btn);

    /* "wanted" is the visitor's intent for automatic movement; the pointer or
       the keyboard being inside the carousel holds it without changing that
       intent, so the button keeps meaning the same thing under the cursor. */
    var wanted = true;
    var held = false;

    function paint() {
      btn.innerHTML = wanted ? PAUSE : PLAY;
      btn.setAttribute('aria-label', wanted ? 'Pause automatic slide show' : 'Play automatic slide show');
      btn.setAttribute('aria-pressed', wanted ? 'false' : 'true');
      var list = $$('.pf-cav-dot', dots);
      for (var i = 0; i < list.length; i++) {
        if (list[i].classList.contains('on')) list[i].setAttribute('aria-current', 'true');
        else list[i].removeAttribute('aria-current');
      }
    }

    btn.addEventListener('click', function () {
      wanted = !wanted;
      if (wanted) api.resume(); else api.pause();
      paint();
    });

    function hold() {
      held = true;
      if (wanted && api.isPlaying()) api.pause();
      paint();
    }
    function release() {
      held = false;
      if (wanted && !api.isTaken()) api.resume();
      paint();
    }
    cav.addEventListener('pointerenter', hold);
    cav.addEventListener('pointerleave', release);
    cav.addEventListener('focusin', hold);
    cav.addEventListener('focusout', function (e) {
      if (!cav.contains(e.relatedTarget)) release();
    });

    /* touching the carousel takes over from the automatic movement for good,
       exactly as it did before this control existed, so the button offers to
       start the show again rather than claiming it is still running */
    cav.addEventListener('pointerdown', function () {
      wanted = false;
      setTimeout(paint, 0);
    }, true);

    paint();
    /* the show only arms once the section is in front of the visitor, so the
       label is refreshed when that happens */
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (es) {
        for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { setTimeout(paint, 2600); }
      }, { threshold: 0.2 });
      io.observe(cav);
    }
    window.addEventListener('resize', paint);
  }

  /* ==========================================================================
     B5 · Contact, step 1: Next Step is disabled until something is chosen
     The panel really is multi-select ("Choose one or more"), so the wording
     stays; the button now waits for at least one tile. Steps 2–4 keep their
     existing validation. Tiles also report their state to assistive tech.
     ========================================================================== */
  function contactGate() {
    var right = $('.pf-c2-right');
    if (!right) return;
    var busy = false;

    function paint() {
      if (busy) return;
      busy = true;
      var tiles = $('.pf-c2-tiles', right);
      var next = $('.pf-c2-next', right);
      var step = $('.pf-c2-step', right);
      var onStep1 = /step\s*1/i.test(step ? step.textContent : '');
      var chosen = !!(tiles && tiles.querySelector('.pf-c2-tile.is-on'));
      if (next) {
        var lock = onStep1 && !chosen;
        if (next.disabled !== lock) next.disabled = lock;
        next.setAttribute('aria-disabled', lock ? 'true' : 'false');
      }
      if (tiles) {
        $$('.pf-c2-tile', tiles).forEach(function (t) {
          var on = t.classList.contains('is-on');
          if (t.getAttribute('aria-pressed') !== (on ? 'true' : 'false')) {
            t.setAttribute('aria-pressed', on ? 'true' : 'false');
          }
        });
      }
      busy = false;
    }

    if (!right.dataset.pfGate) {
      right.dataset.pfGate = '1';
      right.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.pf-c2-tile,.pf-c2-next,.pf-c2-back')) setTimeout(paint, 0);
      });
      if (window.MutationObserver) {
        new MutationObserver(paint).observe(right, { subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] });
      }
    }
    paint();
  }

  /* ==========================================================================
     C3 · Footer: the date follows the calendar, plus a way back to the top
     ========================================================================== */
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];

  function footer() {
    var f = $('footer.file-closing');
    if (!f || f.dataset.pfFooter === '1') return;
    f.dataset.pfFooter = '1';

    var now = new Date();
    var stamp = MONTHS[now.getMonth()] + ' ' + now.getFullYear();
    var text = f.textContent.replace(/\s+/g, ' ').trim();
    /* swap only the trailing "Month YYYY." stamp, keep the sentence around it */
    f.textContent = /([A-Z][a-z]+)\s+(\d{4})\.?\s*$/.test(text)
      ? text.replace(/([A-Z][a-z]+)\s+(\d{4})\.?\s*$/, stamp + '.')
      : text + ' ' + stamp + '.';
  }

  /* ==========================================================================
     C3b · Back to top: a dedicated button at the bottom-right of Contact
     The inline text link beside the credit is gone; this is its own control,
     48x48, inset 28px from the panel's right and bottom edges.
     ========================================================================== */
  var ARROW_UP = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V6M6.4 11.2 12 5.6l5.6 5.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function backToTop() {
    /* the section, not the panel: the panel runs past the section's bottom edge,
       so anchoring to the section keeps the control on screen when Contact snaps in */
    var panel = $('#contact') || $('.pf-c2-panel');
    if (!panel || panel.dataset.pfTop === '1') return;
    panel.dataset.pfTop = '1';

    var b = el('button', 'pf-top-btn');
    b.type = 'button';
    b.setAttribute('aria-label', 'Back to top');
    b.setAttribute('title', 'Back to top');
    b.innerHTML = ARROW_UP;
    b.addEventListener('click', function () {
      var hero = document.getElementById('hero');
      if (!hero) return;
      hero.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'start' });
      var h = document.querySelector('.pf-nav-link[href="#hero"]');
      if (h) {
        $$('.pf-nav-link').forEach(function (a) { a.classList.toggle('is-active', a === h); });
      }
    });
    panel.appendChild(b);

    /* the contact panel is drawn inside a scaled wrapper, so a 48px control
       would render larger than 48 screen pixels; size it against the scale
       that is actually in force so it reads as 48x48 with a 28px inset */
    function fit() {
      var r = b.getBoundingClientRect();
      var cssW = parseFloat(getComputedStyle(b).width) || 48;
      var s = cssW ? r.width / cssW : 1;
      if (!s || Math.abs(s - 1) < 0.01) return;
      b.style.width = Math.round(48 / s) + 'px';
      b.style.height = Math.round(48 / s) + 'px';
      b.style.right = Math.round(28 / s) + 'px';
      b.style.bottom = Math.round(28 / s) + 'px';
      var svg = b.querySelector('svg');
      if (svg) { svg.style.width = Math.round(20 / s) + 'px'; svg.style.height = Math.round(20 / s) + 'px'; }
    }
    requestAnimationFrame(fit);
    window.addEventListener('resize', function () { setTimeout(fit, 120); });
  }

  /* ==========================================================================
     apply: the patches that need the app to have rendered
     ========================================================================== */
  function apply() {
    focusableScroller();
    preloaderDecorative();
    carouselControls();
    contactGate();
    footer();
    backToTop();
  }

  var n = 0;
  var iv = setInterval(function () { apply(); if (++n > 60) clearInterval(iv); }, 300);
  if (document.readyState !== 'loading') apply(); else document.addEventListener('DOMContentLoaded', apply);
  window.addEventListener('load', apply);
})();
