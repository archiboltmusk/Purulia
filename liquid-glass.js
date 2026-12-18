/* Progressive Liquid Glass interactions for Parishkar (zero dependencies).
 * - Sliding glass active-tab lens in .pk-tabs
 * - Scroll-compressed .k-nav.lg-compact
 * - Offline pending_reports_v2 count dot on the Report tab
 * - Quick-filter glass chip strip synced to #k-layer-select
 * - Lightweight mobile modal grabber swipe-down to dismiss
 */
(function () {
  'use strict';

  var prefersReducedMotion = function () {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  /* 1. Sliding glass lens inside .pk-tabs */
  function initTabLens() {
    var nav = document.querySelector('.pk-tabs');
    if (!nav) return;
    var tabs = Array.prototype.slice.call(nav.querySelectorAll('.pk-tab'));
    if (!tabs.length) return;

    var lens = nav.querySelector('.pk-tab-lens');
    if (!lens) {
      lens = document.createElement('span');
      lens.className = 'pk-tab-lens';
      lens.setAttribute('aria-hidden', 'true');
      nav.insertBefore(lens, nav.firstChild);
    }

    function placeLens(target) {
      if (!target || window.innerWidth >= 768) {
        lens.style.opacity = '0';
        return;
      }
      if (target.classList.contains('pk-tab-report')) {
        lens.style.opacity = '0';
        return;
      }
      var navRect = nav.getBoundingClientRect();
      var rect = target.getBoundingClientRect();
      if (!rect.width) return;
      lens.style.width = rect.width + 'px';
      lens.style.transform = 'translateX(' + (rect.left - navRect.left) + 'px)';
      lens.style.opacity = '1';
    }

    function currentTab() {
      return nav.querySelector('.pk-tab[aria-current="page"]') || nav.querySelector('.pk-tab.is-active') || tabs[0];
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        if (!prefersReducedMotion() && navigator.vibrate) {
          try { navigator.vibrate(10); } catch (_) {}
        }
        placeLens(tab);
      });
    });

    window.addEventListener('resize', function () {
      placeLens(currentTab());
    }, { passive: true });

    requestAnimationFrame(function () { placeLens(currentTab()); });
  }

  /* 2. Dynamic scroll-aware .k-nav compression */
  function initScrollNav() {
    var nav = document.querySelector('.k-nav');
    if (!nav) return;
    var ticking = false;
    function update() {
      ticking = false;
      nav.classList.toggle('lg-compact', window.scrollY > 48);
    }
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  /* 3. Offline pending queue badge on the Report tab */
  function initPendingBadge() {
    var reportBtn = document.querySelector('.pk-tab-report');
    if (!reportBtn) return;

    function renderCount(n) {
      var dot = reportBtn.querySelector('.pk-pending-dot');
      if (n > 0) {
        if (!dot) {
          dot = document.createElement('span');
          dot.className = 'pk-pending-dot';
          dot.setAttribute('aria-label', n + ' pending offline');
          reportBtn.appendChild(dot);
        }
        dot.textContent = n > 9 ? '9+' : String(n);
      } else if (dot) {
        dot.remove();
      }
    }

    function refresh() {
      if (!window.idbKeyval || typeof window.idbKeyval.get !== 'function') return;
      window.idbKeyval.get('pending_reports_v2').then(function (list) {
        renderCount(Array.isArray(list) ? list.length : 0);
      }).catch(function () {});
    }

    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    window.addEventListener('focus', refresh);
    setTimeout(refresh, 1200);
  }

  /* 4. Quick-filter glass chip strip synced to #k-layer-select */
  function initChipStrip() {
    var select = document.getElementById('k-layer-select');
    var nav = document.querySelector('.k-nav');
    if (!select || !nav || document.querySelector('.lg-chip-strip')) return;

    var options = Array.prototype.map.call(select.options || [], function (o) { return o.value; });
    var defs = [
      { label: 'All Reports', value: 'reports' },
      { label: 'Demands', value: 'demands' },
      { label: 'Schools', value: 'schools' },
      { label: 'Unspent Money', value: 'money-unspent' },
      { label: 'MPLADS', value: 'money-mplads' }
    ].filter(function (d) { return options.indexOf(d.value) !== -1; });

    if (defs.length < 2) return;

    var strip = document.createElement('div');
    strip.className = 'lg-chip-strip';
    strip.setAttribute('role', 'tablist');
    strip.setAttribute('aria-label', 'Quick map filters');

    function syncActive() {
      var val = select.value;
      strip.querySelectorAll('.lg-chip').forEach(function (btn) {
        var active = btn.getAttribute('data-layer') === val;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    defs.forEach(function (d) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lg-chip';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('data-layer', d.value);
      btn.textContent = d.label;
      btn.addEventListener('click', function () {
        select.value = d.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        syncActive();
      });
      strip.appendChild(btn);
    });

    nav.insertAdjacentElement('afterend', strip);
    select.addEventListener('change', syncActive);
    syncActive();
  }

  /* 5. Lightweight mobile swipe-down dismissal on glass modal sheets */
  function initSheetSwipe() {
    var startY = null;
    var activeCard = null;
    document.addEventListener('touchstart', function (e) {
      if (window.innerWidth >= 768) return;
      var card = e.target.closest && e.target.closest('.k-modal-card, .k-modal-sheet');
      if (!card || card.scrollTop > 4) return;
      startY = e.touches[0].clientY;
      activeCard = card;
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!activeCard || startY === null) return;
      var dy = e.touches[0].clientY - startY;
      if (dy > 0) {
        activeCard.style.transform = 'translateY(' + Math.min(dy, 220) + 'px)';
      }
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (!activeCard || startY === null) return;
      var dy = (e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : startY) - startY;
      var card = activeCard;
      activeCard = null;
      startY = null;
      card.style.transform = '';
      if (dy > 110) {
        var modal = card.closest('.k-modal');
        var closeBtn = modal && modal.querySelector('.k-modal-close, [data-close], [aria-label="Close"]');
        if (closeBtn) closeBtn.click();
      }
    }, { passive: true });
  }

  function boot() {
    initTabLens();
    initScrollNav();
    initPendingBadge();
    initChipStrip();
    initSheetSwipe();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
