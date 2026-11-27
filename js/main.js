/* Сцены страницы: герой, «как это работает», мелкие детали.
   Эффекты на data-атрибутах делает motion-kit, здесь — то, что уникально для этого сайта. */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var qrSvg = window.LoyaltyDemo ? window.LoyaltyDemo.qrSvg : function () { return ""; };
  var gsap = window.gsap;

  // Шапка получает линию снизу после начала прокрутки
  var header = $("[data-header]");
  var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Статичные QR на иллюстрациях
  $$("[data-static-qr]").forEach(function (el) { el.innerHTML = qrSvg("ARCHA-DEMO-" + el.getAttribute("data-static-qr")); });

  // QR в герое: обновляется каждые 30 секунд, как настоящий
  var heroQr = $("[data-hero-qr]");
  var heroCount = $("[data-hero-count]");
  var heroLeft = 24, heroWin = 0;
  function paintHeroQr() { heroQr.innerHTML = qrSvg("ARCHA-HERO-" + heroWin); }
  paintHeroQr();
  setInterval(function () {
    if (document.hidden) return;
    heroLeft -= 1;
    if (heroLeft <= 0) {
      heroLeft = 30;
      heroWin += 1;
      paintHeroQr();
      if (gsap && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.fromTo(heroQr, { autoAlpha: 0.2, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.45 });
      }
    }
    heroCount.textContent = heroLeft;
  }, 1000);

  if (!gsap) return;

  var mm = gsap.matchMedia();

  /* ---------- Герой: карта сама набирает штампы ---------- */
  var heroStamps = $$("[data-hero-stamps] .stamp:not(.stamp--gift)");
  var heroGift = $("[data-hero-stamps] .stamp--gift");
  var heroNote = $("[data-hero-note]");
  var heroCard = $(".loyalty-card--hero");

  function heroState(count) {
    heroStamps.forEach(function (s, i) { s.classList.toggle("is-on", i < count); });
    heroGift.classList.toggle("is-on", count >= heroStamps.length);
    heroCard.classList.toggle("is-gift", count >= heroStamps.length);
    var left = heroStamps.length - count;
    heroNote.textContent = left > 0 ? "Ещё " + left + " кофе — и седьмой в подарок" : "Подарок готов! Покажите код бариста";
  }

  mm.add("(prefers-reduced-motion: reduce)", function () { heroState(4); });

  mm.add("(prefers-reduced-motion: no-preference)", function () {
    heroState(0);
    // Таймлайн только «дирижирует»: каждый шаг запускает свои короткие твины, поэтому повтор не ломает состояния
    var tl = gsap.timeline({ repeat: -1, repeatDelay: 0.6, delay: 1.4 });
    var badge = $(".hero__badge--a");
    heroStamps.forEach(function (stamp, i) {
      tl.call(function () {
        heroState(i + 1);
        gsap.fromTo(stamp, { scale: 2.1, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.5, ease: "back.out(2.4)" });
        gsap.fromTo(badge, { scale: 1 }, { scale: 1.08, duration: 0.15, yoyo: true, repeat: 1, delay: 0.15 });
      }, null, i * 0.75);
    });
    var end = heroStamps.length * 0.75;
    tl.call(function () {
      gsap.fromTo(heroGift, { scale: 0.6 }, { scale: 1, duration: 0.9, ease: "elastic.out(1, 0.45)" });
    }, null, end)
      .call(function () {
        gsap.to(heroStamps.concat(heroGift), { autoAlpha: 0, scale: 0.6, duration: 0.35, stagger: 0.04, ease: "power2.in" });
      }, null, end + 2.2)
      .call(function () {
        heroState(0);
        gsap.set(heroStamps.concat(heroGift), { clearProps: "all" });
      }, null, end + 2.9);

    // Плашки слегка парят, пар над телефоном рисуется и уходит
    gsap.to(".hero__badge--b", { y: -10, duration: 2.4, yoyo: true, repeat: -1, ease: "sine.inOut" });
    var steam = $$("[data-steam]");
    var steamTl = window.DrawSVGPlugin
      ? gsap.timeline({ repeat: -1 })
        .fromTo(steam, { drawSVG: "0% 0%" }, { drawSVG: "0% 100%", duration: 1.6, stagger: 0.35, ease: "sine.inOut" })
        .to(steam, { drawSVG: "100% 100%", duration: 1.4, stagger: 0.35, ease: "sine.in" }, ">-0.6")
      : null;

    return function () {
      tl.kill();
      if (steamTl) steamTl.kill();
      heroState(4);
    };
  });

  /* ---------- «Как это работает»: главная сцена со скроллом ---------- */
  var how = $(".how");
  var steps = $$(".how__step", how);
  var stage = $(".how__stage", how);
  var numEl = $("[data-how-num]", how);
  var barEl = $("[data-how-bar]", how);

  mm.add("(min-width: 900px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)", function () {
    how.classList.add("is-scene");
    var texts = steps.map(function (s) { return $(".how__text", s); });
    var shots = steps.map(function (s) { return $(".how__shot", s); });
    // тексты — только прозрачность, чтобы скринридер читал все четыре шага
    gsap.set(texts.slice(1), { opacity: 0, y: 50 });
    gsap.set(shots.slice(1), { autoAlpha: 0, scale: 1.06 });

    var tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: {
        trigger: stage,
        start: "top top+=" + header.offsetHeight,
        end: "+=" + steps.length * 90 + "%",
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        onUpdate: function (self) {
          var index = Math.min(steps.length - 1, Math.floor(self.progress * steps.length * 0.999));
          numEl.textContent = "0" + (index + 1);
          gsap.set(barEl, { scaleX: self.progress });
        }
      }
    });

    steps.forEach(function (step, i) {
      if (i === 0) { tl.to({}, { duration: 0.6 }); return; }
      var at = "step" + i;
      tl.addLabel(at)
        .to(texts[i - 1], { opacity: 0, y: -50, duration: 0.5 }, at)
        .to(shots[i - 1], { autoAlpha: 0, scale: 0.94, duration: 0.5 }, at)
        .to(texts[i], { opacity: 1, y: 0, duration: 0.5 }, at + "+=0.25")
        .to(shots[i], { autoAlpha: 1, scale: 1, duration: 0.5 }, at + "+=0.25");
      if (i === 2) tl.fromTo($$(".stamp", shots[i]), { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.35, stagger: 0.05, ease: "back.out(2)" }, at + "+=0.35");
      if (i === 3) tl.fromTo($$(".shot__bars i", shots[i]), { scaleY: 0 }, { scaleY: 1, duration: 0.4, stagger: 0.04, ease: "power3.out" }, at + "+=0.4");
      tl.to({}, { duration: 0.6 });
    });

    // линия сканера в шаге 2 бегает сама
    var line = gsap.fromTo($(".shot__line", how), { top: "18%" }, { top: "82%", duration: 1.1, repeat: -1, yoyo: true, ease: "sine.inOut" });

    ScrollTrigger.sort();
    ScrollTrigger.refresh();

    return function () {
      line.kill();
      how.classList.remove("is-scene");
      gsap.set(texts.concat(shots), { clearProps: "all" });
    };
  });

  // На телефоне шаги просто появляются по очереди
  mm.add("(max-width: 899px), (max-height: 639px)", function () {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    steps.forEach(function (step) {
      gsap.from(step, { y: 40, autoAlpha: 0, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: step, start: "top 88%", once: true } });
    });
    var line = gsap.fromTo($(".shot__line", how), { top: "18%" }, { top: "82%", duration: 1.1, repeat: -1, yoyo: true, ease: "sine.inOut" });
    return function () { line.kill(); };
  });

  /* ---------- Демо: устройства выезжают при появлении ---------- */
  mm.add("(min-width: 1200px) and (prefers-reduced-motion: no-preference)", function () {
    gsap.from($$(".stage__col"), {
      y: 60, autoAlpha: 0, duration: 0.9, stagger: 0.12, ease: "power3.out",
      scrollTrigger: { trigger: ".stage", start: "top 85%", once: true },
      clearProps: "transform,opacity,visibility"
    });
  });

  /* ---------- Детали героя: печать вращается, цифра 7 уходит с параллаксом ---------- */
  mm.add("(prefers-reduced-motion: no-preference)", function () {
    var seal = gsap.to(".hero__seal svg", { rotation: 360, duration: 22, repeat: -1, ease: "none", transformOrigin: "50% 50%" });
    gsap.to(".hero__seal", {
      rotation: 120, ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true }
    });
    gsap.fromTo(".hero__seven", { yPercent: 0 }, {
      yPercent: -18, ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true }
    });
    return function () { seal.kill(); };
  });

  /* ---------- Стоимость: «0» проявляется с прокруткой ---------- */
  mm.add("(prefers-reduced-motion: no-preference)", function () {
    var zero = $(".cost__big span");
    if (!zero || !window.ScrambleTextPlugin) return;
    ScrollTrigger.create({
      trigger: ".cost", start: "top 75%", once: true,
      onEnter: function () { gsap.to(zero, { duration: 1.2, scrambleText: { text: "0", chars: "0123456789", speed: 0.5 } }); }
    });
  });
})();
