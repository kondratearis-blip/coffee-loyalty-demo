/* Экраны демо: гость, бариста, владелец + сценарий «за 30 секунд».
   Данные и проверки — в store.js, здесь только интерфейс и анимации. */
(function () {
  "use strict";

  var S = window.Store;
  var CFG = window.DEMO_CONFIG;
  if (!S || !CFG) return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var wideMq = window.matchMedia("(min-width: 1200px)");
  var DAY = 24 * 60 * 60 * 1000;
  var NBSP = " ";

  function motion() { return !!window.gsap && !reduceMq.matches; }
  function icon(id) { return '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function plural(n, one, few, many) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
  }
  function stampsWord(n) { return plural(n, "штамп", "штампа", "штампов"); }
  function fmtMoney(n) { return Math.round(n).toLocaleString("ru-RU").replace(/\s/g, NBSP) + NBSP + "сом"; }
  function fmtTime(t) {
    var d = new Date(t);
    var today = new Date(S.now());
    var hm = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === today.toDateString()) return hm;
    return d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "") + ", " + hm;
  }
  function formatPhone(digits) {
    // 555123456 → 555 12-34-56
    var d = digits.slice(0, 9), out = d.slice(0, 3);
    if (d.length > 3) out += " " + d.slice(3, 5);
    if (d.length > 5) out += "-" + d.slice(5, 7);
    if (d.length > 7) out += "-" + d.slice(7, 9);
    return out;
  }
  function normalizePhone(raw) {
    var digits = String(raw || "").replace(/\D/g, "");
    if (digits.indexOf("996") === 0 && digits.length > 9) digits = digits.slice(3); // вставили с кодом страны
    if (digits.length >= 10 && digits[0] === "0") digits = digits.slice(1);       // привычный формат 0555…
    return digits.slice(0, 9);
  }
  function qrSvg(text) {
    if (typeof window.qrcode !== "function") return "";
    var q = window.qrcode(0, "M");
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }
  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  // Название кофейни из настроек — во всех местах страницы
  $$("[data-brand-name]").forEach(function (el) { el.textContent = CFG.brand.name; });
  var footerNote = $("[data-footer-note]");
  if (footerNote && CFG.brand.fictional === false) {
    footerNote.textContent = "Демо-прототип для кофейни «" + CFG.brand.name + "». Данные демо хранятся только в вашем браузере.";
  }

  // Одна постоянная «живая» область для скринридеров: короткие сообщения о том, что произошло
  var srLive = $("[data-sr-live]");
  function announce(text) {
    if (!srLive) return;
    srLive.textContent = "";
    setTimeout(function () { srLive.textContent = text; }, 60);
  }

  /* ================= Роли и вкладки ================= */
  var roles = ["guest", "barista", "owner"];
  var activeRole = "guest";
  var tabs = {}, panels = {};
  roles.forEach(function (r) {
    tabs[r] = $('[data-role-tab="' + r + '"]');
    panels[r] = $('[data-role-panel="' + r + '"]');
  });
  var ink = $(".roles__ink");

  function isVisible(role) { return wideMq.matches || activeRole === role; }

  // На десктопе вкладки скрыты и три экрана стоят рядом — тогда это просто области страницы
  function syncAria() {
    roles.forEach(function (r) {
      if (wideMq.matches) {
        panels[r].setAttribute("role", "region");
        panels[r].setAttribute("aria-labelledby", "label-" + r);
      } else {
        panels[r].setAttribute("role", "tabpanel");
        panels[r].setAttribute("aria-labelledby", "tab-" + r);
      }
    });
  }

  function moveInk(immediate) {
    if (!ink || !tabs[activeRole]) return;
    var tab = tabs[activeRole];
    var vars = { x: tab.offsetLeft - 5, width: tab.offsetWidth };
    if (motion() && !immediate) window.gsap.to(ink, Object.assign({ duration: 0.45, ease: "power3.out" }, vars));
    else { ink.style.transform = "translateX(" + vars.x + "px)"; ink.style.width = vars.width + "px"; }
  }

  function showRole(role, opts) {
    opts = opts || {};
    if (!panels[role]) return;
    var changed = role !== activeRole;
    activeRole = role;
    roles.forEach(function (r) {
      var on = r === role;
      tabs[r].classList.toggle("is-active", on);
      tabs[r].setAttribute("aria-selected", on ? "true" : "false");
      tabs[r].tabIndex = on ? 0 : -1;
      panels[r].classList.toggle("is-active", on);
    });
    clearNews(role);
    moveInk();
    if (role === "guest") playPendingGift();
    if (wideMq.matches || !changed) return;
    if (motion()) window.gsap.fromTo(panels[role], { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" });
    // если экран роли ушёл выше видимой области — вернуть его под вкладки
    var top = panels[role].getBoundingClientRect().top;
    if (opts.scroll !== false && top < 0) {
      var target = top + window.scrollY - 154;
      if (window.MotionKit && window.MotionKit.lenis) window.MotionKit.lenis.scrollTo(target, { duration: 0.6 });
      else window.scrollTo({ top: target, behavior: reduceMq.matches ? "auto" : "smooth" });
    }
  }

  function markNews(role) {
    if (isVisible(role) || !tabs[role] || tabs[role].classList.contains("has-news")) return;
    tabs[role].classList.add("has-news");
    tabs[role].insertAdjacentHTML("beforeend", '<span class="visually-hidden" data-news> — есть новое</span>');
  }
  function clearNews(role) {
    tabs[role].classList.remove("has-news");
    var hint = $("[data-news]", tabs[role]);
    if (hint) hint.remove();
  }

  roles.forEach(function (r, i) {
    tabs[r].addEventListener("click", function () { showRole(r); });
    tabs[r].addEventListener("keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight") next = roles[(i + 1) % roles.length];
      else if (e.key === "ArrowLeft") next = roles[(i - 1 + roles.length) % roles.length];
      else if (e.key === "Home") next = roles[0];
      else if (e.key === "End") next = roles[roles.length - 1];
      if (!next) return;
      e.preventDefault();
      showRole(next);
      tabs[next].focus();
    });
  });
  window.addEventListener("resize", function () { moveInk(true); });
  wideMq.addEventListener("change", function () { syncAria(); moveInk(true); });
  syncAria();

  /* ================= Тосты ================= */
  function toastHost(role) {
    var col = panels[role];
    var host = col.querySelector(".toasts");
    if (!host) {
      host = document.createElement("div");
      host.className = "toasts";
      col.appendChild(host);
    }
    return host;
  }

  function toast(role, text, iconId) {
    if (!isVisible(role)) return;
    announce(text);
    var host = toastHost(role);
    var el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = icon(iconId || "check") + "<span>" + esc(text) + "</span>";
    host.appendChild(el);
    var remove = function () { if (el.parentNode) el.parentNode.removeChild(el); };
    if (motion()) {
      var g = window.gsap;
      g.fromTo(el, { y: -16, autoAlpha: 0, scale: 0.96 }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.45, ease: "back.out(1.6)" });
      g.to(el, { autoAlpha: 0, y: -8, duration: 0.35, delay: 2.6, onComplete: remove });
    } else {
      setTimeout(remove, 3000);
    }
  }

  /* ================= Конфетти ================= */
  function confetti(fromEl) {
    if (!motion() || !fromEl) return;
    var rect = fromEl.getBoundingClientRect();
    if (!rect.width) return; // элемент скрыт — праздновать негде
    var layer = $("[data-confetti]");
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    var colors = ["#c77b3b", "#e6b765", "#fbf7f1", "#2e5b4c", "#e7a466"];
    var g = window.gsap;
    for (var i = 0; i < 42; i++) {
      var p = document.createElement("i");
      p.style.background = colors[i % colors.length];
      if (i % 3 === 0) p.style.borderRadius = "50%";
      layer.appendChild(p);
      var angle = (Math.PI * 2 * i) / 42 + Math.random() * 0.4;
      var dist = 90 + Math.random() * 170;
      g.set(p, { x: cx, y: cy, rotation: Math.random() * 180, scale: 0.6 + Math.random() * 0.8 });
      g.timeline({ onComplete: (function (node) { return function () { node.remove(); }; })(p) })
        .to(p, { x: cx + Math.cos(angle) * dist, y: cy + Math.sin(angle) * dist - 60, rotation: "+=" + (180 + Math.random() * 360), duration: 0.7, ease: "power3.out" })
        .to(p, { y: "+=" + (220 + Math.random() * 160), autoAlpha: 0, rotation: "+=180", duration: 1.2, ease: "power1.in" }, ">-0.1");
    }
  }

  /* ================= Модальное окно ================= */
  var modal = $("[data-modal]");
  var modalBody = $("[data-modal-body]");
  var modalBox = $(".modal__box");
  var lastFocus = null;
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function rulesHtml(st) {
    var n = st.settings.stampsToGift;
    return '<h2 id="modal-title">Правила программы</h2>' +
      '<ul class="rules-list">' +
      "<li>" + icon("check") + "<span>За каждый кофе — один штамп.</span></li>" +
      "<li>" + icon("check") + "<span>" + n + " " + stampsWord(n) + " — " + (n + 1) + "-й кофе в подарок.</span></li>" +
      "<li>" + icon("check") + "<span>Штамп ставит бариста по вашему QR-коду, одному гостю — не чаще раза в " + st.settings.cooldownMin + " минут. Если в заказе несколько кофе, бариста отмечает их за один раз.</span></li>" +
      "<li>" + icon("check") + "<span>Срок действия штампов устанавливает кофейня.</span></li>" +
      "<li>" + icon("check") + "<span>Если потеряете доступ к карте, бариста восстановит её по имени и номеру — операция попадёт в журнал.</span></li>" +
      "<li>" + icon("check") + "<span>Имя и номер телефона не передаются третьим лицам; рекламу присылаем только с отдельного согласия.</span></li>" +
      "</ul>";
  }

  function homeHtml() {
    return '<h2 id="modal-title">Карта на экране телефона</h2>' +
      "<p>Карта открывается как приложение — с иконкой кофейни, но без магазина приложений и без платы.</p>" +
      "<ol><li><b>iPhone:</b> Safari → «Поделиться» → «На экран „Домой“».</li>" +
      "<li><b>Android:</b> Chrome → меню ⋮ → «Добавить на главный экран».</li></ol>" +
      '<p class="modal__note">В демо кнопка показывает инструкцию. В рабочей версии после первого штампа карта сама подскажет, как добавить её на экран телефона.</p>';
  }

  function walletHtml(st) {
    var g = st.guest, n = st.settings.stampsToGift;
    var filled = g ? Math.min(g.stamps, n) : 0;
    var note = g ? cardNote(st) : "Ещё " + n + " кофе — и " + (n + 1) + "-й в подарок";
    return '<h2 id="modal-title">Карта в Wallet — по желанию</h2>' +
      '<div class="pass" data-pass>' +
      '<div class="pass__top"><span class="loyalty-card__brand">' + icon("cup") + " " + esc(CFG.brand.name) + "</span>" +
      "<span>штампы<b>" + filled + " из " + n + "</b></span></div>" +
      '<div class="pass__strip"><div class="stamps stamps--' + n + '" aria-hidden="true">' + stampSlots(st, filled) + "</div></div>" +
      '<div class="pass__fields"><span>Гость<b>' + esc(g ? g.name : "—") + "</b></span><span>Подарков<b>" + (g ? g.gifts : 0) + "</b></span></div>" +
      '<div class="pass__qr">' + qrSvg(g ? S.currentToken() : "ARCHA") + "</div></div>" +
      "<p>Так карта выглядит в Apple Wallet и Google Wallet: штампы обновляются сами, на телефон приходит уведомление «" + esc(note) + "».</p>" +
      '<p class="modal__note">Для Apple Wallet кофейня оформляет свой аккаунт разработчика Apple — $99 в год, поэтому по умолчанию карта живёт на экране телефона бесплатно. Google Wallet бесплатен, его доступность для бизнеса из Кыргызстана проверяем на старте.</p>';
  }

  function setBackgroundInert(on) {
    ["header", "main", "footer"].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      if (on) el.setAttribute("inert", ""); else el.removeAttribute("inert");
    });
  }

  function openModal(kind) {
    var st = S.get();
    modalBody.innerHTML = kind === "rules" ? rulesHtml(st) : kind === "wallet" ? walletHtml(st) : homeHtml();
    lastFocus = document.activeElement;
    modal.hidden = false;
    setBackgroundInert(true);
    document.documentElement.style.overflow = "hidden";
    if (window.MotionKit && window.MotionKit.lenis) window.MotionKit.lenis.stop();
    modalBox.focus();
    if (motion()) {
      var g = window.gsap;
      g.fromTo(".modal__backdrop", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 });
      g.fromTo(modalBox, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: "power3.out" });
      var pass = $("[data-pass]", modalBody);
      if (pass) g.fromTo(pass, { rotationX: 25, y: 30, autoAlpha: 0, transformPerspective: 800 }, { rotationX: 0, y: 0, autoAlpha: 1, duration: 0.8, delay: 0.1, ease: "power3.out" });
    }
  }

  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    setBackgroundInert(false);
    document.documentElement.style.overflow = "";
    if (window.MotionKit && window.MotionKit.lenis) window.MotionKit.lenis.start();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  $$("[data-modal-close]").forEach(function (el) { el.addEventListener("click", closeModal); });
  document.addEventListener("keydown", function (e) {
    if (modal.hidden) return;
    if (e.key === "Escape") { closeModal(); return; }
    if (e.key === "Tab") {
      var items = $$(FOCUSABLE, modalBox);
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === modalBox)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  document.addEventListener("click", function (e) {
    var opener = e.target.closest("[data-open]");
    if (opener) { e.preventDefault(); openModal(opener.getAttribute("data-open")); }
  });

  /* ================= Штампы ================= */
  function stampSlots(st, filled) {
    var n = st.settings.stampsToGift;
    var ready = st.guest ? st.guest.stamps >= n : filled >= n;
    var html = "";
    for (var i = 0; i < n; i++) {
      var rot = ((i * 37) % 17) - 8;
      html += '<span class="stamp' + (i < filled ? " is-on" : "") + '" style="--r:' + rot + 'deg" data-i="' + i + '">' +
        '<span class="stamp__num">' + (i + 1) + "</span>" + icon("cup") + "</span>";
    }
    html += '<span class="stamp stamp--gift' + (ready ? " is-on" : "") + '">' + icon("gift") + "<em>" + (n + 1) + "-й</em></span>";
    return html;
  }

  function cardNote(st) {
    var g = st.guest, n = st.settings.stampsToGift;
    if (g.stamps >= n) {
      var extra = g.stamps - n;
      return "Подарок готов! Покажите код бариста" + (extra ? " · ещё " + extra + " " + plural(extra, "штамп перенесётся", "штампа перенесутся", "штампов перенесутся") : "");
    }
    return "Ещё " + (n - g.stamps) + " кофе — и " + (n + 1) + "-й в подарок";
  }

  /* ================= Гость ================= */
  var guestRoot = $("[data-guest-screen]");
  var guestUi = { view: null, guestId: null, token: "", pendingGift: false };

  function joinLead(n) { return n + " кофе — " + (n + 1) + "-й в подарок. Без приложения и бумажных карточек."; }

  function buildJoin() {
    guestRoot.innerHTML =
      '<div class="screen">' +
      '<div class="screen__bar"><span class="screen__brand">' + icon("cup") + " " + esc(CFG.brand.name) + '</span><span class="screen__chip">открыто по QR на кассе</span></div>' +
      '<div><h3 class="screen__title">Карта гостя</h3><p class="screen__text" data-g="lead">' + joinLead(S.get().settings.stampsToGift) + "</p></div>" +
      '<form class="actions" data-g="join" novalidate>' +
      '<div class="field" data-f="name"><label for="g-name">Имя</label><div class="field__control"><input id="g-name" name="name" autocomplete="given-name" maxlength="30" placeholder="Например, Айгерим" aria-describedby="g-name-err"></div><p class="field__error" id="g-name-err"></p></div>' +
      '<div class="field" data-f="phone"><label for="g-phone">Номер телефона</label><div class="field__control"><span class="field__prefix">+996</span><input id="g-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="555 12-34-56" aria-describedby="g-phone-err"></div><p class="field__error" id="g-phone-err"></p></div>' +
      '<div class="check" data-f="consent"><input id="g-consent" type="checkbox" name="consent" aria-describedby="g-consent-err"><label for="g-consent">Принимаю правила программы и согласие на обработку имени и номера телефона</label></div>' +
      '<p class="check__links"><button type="button" class="link-btn" data-open="rules">Правила программы</button></p>' +
      '<p class="field__error" id="g-consent-err"></p>' +
      '<button class="btn btn--dark btn--block" type="submit">Получить карту</button>' +
      '<p class="fine">В демо номер никуда не отправляется.</p>' +
      "</form></div>";

    var form = $("[data-g=join]", guestRoot);
    var phone = $("#g-phone", guestRoot);
    phone.addEventListener("input", function () { phone.value = formatPhone(normalizePhone(phone.value)); });
    // ошибка поля исчезает, как только его начали исправлять
    [["name", "#g-name", "input"], ["phone", "#g-phone", "input"], ["consent", "#g-consent", "change"]].forEach(function (f) {
      $(f[1], form).addEventListener(f[2], function () {
        if ($('[data-f="' + f[0] + '"]', form).classList.contains("is-error")) setError(form, f[0], "");
      });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      submitJoin(form);
    });
  }

  function setError(form, key, message) {
    var field = $('[data-f="' + key + '"]', form);
    var input = $("input", field);
    var err = $("#g-" + key + "-err", form);
    field.classList.toggle("is-error", !!message);
    input.setAttribute("aria-invalid", message ? "true" : "false");
    err.textContent = message || "";
  }

  function submitJoin(form) {
    var name = $("#g-name", form).value.trim();
    var digits = normalizePhone($("#g-phone", form).value);
    var consent = $("#g-consent", form).checked;
    var badName = name.length < 2;
    var badPhone = digits.length !== 9 || digits[0] === "0";
    setError(form, "name", badName ? "Напишите имя — так бариста к вам обратится" : "");
    setError(form, "phone", badPhone ? "Нужен номер из 9 цифр после +996, например 555 12-34-56" : "");
    setError(form, "consent", consent ? "" : "Без согласия на обработку данных карту выпустить нельзя");
    if (badName) $("#g-name", form).focus();
    else if (badPhone) $("#g-phone", form).focus();
    else if (!consent) $("#g-consent", form).focus();
    if (badName || badPhone || !consent) {
      if (motion()) window.gsap.fromTo($$(".is-error", form), { x: -6 }, { x: 0, duration: 0.4, ease: "elastic.out(1, 0.3)" });
      return;
    }
    S.join(name.charAt(0).toUpperCase() + name.slice(1), digits);
  }

  function buildCard(st) {
    var g = st.guest, n = st.settings.stampsToGift;
    guestRoot.innerHTML =
      '<div class="screen">' +
      '<div class="screen__bar"><span class="screen__brand">' + icon("cup") + " " + esc(CFG.brand.name) + '</span>' +
      '<button class="icon-btn" type="button" data-g="leave" aria-label="Удалить карту из демо и начать заново">' + icon("logout") + "</button></div>" +
      '<h3 class="screen__title">Привет, ' + esc(g.name) + "</h3>" +
      '<div class="loyalty-card" data-g="card">' +
      '<div class="loyalty-card__head"><span class="loyalty-card__brand">' + icon("cup") + " " + esc(CFG.brand.name) + '</span><span class="loyalty-card__kind">карта гостя</span></div>' +
      '<div class="stamps stamps--' + n + '" data-g="stamps" aria-hidden="true"></div>' +
      '<p class="loyalty-card__note" data-g="note"></p>' +
      "</div>" +
      '<div class="qr-card">' +
      '<div class="qr-card__code" data-g="qr" role="img" aria-label="Личный QR-код гостя, обновляется каждые ' + st.settings.qrTtlSec + ' секунд"></div>' +
      "<b>Покажите код бариста</b>" +
      '<div class="qr-card__timer"><span data-g="qrtext">Код обновится через ' + st.settings.qrTtlSec + NBSP + 'с</span><div class="qr-card__track"><div class="qr-card__fill" data-g="qrfill"></div></div></div>' +
      '<p class="fine">Старый скриншот не сработает: код меняется каждые ' + st.settings.qrTtlSec + " секунд.</p>" +
      "</div>" +
      '<div class="actions">' +
      '<button class="btn-soft" type="button" data-open="home">' + icon("home") + "<span>Добавить на экран телефона<small>Бесплатно, открывается как приложение</small></span></button>" +
      '<button class="btn-soft" type="button" data-open="wallet">' + icon("wallet") + "<span>Карта в Apple / Google Wallet<small>По желанию — посмотреть превью</small></span></button>" +
      "</div>" +
      '<div class="history"><h4>История</h4><div data-g="history"></div></div>' +
      "</div>";

    $("[data-g=leave]", guestRoot).addEventListener("click", function () { S.leaveCard(); });
    guestUi.token = "";
    paintStamps(st, null);
    paintHistory(st);
    tickQr(true);
  }

  function celebrate(card) {
    confetti(card);
    if (motion()) window.gsap.fromTo(card, { scale: 0.97 }, { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.5)" });
  }

  // Подарок выдали, пока экран гостя был скрыт (телефонная раскладка) — празднуем, когда его откроют
  function playPendingGift() {
    if (!guestUi.pendingGift) return;
    guestUi.pendingGift = false;
    setTimeout(function () {
      var card = $("[data-g=card]", guestRoot);
      if (card) celebrate(card);
      toast("guest", "Подарок ваш! Приятного кофе", "gift");
    }, 350);
  }

  function paintStamps(st, prev) {
    var g = st.guest, n = st.settings.stampsToGift;
    var box = $("[data-g=stamps]", guestRoot);
    var card = $("[data-g=card]", guestRoot);
    if (!box) return;
    var filled = Math.min(g.stamps, n);
    var prevG = prev && prev.guest && prev.guest.id === g.id ? prev.guest : null;
    var sameRules = prev && prev.settings.stampsToGift === n;
    var redeemed = prevG && sameRules && g.gifts > prevG.gifts;
    var prevFilled = prevG && sameRules && !redeemed ? Math.min(prevG.stamps, n) : filled;

    box.className = "stamps stamps--" + n;
    box.innerHTML = stampSlots(st, filled);
    card.classList.toggle("is-gift", g.stamps >= n);
    $("[data-g=note]", guestRoot).textContent = cardNote(st);

    if (redeemed) {
      if (isVisible("guest")) {
        celebrate(card);
        toast("guest", "Подарок ваш! Приятного кофе", "gift");
      } else {
        guestUi.pendingGift = true;
        markNews("guest");
      }
    }
    if (!motion()) return;
    var gs = window.gsap;
    var slots = $$(".stamp:not(.stamp--gift)", box);
    var gift = $(".stamp--gift", box);

    if (redeemed) {
      gs.from(slots, { scale: 0.4, autoAlpha: 0, duration: 0.4, stagger: 0.05, ease: "back.out(2)", clearProps: "transform,opacity,visibility" });
      return;
    }
    if (filled > prevFilled) {
      for (var i = prevFilled; i < filled; i++) {
        var el = slots[i];
        var delay = (i - prevFilled) * 0.2;
        gs.fromTo(el, { scale: 2.3, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.55, delay: delay, ease: "back.out(2.4)", clearProps: "transform,opacity,visibility" });
        var ring = document.createElement("i");
        ring.className = "stamp__ring";
        el.appendChild(ring);
        gs.fromTo(ring, { scale: 0.7, autoAlpha: 0.9 }, { scale: 1.9, autoAlpha: 0, duration: 0.7, delay: delay + 0.28, ease: "power2.out", onComplete: (function (r) { return function () { r.remove(); }; })(ring) });
      }
      gs.fromTo(card, { y: 0 }, { y: 3, duration: 0.08, delay: 0.3, yoyo: true, repeat: 1, ease: "power1.inOut" });
    }
    if (g.stamps >= n && (!prevG || prevG.stamps < n || !sameRules)) {
      gs.fromTo(gift, { scale: 0.6 }, { scale: 1, duration: 0.8, delay: 0.4, ease: "elastic.out(1, 0.45)" });
      gs.to(gift, { boxShadow: "0 0 0 8px rgba(230,183,101,.25)", duration: 0.6, delay: 1.2, yoyo: true, repeat: 3 });
    }
  }

  function paintHistory(st) {
    var box = $("[data-g=history]", guestRoot);
    if (!box) return;
    box.innerHTML = st.guest.history.slice(0, 8).map(function (h) {
      var text = h.type === "join" ? "Карта выпущена" :
        h.type === "gift" ? "Подарок получен" :
        "+" + h.count + " " + stampsWord(h.count) + " · " + esc(h.by);
      return '<div class="history__row' + (h.type === "gift" ? " is-gift" : "") + '"><span>' + text + "</span><span>" + fmtTime(h.t) + "</span></div>";
    }).join("");
  }

  function renderGuest(st, prev) {
    var view = st.guest ? "card" : "join";
    var newCard = st.guest && st.guest.id !== guestUi.guestId;
    if (view !== guestUi.view || newCard) {
      guestUi.view = view;
      guestUi.guestId = st.guest ? st.guest.id : null;
      guestUi.pendingGift = false;
      if (view === "join") buildJoin(); else buildCard(st);
      if (motion()) window.gsap.from($(".screen", guestRoot).children, { y: 16, autoAlpha: 0, duration: 0.5, stagger: 0.06, ease: "power3.out", clearProps: "all" });
      if (view === "card" && prev && !prev.guest) { toast("guest", "Карта готова! Покажите код бариста", "check"); markNews("guest"); }
      return;
    }
    var rulesChanged = !prev || prev.settings.stampsToGift !== st.settings.stampsToGift || prev.settings.qrTtlSec !== st.settings.qrTtlSec;
    if (view !== "card") {
      var lead = $("[data-g=lead]", guestRoot);
      if (lead && rulesChanged) lead.textContent = joinLead(st.settings.stampsToGift);
      return;
    }
    var pg = prev && prev.guest;
    var changed = rulesChanged || !pg || pg.stamps !== st.guest.stamps || pg.gifts !== st.guest.gifts;
    if (changed) {
      paintStamps(st, prev);
      paintHistory(st);
      if (pg && st.guest.stamps > pg.stamps && st.guest.gifts === pg.gifts) {
        var add = st.guest.stamps - pg.stamps;
        toast("guest", "+" + add + " " + stampsWord(add) + " — спасибо, что вы с нами!", "cup");
        markNews("guest");
      }
    }
    if (prev && prev.clockOffset !== st.clockOffset) { paintHistory(st); tickQr(true); }
  }

  // Живой QR: перерисовываем при смене 30-секундного окна, полоска показывает остаток
  function tickQr(force) {
    var st = S.get();
    if (guestUi.view !== "card" || !st.guest) return;
    var box = $("[data-g=qr]", guestRoot);
    if (!box) return;
    var token = S.currentToken();
    var ttl = st.settings.qrTtlSec * 1000;
    var left = S.msToNextQr();
    if (token !== guestUi.token || force) {
      var first = !guestUi.token;
      guestUi.token = token;
      box.innerHTML = qrSvg("ARCHA-LOYALTY:" + token);
      if (motion() && !first) window.gsap.fromTo(box, { autoAlpha: 0.15, scale: 0.92 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: "power3.out" });
    }
    var text = $("[data-g=qrtext]", guestRoot);
    var fill = $("[data-g=qrfill]", guestRoot);
    if (text) text.textContent = "Код обновится через " + Math.ceil(left / 1000) + NBSP + "с";
    if (fill) fill.style.transform = "scaleX(" + (left / ttl).toFixed(3) + ")";
  }
  setInterval(function () { if (!document.hidden) tickQr(false); }, 250);

  /* ================= Бариста ================= */
  var baristaRoot = $("[data-barista-screen]");
  var bUi = { sig: "", pin: "", pinTimer: 0, qty: 1, result: null, resultCtx: "", busy: false, gen: 0 };

  function baristaView(st) {
    if (!st.session) return "pin";
    return S.scanActive() ? "guest" : "scan";
  }

  // Плашка результата живёт, пока не изменился контекст (экран, гость, правила, штампы)
  function resultCtx(st) {
    var g = st.guest;
    return [baristaView(st), st.session, g && g.id, g && g.stamps, g && g.gifts, st.settings.stampsToGift, st.settings.cooldownMin].join("|");
  }
  function setResult(r) {
    bUi.result = r;
    bUi.resultCtx = r ? resultCtx(S.get()) : "";
    if (r) announce(r.title + (r.text ? ". " + r.text : ""));
  }

  function resultHtml(r) {
    if (!r) return "";
    var action = "";
    if (r.action === "advance") action = '<button class="btn-test" type="button" data-b="advance">' + icon("forward") + "Демо: перемотать время на " + r.waitMin + NBSP + "мин</button>";
    if (r.action === "to-guest" && !wideMq.matches) action = '<button class="btn-test" type="button" data-b="to-guest">' + icon("phone") + "Открыть экран гостя</button>";
    return '<div class="result result--' + r.kind + '"><p class="result__title">' + icon(r.kind === "ok" ? "check" : "alert") + esc(r.title) + "</p>" +
      (r.text ? "<p>" + esc(r.text) + "</p>" : "") + action + "</div>";
  }

  function buildPin() {
    var hints = S.baristas.map(function (b) { return esc(b.name) + " — <b>" + b.pin + "</b>"; }).join(", ");
    var keys = "";
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "back"].forEach(function (k) {
      if (!k) keys += '<span aria-hidden="true"></span>';
      else if (k === "back") keys += '<button type="button" class="keypad__muted" data-key="back" aria-label="Стереть цифру">' + icon("back") + "</button>";
      else keys += '<button type="button" data-key="' + k + '">' + k + "</button>";
    });
    baristaRoot.innerHTML =
      '<div class="screen">' +
      '<div class="screen__bar"><span class="screen__brand">' + icon("cup") + " " + esc(CFG.brand.name) + '</span><span class="screen__chip">режим бариста</span></div>' +
      '<div><h3 class="screen__title" tabindex="-1">Вход по PIN</h3><p class="screen__text">У каждого бариста свой код — каждый штамп подписан именем.</p></div>' +
      '<div class="pin-dots" data-b="dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '<p class="visually-hidden" aria-live="polite" data-b="pinlive"></p>' +
      '<div class="keypad" data-b="keypad">' + keys + "</div>" +
      resultHtml(bUi.result) +
      '<p class="hint">Демо: ' + hints + "</p>" +
      "</div>";
    paintPin();
  }

  function paintPin() {
    $$("[data-b=dots] i", baristaRoot).forEach(function (dot, i) { dot.classList.toggle("is-on", i < bUi.pin.length); });
    var live = $("[data-b=pinlive]", baristaRoot);
    if (live) live.textContent = "Введено цифр: " + bUi.pin.length + " из 4";
  }

  function pressKey(key) {
    if (baristaView(S.get()) !== "pin" || bUi.busy) return;
    var btn = $('[data-key="' + key + '"]', baristaRoot);
    if (btn) { btn.classList.add("is-pressed"); setTimeout(function () { btn.classList.remove("is-pressed"); }, 160); }
    if (key === "back") { bUi.pin = bUi.pin.slice(0, -1); paintPin(); return; }
    if (bUi.pin.length >= 4) return;
    bUi.pin += key;
    paintPin();
    if (bUi.pin.length < 4) return;
    var pin = bUi.pin;
    bUi.busy = true;
    bUi.pinTimer = setTimeout(function () {
      bUi.pin = "";
      bUi.busy = false;
      setResult(null);
      var who = S.login(pin);
      if (!who) {
        setResult({ kind: "warn", title: "Неверный PIN", text: "Попытка записана в журнал владельца." });
        renderBarista(S.get(), true);
        var dots = $("[data-b=dots]", baristaRoot);
        if (motion() && dots) window.gsap.fromTo(dots, { x: -12 }, { x: 0, duration: 0.6, ease: "elastic.out(1, 0.25)" });
      } else {
        toast("barista", "Смена открыта: " + who.name, "key");
      }
    }, 220);
  }

  function buildScan(st, b) {
    baristaRoot.innerHTML =
      '<div class="screen">' +
      '<div class="screen__bar"><span class="screen__brand">' + icon("cup") + " " + esc(b.name) + '</span>' +
      '<button class="icon-btn" type="button" data-b="logout" aria-label="Завершить смену">' + icon("logout") + "</button></div>" +
      '<h3 class="visually-hidden" tabindex="-1">Сканер карты гостя</h3>' +
      '<div class="viewfinder" data-b="vf"><div class="viewfinder__frame"><i></i></div><div class="viewfinder__ghost" data-b="ghost"></div><span class="viewfinder__line" data-b="line"></span><span class="viewfinder__text">Наведите камеру на QR гостя</span></div>' +
      '<button class="btn btn--accent btn--block" type="button" data-b="scan">' + icon("scan") + " Сканировать карту гостя</button>" +
      resultHtml(bUi.result) +
      '<form class="field" data-b="manual" novalidate><label for="b-phone">Гость забыл телефон? Найдите его по номеру</label>' +
      '<div class="manual"><div class="field__control"><span class="field__prefix">…</span><input id="b-phone" inputmode="numeric" maxlength="4" placeholder="4 последние цифры" aria-describedby="b-phone-err"></div>' +
      '<button class="icon-btn" type="submit" aria-label="Найти гостя">' + icon("search") + "</button></div>" +
      '<p class="field__error" id="b-phone-err"></p></form>' +
      '<div class="test-box"><p class="test-box__title">' + icon("shield") + " Проверьте защиту</p>" +
      '<button class="btn-test" type="button" data-b="stale">' + icon("alert") + "Сканировать скриншот QR, снятый 2 минуты назад</button></div>" +
      "</div>";
  }

  function buildGuestPanel(st, b) {
    var g = st.guest, n = st.settings.stampsToGift;
    var filled = Math.min(g.stamps, n);
    var ready = g.stamps >= n;
    var cool = S.cooldownLeftMin();
    var dots = "";
    for (var i = 0; i < n; i++) dots += '<i class="' + (i < filled ? "is-on" : "") + '"></i>';
    dots += '<i class="is-gift' + (ready ? " is-on" : "") + '"></i>';
    var label = bUi.qty === 1 ? "Поставить штамп" : "Поставить " + bUi.qty + " " + stampsWord(bUi.qty);
    baristaRoot.innerHTML =
      '<div class="screen">' +
      '<div class="screen__bar"><span class="screen__brand">' + icon("cup") + " " + esc(b.name) + '</span>' +
      '<button class="icon-btn" type="button" data-b="close" aria-label="Закрыть карту гостя">' + icon("x") + "</button></div>" +
      '<div class="guest-panel" data-b="panel">' +
      '<div class="guest-panel__head"><div><h3 class="guest-panel__name" tabindex="-1">' + esc(g.name) + '</h3><p class="guest-panel__phone">' + esc(S.maskPhone(g.phone)) + "</p></div>" +
      (st.scan && st.scan.manual ? '<span class="guest-panel__flag">без QR — в журнал</span>' : "") + "</div>" +
      '<div class="mini-stamps" role="img" aria-label="' + filled + " из " + n + ' штампов">' + dots + "</div>" +
      '<p class="screen__text">' + filled + " из " + n + " · подарков получено: " + g.gifts + "</p>" +
      "</div>" +
      (ready ? '<button class="btn btn--gift btn--block" type="button" data-b="redeem">' + icon("gift") + " Выдать подарок</button>" : "") +
      '<div class="qty"><span class="qty__label" id="b-qty">Кофе в заказе</span><div class="qty__ctrl" role="group" aria-labelledby="b-qty">' +
      '<button type="button" data-b="minus" aria-label="Меньше"' + (bUi.qty <= 1 ? " disabled" : "") + ">" + icon("minus") + "</button>" +
      "<output>" + bUi.qty + "</output>" +
      '<button type="button" data-b="plus" aria-label="Больше"' + (bUi.qty >= 3 ? " disabled" : "") + ">" + icon("plus") + "</button></div></div>" +
      '<button class="btn btn--accent btn--block" type="button" data-b="stamp">' + icon("check") + " " + label + "</button>" +
      resultHtml(bUi.result) +
      (cool ? '<p class="hint">Пауза: следующий штамп этому гостю — через ' + cool + NBSP + "мин</p>" : "") +
      '<button class="btn btn--ghost-light btn--block" type="button" data-b="close">Следующий гость</button>' +
      "</div>";
  }

  function renderBarista(st, force) {
    if (bUi.result && resultCtx(st) !== bUi.resultCtx) setResult(null);
    var view = baristaView(st);
    var b = S.currentBarista();
    var g = st.guest;
    var sig = [view, b && b.id, g && g.id, g && g.stamps, g && g.gifts, st.settings.stampsToGift, st.settings.cooldownMin,
      st.scan && st.scan.manual, bUi.qty, JSON.stringify(bUi.result), S.cooldownLeftMin(), wideMq.matches].join("|");
    if (sig === bUi.sig && !force) return;
    var viewChanged = bUi.sig.split("|")[0] !== view;
    bUi.sig = sig;

    // фокус клавиатуры не должен теряться при перерисовке экрана
    var active = document.activeElement;
    var focusSel = null;
    if (active && baristaRoot.contains(active) && active !== baristaRoot) {
      if (active.getAttribute("data-b")) focusSel = '[data-b="' + active.getAttribute("data-b") + '"]';
      else if (active.getAttribute("data-key")) focusSel = '[data-key="' + active.getAttribute("data-key") + '"]';
      else if (active.id) focusSel = "#" + active.id;
      else focusSel = "h3";
    }
    var keepPhone = $("#b-phone", baristaRoot);
    var phoneValue = keepPhone ? keepPhone.value : "";

    if (view === "pin") buildPin();
    else if (view === "scan") { buildScan(st, b); var p = $("#b-phone", baristaRoot); if (p) p.value = phoneValue; }
    else buildGuestPanel(st, b);

    if (focusSel) {
      var target = $(focusSel, baristaRoot) || $("h3", baristaRoot);
      if (target) target.focus({ preventScroll: true });
    }
    if (viewChanged && motion()) window.gsap.from($(".screen", baristaRoot).children, { y: 14, autoAlpha: 0, duration: 0.45, stagger: 0.05, ease: "power3.out", clearProps: "all" });
  }

  // Анимация «сканирования»: в рамке проявляется QR, по нему бежит линия
  function scanAnimation(token) {
    var vf = $("[data-b=vf]", baristaRoot);
    if (!vf) return Promise.resolve();
    var ghost = $("[data-b=ghost]", vf);
    var line = $("[data-b=line]", vf);
    ghost.innerHTML = qrSvg("ARCHA-LOYALTY:" + token);
    vf.classList.add("is-scanning");
    if (!motion()) return wait(150);
    var gs = window.gsap;
    return new Promise(function (resolve) {
      gs.timeline({ onComplete: resolve })
        .fromTo(ghost, { autoAlpha: 0, scale: 0.8, rotation: -6 }, { autoAlpha: 0.9, scale: 1, rotation: 0, duration: 0.35, ease: "power2.out" })
        .fromTo(line, { top: "14%" }, { top: "84%", duration: 0.32, repeat: 1, yoyo: true, ease: "sine.inOut" }, 0.1)
        .to(vf, { boxShadow: "inset 0 0 0 3px rgba(230,183,101,.9)", duration: 0.12, yoyo: true, repeat: 1 }, ">-0.05");
    });
  }

  function doScan(kind) {
    var st = S.get();
    if (bUi.busy || baristaView(st) !== "scan") return Promise.resolve();
    if (!st.guest) {
      setResult({ kind: "warn", title: "У гостя ещё нет карты", text: "Сначала получите карту на экране гостя — там будет QR для сканирования.", action: "to-guest" });
      renderBarista(S.get(), true);
      return Promise.resolve();
    }
    bUi.busy = true;
    var gen = bUi.gen;
    var token = kind === "stale" ? S.staleToken(2) : S.currentToken();
    return scanAnimation(token).then(function () {
      if (gen !== bUi.gen) return; // демо сбросили, пока шла анимация
      bUi.busy = false;
      var res = S.scan(kind === "stale" ? token : S.currentToken());
      if (res.ok) {
        setResult(null);
        bUi.qty = 1;
      } else if (res.reason === "expired") {
        var mins = kind === "stale" ? 2 : Math.max(1, Math.floor(res.ageSec / 60));
        setResult({ kind: "warn", title: "Код устарел — штамп не поставлен", text: "QR снят " + mins + NBSP + "мин назад. Старый скриншот или фото чужой карты не пройдут: попросите гостя открыть карту." });
        toast("owner", "Журнал: отклонён устаревший QR", "alert");
        markNews("owner");
      } else if (res.reason === "forged" || res.reason === "unknown") {
        setResult({ kind: "warn", title: "Карта не распознана", text: "Попросите гостя открыть карту ещё раз." });
      }
      renderBarista(S.get(), true);
    });
  }

  function doStamp() {
    var res = S.stamp(bUi.qty);
    var st = S.get();
    if (res.ok) {
      var n = st.settings.stampsToGift;
      bUi.qty = 1;
      setResult({ kind: "ok", title: "+" + res.count + " " + stampsWord(res.count) + " · " + st.guest.name,
        text: st.guest.stamps >= n ? "Карта заполнена — можно выдать подарок." : "Теперь " + Math.min(st.guest.stamps, n) + " из " + n + ". Гость видит штамп у себя сразу.", action: "to-guest" });
      markNews("owner");
    } else if (res.reason === "cooldown") {
      var when = res.sinceMs < 60000 ? "только что" : Math.floor(res.sinceMs / 60000) + NBSP + "мин назад";
      setResult({ kind: "warn", title: "Отклонено: повторный штамп", text: "Этому гостю штамп ставили " + when + ". Пауза — " + st.settings.cooldownMin + NBSP + "мин: лишний штамп не пройдёт, а попытка уже видна в журнале владельца.", action: "advance", waitMin: res.waitMin });
      markNews("owner");
    }
    renderBarista(S.get(), true);
    var panel = $("[data-b=panel]", baristaRoot);
    if (res.ok && motion() && panel) window.gsap.fromTo(panel, { scale: 0.98 }, { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.5)" });
    return res;
  }

  function doRedeem() {
    var res = S.redeem();
    if (res.ok) {
      setResult({ kind: "ok", title: "Подарок выдан", text: res.carry ? "Лишние штампы перенесены на новый круг: " + res.carry + "." : "Новый круг начался с нуля.", action: "to-guest" });
      markNews("owner");
    }
    renderBarista(S.get(), true);
    return res;
  }

  function doAdvance() {
    var minutes = S.cooldownLeftMin() || S.get().settings.cooldownMin;
    S.advance(minutes * 60 * 1000);
    var left = S.cooldownLeftMin();
    if (left) setResult({ kind: "warn", title: "Пауза ещё идёт", text: "Осталось " + left + NBSP + "мин.", action: "advance", waitMin: left });
    else setResult({ kind: "ok", title: "Прошло " + minutes + NBSP + "мин", text: "Пауза закончилась — штамп можно ставить." });
    renderBarista(S.get(), true);
  }

  baristaRoot.addEventListener("click", function (e) {
    var key = e.target.closest("[data-key]");
    if (key) { pressKey(key.getAttribute("data-key")); return; }
    var btn = e.target.closest("[data-b]");
    if (!btn || btn.tagName === "FORM") return;
    var action = btn.getAttribute("data-b");
    if (action === "logout") { setResult(null); S.logout(); }
    else if (action === "scan") doScan("live");
    else if (action === "stale") doScan("stale");
    else if (action === "close") { setResult(null); S.closeScan(); }
    else if (action === "minus") { bUi.qty = Math.max(1, bUi.qty - 1); renderBarista(S.get()); }
    else if (action === "plus") { bUi.qty = Math.min(3, bUi.qty + 1); renderBarista(S.get()); }
    else if (action === "stamp") doStamp();
    else if (action === "redeem") doRedeem();
    else if (action === "to-guest") showRole("guest");
    else if (action === "advance") doAdvance();
  });

  baristaRoot.addEventListener("submit", function (e) {
    var form = e.target.closest("[data-b=manual]");
    if (!form) return;
    e.preventDefault();
    var input = $("#b-phone", form);
    var err = $("#b-phone-err", form);
    var res = S.findByPhone(input.value);
    if (!res.ok) {
      err.textContent = !S.get().guest ? "Гостей с картой пока нет — получите карту на экране гостя" : "Гость с такими цифрами не найден";
      form.classList.add("is-error");
      input.setAttribute("aria-invalid", "true");
      input.focus();
      return;
    }
    bUi.qty = 1;
    setResult({ kind: "warn", title: "Найден по номеру, без QR", text: "Ручной ввод разрешён, но каждая такая операция помечается в журнале владельца." });
    renderBarista(S.get(), true);
  });

  // PIN с физической клавиатуры, когда экран бариста виден
  document.addEventListener("keydown", function (e) {
    if (!modal.hidden || !isVisible("barista") || baristaView(S.get()) !== "pin") return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pressKey(e.key); }
    else if (e.key === "Backspace" && baristaRoot.contains(document.activeElement)) { e.preventDefault(); pressKey("back"); }
  });

  /* ================= Владелец ================= */
  var ownerRoot = $("[data-owner-screen]");
  var oUi = { built: false, journalIds: [], barsPlayed: false };
  var ACTION_ICON = { join: "phone", stamp: "cup", gift: "gift", blocked: "alert", manual: "search" };

  function ownerNumbers(st) {
    var seed = CFG.seed;
    return {
      guests: seed.guests + (st.guest ? 1 : 0),
      stamps: seed.stamps30 + st.live.stamps,
      gifts: seed.gifts30 + st.live.gifts,
      returning: seed.returning
    };
  }

  function buildOwner() {
    var segStamps = [5, 6, 8, 9].map(function (v) { return '<button type="button" data-set="stampsToGift" data-val="' + v + '">' + v + "</button>"; }).join("");
    var segCool = [5, 15, 30].map(function (v) { return '<button type="button" data-set="cooldownMin" data-val="' + v + '">' + v + NBSP + "мин</button>"; }).join("");
    ownerRoot.innerHTML =
      '<div class="board__in">' +
      '<div class="board__head"><h3 class="board__title">Панель владельца</h3><span class="screen__chip">пример за 30 дней</span></div>' +
      '<div class="kpis">' +
      kpi("guests", "Гостей в программе") + kpi("stamps", "Штампов поставлено") + kpi("gifts", "Подарков выдано") + kpi("returning", "Вернулись повторно") +
      "</div>" +
      '<div class="board__cols">' +
      '<div class="panel"><h4 class="panel__title">Штампы по дням <span>последние 14 дней</span></h4><div class="chart" data-o="chart" role="img"></div></div>' +
      '<div class="panel"><h4 class="panel__title">Журнал операций <span>кто, кому и когда</span></h4><div class="journal" data-o="journal" data-lenis-prevent></div></div>' +
      '<div class="panel"><h4 class="panel__title">Правила программы <span>меняются сразу у всех</span></h4>' +
      '<div class="rule"><span class="rule__label" id="r-stamps">Штампов до подарка</span><div class="seg" role="group" aria-labelledby="r-stamps">' + segStamps + '</div><span class="rule__hint" data-o="rulehint"></span></div>' +
      '<div class="rule"><span class="rule__label" id="r-cool">Пауза между штампами одному гостю</span><div class="seg" role="group" aria-labelledby="r-cool">' + segCool + "</div></div>" +
      "</div>" +
      '<div class="panel"><h4 class="panel__title">Во что обходятся подарки</h4>' +
      '<div class="money"><label for="o-cost">Себестоимость чашки</label><span class="nowrap"><input id="o-cost" type="number" inputmode="numeric" min="10" max="500" step="5">' + NBSP + "сом</span></div>" +
      '<p class="rule__hint" data-o="giftcost"></p></div>' +
      '<p class="board__note">' + icon("shield") + "<span>Без абонентской платы: сервер и база работают на бесплатном тарифе Cloudflare. Выгрузка гостей в Excel — в рабочей версии.</span></p>" +
      "</div></div>";

    ownerRoot.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-set]");
      if (!btn) return;
      S.setSetting(btn.getAttribute("data-set"), Number(btn.getAttribute("data-val")));
      announce("Правило изменено: " + btn.textContent);
    });
    var cost = $("#o-cost", ownerRoot);
    cost.value = S.get().settings.cupCost;
    cost.addEventListener("input", function () {
      var v = Number(cost.value);
      if (v >= 10 && v <= 500) S.setSetting("cupCost", v);
    });

    // Столбики графика вырастают, когда панель впервые попадает в кадр (и на телефоне — при открытии вкладки)
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (!entries.some(function (en) { return en.isIntersecting; }) || oUi.barsPlayed) return;
        oUi.barsPlayed = true;
        io.disconnect();
        if (motion()) window.gsap.from($$(".chart__bar i", ownerRoot), { scaleY: 0, duration: 0.7, stagger: 0.03, ease: "power3.out", clearProps: "transform" });
      }, { threshold: 0.4 });
      io.observe($("[data-o=chart]", ownerRoot));
    }
    oUi.built = true;
  }

  function kpi(key, label) {
    return '<div class="kpi"><span class="kpi__label">' + label + '</span><b class="kpi__value" data-k="' + key + '">0</b><span class="kpi__delta" data-kd="' + key + '"></span></div>';
  }

  function setNumber(el, value, suffix, animate) {
    var from = Number(el.getAttribute("data-v") || 0);
    el.setAttribute("data-v", value);
    var write = function (v) { el.textContent = Math.round(v).toLocaleString("ru-RU").replace(/\s/g, NBSP) + (suffix || ""); };
    if (animate && motion() && from !== value) {
      var o = { v: from };
      window.gsap.to(o, { v: value, duration: 0.6, ease: "power2.out", onUpdate: function () { write(o.v); } });
      window.gsap.fromTo(el, { color: "#c77b3b" }, { color: "#24170f", duration: 1.2 });
    } else write(value);
  }

  function paintChart(st) {
    var box = $("[data-o=chart]", ownerRoot);
    var data = CFG.seed.daily.slice();
    data[data.length - 1] += st.live.stamps;
    var max = Math.max.apply(null, data);
    var today = new Date(S.now());
    box.setAttribute("aria-label", "Штампы по дням за 14 дней, сегодня — " + data[data.length - 1]);
    box.innerHTML = data.map(function (v, i) {
      var d = new Date(today.getTime() - (data.length - 1 - i) * DAY);
      var isToday = i === data.length - 1;
      return '<div class="chart__bar' + (isToday ? " is-today" : "") + '" title="' + v + '"><i style="height:' + Math.max(4, Math.round((v / max) * 92)) + 'px"></i><small>' + (isToday ? "сег." : d.getDate()) + "</small></div>";
    }).join("");
  }

  function paintJournal(st, animate) {
    var box = $("[data-o=journal]", ownerRoot);
    var fresh = [];
    box.innerHTML = st.journal.slice(0, 30).map(function (j) {
      if (oUi.journalIds.length && oUi.journalIds.indexOf(j.id) === -1) fresh.push(j.id);
      var tag = j.action === "blocked" ? " · <b>отклонено</b>" : j.action === "manual" ? " · <b>без QR — проверить</b>" : "";
      return '<div class="journal__row' + (j.flag ? " is-" + j.flag : "") + '" data-id="' + j.id + '">' +
        '<span class="journal__icon">' + icon(ACTION_ICON[j.action] || "list") + "</span>" +
        '<span class="journal__text">' + esc(j.text) + "</span>" +
        '<span class="journal__meta">' + fmtTime(j.t) + " · " + esc(j.who) + tag + "</span></div>";
    }).join("");
    oUi.journalIds = st.journal.map(function (j) { return j.id; });
    if (animate && motion() && fresh.length) {
      var rows = fresh.map(function (id) { return box.querySelector('[data-id="' + id + '"]'); }).filter(Boolean);
      window.gsap.from(rows, { x: -20, autoAlpha: 0, backgroundColor: "rgba(230,183,101,.35)", duration: 0.6, stagger: 0.08, ease: "power3.out", clearProps: "all" });
    }
  }

  function renderOwner(st, prev) {
    if (!oUi.built) buildOwner();
    var nums = ownerNumbers(st);
    var animate = !!prev;
    setNumber($('[data-k="guests"]', ownerRoot), nums.guests, "", animate);
    setNumber($('[data-k="stamps"]', ownerRoot), nums.stamps, "", animate);
    setNumber($('[data-k="gifts"]', ownerRoot), nums.gifts, "", animate);
    setNumber($('[data-k="returning"]', ownerRoot), nums.returning, "%", animate);
    $('[data-kd="guests"]', ownerRoot).textContent = st.guest ? "+1 в демо" : "";
    $('[data-kd="stamps"]', ownerRoot).textContent = st.live.stamps ? "+" + st.live.stamps + " в демо" : "";
    $('[data-kd="gifts"]', ownerRoot).textContent = st.live.gifts ? "+" + st.live.gifts + " в демо" : "";
    var rd = $('[data-kd="returning"]', ownerRoot);
    rd.textContent = "пришли 2 раза и больше";
    rd.classList.add("is-muted");

    paintChart(st);
    var journalChanged = !prev || prev.journal.length !== st.journal.length || (prev.journal[0] && st.journal[0] && prev.journal[0].id !== st.journal[0].id) || prev.clockOffset !== st.clockOffset;
    if (journalChanged) paintJournal(st, animate);

    $$("[data-set]", ownerRoot).forEach(function (btn) {
      var on = Number(btn.getAttribute("data-val")) === st.settings[btn.getAttribute("data-set")];
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var n = st.settings.stampsToGift;
    $("[data-o=rulehint]", ownerRoot).textContent = (n + 1) + "-й кофе — бесплатно. Скидка для постоянных гостей ≈" + NBSP + Math.round(100 / (n + 1)) + "%.";
    var cost = $("#o-cost", ownerRoot);
    if (document.activeElement !== cost) cost.value = st.settings.cupCost;
    $("[data-o=giftcost]", ownerRoot).innerHTML = "Подарков за 30 дней: <b>" + nums.gifts + "</b> × " + st.settings.cupCost + NBSP + "сом = <b>" + fmtMoney(nums.gifts * st.settings.cupCost) + "</b>. Считаем по себестоимости, а не по цене в меню.";
  }

  /* ================= Общая перерисовка ================= */
  function renderAll(st, prev) {
    renderGuest(st, prev);
    renderBarista(st);
    renderOwner(st, prev);
  }
  S.subscribe(renderAll);
  renderAll(S.get(), null);
  showRole("guest", { scroll: false });
  // время в демо идёт: пауза бариста и метки «сегодня» обновляются раз в 20 секунд
  setInterval(function () { if (!document.hidden) renderBarista(S.get()); }, 20000);

  /* ================= Сброс и сценарий ================= */
  var auto = { token: 0, running: false };
  var header = $("[data-header]");
  var autoBtn = $("[data-autoplay-toggle]");
  var banner = $("[data-autoplay-banner]");
  var bannerText = $("[data-autoplay-step]");

  function resetLocal() {
    clearTimeout(bUi.pinTimer);
    bUi.pin = ""; bUi.qty = 1; bUi.busy = false; bUi.sig = ""; bUi.gen++;
    setResult(null);
    guestUi.view = null;          // форма гостя пересоберётся начисто
    guestUi.pendingGift = false;
    $$(".board, [data-o=journal], .device__screen").forEach(function (el) { el.scrollTop = 0; });
  }

  $("[data-demo-reset]").addEventListener("click", function () {
    stopAutoplay();
    resetLocal();
    S.reset();
    renderAll(S.get(), null);
    showRole("guest", { scroll: false });
    toast("guest", "Демо сброшено", "reset");
  });

  function setAutoUi(on) {
    auto.running = on;
    banner.hidden = !on;
    if (autoBtn) autoBtn.innerHTML = on ? icon("stop") + " <span>Остановить сценарий</span>" : icon("play") + " <span>Сценарий за 30 секунд</span>";
  }

  function stopAutoplay() {
    if (!auto.running) return;
    auto.token++;
    setAutoUi(false);
  }

  function scrollToDemo() {
    var target = wideMq.matches ? $(".demo__controls") : $("#demo-title");
    if (window.MotionKit && window.MotionKit.scrollTo) window.MotionKit.scrollTo(target, reduceMq.matches);
    else target.scrollIntoView({ behavior: reduceMq.matches ? "auto" : "smooth" });
  }

  // На телефоне — к вкладкам ролей, чтобы экран был виден целиком (вкладки прилипают под шапкой)
  function scrollToStage() {
    var stage = $(".stage");
    var target = stage.getBoundingClientRect().top + window.scrollY - (header.offsetHeight + 90);
    if (window.MotionKit && window.MotionKit.lenis) window.MotionKit.lenis.scrollTo(target, { duration: 0.9, immediate: reduceMq.matches });
    else window.scrollTo({ top: target, behavior: reduceMq.matches ? "auto" : "smooth" });
  }

  async function runAutoplay() {
    var my = ++auto.token;
    setAutoUi(true);
    var alive = function () { if (my !== auto.token) throw new Error("stopped"); };
    var pause = async function (ms) { await wait(ms); alive(); };
    var step = function (text) { alive(); bannerText.textContent = text; announce(text); };
    var press = async function (el, ms) {
      alive();
      if (!el) throw new Error("stopped"); // кнопки нет — значит пользователь вмешался, сценарий честно останавливаем
      el.classList.add("is-pressed");
      if (motion()) window.gsap.fromTo(el, { scale: 0.96 }, { scale: 1, duration: 0.3, ease: "back.out(2)" });
      await pause(ms || 160);
      el.classList.remove("is-pressed");
      el.click();
    };
    var type = async function (input, text) {
      alive();
      input.value = "";
      for (var i = 0; i < text.length; i++) {
        input.value += text[i];
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await pause(55);
      }
    };

    try {
      resetLocal();
      S.reset(true); // правила, выбранные владельцем, сохраняем
      showRole("guest", { scroll: false });
      if (!wideMq.matches) scrollToStage();
      await pause(700);

      step("Шаг 1 из 4 · Гость отсканировал QR на кассе и получает карту");
      var form = $("[data-g=join]", guestRoot);
      await type($("#g-name", form), CFG.autoplayGuest.name);
      await type($("#g-phone", form), CFG.autoplayGuest.phone);
      $("#g-consent", form).checked = true;
      await pause(250);
      await press($('button[type="submit"]', form), 200);
      await pause(1300);

      step("Шаг 2 из 4 · Бариста входит по личному PIN");
      showRole("barista");
      await pause(500);
      var pin = S.baristas[0].pin;
      for (var i = 0; i < pin.length; i++) { pressKey(pin[i]); await pause(220); }
      await pause(800);

      var n = S.get().settings.stampsToGift;
      for (var visit = 1; visit <= n; visit++) {
        if (visit > 2) S.advance(DAY);
        var what = visit === 2 ? "бариста ставит штамп" : "бариста сканирует карту";
        step("Шаг 3 из 4 · Визит " + visit + " из " + n + (visit > 2 ? " — на следующий день" : "") + ": " + what);
        showRole("barista");
        await pause(300);
        if (visit !== 2) {
          await press($("[data-b=scan]", baristaRoot), 120);
          await wait(motion() ? 1200 : 400); alive();
        }
        await press($("[data-b=stamp]", baristaRoot), 160);
        await pause(450);
        if (visit === 1) {
          // Показываем защиту: второй штамп сразу не пройдёт
          step("Защита · Бариста пробует поставить ещё один штамп сразу — система не даёт");
          await pause(800);
          await press($("[data-b=stamp]", baristaRoot), 160);
          await pause(1600);
          step("Защита · В демо паузу можно «перемотать» — в жизни гость просто придёт позже");
          await press($("[data-b=advance]", baristaRoot), 300);
          await pause(800);
          continue;
        }
        if (!wideMq.matches) { showRole("guest"); await pause(1000); } else await pause(600);
        if (visit < n) { setResult(null); S.closeScan(); }
      }

      step("Шаг 4 из 4 · Карта заполнена — бариста выдаёт " + (n + 1) + "-й кофе в подарок");
      showRole("barista");
      await pause(600);
      await press($("[data-b=redeem]", baristaRoot), 200);
      await pause(300);
      showRole("guest");
      await pause(1600);

      step("Готово. Панель владельца уже показывает новые штампы и подарок");
      showRole("owner");
      await pause(2200);
      if (my === auto.token) setAutoUi(false);
    } catch (err) {
      if (my === auto.token) setAutoUi(false);
      if (err && err.message !== "stopped") throw err;
    }
  }

  function startAutoplay(scroll) {
    if (auto.running) { stopAutoplay(); return; }
    if (scroll && wideMq.matches) scrollToDemo();
    runAutoplay();
  }

  if (autoBtn) autoBtn.addEventListener("click", function () { startAutoplay(false); });
  $$("[data-autoplay-start]").forEach(function (btn) {
    btn.addEventListener("click", function () { if (auto.running) stopAutoplay(); startAutoplay(true); });
  });
  $$("[data-autoplay-stop]").forEach(function (btn) { btn.addEventListener("click", stopAutoplay); });
  // Пользователь сам нажал что-то в демо — сценарий уступает место (программные клики сценария не считаются)
  $(".stage").addEventListener("click", function (e) { if (e.isTrusted && auto.running) stopAutoplay(); }, true);
  var tryLink = $("[data-protect-try]");
  if (tryLink) tryLink.addEventListener("click", function () { showRole("barista", { scroll: false }); });

  window.LoyaltyDemo = { showRole: showRole, qrSvg: qrSvg, stop: stopAutoplay };
})();
