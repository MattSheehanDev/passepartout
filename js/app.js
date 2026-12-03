(function () {
  var DWELL = 3 * 60 * 1000;
  var PAGE = 500;
  var SEARCH = "https://collectionapi.metmuseum.org/public/collection/v1.1/search?hasImages=true&isHighlight=true";
  var OBJECT = "https://collectionapi.metmuseum.org/public/collection/v1/objects/";

  var frame = document.getElementById("frame");
  var back = document.getElementById("back");
  var front = document.getElementById("front");
  var label = document.getElementById("label");
  var artistEl = document.getElementById("artist");
  var titleEl = document.getElementById("title");
  var metaEl = document.getElementById("meta");
  var statusEl = document.getElementById("status");
  var markEl = document.getElementById("mark");
  var shelfEl = document.getElementById("shelf");
  var picksEl = document.getElementById("picks");
  var helpEl = document.getElementById("help");

  var ids = [];
  var seen = {};
  var cache = {};
  var cacheOrder = [];
  var index = 0;
  var seq = 0;
  var skips = 0;
  var artW = 0;
  var artH = 0;
  var ready = false;
  var paused = false;
  var quiet = false;
  var fill = false;
  var panX = 0;
  var panY = 0;
  var soft = false;
  var savedBrightness = null;
  var usingHardware = false;
  var awake = false;
  var favorites = [];
  var favIndex = 0;
  var shelf = false;
  var held = false;
  var help = false;
  var current = null;
  var timer = null;
  var modeTimer = null;
  var retryTimer = null;
  var warmId = 0;
  var warmSrc = "";
  var warmFull = null;

  try {
    quiet = localStorage.getItem("passepartout.label") === "off";
    fill = localStorage.getItem("passepartout.fill") === "on";
    favorites = JSON.parse(localStorage.getItem("passepartout.favorites") || "[]") || [];
  } catch (err) {}
  if (!favorites || !favorites.length) favorites = [];

  var dwellQuery = window.location.search || "";
  var dwellAt = dwellQuery.indexOf("dwell=");
  if (dwellAt !== -1) {
    var dwellValue = parseInt(dwellQuery.slice(dwellAt + 6), 10);
    if (dwellValue > 0) DWELL = dwellValue;
  }

  function getJSON(url, ok, fail) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url);
    xhr.onload = function () {
      if (xhr.status < 200 || xhr.status >= 300) {
        if (fail) fail();
        return;
      }
      try {
        ok(JSON.parse(xhr.responseText));
      } catch (err) {
        if (fail) fail();
      }
    };
    xhr.onerror = function () {
      if (fail) fail();
    };
    xhr.send();
  }

  function hasWord(text, word) {
    var at = 0;
    var next, before, after;
    while ((next = text.indexOf(word, at)) !== -1) {
      before = next === 0 ? " " : text.charAt(next - 1);
      after = text.charAt(next + word.length) || " ";
      if ((before < "a" || before > "z") && (after < "a" || after > "z")) return true;
      at = next + word.length;
    }
    return false;
  }

  function isPicture(obj) {
    var text = ((obj.classification || "") + " " + (obj.objectName || "") + " " + (obj.medium || "")).toLowerCase();
    if (text.indexOf("photograph") !== -1) return false;
    if (text.indexOf("painting") !== -1) return true;
    if (text.indexOf("drawing") !== -1) return true;
    if (text.indexOf("watercolor") !== -1 || text.indexOf("watercolour") !== -1) return true;
    if (text.indexOf("pastel") !== -1) return true;
    if (text.indexOf("oil on") !== -1 || text.indexOf("tempera") !== -1 || text.indexOf("fresco") !== -1 || text.indexOf("gouache") !== -1) return true;
    if (hasWord(text, "print") || hasWord(text, "prints")) return true;
    if (text.indexOf("engraving") !== -1 || text.indexOf("etching") !== -1 || text.indexOf("lithograph") !== -1) return true;
    if (text.indexOf("woodcut") !== -1 || text.indexOf("woodblock") !== -1) return true;
    if (text.indexOf("aquatint") !== -1 || text.indexOf("mezzotint") !== -1 || text.indexOf("drypoint") !== -1) return true;
    return false;
  }

  function usable(obj) {
    return !!(obj && obj.isPublicDomain && obj.primaryImage && isPicture(obj));
  }

  function remember(id, obj) {
    if (!cache[id]) {
      cacheOrder.push(id);
      while (cacheOrder.length > 24) delete cache[cacheOrder.shift()];
    }
    cache[id] = obj;
  }

  var seed = (Date.now() >>> 0) || 1;
  if (window.performance && performance.now) {
    seed = (seed ^ ((performance.now() * 1000000) >>> 0)) >>> 0;
    if (!seed) seed = 1;
  }

  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    seed = seed >>> 0;
    return seed / 4294967296;
  }

  function shuffle(list) {
    var i, j, tmp;
    for (i = list.length - 1; i > 0; i--) {
      j = Math.floor(random() * (i + 1));
      tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function shuffleUpcoming() {
    var upcoming;
    if (ids.length - index < 3) return;
    upcoming = ids.slice(index + 1);
    shuffle(upcoming);
    ids = ids.slice(0, index + 1).concat(upcoming);
  }

  function insertAfter(list) {
    var fresh = [];
    var i, id;
    for (i = 0; i < list.length; i++) {
      id = list[i];
      if (seen[id]) continue;
      seen[id] = true;
      fresh.push(id);
    }
    if (!fresh.length) return;
    if (!ids.length) {
      ids = shuffle(fresh);
      index = Math.floor(random() * ids.length);
      return;
    }
    ids = ids.slice(0, index + 1).concat(fresh, ids.slice(index + 1));
    shuffleUpcoming();
  }

  function applyBody() {
    var names = [];
    if (ready) names.push("ready");
    if (quiet) names.push("quiet");
    if (fill) names.push("fill");
    if (soft) names.push("soft");
    document.body.className = names.join(" ");
  }

  function placeImages(cover) {
    var imgs = [back, front];
    var i, img;
    if (!cover) {
      for (i = 0; i < imgs.length; i++) {
        img = imgs[i];
        img.style.width = "";
        img.style.height = "";
        img.style.left = "";
        img.style.top = "";
      }
      return;
    }
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var scale = Math.max(vw / artW, vh / artH);
    var w = Math.ceil(artW * scale);
    var h = Math.ceil(artH * scale);
    var maxX = Math.max(0, (w - vw) / 2);
    var maxY = Math.max(0, (h - vh) / 2);
    if (panX > maxX) panX = maxX;
    if (panX < -maxX) panX = -maxX;
    if (panY > maxY) panY = maxY;
    if (panY < -maxY) panY = -maxY;
    for (i = 0; i < imgs.length; i++) {
      img = imgs[i];
      img.style.width = w + "px";
      img.style.height = h + "px";
      img.style.left = Math.round((vw - w) / 2 + panX) + "px";
      img.style.top = Math.round((vh - h) / 2 + panY) + "px";
    }
  }

  function nudge(dx, dy) {
    var vw, vh, stepX, stepY, beforeX, beforeY;
    if (!fill || !artW || !artH) return false;
    vw = window.innerWidth;
    vh = window.innerHeight;
    stepX = Math.max(48, Math.round(vw * 0.08));
    stepY = Math.max(48, Math.round(vh * 0.08));
    beforeX = panX;
    beforeY = panY;
    panX += dx * stepX;
    panY += dy * stepY;
    place();
    if (Math.round(panX) === Math.round(beforeX) && Math.round(panY) === Math.round(beforeY)) {
      panX = beforeX;
      panY = beforeY;
      return false;
    }
    if (!paused && !held && !shelf && !help) arm();
    return true;
  }

  function place() {
    if (!artW || !artH) return;
    if (fill) {
      frame.style.width = window.innerWidth + "px";
      frame.style.height = window.innerHeight + "px";
      placeImages(true);
      label.style.width = Math.round(window.innerWidth * 0.72) + "px";
      return;
    }
    placeImages(false);
    var padX = Math.round(window.innerWidth * 0.05);
    var padY = Math.round(window.innerHeight * 0.045);
    var maxW = Math.max(80, window.innerWidth - padX * 2);
    var labelBudget = quiet ? 0 : Math.round(window.innerHeight * 0.18);
    var maxH = Math.max(80, window.innerHeight - padY * 2 - labelBudget);
    var scale = Math.min(maxW / artW, maxH / artH);
    var w = Math.max(1, Math.round(artW * scale));
    var h = Math.max(1, Math.round(artH * scale));
    frame.style.width = w + "px";
    frame.style.height = h + "px";
    label.style.width = Math.max(w, Math.min(720, maxW)) + "px";
  }

  function paint(obj) {
    var bits = [];
    artistEl.textContent = obj.artistDisplayName || obj.culture || "Unknown artist";
    titleEl.textContent = obj.title || "Untitled";
    if (obj.objectDate) bits.push(obj.objectDate);
    if (obj.department) bits.push(obj.department);
    metaEl.textContent = bits.join("  ·  ");
    back.alt = titleEl.textContent;
    current = obj;
    ready = true;
    applyBody();
    paintMark();
    if (!paused && !held && !shelf) statusEl.textContent = "";
  }

  function paintMark() {
    markEl.textContent = current && favoriteAt(current.objectID) >= 0 ? "Saved" : "";
  }

  function favoriteAt(id) {
    var i;
    for (i = 0; i < favorites.length; i++) {
      if (favorites[i].objectID === id) return i;
    }
    return -1;
  }

  function rememberFavorite(obj) {
    return {
      objectID: obj.objectID,
      title: obj.title || "",
      artistDisplayName: obj.artistDisplayName || "",
      culture: obj.culture || "",
      objectDate: obj.objectDate || "",
      department: obj.department || "",
      primaryImage: obj.primaryImage || "",
      primaryImageSmall: obj.primaryImageSmall || "",
      isPublicDomain: true
    };
  }

  function storeFavorites() {
    try {
      localStorage.setItem("passepartout.favorites", JSON.stringify(favorites));
    } catch (err) {}
  }

  function note(text) {
    setStatus(text);
    clearTimeout(modeTimer);
    modeTimer = setTimeout(function () {
      if (!paused && statusEl.textContent === text) setStatus("");
    }, 1600);
  }

  function renderShelf() {
    var i, work, item, img, cap, shift;
    picksEl.innerHTML = "";
    if (!shelf) {
      shelfEl.className = "";
      picksEl.style.marginLeft = "0";
      return;
    }
    shelfEl.className = "open";
    for (i = 0; i < favorites.length; i++) {
      work = favorites[i];
      item = document.createElement("div");
      img = document.createElement("img");
      cap = document.createElement("p");
      item.className = i === favIndex ? "pick on" : "pick";
      img.alt = "";
      img.src = work.primaryImageSmall || work.primaryImage;
      cap.textContent = work.title || "Untitled";
      item.appendChild(img);
      item.appendChild(cap);
      picksEl.appendChild(item);
    }
    shift = Math.round(favIndex * 258 - (window.innerWidth / 2 - 168));
    if (shift < 0) shift = 0;
    picksEl.style.marginLeft = (-shift) + "px";
  }

  function showFavorite() {
    var work, token;
    if (!favorites.length) return;
    if (favIndex < 0) favIndex = 0;
    if (favIndex >= favorites.length) favIndex = favorites.length - 1;
    work = favorites[favIndex];
    token = ++seq;
    showWork(work, token);
    renderShelf();
  }

  function openShelf() {
    var at;
    if (!favorites.length) {
      note("No favorites");
      return;
    }
    shelf = true;
    held = false;
    clearTimeout(timer);
    at = current ? favoriteAt(current.objectID) : -1;
    if (at >= 0) favIndex = at;
    applyBody();
    showFavorite();
  }

  function holdFavorite() {
    shelf = false;
    held = true;
    clearTimeout(timer);
    renderShelf();
    applyBody();
    note("Favorite");
  }

  function resumeCarousel(keepPaused) {
    shelf = false;
    held = false;
    if (!keepPaused) paused = false;
    renderShelf();
    applyBody();
    advance(0);
  }

  function stepFavorite(delta) {
    if (!favorites.length) return;
    favIndex = (favIndex + delta) % favorites.length;
    if (favIndex < 0) favIndex += favorites.length;
    showFavorite();
  }

  function toggleFavorite() {
    var at;
    if (!current || !current.objectID || !current.primaryImage) return;
    at = favoriteAt(current.objectID);
    if (at >= 0) {
      favorites.splice(at, 1);
      storeFavorites();
      paintMark();
      note("Removed");
      if (!favorites.length) {
        if (shelf || held) resumeCarousel(true);
        return;
      }
      if (favIndex >= favorites.length) favIndex = favorites.length - 1;
      if (shelf || held) showFavorite();
      return;
    }
    favorites.push(rememberFavorite(current));
    storeFavorites();
    paintMark();
    note("Saved");
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function loadImage(src, ok, fail) {
    var img = new Image();
    img.onload = function () {
      if (img.naturalWidth) ok(img);
      else if (fail) fail();
    };
    img.onerror = function () {
      if (fail) fail();
    };
    img.src = src;
  }

  function arm() {
    clearTimeout(timer);
    if (paused || held || shelf || help) return;
    timer = setTimeout(function () {
      advance(1);
    }, DWELL);
  }

  function warmNext() {
    var id, obj;
    if (held || shelf || help) return;
    if (ids.length < 2) return;
    id = ids[(index + 1) % ids.length];
    obj = cache[id];
    if (!obj || !usable(obj)) return;
    if (warmId === id) return;
    warmId = id;
    warmSrc = obj.primaryImage;
    warmFull = new Image();
    warmFull.src = warmSrc;
  }

  function upgrade(src, token) {
    function finish(img) {
      if (token !== seq) return;
      if (img && img.naturalWidth) {
        front.src = src;
        front.className = "on";
      }
      warmNext();
    }

    var pending = warmFull && warmSrc === src ? warmFull : null;
    if (!pending) {
      loadImage(src, finish, function () {
        if (token === seq) warmNext();
      });
      return;
    }
    if (pending.complete) {
      if (pending.naturalWidth) finish(pending);
      else if (token === seq) warmNext();
      return;
    }
    pending.onload = function () {
      finish(pending);
    };
    pending.onerror = function () {
      if (token === seq) warmNext();
    };
  }

  function showWork(obj, token) {
    var smallSrc = obj.primaryImageSmall || obj.primaryImage;
    var fullSrc = obj.primaryImage || smallSrc;
    var fullReady = warmFull && warmId === obj.objectID && warmSrc === fullSrc && warmFull.complete && warmFull.naturalWidth;

    function reveal(src, width, height, thenFull) {
      var already = frame.className.indexOf("swap") !== -1;
      frame.className = "swap";
      setTimeout(function () {
        if (token !== seq) return;
        artW = width;
        artH = height;
        panX = 0;
        panY = 0;
        front.className = "";
        paint(obj);
        place();
        var opened = false;
        function open() {
          if (opened || token !== seq) return;
          opened = true;
          setTimeout(function () {
            if (token !== seq) return;
            frame.className = "";
            arm();
            if (thenFull) upgrade(fullSrc, token);
            else warmNext();
          }, 40);
        }
        back.onload = open;
        front.src = src;
        back.src = src;
        if (back.complete && back.naturalWidth) open();
      }, already ? 40 : 520);
    }

    if (fullReady) {
      reveal(fullSrc, warmFull.naturalWidth, warmFull.naturalHeight, false);
      return;
    }

    loadImage(smallSrc, function (img) {
      if (token !== seq) return;
      reveal(smallSrc, img.naturalWidth, img.naturalHeight, fullSrc !== smallSrc);
    }, function () {
      if (token !== seq) return;
      if (fullSrc === smallSrc) {
        dropAndContinue();
        return;
      }
      loadImage(fullSrc, function (img) {
        if (token !== seq) return;
        reveal(fullSrc, img.naturalWidth, img.naturalHeight, false);
      }, function () {
        if (token !== seq) return;
        dropAndContinue();
      });
    });
  }

  function dropAndContinue() {
    skips += 1;
    if (!ids.length) {
      setStatus("No open access image for these works.");
      return;
    }
    ids.splice(index, 1);
    if (!ids.length || skips > 120) {
      if (index >= ids.length) index = 0;
      setStatus(ids.length ? "Could not find an open access image." : "No open access image for these works.");
      return;
    }
    if (index >= ids.length) index = 0;
    advance(0);
  }

  function settle(obj, token) {
    if (token !== seq) return;
    if (!usable(obj)) {
      dropAndContinue();
      return;
    }
    skips = 0;
    showWork(obj, token);
    prefetch(index + 1);
  }

  function advance(delta) {
    var id, token;
    if (held || shelf || help) return;
    if (!ids.length) return;
    if (delta) {
      skips = 0;
      index = (index + delta) % ids.length;
      if (index < 0) index += ids.length;
    }
    id = ids[index];
    token = ++seq;
    if (cache[id]) {
      settle(cache[id], token);
      return;
    }
    getJSON(OBJECT + id, function (obj) {
      if (token !== seq) return;
      remember(id, obj);
      settle(obj, token);
    }, function () {
      if (token !== seq) return;
      setStatus("Could not reach The Met.");
    });
  }

  function prefetch(i) {
    var id;
    if (!ids.length) return;
    id = ids[(i % ids.length + ids.length) % ids.length];
    if (cache[id]) {
      if (usable(cache[id])) {
        var preview = new Image();
        preview.src = cache[id].primaryImageSmall || cache[id].primaryImage;
      }
      return;
    }
    getJSON(OBJECT + id, function (obj) {
      remember(id, obj);
      if (!usable(obj)) return;
      var preview = new Image();
      preview.src = obj.primaryImageSmall || obj.primaryImage;
      if (!ids.length) return;
      if (ids[(index + 1) % ids.length] === id && warmId !== id) {
        warmId = id;
        warmSrc = obj.primaryImage;
        warmFull = new Image();
        warmFull.src = warmSrc;
      }
    }, function () {});
  }

  function toggleLabel() {
    quiet = !quiet;
    try {
      localStorage.setItem("passepartout.label", quiet ? "off" : "on");
    } catch (err) {}
    applyBody();
    place();
  }

  function flashMode() {
    var word = fill ? "Fill" : "Mat";
    if (paused) return;
    setStatus(word);
    clearTimeout(modeTimer);
    modeTimer = setTimeout(function () {
      if (!paused && statusEl.textContent === word) setStatus("");
    }, 1600);
  }

  function setFill(next) {
    fill = next;
    try {
      localStorage.setItem("passepartout.fill", fill ? "on" : "off");
    } catch (err) {}
    applyBody();
    place();
    flashMode();
  }

  function togglePause() {
    paused = !paused;
    if (paused) {
      clearTimeout(timer);
      setStatus("Paused");
      return;
    }
    setStatus("");
    arm();
  }

  function loadRest(total, skipOffset) {
    var offset = 0;
    function step() {
      if (offset >= total || offset >= 10000) return;
      if (offset === skipOffset) {
        offset += PAGE;
        step();
        return;
      }
      getJSON(SEARCH + "&offset=" + offset + "&limit=" + PAGE, function (data) {
        insertAfter((data && data.objectIDs) || []);
        offset += PAGE;
        step();
      }, function () {
        offset += PAGE;
        step();
      });
    }
    step();
  }

  function failCatalog() {
    if (ids.length) return;
    setStatus("Could not reach The Met.");
    clearTimeout(retryTimer);
    retryTimer = setTimeout(loadCatalog, 15000);
  }

  function takePage(data, from) {
    var list = (data && data.objectIDs) || [];
    var total = (data && data.total) || 0;
    if (!list.length) {
      if (from !== 0) {
        getJSON(SEARCH + "&offset=0&limit=" + PAGE, function (retry) {
          takePage(retry, 0);
        }, failCatalog);
      } else {
        failCatalog();
      }
      return;
    }
    insertAfter(list);
    if (!ready && seq === 0) advance(0);
    loadRest(total, from);
  }

  function loadCatalog() {
    var offset = PAGE * Math.floor(random() * 5);
    getJSON(SEARCH + "&offset=" + offset + "&limit=" + PAGE, function (data) {
      takePage(data, offset);
    }, failCatalog);
  }

  var lastNav = 0;

  function toggleHelp() {
    help = !help;
    helpEl.className = help ? "open" : "";
    if (help) clearTimeout(timer);
    else arm();
  }

  document.addEventListener("keydown", function (event) {
    var key = event.keyCode || event.which;
    var now = Date.now();
    if (help) {
      if (key === 38 || key === 406 || key === 72 || key === 13 || key === 457 || key === 10009) {
        if (now - lastNav > 350) {
          lastNav = now;
          toggleHelp();
        }
      }
      event.preventDefault();
      return;
    }
    if (fill && !shelf && (key === 37 || key === 38 || key === 39 || key === 40)) {
      var gap = now - lastNav;
      var moved = false;
      if (gap < 90) {
        event.preventDefault();
        return;
      }
      if (key === 37) moved = nudge(1, 0);
      else if (key === 39) moved = nudge(-1, 0);
      else if (key === 38) moved = nudge(0, 1);
      else moved = nudge(0, -1);
      if (moved || gap < 450) {
        lastNav = now;
        event.preventDefault();
        return;
      }
    }
    if (key === 38 || key === 406 || key === 72) {
      if (now - lastNav > 350) {
        lastNav = now;
        toggleHelp();
      }
      event.preventDefault();
    } else if (key === 37) {
      if (now - lastNav > 350) {
        lastNav = now;
        if (shelf || held) stepFavorite(-1);
        else advance(-1);
      }
      event.preventDefault();
    } else if (key === 39) {
      if (now - lastNav > 350) {
        lastNav = now;
        if (shelf || held) stepFavorite(1);
        else advance(1);
      }
      event.preventDefault();
    } else if (key === 40 || key === 404 || key === 83) {
      if (now - lastNav > 350) {
        lastNav = now;
        toggleFavorite();
      }
      event.preventDefault();
    } else if (key === 405 || key === 89) {
      if (now - lastNav > 350) {
        lastNav = now;
        if (shelf) holdFavorite();
        else openShelf();
      }
      event.preventDefault();
    } else if (key === 10009) {
      if (shelf || held) {
        resumeCarousel(true);
        event.preventDefault();
      }
    } else if (key === 427) {
      if (now - lastNav > 350) {
        lastNav = now;
        setFill(true);
      }
      event.preventDefault();
    } else if (key === 428) {
      if (now - lastNav > 350) {
        lastNav = now;
        setFill(false);
      }
      event.preventDefault();
    } else if (key === 403 || key === 10140 || key === 70) {
      if (now - lastNav > 350) {
        lastNav = now;
        setFill(!fill);
      }
      event.preventDefault();
    } else if (key === 13 || key === 457) {
      if (shelf) holdFavorite();
      else toggleLabel();
      event.preventDefault();
    } else if (key === 19 || key === 415 || key === 10252) {
      if (shelf || held) resumeCarousel(false);
      else togglePause();
      event.preventDefault();
    }
  });

  window.addEventListener("resize", place);

  if (window.tizen && tizen.tvinputdevice && tizen.tvinputdevice.registerKey) {
    ["ChannelUp", "ChannelDown", "MediaPlay", "MediaPause", "MediaPlayPause", "Info", "ColorF0Red", "ColorF1Green", "ColorF2Yellow", "ColorF3Blue", "PictureSize", "Back"].forEach(function (name) {
      try {
        tizen.tvinputdevice.registerKey(name);
      } catch (err) {}
    });
  }

  function stayAwake() {
    var power, common, off, held;
    if (awake) return;
    held = false;
    power = window.tizen && tizen.power;
    if (power && power.request) {
      try {
        power.request("SCREEN", "SCREEN_NORMAL");
        held = true;
      } catch (err) {}
      try {
        power.request("CPU", "CPU_AWAKE");
        held = true;
      } catch (err) {}
    }
    common = window.webapis && webapis.appcommon;
    if (common && common.setScreenSaver) {
      off = 0;
      if (common.AppCommonScreenSaverState && typeof common.AppCommonScreenSaverState.SCREEN_SAVER_OFF === "number") {
        off = common.AppCommonScreenSaverState.SCREEN_SAVER_OFF;
      }
      try {
        common.setScreenSaver(off, function () {}, function () {});
        held = true;
      } catch (err) {}
    }
    awake = held;
  }

  function allowSleep() {
    var power, common, on;
    if (!awake) return;
    common = window.webapis && webapis.appcommon;
    if (common && common.setScreenSaver) {
      on = 1;
      if (common.AppCommonScreenSaverState && typeof common.AppCommonScreenSaverState.SCREEN_SAVER_ON === "number") {
        on = common.AppCommonScreenSaverState.SCREEN_SAVER_ON;
      }
      try {
        common.setScreenSaver(on, function () {}, function () {});
      } catch (err) {}
    }
    power = window.tizen && tizen.power;
    if (power && power.release) {
      try { power.release("SCREEN"); } catch (err) {}
      try { power.release("CPU"); } catch (err) {}
    }
    awake = false;
  }

  function dimScreen() {
    var power, current, next;
    if (usingHardware) return;
    power = window.tizen && tizen.power;
    if (power && power.getScreenBrightness && power.setScreenBrightness) {
      try {
        if (savedBrightness === null) savedBrightness = power.getScreenBrightness();
        current = savedBrightness;
        if (typeof current === "number" && current > 0) {
          next = current * 0.4;
          if (next < 0.05) next = 0.05;
          power.setScreenBrightness(next);
          usingHardware = true;
          if (soft) {
            soft = false;
            applyBody();
          }
          return;
        }
      } catch (err) {}
    }
    if (!soft) {
      soft = true;
      applyBody();
    }
  }

  function restoreScreen() {
    var power = window.tizen && tizen.power;
    if (usingHardware && power) {
      try {
        if (power.restoreScreenBrightness) power.restoreScreenBrightness();
        else if (savedBrightness !== null && power.setScreenBrightness) power.setScreenBrightness(savedBrightness);
      } catch (err) {}
      usingHardware = false;
    }
    if (soft) {
      soft = false;
      applyBody();
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      restoreScreen();
      allowSleep();
    } else {
      stayAwake();
      dimScreen();
    }
  });
  window.addEventListener("pagehide", function () {
    restoreScreen();
    allowSleep();
  });

  applyBody();
  stayAwake();
  dimScreen();
  window.focus();
  document.body.focus();
  loadCatalog();
})();
