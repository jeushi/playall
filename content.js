(() => {
  'use strict';

  const A = 'data-pa', K = 'data-pa-key', NS = 'http://www.w3.org/2000/svg';
  const PLAY = 'M5 4.623V19.38a1.5 1.5 0 002.26 1.29L22 12 7.26 3.33A1.5 1.5 0 005 4.623Z';
  const TABS = { videos: 'UULF', shorts: 'UUSH', streams: 'UULV' };
  const CH = 'ytd-browse:not([hidden])';
  const D = { pos: 'after', label: 'Play all', home: true, videos: true, shorts: true, streams: true, shows: true, playlists: true };
  let S = null; // settings, loaded from storage
  const BTN = 'ytSpecButtonShapeNextHost ytSpecButtonShapeNextText ytSpecButtonShapeNextMono ytSpecButtonShapeNextSizeM ytSpecButtonShapeNextIconLeading ytSpecButtonShapeNextEnableBackdropFilterExperiment ytSpecButtonShapeNextMainstageIconSize ytSpecButtonShapeNextMainstagePadding';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const plOf = (id, prefix) => prefix + id.slice(2);

  // No innerHTML: YouTube enforces Trusted Types
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    n.append(...kids);
    return n;
  }
  function svg(size, style = '') {
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size);
    s.setAttribute('height', size);
    s.setAttribute('fill', 'currentColor');
    s.setAttribute('style', style);
    p.setAttribute('d', PLAY);
    s.append(p);
    return s;
  }

  // ---- cached lookups (undefined = pending, false = failed) ----
  const cache = new Map(), busy = new Set(), tries = new Map();
  function get(key, url, re) {
    if (cache.has(key)) return cache.get(key);
    if (!busy.has(key)) {
      busy.add(key);
      const done = (v) => { cache.set(key, v); busy.delete(key); schedule(); };
      // A failed lookup is retried a few times (with a growing delay) rather than cached forever
      const fail = () => {
        const n = (tries.get(key) || 0) + 1;
        tries.set(key, n);
        if (n >= 4) return done(false);
        setTimeout(() => { busy.delete(key); schedule(); }, 1500 * n);
      };
      fetch(location.origin + url, { credentials: 'same-origin' })
        .then((r) => r.text())
        .then((t) => { const v = (t.match(re) || [])[1]; v ? done(v) : fail(); })
        .catch(fail);
    }
  }
  const firstVid = (pl) => get(pl, `/feeds/videos.xml?playlist_id=${pl}`, /<yt:videoId>([\w-]{11})</);
  const hrefFor = (pl) => { const v = firstVid(pl); return v ? `/watch?v=${v}&list=${pl}` : `/watch?list=${pl}`; };

  // ---- route + channel id ----
  const PATH = /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)(?:\/([^/]+))?\/?$/;
  function route() {
    const m = location.pathname.match(PATH);
    return m ? (m[2] || 'featured').replace('featured', 'home') : null;
  }
  function channelId() {
    const d = location.pathname.match(/^\/channel\/(UC[\w-]+)/);
    if (d) return d[1];
    const m = location.pathname.match(PATH);
    return m ? get('/' + m[1], '/' + m[1], /(?:externalId":"|channel_id=)(UC[\w-]{22})/) || null : null;
  }

  // ---- buttons ----
  // Home shelf: mirrors YouTube's native "Play all" button
  function nativeButton(pl, key) {
    return el('a', { [A]: 'btn', [K]: key, 'data-pa-pl': pl, href: hrefFor(pl), 'aria-label': S.label, class: BTN, style: 'text-decoration:none;' }, [
      el('div', { class: 'ytSpecButtonShapeNextIcon ytSpecButtonShapeNextElevatedContent', 'aria-hidden': 'true' }, [
        el('span', { class: 'ytIconWrapperHost', style: 'width:24px;height:24px;' }, [
          el('span', { class: 'yt-icon-shape ytSpecIconShapeHost' }, [
            el('div', { style: 'width:100%;height:100%;display:block;fill:currentcolor;' }, [svg(24, 'pointer-events:none;width:100%;height:100%;')]),
          ]),
        ]),
      ]),
      el('div', { class: 'ytSpecButtonShapeNextButtonTextContent ytSpecButtonShapeNextElevatedContent' }, [
        el('span', { class: 'ytAttributedStringHost ytAttributedStringWhiteSpaceNoWrap', role: 'text' }, [S.label]),
      ]),
      el('yt-touch-feedback-shape', { 'aria-hidden': 'true', class: 'ytSpecTouchFeedbackShapeHost ytSpecTouchFeedbackShapeTouchResponse' }, [
        el('div', { class: 'ytSpecTouchFeedbackShapeStroke' }),
        el('div', { class: 'ytSpecTouchFeedbackShapeFill' }),
      ]),
    ]);
  }
  // Tabs: a chip identical in style to Latest / Popular / Oldest
  function chip(pl, key) {
    return el('div', { [A]: 'chip', [K]: key, role: 'presentation', class: 'ytChipBarViewModelChipWrapper' }, [
      el('a', { 'data-pa-pl': pl, href: hrefFor(pl), class: 'ytChipShapeButtonReset', style: 'text-decoration:none;color:inherit;display:block;', 'aria-label': S.label }, [
        el('div', { class: 'ytChipShapeChip ytChipShapeInactive ytChipShapeOnlyTextPadding', style: 'display:flex;align-items:center;gap:6px;' }, [
          svg(18),
          el('div', { class: 'ytChipShapeText' }, [S.label]),
        ]),
      ]),
    ]);
  }

  // ---- injectors (idempotent) ----
  function ensureHome(id, key) {
    const uploads = 'UU' + id.slice(2), pl = plOf(id, TABS.videos);
    $$(`${CH} ytd-shelf-renderer`).forEach((shelf) => {
      const head = $('#title-container', shelf);
      if (!head || $(`[${A}]`, shelf)) return;
      let slot = $('#play-button', head);
      if (slot && $('a', slot)) return; // native one already there
      const isVideos = $$('a[href]', head).some((a) => {
        try {
          const u = new URL(a.getAttribute('href'), location.origin);
          return u.pathname.endsWith('/videos') || u.searchParams.get('list') === uploads;
        } catch { return false; }
      });
      if (!isVideos) return;
      const h2 = $('h2', head) || head;
      if (!slot) {
        slot = el('div', { id: 'play-button', class: 'style-scope ytd-shelf-renderer' });
        const sort = $('#sort-filter', h2);
        sort ? sort.before(slot) : h2.append(slot);
      }
      slot.hidden = false;
      slot.append(nativeButton(pl, key));
    });
  }

  function ensureTab(id, key, prefix) {
    const bar = $(`${CH} chip-bar-view-model .ytChipBarViewModelChipBarScrollContainer`);
    if (!bar || $(`[${A}]`, bar)) return;
    const c = chip(plOf(id, prefix), key);
    S.pos === 'before' ? bar.prepend(c) : bar.append(c);
  }

  // Playlists: clone a real playlist card and point it at the uploads playlist
  function applyThumb(card, vid) {
    let img = $('img.ytCoreImageHost', card) || $('img', card);
    if (!vid) { img?.remove(); return; }
    if (!img) {
      const host = $('.ytThumbnailViewModelImage', card) || $('yt-thumbnail-view-model', card);
      if (!host) return;
      img = el('img', { class: 'ytCoreImageHost ytCoreImageFillParentHeight ytCoreImageFillParentWidth ytCoreImageContentModeScaleAspectFill', alt: '' });
      host.prepend(img);
    }
    const url = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    if (img.src !== url) { img.removeAttribute('srcset'); img.removeAttribute('sizes'); img.src = url; }
    img.removeAttribute('loading');
    // YouTube fades images in once *its* loader marks them loaded; our swapped image never gets that, so do it here
    img.classList.remove('ytCoreImageLoading');
    img.classList.add('ytCoreImageLoaded');
    img.style.opacity = '1';
    img.style.display = '';
  }
  function ensurePlaylists(id, key) {
    const pl = plOf(id, TABS.videos), vid = firstVid(pl);
    const have = $(`[${A}="card"]`);
    if (have) { applyThumb(have, vid); return; } // keep the thumbnail in place if YouTube re-renders the card
    // use a fully rendered playlist card as the template (not a placeholder still loading)
    const tpl = $$(`${CH} ytd-grid-renderer yt-lockup-view-model:not([${A}])`).find((n) => $('.ytLockupMetadataViewModelTitle', n) && $('img', n));
    if (!tpl) return;
    if (vid === undefined) return; // wait for thumbnail lookup
    const play = hrefFor(pl);
    const card = tpl.cloneNode(true);
    card.setAttribute(A, 'card');
    card.setAttribute(K, key);
    $$('a.ytLockupViewModelContentImage, a.ytLockupMetadataViewModelTitle', card).forEach((a) => a.setAttribute('href', play));
    $$('.ytContentMetadataViewModelMetadataRow', card)[1]?.querySelector('a')?.setAttribute('href', `/playlist?list=${pl}`);
    const t = $('.ytLockupMetadataViewModelTitle .ytAttributedStringHost', card);
    if (t) t.textContent = 'All videos';
    $('.ytLockupMetadataViewModelHeadingReset', card)?.setAttribute('title', 'All videos');
    const badge = $('.ytBadgeShapeText', card);
    if (badge) badge.textContent = 'Uploads';
    $('.ytLockupMetadataViewModelMenuButton', card)?.remove();
    $$('.ytCollectionsStackCollectionStack1, .ytCollectionsStackCollectionStack2', card).forEach((d) => { d.style.backgroundColor = 'rgb(96,96,96)'; });
    applyThumb(card, vid);
    tpl.parentElement.prepend(card);
  }

  // ---- Shows page ----
  // The "All videos" card is a clone of a real show card. YouTube binds each show's data to the grid's
  // children, so it treats our card as a data-bound slot too, which has three consequences handled below:
  //  - the card goes at the END of the grid (not before the shows, which shifts every slot by one and makes
  //    YouTube render shows into the wrong slots); CSS `order` displays it first
  //  - on re-layout YouTube empties it (no data), so its content is kept in `showMedia` and put back
  //  - YouTube clears/re-renders its image, so the thumbnail is verified on every pass
  let showCard = null;  // the one card; re-attached when detached, never re-cloned
  let showMedia = null; // the card's content (ytd-rich-grid-media)
  const badThumb = new Set(); // videos with no hq720 image (use mqdefault instead)
  const nativeShow = () => $(`${CH} ytd-rich-grid-renderer ytd-rich-item-renderer:not([${A}])`);

  function applyShowThumb(card, vid) {
    if (!vid) return; // lookup failed: keep the cloned show banner
    const url = `https://i.ytimg.com/vi/${vid}/${badThumb.has(vid) ? 'mqdefault' : 'hq720'}.jpg`;
    let imgs = $$('ytd-playlist-thumbnail img.ytCoreImageHost', card);
    if (!imgs.length) {
      const host = $('ytd-playlist-thumbnail ytd-show-custom-thumbnail-renderer yt-image', card) || $('ytd-playlist-thumbnail #playlist-thumbnails', card);
      if (!host) return;
      host.prepend(el('img', { class: 'ytCoreImageHost ytCoreImageFillParentHeight ytCoreImageFillParentWidth ytCoreImageContentModeScaleAspectFill', alt: '' }));
      imgs = $$('ytd-playlist-thumbnail img.ytCoreImageHost', card);
    }
    // Writes are guarded: an unchanged write would still fire our own observer
    imgs.forEach((img) => {
      if (img.getAttribute('src') !== url) {
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
        img.onerror = () => { img.onerror = null; badThumb.add(vid); schedule(); };
        img.setAttribute('src', url);
      }
      if (img.classList.contains('ytCoreImageLoading')) img.classList.remove('ytCoreImageLoading');
      if (!img.classList.contains('ytCoreImageLoaded')) img.classList.add('ytCoreImageLoaded');
      if (img.style.opacity !== '1') img.style.opacity = '1';
      if (img.style.display) img.style.display = '';
      if (img.hidden) img.hidden = false;
    });
  }

  // Cloned yt-formatted-string elements are Polymer components that re-render from their own (empty) data,
  // wiping any text set on them. Swap each for a plain span with the same id/classes so the styling still applies.
  function plainText(f, kids) {
    const n = el('span', { id: f.id, class: f.getAttribute('class') || '', style: f.getAttribute('style') || '' }, kids);
    f.replaceWith(n);
    return n;
  }

  function buildShowCard(tpl, id, key, pl) {
    const chA = $('ytd-channel-name a', tpl);
    const chName = chA?.textContent.trim() || $('ytd-channel-name #text', tpl)?.getAttribute('title') || '';
    const chHref = chA?.getAttribute('href') || '/channel/' + id;
    const card = tpl.cloneNode(true);
    card.setAttribute(A, 'card');
    card.setAttribute(K, key);
    $$('a[href*="/show/"]', card).forEach((a) => { a.setAttribute('href', hrefFor(pl)); a.setAttribute('data-pa-pl', pl); });
    $('#video-title-link', card)?.setAttribute('title', 'All videos');
    const title = $('#video-title', card);
    if (title) plainText(title, [document.createTextNode('All videos')]);
    // "N episodes" badge -> "Uploads" (same as the Playlists card), inset like the native badge text
    $$('ytd-thumbnail-overlay-bottom-panel-renderer yt-formatted-string', card).forEach((f) => {
      plainText(f, [document.createTextNode('Uploads')]).style.padding = '0 4px';
    });
    const ch = $('ytd-channel-name #text', card);
    if (ch) {
      const a = el('a', { class: 'yt-simple-endpoint style-scope yt-formatted-string', spellcheck: 'false', href: chHref }, [document.createTextNode(chName)]);
      plainText(ch, [a]).setAttribute('title', chName);
    }
    $$('.ytCollectionsStackCollectionStack1, .ytCollectionsStackCollectionStack2', card).forEach((d) => { d.style.backgroundColor = 'rgb(96,96,96)'; });
    return card;
  }

  // Put the card (and its content) back the way we want it, whatever YouTube did to it
  function placeShowCard(card, host) {
    if (showMedia) {
      $$('ytd-rich-grid-media', card).forEach((m) => { if (m !== showMedia) m.remove(); });
      if (showMedia.parentElement !== card) card.append(showMedia);
    }
    if (card.style.order !== '-1') card.style.order = '-1';
    if (card.hidden) card.hidden = false;
    if (card.style.display) card.style.display = '';
    if (!card.isConnected || !card.closest(CH) || card.parentElement !== host || host.lastElementChild !== card) host.append(card);
  }

  // Re-check when YouTube changes our card (watching only the card, so writes elsewhere can't trigger it)
  const cardWatch = new MutationObserver(() => schedule());
  const watchShowCard = (c) => {
    cardWatch.disconnect();
    cardWatch.observe(c, { attributes: true, attributeFilter: ['hidden', 'style', 'class', 'src'], childList: true, subtree: true });
  };
  const dropShowCard = () => { cardWatch.disconnect(); showCard?.remove(); showCard = showMedia = null; };

  function ensureShows(id, key) {
    const pl = plOf(id, TABS.videos), vid = firstVid(pl);
    if (showCard && showCard.getAttribute(K) === key) {
      applyShowThumb(showCard, vid);
      // Any native card will do to find the grid (a fully rendered one may not exist mid-resize)
      const native = nativeShow();
      if (native) placeShowCard(showCard, native.parentElement);
      return;
    }
    // Build from a fully rendered show card with exactly one content node
    const tpl = $$(`${CH} ytd-rich-grid-renderer ytd-rich-item-renderer:not([${A}])`)
      .find((n) => $('#video-title-link', n) && $('ytd-playlist-thumbnail img[src]', n) && $$('ytd-rich-grid-media', n).length === 1);
    if (!tpl || vid === undefined) return; // wait for a template / the thumbnail lookup
    showCard = buildShowCard(tpl, id, key, pl);
    showMedia = $('ytd-rich-grid-media', showCard);
    applyShowThumb(showCard, vid);
    watchShowCard(showCard);
    placeShowCard(showCard, tpl.parentElement);
  }

  // ---- driver ----
  function ensure() {
    try {
      if (!S) return;
      const page = route();
      const id = page && S[page] === true && channelId();
      const key = `${id}|${page}`;
      if (showCard && (!id || showCard.getAttribute(K) !== key)) dropShowCard();
      $$(`[${A}]`).forEach((n) => { if (!id || n.getAttribute(K) !== key) n.remove(); });
      // never more than one card, however it got there (keep ours if it is on the page)
      const cards = $$(`[${A}="card"]`), keep = cards.includes(showCard) ? showCard : cards[0];
      cards.forEach((n) => { if (n !== keep) n.remove(); });
      if (!id) return;
      if (page === 'home') ensureHome(id, key);
      else if (page === 'playlists') ensurePlaylists(id, key);
      else if (page === 'shows') ensureShows(id, key);
      else ensureTab(id, key, TABS[page]);
      $$('a[data-pa-pl]').forEach((a) => {
        const h = hrefFor(a.getAttribute('data-pa-pl'));
        if (a.getAttribute('href') !== h) a.setAttribute('href', h);
      });
    } catch (e) { console.warn('[play-all]', e); }
  }

  let timer = 0;
  function schedule() { timer ||= setTimeout(() => { timer = 0; ensure(); }, 300); }

  window.addEventListener('yt-navigate-finish', schedule);
  // YouTube re-lays out the grid a moment after a resize ends; check again once it has settled
  window.addEventListener('resize', () => { schedule(); setTimeout(schedule, 800); setTimeout(schedule, 2000); });
  // Any page change: re-check (debounced, so we never touch the grid while YouTube is still re-laying it out)
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  const load = () => browser.storage.sync.get(D).then((v) => { S = v; dropShowCard(); $$(`[${A}]`).forEach((n) => n.remove()); schedule(); });
  browser.storage.onChanged.addListener(load);
  load();
})();
