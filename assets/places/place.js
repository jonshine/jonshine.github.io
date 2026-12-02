/* Houston places: detail page (place.html?id=<id>), adapted from the Directory
   theme's detail-rooms.html: hero, my take, what to order, sidebar with map and
   links, and nearby favorites in place of "you may also like". */
(function () {
  'use strict';
  var U = window.PLACES_UI;
  if (!U) return;
  var esc = U.esc, icon = U.icon;
  var IMG = '../assets/img/places/';

  var id = (/[?&]id=([^&#]+)/.exec(location.search) || [])[1];
  id = id ? decodeURIComponent(id) : '';
  var p = U.PLACES.filter(function (x) { return x.id === id; })[0];

  var elHero = document.getElementById('pd-hero');
  var elMain = document.getElementById('pd-main');
  var elSide = document.getElementById('pd-side');

  if (!p) {
    elHero.innerHTML = '<div class="container pd-hero__inner pd-hero__inner--plain"><h1 class="display-5 text-black">Place not found</h1>' +
      '<p class="fs-9">That link may be out of date. <a class="pl-textlink" href="places.html">See all places &rarr;</a></p></div>';
    elHero.classList.add('pd-hero--plain');
    return;
  }

  var c = U.cat(p.category);
  var d = p.detail || {};
  document.title = p.name + ' | Houston Places | Jon Carrasco';
  var meta = document.querySelector('meta[name="description"]');
  if (meta && p.take) meta.setAttribute('content', p.take);

  /* ---------- hero ---------- */
  elHero.setAttribute('data-cat', c.slug);
  elHero.innerHTML =
    '<div class="pd-hero__media">' + U.tile(p, IMG, 'pd-hero__tile') + '</div>' +
    '<div class="container pd-hero__inner">' +
      '<nav class="pd-crumbs text-uppercase ls fs-10" aria-label="Breadcrumb"><a href="places.html">houston places</a><span aria-hidden="true">/</span>' +
        '<a href="places.html#cat=' + c.slug + '">' + esc(c.label) + '</a></nav>' +
      '<h4 class="text-uppercase fw-normal ls text-black bg-white p-1 rounded d-inline-block mt-3">' + esc(p.kind) + '</h4>' +
      '<h1 class="text-white display-4 fs-4 fs-sm-3 pd-hero__title"><span class="text-decoration-underline">' + esc(p.name) + '</span></h1>' +
      '<div class="pd-hero__meta">' +
        '<span>' + icon('location-dot') + ' ' + esc(p.neighborhood) + '</span>' +
        (p.rating != null ? '<span>' + U.stars(p.rating) + '</span>' : '') +
        (p.price ? '<span>' + U.price(p.price) + '</span>' : '') +
        (p.fav ? '<span class="pd-hero__fav">' + icon('heart') + ' top pick</span>' : '') +
      '</div>' +
    '</div>';

  /* ---------- main column ---------- */
  function list(items) { return '<ul class="pd-list">' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'; }
  var html = '';
  html += '<div class="pd-block"><h2 class="pd-h">my take</h2>';
  if (p.take) html += '<p class="pd-lede">' + esc(p.take) + '</p>';
  (d.body || []).forEach(function (para) { html += '<p class="pd-body">' + esc(para) + '</p>'; });
  html += '</div>';
  if (d.order && d.order.length) html += '<div class="pd-block"><h2 class="pd-h">' + esc(c.verb) + '</h2>' + list(d.order) + '</div>';
  else if (p.goTo) html += '<div class="pd-block"><h2 class="pd-h">' + esc(c.verb) + '</h2>' + list([p.goTo]) + '</div>';
  if (d.tips && d.tips.length) html += '<div class="pd-block"><h2 class="pd-h">good to know</h2>' + list(d.tips) + '</div>';
  if (d.gallery && d.gallery.length) {
    html += '<div class="pd-block"><h2 class="pd-h">photos</h2><div class="pd-gallery">' +
      d.gallery.map(function (f) {
        return '<a class="pd-gallery__item" href="' + esc(IMG + f) + '" target="_blank" rel="noopener"><img src="' + esc(IMG + f) + '" alt="" loading="lazy" decoding="async" width="800" height="600" /></a>';
      }).join('') + '</div></div>';
  }
  if (U.SAMPLE) html += '<p class="pl-sample fs-10">Sample entry. The text on this page is a placeholder.</p>';
  html += '<p class="mt-5 mb-0"><a class="pl-textlink" href="places.html">' + '&larr; all places</a></p>';
  elMain.setAttribute('data-cat', c.slug);
  elMain.innerHTML = html;

  /* ---------- sidebar (the Directory booking card, repurposed) ---------- */
  var web = U.safeUrl(p.website), res = U.safeUrl(p.reserve);
  var tags = (p.tags || []).map(function (t) { return '<a class="pd-tag" href="places.html#tag=' + U.slug(t) + '">' + esc(t) + '</a>'; }).join('');
  elSide.innerHTML =
    '<div class="pd-card">' +
      '<div class="pd-map" id="pd-map" role="region" aria-label="Map showing ' + esc(p.name) + '"></div>' +
      '<div class="pd-card__body">' +
        U.locs(p).map(function (l) {
          return '<p class="pd-addr">' + icon('location-dot') + '<span>' + (l.label ? '<strong>' + esc(l.label) + '</strong><br>' : '') + esc(l.address) +
            (U.locs(p).length > 1 ? '<br><a class="pl-textlink pl-textlink--muted" href="' + U.directionsUrl(p, l) + '" target="_blank" rel="noopener">directions</a>' : '') + '</span></p>';
        }).join('') +
        '<a class="btn btn-dark w-100 mb-2" href="' + U.directionsUrl(p) + '" target="_blank" rel="noopener">' + icon('diamond-turn-right', 'me-2') + 'directions</a>' +
        (res ? '<a class="btn btn-outline-dark w-100 mb-2" href="' + esc(res) + '" target="_blank" rel="noopener">' + icon('calendar-check', 'me-2') + 'reservations</a>' : '') +
        (web ? '<a class="btn btn-outline-dark w-100" href="' + esc(web) + '" target="_blank" rel="noopener">' + icon('globe', 'me-2') + 'website</a>' : '') +
        (tags ? '<div class="pd-tags"><span class="pl-field__label text-uppercase ls fs-10 d-block mb-2">good for</span>' + tags + '</div>' : '') +
      '</div>' +
    '</div>';

  if (window.L) {
    // Set the view before adding tiles, so no tiles get swapped out while the page is still loading.
    var pts = U.locs(p).map(function (l) { return [l.lat, l.lng]; });
    var map = L.map('pd-map', { scrollWheelZoom: false, zoomControl: true, dragging: !L.Browser.mobile, zoomSnap: 0.25 });
    if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30], animate: false }); else map.setView(pts[0], 15, { animate: false });
    U.tileLayer().addTo(map);
    map.once('focus', function () { map.scrollWheelZoom.enable(); });
    pts.forEach(function (pt) { L.marker(pt, { icon: U.markerIcon(p), title: p.name, alt: p.name, interactive: false }).addTo(map); });
  }

  /* ---------- nearby favorites ---------- */
  var near = U.PLACES.filter(function (x) { return x.id !== p.id; })
    .map(function (x) { return { p: x, km: U.distanceKm(p, x) }; })
    .sort(function (a, b) { return a.km - b.km; }).slice(0, 3);
  if (near.length) {
    document.getElementById('pd-nearby').innerHTML = near.map(function (n) {
      return U.card(n.p, IMG).replace('<p class="pl-card__goto">', '<p class="pl-card__dist">' + (n.km * 0.621371).toFixed(1) + ' mi away</p><p class="pl-card__goto">');
    }).join('');
    document.getElementById('pd-nearby-section').hidden = false;
    // Cards without a detail page have a "locate" button; here it just opens the directory on that place.
    document.getElementById('pd-nearby').addEventListener('click', function (e) {
      var b = e.target.closest('[data-locate]');
      if (b) location.href = 'places.html#q=' + encodeURIComponent(b.textContent);
    });
  }
})();
