/* FisH. — 交互
   1) 入场遮罩
   2) 滚动落物：标签胶囊与那张小图，一件件掉在白带上（可重复）
   3) 头图视差
   4) 播放器：折叠唱片 + 声波，靠近展开（跨页面不断播）
   5) 终端卡：多语言代码，打字—删改—再打
   6) 页面软导航（只换 #page，音频不中断）+ 淡入淡出
*/
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* 标题在入场遮罩关闭后解码，只播一遍。 */
  var titleScrambleStart = null;
  var titleScrambleStop = null;
  var titleScramblePlayed = false;

  /* ================= 播放器（只初始化一次） ================= */
  var audio = document.getElementById("audio");
  var player = document.getElementById("player");
  var titleEl = document.getElementById("track-title");
  var subEl = document.getElementById("track-sub");
  var discBtn = document.getElementById("disc");
  var nextBtn = document.getElementById("next");
  var volEl = document.getElementById("vol");
  var muteBtn = document.getElementById("mute");
  var volumeValue = document.getElementById("volume-value");
  var waveBtn = document.getElementById("wave");
  var playerPanel = document.getElementById("player-panel");
  var dataEl = document.getElementById("track-data");

  var tracks = [];
  try {
    tracks = JSON.parse(dataEl.textContent.trim());
  } catch (e) {
    tracks = [];
  }

  var trackIndex = 0;
  var defaultVolume = Number(volEl ? volEl.value : 8) / 100;
  var lastAudibleVolume = defaultVolume;
  var fixedDeviceVolume = false;

  function syncVolume() {
    var muted = audio.muted || audio.volume === 0;
    var percent = muted ? 0 : Math.round(audio.volume * 100);
    volEl.value = String(percent);
    volEl.style.setProperty("--fill", percent + "%");
    volumeValue.textContent = fixedDeviceVolume && !muted ? "设备" : percent + "%";
    muteBtn.setAttribute("aria-pressed", String(muted));
    if (audio.volume > 0) lastAudibleVolume = audio.volume;
  }

  function setVolume(percent) {
    var volume = percent / 100;
    audio.volume = volume;
    audio.muted = volume === 0;
    syncVolume();
  }

  function loadTrack(i, autoplay) {
    if (!audio || !tracks.length) return;
    trackIndex = (i + tracks.length) % tracks.length;
    var t = tracks[trackIndex];
    audio.src = t.src;
    if (titleEl) titleEl.textContent = t.title;
    if (subEl) subEl.textContent = t.sub;
    if (autoplay) playAudio();
  }

  function playAudio() {
    if (!audio) return;
    var p = audio.play();
    if (p && p.catch) p.catch(syncState);
  }

  function syncState() {
    if (!player) return;
    var playing = !audio.paused && !audio.ended && !audio.error;
    player.classList.toggle("is-playing", playing);
    discBtn.setAttribute("aria-label", playing ? "暂停" : "播放");
  }

  if (audio && player && tracks.length) {
    audio.volume = defaultVolume;
    fixedDeviceVolume = Math.abs(audio.volume - defaultVolume) > 0.01;
    if (fixedDeviceVolume) {
      volEl.disabled = true;
      volEl.title = "请使用设备音量键";
    }
    syncVolume();
    loadTrack(0, false);

    audio.addEventListener("play", syncState);
    audio.addEventListener("pause", syncState);
    audio.addEventListener("error", syncState);
    audio.addEventListener("emptied", syncState);
    audio.addEventListener("volumechange", syncVolume);
    audio.addEventListener("ended", function () {
      loadTrack(trackIndex + 1, true);
    });

    discBtn.addEventListener("click", function () {
      if (audio.paused) playAudio();
      else audio.pause();
    });
    nextBtn.addEventListener("click", function () {
      loadTrack(trackIndex + 1, !audio.paused);
    });
    volEl.addEventListener("input", function () {
      setVolume(Number(volEl.value));
    });
    muteBtn.addEventListener("click", function () {
      var unmute = audio.muted || audio.volume === 0;
      if (unmute && audio.volume === 0) audio.volume = lastAudibleVolume;
      audio.muted = !unmute;
      syncVolume();
    });

    var keepOpen = false;
    var hovering = false;

    function setPanelOpen(open) {
      playerPanel.hidden = !open;
      waveBtn.setAttribute("aria-expanded", String(open));
    }

    waveBtn.addEventListener("click", function () {
      keepOpen = playerPanel.hidden;
      setPanelOpen(keepOpen);
    });
    player.addEventListener("pointerenter", function (e) {
      if (e.pointerType !== "mouse" || !window.matchMedia("(hover: hover)").matches) return;
      hovering = true;
      setPanelOpen(true);
    });
    player.addEventListener("pointerleave", function () {
      hovering = false;
      if (!keepOpen && !playerPanel.contains(document.activeElement)) setPanelOpen(false);
    });
    player.addEventListener("focusout", function (e) {
      if (!keepOpen && !hovering && !player.contains(e.relatedTarget)) setPanelOpen(false);
    });
    player.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || playerPanel.hidden) return;
      keepOpen = false;
      waveBtn.focus();
      setPanelOpen(false);
    });
    document.addEventListener("pointerdown", function (e) {
      if (!player.contains(e.target) && !playerPanel.hidden) {
        keepOpen = false;
        setPanelOpen(false);
      }
    });
  }

  function showPlayer() {
    if (player && tracks.length) player.hidden = false;
  }

  /* ================= 每页都要重跑的部分 ================= */
  var photoEl = null;
  var avatarEl = null;
  var lastY = 0;
  var typingGen = 0;
  var revealObserver = null;


  /* ---- 入场遮罩 ---- */
  function initSplash() {
    var splash = document.getElementById("splash");
    var enterBtn = document.getElementById("enter");
    if (!splash) return;

    var alreadyIn = false;
    try {
      alreadyIn = window.sessionStorage.getItem("fish-entered") === "1";
    } catch (e) {}

    if (alreadyIn) {
      if (splash.parentNode) splash.parentNode.removeChild(splash);
      showPlayer();
      if (titleScrambleStart) titleScrambleStart();
      return;
    }

    document.body.classList.add("is-locked");
    if (enterBtn) {
      enterBtn.addEventListener("click", function () {
        document.body.classList.remove("is-locked");
        splash.classList.add("is-out");
        window.setTimeout(function () {
          if (splash.parentNode) splash.parentNode.removeChild(splash);
          if (titleScrambleStart) titleScrambleStart();
        }, 700);
        try {
          window.sessionStorage.setItem("fish-entered", "1");
        } catch (e) {}
        showPlayer();
        if (audio && tracks.length && audio.paused) loadTrack(trackIndex, true);
      });
    }
  }

  /* 落物改为纯 CSS 花瓣雨（见 style.css / base.html），这里不再参与 */

  /* ---- 视差 ---- */
  function parallax(y) {
    if (!photoEl || reduceMotion) return;
    var shift = Math.min(y, 240) * 0.14;
    photoEl.style.transform = "translate3d(0," + shift.toFixed(1) + "px,0)";
  }

  /* ---- 滚动（全局只绑一次） ---- */
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      lastY = window.scrollY;
      parallax(lastY);
      ticking = false;
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---- 区块出现 ---- */
  function initReveal() {
    var els = document.querySelectorAll(".reveal");
    if (!els.length) return;

    if (!("IntersectionObserver" in window) || reduceMotion) {
      els.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }

    if (revealObserver) revealObserver.disconnect();
    revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("is-in");
            revealObserver.unobserve(en.target);
          }
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 }
    );
    els.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ---- 终端卡：多语言代码打字 + 语法高亮 ---- */
  var SCENES = [
    {
      file: "main.cpp",
      a: '#include <iostream>\n\nint main() {\n  std::cout << "Hello world!" << std::endl;\n  return 0;\n}',
      b: '#include <iostream>\n\nint main() {\n  std::cout << "Hello FisH!" << std::endl;\n  return 0;\n}'
    },
    {
      file: "app.js",
      a: 'const name = "FisH";\nconsole.log(`hi, ${name}`);',
      b: 'const name = "FisH";\nconsole.log(`hi, ${name}`);\nconsole.log("and this blog is alive");'
    },
    {
      file: "notes.py",
      a: 'def hi(name):\n    return f"hi, {name}"\n\nprint(hi("world"))',
      b: 'def hi(name):\n    return f"hi, {name}"\n\nprint(hi("FisH"))'
    },
    {
      file: "hello.c",
      a: '#include <stdio.h>\n\nint main(void) {\n  printf("hello, world\\n");\n  return 0;\n}',
      b: '#include <stdio.h>\n\nint main(void) {\n  printf("hello, FisH\\n");\n  return 0;\n}'
    }
  ];

  var TOKEN_RE = /(#[A-Za-z_]+|\/\/[^\n]*)|("(?:[^"\\]|\\.)*"?|`(?:[^`\\]|\\.)*`?|'(?:[^'\\]|\\.)*'?)|(\b\d+\b)|(\b(?:int|void|return|const|let|var|function|def|for|in|print|console|printf|include|std|cout|endl|range|class|if|else|while|import|from|True|False|main)\b)/g;

  function esc(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlight(code) {
    var out = "";
    var last = 0;
    var m;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(code)) !== null) {
      out += esc(code.slice(last, m.index));
      var cls = m[1]
        ? (m[1].charAt(0) === "#" ? "tok-pre" : "tok-com")
        : m[2] ? "tok-str" : m[3] ? "tok-num" : "tok-kw";
      out += '<span class="' + cls + '">' + esc(m[0]) + "</span>";
      last = TOKEN_RE.lastIndex;
    }
    out += esc(code.slice(last));
    return out;
  }

  function commonPrefixLen(x, y) {
    var i = 0;
    var n = Math.min(x.length, y.length);
    while (i < n && x.charAt(i) === y.charAt(i)) i += 1;
    return i;
  }

  function initTyping() {
    var codeEl = document.getElementById("code");
    var fileEl = document.getElementById("term-file");
    typingGen += 1;
    if (!codeEl) return;

    var gen = typingGen;
    var index = 0;
    var buffer = "";

    function alive() { return gen === typingGen; }
    function render() { codeEl.innerHTML = highlight(buffer); }

    if (reduceMotion) {
      buffer = SCENES[0].b;
      render();
      if (fileEl) fileEl.textContent = SCENES[0].file;
      return;
    }

    render();

    function typeText(text, speed, done) {
      var i = 0;
      (function step() {
        if (!alive()) return;
        buffer += text.charAt(i);
        i += 1;
        render();
        if (i < text.length) {
          window.setTimeout(step, speed + Math.random() * speed * 0.5);
        } else {
          done();
        }
      })();
    }

    function deleteChars(n, speed, done) {
      (function step() {
        if (!alive()) return;
        if (n <= 0 || buffer.length === 0) { done(); return; }
        buffer = buffer.slice(0, -1);
        render();
        n -= 1;
        window.setTimeout(step, speed);
      })();
    }

    function playScene() {
      if (!alive()) return;
      var s = SCENES[index % SCENES.length];
      index += 1;

      if (fileEl) fileEl.textContent = s.file;

      typeText(s.a, 62, function () {
        window.setTimeout(function () {
          var keep = commonPrefixLen(s.a, s.b);
          deleteChars(s.a.length - keep, 34, function () {
            typeText(s.b.slice(keep), 62, function () {
              window.setTimeout(function () {
                deleteChars(buffer.length, 14, playScene);
              }, 2600);
            });
          });
        }, 1500);
      });
    }

    playScene();
  }

  /* ---- 横向浏览：作品轮播 / 履历时间线 ---- */
  var railObservers = [];

  function initHorizontalRails() {
    railObservers.forEach(function (observer) { observer.disconnect(); });
    railObservers = [];
    document.querySelectorAll("[data-rail]").forEach(initHorizontalRail);
  }

  function initHorizontalRail(group) {
    var rail = group.querySelector("[data-rail-viewport]");
    var prev = group.querySelector("[data-rail-prev]");
    var next = group.querySelector("[data-rail-next]");
    if (!rail || !prev || !next) return;

    function updateButtons() {
      var max = rail.scrollWidth - rail.clientWidth;
      prev.disabled = rail.scrollLeft <= 1;
      next.disabled = rail.scrollLeft >= max - 1;
      prev.parentElement.hidden = max <= 1;
      rail.tabIndex = max <= 1 ? -1 : 0;
    }

    function move(direction) {
      var item = rail.querySelector("[data-rail-step]");
      if (!item) return;
      var gap = parseFloat(window.getComputedStyle(rail).columnGap) || 0;
      rail.scrollBy({
        left: direction * (item.offsetWidth + gap),
        behavior: reduceMotion ? "auto" : "smooth"
      });
    }

    prev.addEventListener("click", function () { move(-1); });
    next.addEventListener("click", function () { move(1); });
    rail.addEventListener("scroll", updateButtons, { passive: true });
    rail.addEventListener("keydown", function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      move(e.key === "ArrowLeft" ? -1 : 1);
    });

    if ("ResizeObserver" in window) {
      var observer = new ResizeObserver(updateButtons);
      observer.observe(rail);
      railObservers.push(observer);
    }
    updateButtons();
  }

  /* ---- 落物：canvas 刚体，移植自参考站 tag-rain ---- */
  var rainState = null;

  function initTagRain() {
    if (rainState) {
      window.cancelAnimationFrame(rainState.raf);
      window.removeEventListener("resize", rainState.resize);
      rainState = null;
    }

    var stage = document.querySelector("[data-tag-rain]");
    var canvas = stage && stage.querySelector("canvas");
    if (!stage || !canvas || reduceMotion) return;

    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var PALETTE = [
      { fill: "#fff5bf", stroke: "#f0c95a", ink: "#725d22" },
      { fill: "#ffddea", stroke: "#f2a8bd", ink: "#824759" },
      { fill: "#dff2ff", stroke: "#9fc8eb", ink: "#315a78" },
      { fill: "#dff5ea", stroke: "#9bd6b7", ink: "#315e49" },
      { fill: "#eee4ff", stroke: "#c9b8ef", ink: "#57467b" }
    ];

    var labels = [];
    var data = stage.querySelector("#rain-keywords-data");
    if (data) {
      try {
        var list = JSON.parse(data.textContent);
        if (Array.isArray(list)) labels = list;
      } catch (e) {
        // An invalid list should not affect the picture drops.
      }
    }

    var state = {
      bodies: [],
      queue: [],
      width: 1,
      height: 1,
      raf: 0,
      lastTime: 0,
      nextDrop: 0,
      finished: false
    };
    rainState = state;

    var rand = function (min, max) { return min + Math.random() * (max - min); };
    var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

    var pig = new Image();
    pig.src = stage.dataset.stickerSrc;

    function resize() {
      var rect = stage.getBoundingClientRect();
      var width = Math.max(1, Math.floor(rect.width));
      var height = Math.max(1, Math.floor(rect.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      // 手机横屏也按短边缩放。绘制和碰撞使用同一坐标系，画布仍按屏幕分辨率渲染。
      var edge = window.matchMedia("(pointer: coarse)").matches
        ? Math.min(width, window.innerHeight) : width;
      var scale = clamp(0.7 + (edge - 390) / 1100, 0.7, 1);
      var oldWidth = state.width;
      var oldHeight = state.height;
      state.width = width / scale;
      state.height = height / scale;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);

      // 保留已落下和等待中的元素，旋转屏幕后继续原来的动画。
      state.bodies.concat(state.queue).forEach(function (b) {
        b.x *= state.width / oldWidth;
        if (b.y > 0) b.y *= state.height / oldHeight;
      });
      if (state.bodies.length && !state.raf) {
        state.calmFrames = 0;
        state.lastTime = performance.now();
        state.raf = window.requestAnimationFrame(tick);
      }
    }

    function tagFont() {
      return '600 15px "Noto Sans SC", "PingFang SC", sans-serif';
    }

    function measureTag(label) {
      ctx.save();
      ctx.font = tagFont();
      var w = clamp(ctx.measureText(label).width + 46, 92, Math.min(240, state.width * 0.72));
      ctx.restore();
      return { width: w, height: 42 };
    }

    function makeTag(label, index) {
      var size = measureTag(label);
      var radius = Math.max(size.width, size.height) * 0.38;
      return {
        type: "tag", label: label, color: PALETTE[index % PALETTE.length],
        width: size.width, height: size.height, radius: radius,
        x: rand(radius + 12, state.width - radius - 12),
        y: -rand(40, 220),
        vx: rand(-1.2, 1.2), vy: rand(0.5, 1.8),
        angle: rand(-0.3, 0.3), spin: rand(-0.018, 0.018)
      };
    }

    function makePig() {
      var size = rand(42, 56);
      var radius = size * 0.52;
      return {
        type: "pig",
        width: size, height: size * 0.8, radius: radius,
        x: rand(radius + 14, state.width - radius - 14),
        y: -rand(60, 260),
        vx: rand(-1.5, 1.5), vy: rand(0.4, 1.6),
        angle: rand(-0.35, 0.35), spin: rand(-0.02, 0.02)
      };
    }

    function prepareQueue() {
      var tags = labels.map(makeTag);
      var pigs = [];
      for (var i = 0; i < 5; i++) pigs.push(makePig());
      state.queue = tags.concat(pigs).sort(function () { return Math.random() - 0.5; });
    }

    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawCapsule(b) {
      var r = b.height / 2;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.beginPath();
      roundRect(-b.width / 2, -b.height / 2, b.width, b.height, r);

      ctx.fillStyle = b.color.fill;
      ctx.strokeStyle = b.color.stroke;
      ctx.lineWidth = 2;
      ctx.shadowColor = "rgba(98, 111, 133, 0.18)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 8;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.stroke();

      ctx.fillStyle = b.color.ink;
      ctx.font = tagFont();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.label, 0, 1, b.width - 30);
      ctx.restore();
    }

    function drawPig(b) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      if (pig.complete && pig.naturalWidth > 0) {
        ctx.drawImage(pig, -b.width / 2, -b.height / 2, b.width, b.height);
      } else {
        ctx.fillStyle = "#ffd5df";
        roundRect(-b.width / 2, -b.height / 2, b.width, b.height, 12);
        ctx.fill();
      }
      ctx.restore();
    }

    function collide() {
      for (var i = 0; i < state.bodies.length; i++) {
        for (var j = i + 1; j < state.bodies.length; j++) {
          var a = state.bodies[i], b = state.bodies[j];
          var dx = b.x - a.x, dy = b.y - a.y;
          var dist = Math.hypot(dx, dy) || 0.001;
          var minDist = a.radius + b.radius;
          if (dist >= minDist) continue;

          var nx = dx / dist, ny = dy / dist;
          var overlap = (minDist - dist) * 0.52;
          a.x -= nx * overlap; a.y -= ny * overlap;
          b.x += nx * overlap; b.y += ny * overlap;

          var relVx = b.vx - a.vx, relVy = b.vy - a.vy;
          var impulse = (relVx * nx + relVy * ny) * 0.62;
          if (impulse < 0) {
            a.vx += impulse * nx; a.vy += impulse * ny;
            b.vx -= impulse * nx; b.vy -= impulse * ny;
            a.spin *= 0.58; b.spin *= 0.58;
          }
        }
      }
    }

    function stepBody(b, dt) {
      var floor = state.height - 18;
      b.vy += 0.055 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.spin * dt;

      var halfW = b.width / 2 + 6;
      if (b.x - halfW < 2) { b.x = halfW + 2; b.vx = Math.abs(b.vx) * 0.52; b.spin *= 0.35; }
      if (b.x + halfW > state.width - 2) {
        b.x = state.width - halfW - 2; b.vx = -Math.abs(b.vx) * 0.52; b.spin *= 0.35;
      }
      if (b.y + b.radius > floor) {
        b.y = floor - b.radius;
        b.vy *= -0.16;
        b.vx *= 0.62;
        b.spin *= 0.18;
        if (Math.abs(b.vy) < 0.72) b.vy = 0;
        if (Math.abs(b.vx) < 0.16) b.vx = 0;
        if (Math.abs(b.spin) < 0.018) b.spin = 0;
      }
      if (Math.abs(b.vx) + Math.abs(b.vy) < 0.42) {
        b.spin *= 0.72;
        if (Math.abs(b.spin) < 0.02) b.spin = 0;
      }
    }

    function tick(now) {
      var dt = clamp((now - state.lastTime) / 16.67, 0.4, 2.1);
      state.lastTime = now;
      ctx.clearRect(0, 0, state.width, state.height);

      if (!state.finished && now >= state.nextDrop) {
        var next = state.queue.shift();
        if (next) {
          state.bodies.push(next);
          state.nextDrop = now + rand(120, 220);
        } else {
          state.finished = true;
        }
      }

      state.bodies.forEach(function (b) { stepBody(b, dt); });
      for (var i = 0; i < 3; i++) collide();

      state.bodies.forEach(function (b) {
        if (b.type === "tag") drawCapsule(b); else drawPig(b);
      });

      /* 全部静止后停掉循环，堆留在画布上，不空转 */
      var calm = state.finished && state.bodies.every(function (b) {
        return Math.abs(b.vx) + Math.abs(b.vy) < 0.3 && Math.abs(b.spin) < 0.01;
      });
      if (calm) {
        state.calmFrames = (state.calmFrames || 0) + 1;
        if (state.calmFrames > 20) { state.raf = 0; return; }
      } else {
        state.calmFrames = 0;
      }

      state.raf = window.requestAnimationFrame(tick);
    }

    resize();
    prepareQueue();
    state.lastTime = performance.now();
    state.nextDrop = 0;
    state.raf = window.requestAnimationFrame(tick);

    state.resize = resize;
    window.addEventListener("resize", resize);
  }

  /* ---- 中文文字解码：未确定的字轮换，定稿从左到右落下 ---- */
  var TITLE_SCRAMBLE_FORMS = {
    "但": "住位任停",
    "是": "早量景當",
    "你": "作代候保",
    "来": "未本半生",
    "了": "子也己力"
  };
  var TITLE_SCRAMBLE_FALLBACK = "明日生光";

  function initTitleScramble() {
    if (titleScrambleStop) titleScrambleStop();
    titleScrambleStart = null;
    titleScrambleStop = null;

    var hit = document.querySelector("[data-title-scramble]");
    if (!hit || reduceMotion || titleScramblePlayed) return;

    var original = hit.textContent;
    var characters = Array.from(original);
    if (!characters.length) return;

    var SHUFFLE_MS = 64;
    var FIRST_REVEAL_MS = 180;
    var REVEAL_STEP_MS = 120;

    var pools = characters.map(function (character) {
      if (!/[\u3400-\u9fff]/.test(character)) return "";
      return (TITLE_SCRAMBLE_FORMS[character] || TITLE_SCRAMBLE_FALLBACK).replace(character, "");
    });
    var offsets = pools.map(function (pool) {
      return Math.floor(Math.random() * pool.length);
    });

    var start = null;
    var frame = 0;
    var lastShuffle = -1;
    var lastRevealed = -1;

    function draw(now) {
      if (start === null) start = now;
      var elapsed = now - start;
      var revealed = elapsed < FIRST_REVEAL_MS
        ? 0
        : 1 + Math.floor((elapsed - FIRST_REVEAL_MS) / REVEAL_STEP_MS);

      if (revealed >= characters.length) {
        hit.textContent = original;
        frame = 0;
        return;
      }

      var shuffle = Math.floor(elapsed / SHUFFLE_MS);
      if (shuffle !== lastShuffle || revealed !== lastRevealed) {
        hit.textContent = characters.map(function (character, index) {
          var pool = pools[index];
          if (index < revealed || !pool.length) return character;
          return pool.charAt((shuffle + offsets[index]) % pool.length);
        }).join("");
        lastShuffle = shuffle;
        lastRevealed = revealed;
      }

      frame = window.requestAnimationFrame(draw);
    }

    hit.textContent = "";

    titleScrambleStart = function () {
      if (titleScramblePlayed) return;
      titleScramblePlayed = true;
      frame = window.requestAnimationFrame(draw);
    };

    titleScrambleStop = function () {
      window.cancelAnimationFrame(frame);
      hit.textContent = original;
    };
  }

  /* ---- 页面初始化 ---- */
  function initSearch() {
    var form = document.querySelector(".post-filters");
    if (!form) return;
    var index = JSON.parse(document.getElementById("post-index").textContent);
    var cards = Array.from(document.querySelectorAll("#blog a.entry-card"));
    var clear = document.getElementById("clear-filter");
    function apply() {
      var q = form.elements.q.value.trim().toLowerCase();
      var category = form.elements.category.value;
      var count = 0;
      cards.forEach(function(card) {
        var text = (card.querySelector("h3, .post-card__title").textContent + " " +
          card.querySelector(".post-feature__text, .post-card__excerpt").textContent + " " +
          index[card.getAttribute("href")]).toLowerCase();
        card.hidden = !!((category && category !== card.dataset.category) || !text.includes(q));
        if (!card.hidden) count++;
      });
      document.querySelector("#blog .sec__aside").textContent = count + " 篇";
      document.getElementById("empty-results").hidden = count > 0;
      clear.hidden = !(q || category);
    }
    form.onsubmit = function(e) { e.preventDefault(); apply(); };
    form.oninput = apply;
    clear.onclick = function() { form.reset(); apply(); form.elements.q.focus(); };
    apply();
  }

  function initPage() {
    initSearch();
    photoEl = document.querySelector("[data-parallax]");
    avatarEl = document.querySelector(".avatar");

    lastY = window.scrollY;

    initReveal();
    initTyping();
    initTitleScramble();
    /* 软导航回来的首页没有入场遮罩，直接播；首次加载交给 initSplash 处理 */
    if (titleScrambleStart && !document.getElementById("splash")) titleScrambleStart();
    initHorizontalRails();
    initTagRain();
    initGlobalFx();
    if (window.initImageEditor) window.initImageEditor();
    if (window.initRainEditor) window.initRainEditor();
    parallax(window.scrollY);
  }

  /* ================= 首页粒子：白天雪 / 夜晚流星 ================= */
  var stopGlobalFx = null;

  function initGlobalFx() {
    if (stopGlobalFx) {
      stopGlobalFx();
      stopGlobalFx = null;
    }
    var canvas = document.getElementById("global-fx");
    if (!canvas || reduceMotion) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var W = 0, H = 0, dpr = 1;
    var flakes = [];
    var meteors = [];
    var stars = [];
    var nextMeteor = 0;
    var night = false;
    var last = 0;
    var raf = 0;

    /* ?fx=night / ?fx=day 可手动预览 */
    var forced = new URLSearchParams(window.location.search).get("fx");
    function decideMode() {
      if (forced === "night") night = true;
      else if (forced === "day") night = false;
      else {
        var h = new Date().getHours();
        night = h >= 18 || h < 6;
      }
      document.documentElement.setAttribute("data-fx", night ? "night" : "day");
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function makeFlake(initial) {
      var depth = Math.random();              /* 0 近 / 1 远 */
      return {
        x: Math.random() * W,
        y: initial ? Math.random() * H : -12,
        r: 1.1 + depth * 3.6,
        alpha: 0.16 + (1 - depth) * 0.46,
        vy: 0.24 + (1 - depth) * 0.7,
        vx: -0.12 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        sway: 0.004 + Math.random() * 0.01
      };
    }

    function seedFlakes() {
      flakes = [];
      var n = Math.min(80, Math.max(28, Math.round(W / 22)));
      for (var i = 0; i < n; i++) flakes.push(makeFlake(true));
    }

    function drawFlake(f) {
      /* 柔焦圆：中心亮、边缘化开，不是硬边几何形 */
      var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.1);
      g.addColorStop(0, "rgba(255,255,255," + f.alpha + ")");
      g.addColorStop(0.35, "rgba(247,251,255," + (f.alpha * 0.72) + ")");
      g.addColorStop(1, "rgba(235,244,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    function spawnMeteor() {
      var fromLeft = Math.random() < 0.3;
      meteors.push({
        x: fromLeft ? -60 : W * (0.15 + Math.random() * 0.8),
        y: fromLeft ? Math.random() * H * 0.25 : -40 - Math.random() * 60,
        vx: fromLeft ? 3 + Math.random() * 1.6 : -(2.6 + Math.random() * 1.6),
        vy: 1.5 + Math.random() * 0.9,
        len: 90 + Math.random() * 110,
        life: 1,
        width: 1 + Math.random() * 0.7
      });
    }

    function seedStars() {
      stars = [];
      var n = Math.min(60, Math.max(24, Math.round(W / 26)));
      for (var i = 0; i < n; i++) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H * 0.72,
          r: 0.5 + Math.random() * 1.1,
          a: 0.08 + Math.random() * 0.24,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    function drawStars(now) {
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        var tw = st.a * (0.65 + 0.35 * Math.sin(now * 0.0012 + st.phase));
        var g = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, st.r * 3);
        g.addColorStop(0, "rgba(255,255,255," + tw + ")");
        g.addColorStop(1, "rgba(210,230,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawMeteor(m) {
      var tx = m.x - m.vx / Math.hypot(m.vx, m.vy) * m.len;
      var ty = m.y - m.vy / Math.hypot(m.vx, m.vy) * m.len;

      var g = ctx.createLinearGradient(tx, ty, m.x, m.y);
      g.addColorStop(0, "rgba(170,205,255,0)");
      g.addColorStop(0.55, "rgba(202,226,255," + (0.22 * m.life) + ")");
      g.addColorStop(1, "rgba(255,255,255," + (0.85 * m.life) + ")");

      ctx.save();
      ctx.strokeStyle = g;
      ctx.lineWidth = m.width;
      ctx.lineCap = "round";
      ctx.shadowColor = "rgba(190,220,255,0.85)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      ctx.restore();

      /* 头部一点柔光，不用硬圆 */
      var rg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 7);
      rg.addColorStop(0, "rgba(255,255,255," + (0.9 * m.life) + ")");
      rg.addColorStop(1, "rgba(200,224,255,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    function tick(now) {
      var dt = Math.min((now - last) / 16.67, 2.2);
      last = now;
      ctx.clearRect(0, 0, W, H);

      if (!night) {
        for (var i = 0; i < flakes.length; i++) {
          var f = flakes[i];
          f.phase += f.sway * dt;
          f.y += f.vy * dt;
          f.x += (f.vx + Math.sin(f.phase) * 0.24) * dt;
          if (f.y > H + 16) flakes[i] = makeFlake(false);
          if (f.x < -20) f.x = W + 10;
          if (f.x > W + 20) f.x = -10;
          drawFlake(f);
        }
      } else {
        drawStars(now);
        if (now >= nextMeteor) {
          spawnMeteor();
          nextMeteor = now + 700 + Math.random() * 1800;
        }
        for (var j = meteors.length - 1; j >= 0; j--) {
          var m = meteors[j];
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          m.life -= 0.0022 * dt;
          if (m.life <= 0 || m.x < -m.len - 40 || m.x > W + m.len + 40 || m.y > H + 60) {
            meteors.splice(j, 1);
            continue;
          }
          drawMeteor(m);
        }
      }

      raf = window.requestAnimationFrame(tick);
    }

    function start() {
      decideMode();
      resize();
      seedFlakes();
      seedStars();
      last = performance.now();
      nextMeteor = last + 500;
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(tick);
    }

    function onResize() {
      resize();
      seedFlakes();
      seedStars();
    }

    function onVisibilityChange() {
      window.cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = window.requestAnimationFrame(tick);
      }
    }

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    stopGlobalFx = function () {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };

    start();
  }

  /* ================= 软导航：只换 #page，音乐不断 ================= */
  function softNav(href, push) {
    var requested = new URL(href, window.location.href);
    var destination = requested;
    fetch(href, { credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) throw new Error("bad status");
        if (r.redirected) destination = new URL(r.url);
        return r.text();
      })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var fresh = doc.getElementById("page");
        var current = document.getElementById("page");
        if (!fresh || !current) throw new Error("no page node");

        current.replaceWith(fresh);
        document.title = doc.title;
        if (push) window.history.pushState({ soft: true }, "", destination);
        else if (destination.href !== requested.href) window.history.replaceState({ soft: true }, "", destination);
        initPage();
        var target = destination.hash && document.getElementById(decodeURIComponent(destination.hash.slice(1)));
        if (target) target.scrollIntoView({ block: "start" });
        else window.scrollTo({ top: 0, behavior: "instant" });
        document.body.classList.remove("is-leaving");
      })
      .catch(function () {
        window.location.href = href;
      });
  }

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var link = e.target.closest ? e.target.closest("a") : null;
    if (!link) return;

    var href = link.getAttribute("href");
    if (!href) return;
    if (link.target === "_blank" || link.hasAttribute("download")) return;

    var url;
    try {
      url = new URL(link.href, window.location.href);
    } catch (err) {
      return;
    }
    if (url.origin !== window.location.origin) return;

    /* 同页锚点：显式滚动（原生 hash 滚动在这套结构里没生效） */
    if (url.pathname === window.location.pathname && url.search === window.location.search) {
      if (url.hash) {
        var target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (target) {
          e.preventDefault();
          target.scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "start"
          });
          window.history.replaceState(null, "", url.hash);
        }
      }
      return;
    }

    if (reduceMotion) return;

    e.preventDefault();
    document.body.classList.add("is-leaving");
    window.setTimeout(function () {
      softNav(link.href, true);
    }, 190);
  });

  window.addEventListener("popstate", function () {
    softNav(window.location.href, false);
  });

  /* 进站初始化 */
  initPage();
  if (!document.getElementById("splash")) showPlayer();
  initSplash();
})();
