/* Houston places directory: filters, card grid and the Leaflet map.
   Pattern adapted from the Directory theme's category-2 page (list beside a map,
   markers that highlight with their cards). Vanilla JS; works from file:// too. */
(function () {
  'use strict';
  var U = window.PLACES_UI;
  if (!U) return;
  var PLACES = U.PLACES, esc = U.esc;

  var elCards = document.getElementById('pl-cards');
  var IMG = elCards.getAttribute('data-img-base') || '../assets/img/places/';
  var elChips = document.getElementById('pl-chips');
  var elHood = document.getElementById('pl-hood');
  var elTag = document.getElementById('pl-tag');
  var elSearch = document.getElementById('pl-search');
  var elSort = document.getElementById('pl-sort');
  var elCount = document.getElementById('pl-count');
  var elClear = document.getElementById('pl-clear');
  var elSplit = document.getElementById('pl-split');
  var elBar = document.getElementById('pl-filterbar');
  var HOVER = window.matchMedia('(hover: hover)').matches;
  var WIDE = window.matchMedia('(min-width: 992px)');

  /* ---------- option lists from the data ---------- */
  var HOODS = {}, TAGS = {}, CATS_PRESENT = {};
  PLACES.forEach(function (p) {
    if (p.neighborhood) HOODS[U.slug(p.neighborhood)] = p.neighborhood;
    (p.tags || []).forEach(function (t) { TAGS[U.slug(t)] = t; });
    var s = U.cat(p.category).slug; CATS_PRESENT[s] = (CATS_PRESENT[s] || 0) + 1;
  });
  function fillSelect(el, map) {
    Object.keys(map).sort(function (a, b) { return map[a].localeCompare(map[b]); }).forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = map[k].toLowerCase(); el.appendChild(o);
    });
  }
  fillSelect(elHood, HOODS);
  fillSelect(elTag, TAGS);
  if (!Object.keys(TAGS).length) elTag.closest('.pl-field').hidden = true;

  /* ---------- state <-> URL hash ---------- */
  var state = { cats: [], hood: '', tag: '', q: '', sort: 'rating', view: 'list' };
  function readHash() {
    var h = {};
    location.hash.replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i > 0) h[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
    });
    state.cats = (h.cat || '').split(',').filter(function (s) { return CATS_PRESENT[s]; });
    state.hood = HOODS[h.hood] ? h.hood : '';
    state.tag = TAGS[h.tag] ? h.tag : '';
    state.q = h.q || '';
    state.sort = ['rating', 'name', 'hood'].indexOf(h.sort) >= 0 ? h.sort : 'rating';
    state.view = h.view === 'map' ? 'map' : 'list';
  }
  function writeHash() {
    var parts = [];
    if (state.cats.length) parts.push('cat=' + state.cats.join(','));
    if (state.hood) parts.push('hood=' + state.hood);
    if (state.tag) parts.push('tag=' + state.tag);
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.sort !== 'rating') parts.push('sort=' + state.sort);
    if (state.view === 'map') parts.push('view=map');
    var h = parts.length ? '#' + parts.join('&') : '';
    if (h !== location.hash) history.replaceState(null, '', location.pathname + location.search + h);
  }
  function filtersActive() { return state.cats.length || state.hood || state.tag || state.q; }

  /* ---------- filtering ---------- */
  function matches(p) {
    if (state.cats.length && state.cats.indexOf(U.cat(p.category).slug) < 0) return false;
    if (state.hood && U.slug(p.neighborhood || '') !== state.hood) return false;
    if (state.tag && !(p.tags || []).some(function (t) { return U.slug(t) === state.tag; })) return false;
    if (state.q) {
      var hay = U.fold([p.name, p.kind, p.neighborhood, p.category, p.goTo, p.take, (p.tags || []).join(' ')].join(' '));
      var words = U.fold(state.q).split(/\s+/).filter(Boolean);
      if (!words.every(function (w) { return hay.indexOf(w) >= 0; })) return false;
    }
    return true;
  }
  function sorted(list) {
    var by = {
      rating: function (a, b) { return (b.rating || 0) - (a.rating || 0) || (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || a.name.localeCompare(b.name); },
      name: function (a, b) { return a.name.replace(/^the /i, '').localeCompare(b.name.replace(/^the /i, '')); },
      hood: function (a, b) { return (a.neighborhood || '').localeCompare(b.neighborhood || '') || a.name.localeCompare(b.name); }
    }[state.sort];
    return list.slice().sort(by);
  }

  /* ---------- chips ---------- */
  function renderChips() {
    var html = '<li class="nav-item"><button class="pl-chip isotope-nav' + (state.cats.length ? '' : ' active') + '" type="button" data-cat="" aria-pressed="' + !state.cats.length + '">all</button></li>';
    U.CATEGORIES.forEach(function (c) {
      if (!CATS_PRESENT[c.slug]) return;
      var on = state.cats.indexOf(c.slug) >= 0;
      html += '<li class="nav-item"><button class="pl-chip isotope-nav' + (on ? ' active' : '') + '" type="button" data-cat="' + c.slug + '" aria-pressed="' + on + '">' +
        '<span class="pl-dot" data-cat="' + c.slug + '"></span>' + esc(c.label) + '<span class="pl-chip__n">' + CATS_PRESENT[c.slug] + '</span></button></li>';
    });
    elChips.innerHTML = html;
  }
  elChips.addEventListener('click', function (e) {
    var b = e.target.closest('.pl-chip'); if (!b) return;
    var s = b.getAttribute('data-cat');
    if (!s) state.cats = [];
    else if (state.cats.indexOf(s) >= 0) state.cats = state.cats.filter(function (x) { return x !== s; });
    else state.cats = state.cats.concat(s);
    update(true);
  });

  /* ---------- map ---------- */
  // One marker per location (chains can have several), grouped into clusters where pins crowd.
  var map = null, layer = null, markers = {}, closeTimer = null, pinned = null;
  function clusterIcon(cluster) {
    var n = cluster.getChildCount();
    return L.divIcon({ html: '<span>' + n + '</span>', className: 'pl-cluster' + (n >= 10 ? ' pl-cluster--lg' : ''), iconSize: [36, 36] });
  }
  function initMap() {
    if (!window.L) { document.getElementById('pl-map').innerHTML = '<p class="p-4 text-body-secondary">The map could not load.</p>'; return; }
    map = L.map('pl-map', { scrollWheelZoom: false, zoomControl: false, zoomSnap: 0.25, maxZoom: 19, center: [29.76, -95.39], zoom: 11 });
    L.control.zoom({ position: 'topright' }).addTo(map);
    map.once('focus', function () { map.scrollWheelZoom.enable(); });
    map.on('click', function () { pinned = null; map.closePopup(); });
    layer = L.markerClusterGroup
      ? L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 36, spiderfyOnMaxZoom: true, disableClusteringAtZoom: 16, iconCreateFunction: clusterIcon })
      : L.layerGroup();
    layer.addTo(map);

    PLACES.forEach(function (p) {
      markers[p.id] = U.locs(p).map(function (loc) {
        var m = L.marker([loc.lat, loc.lng], { icon: U.markerIcon(p), title: p.name + (loc.label ? ' (' + loc.label + ')' : ''), alt: p.name, riseOnHover: true, keyboard: true });
        m.bindPopup(U.popup(p, IMG, loc), { className: 'pl-popup', maxWidth: 280, minWidth: 260, autoPanPadding: [24, 24], closeButton: !HOVER });
        m.on('mouseover', function () { if (!pinned) { clearTimeout(closeTimer); m.openPopup(); } hot(p.id, true); });
        m.on('mouseout', function () { hot(p.id, false); if (!pinned) scheduleClose(); });
        m.on('click', function (e) {
          var href = U.detailUrl(p);
          // Mouse users: click goes to the detail page when there is one. Touch users: first tap shows the popup.
          if (HOVER && href && !(e.originalEvent && e.originalEvent.type === 'keypress')) { location.href = href; return; }
          pinned = p.id; m.openPopup();
        });
        m.on('popupopen', function (ev) {
          var el = ev.popup.getElement();
          el.addEventListener('mouseenter', function () { clearTimeout(closeTimer); });
          el.addEventListener('mouseleave', function () { if (!pinned) scheduleClose(); });
        });
        return m;
      });
    });
  }
  function scheduleClose() { clearTimeout(closeTimer); closeTimer = setTimeout(function () { if (!pinned) map.closePopup(); }, 300); }
  function hot(id, on) {
    (markers[id] || []).forEach(function (m) {
      var shown = layer && layer.getVisibleParent ? layer.getVisibleParent(m) : m;
      if (shown && shown !== m && shown.getElement && shown.getElement()) shown.getElement().classList.toggle('is-hot', on);
      if (m.getElement()) { m.getElement().classList.toggle('is-hot', on); m.setZIndexOffset(on ? 1000 : 0); }
    });
    var card = elCards.querySelector('.pl-card[data-id="' + CSS.escape(id) + '"]');
    if (card) card.classList.toggle('is-hot', on);
  }
  // Fit to the bulk of the list: a far-off place (Galveston) shouldn't shrink Houston to a dot.
  function fitPoints(list) {
    var pts = [];
    list.forEach(function (p) { U.locs(p).forEach(function (l) { pts.push([l.lat, l.lng]); }); });
    if (!pts.length) return;
    var lats = pts.map(function (q) { return q[0]; }).sort(), lngs = pts.map(function (q) { return q[1]; }).sort();
    var mid = { lat: lats[lats.length >> 1], lng: lngs[lngs.length >> 1] };
    var core = pts.filter(function (q) { return U.distanceKm(mid, { lat: q[0], lng: q[1] }) < 35; });
    return core.length ? core : pts;
  }
  function syncMarkers(list, refit) {
    if (!map) return;
    var keep = [];
    list.forEach(function (p) { keep = keep.concat(markers[p.id] || []); });
    layer.clearLayers();
    if (layer.addLayers) layer.addLayers(keep); else keep.forEach(function (m) { layer.addLayer(m); });
    if (refit) {
      var pts = fitPoints(list);
      if (pts) map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 14.5, animate: false });
    }
  }
  function locate(id) {
    var m = (markers[id] || [])[0];
    if (!m) return;
    if (!WIDE.matches) setView('map');
    pinned = id;
    var open = function () { m.openPopup(); };
    if (layer.zoomToShowLayer) layer.zoomToShowLayer(m, open); else { map.setView(m.getLatLng(), Math.max(map.getZoom(), 14)); open(); }
  }

  /* ---------- cards ---------- */
  function renderCards(list) {
    if (!list.length) {
      elCards.innerHTML = '<div class="col-12"><div class="pl-empty"><p class="mb-3">Nothing matches these filters.</p><button class="btn btn-sm btn-dark" type="button" data-clear>clear filters</button></div></div>';
      return;
    }
    elCards.innerHTML = list.map(function (p) { return U.card(p, IMG); }).join('');
  }
  elCards.addEventListener('mouseover', function (e) {
    var c = e.target.closest('.pl-card'); if (c && !c.contains(e.relatedTarget)) hot(c.getAttribute('data-id'), true);
  });
  elCards.addEventListener('mouseout', function (e) {
    var c = e.target.closest('.pl-card'); if (c && !c.contains(e.relatedTarget)) hot(c.getAttribute('data-id'), false);
  });
  elCards.addEventListener('focusin', function (e) { var c = e.target.closest('.pl-card'); if (c) hot(c.getAttribute('data-id'), true); });
  elCards.addEventListener('focusout', function (e) { var c = e.target.closest('.pl-card'); if (c) hot(c.getAttribute('data-id'), false); });
  elCards.addEventListener('click', function (e) {
    var b = e.target.closest('[data-locate]'); if (b) { locate(b.getAttribute('data-locate')); return; }
    if (e.target.closest('[data-clear]')) clearAll();
  });

  /* ---------- controls ---------- */
  elHood.addEventListener('change', function () { state.hood = elHood.value; update(true); });
  elTag.addEventListener('change', function () { state.tag = elTag.value; update(true); });
  elSort.addEventListener('change', function () { state.sort = elSort.value; update(false); });
  var qTimer;
  elSearch.addEventListener('input', function () { clearTimeout(qTimer); qTimer = setTimeout(function () { state.q = elSearch.value.trim(); update(true); }, 150); });
  function clearAll() { state.cats = []; state.hood = ''; state.tag = ''; state.q = ''; elSearch.value = ''; update(true); }
  elClear.addEventListener('click', function (e) { e.preventDefault(); clearAll(); });

  /* list / map toggle (phones and tablets) */
  var viewBtns = document.querySelectorAll('[data-view]');
  function setView(v) {
    state.view = v; elSplit.setAttribute('data-view', v);
    Array.prototype.forEach.call(viewBtns, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
    if (map) setTimeout(function () { map.invalidateSize(); if (v === 'map' && !pinned) syncMarkers(PLACES.filter(matches), true); }, 0);
    writeHash();
  }
  var elFT = document.getElementById('pl-filters-toggle');
  elFT.addEventListener('click', function () {
    var open = !elBar.classList.contains('is-open');
    elBar.classList.toggle('is-open', open); elFT.setAttribute('aria-expanded', String(open));
  });
  Array.prototype.forEach.call(viewBtns, function (b) { b.addEventListener('click', function () { setView(b.getAttribute('data-view')); }); });

  /* ---------- render ---------- */
  function update(refit) {
    var list = sorted(PLACES.filter(matches));
    renderChips();
    elHood.value = state.hood; elTag.value = state.tag; elSort.value = state.sort;
    if (document.activeElement !== elSearch) elSearch.value = state.q;
    renderCards(list);
    syncMarkers(list, refit);
    elCount.textContent = list.length + (list.length === 1 ? ' place' : ' places');
    elClear.hidden = !filtersActive();
    document.getElementById('pl-filters-toggle').classList.toggle('has-active', !!(state.hood || state.tag || state.q));
    writeHash();
  }
  function renderStats() {
    var hoods = Object.keys(HOODS).length;
    var upd = U.UPDATED ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(U.UPDATED + 'T12:00:00')) : null;
    document.getElementById('pl-stats').textContent = [PLACES.length + ' places', hoods + ' neighborhoods', upd ? 'updated ' + upd : null].filter(Boolean).join(' · ');
    if (U.SAMPLE) document.getElementById('pl-sample').hidden = false;
  }

  /* Sticky offsets: the map column and filter bar sit under the fixed nav. */
  function sizeBar() {
    var navH = U.navHeight(), st = document.documentElement.style;
    st.setProperty('--pl-nav-h', navH + 'px');
    st.setProperty('--pl-stick', (navH + elBar.offsetHeight) + 'px');
    if (map) map.invalidateSize();
  }
  if ('ResizeObserver' in window) new ResizeObserver(sizeBar).observe(elBar);
  window.addEventListener('resize', sizeBar);
  window.addEventListener('hashchange', function () { readHash(); setView(state.view); update(true); });

  /* ---------- init ---------- */
  readHash();
  renderStats();
  sizeBar();
  initMap();
  setView(state.view);
  update(true);
  // Tiles go on after the first fit, so none are swapped out while the theme's preloader is still counting images.
  if (map) U.tileLayer().addTo(map);
  window.addEventListener('load', sizeBar);

  /* A shared, filtered link should open on the results, not on the full-page hero. */
  if (/^#\S/.test(location.hash)) {
    window.addEventListener('load', function () {
      setTimeout(function () { window.scrollTo(0, elBar.offsetTop - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--pl-nav-h'), 10) || 0)); }, 50);
    });
  }
})();
