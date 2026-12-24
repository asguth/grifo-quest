// SPDX-License-Identifier: GPL-3.0-only
// Movimento e interações do site. Sem este arquivo (ou com "reduzir movimento" ligado) a página inteira
// continua visível: todo estado escondido é criado aqui, nunca no CSS.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // menu claro ou escuro, conforme o que está embaixo dele
  const topo = $(".topo");
  const escuros = $$("[data-escuro]");
  if (escuros.length) {
    topo.classList.toggle("segue", !document.body.classList.contains("plain"));
    const ceu = $(".ceu");
    const sob = (s) => { const r = s.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; };
    const ver = () => {
      // na abertura animada o céu já está claro depois da metade
      const passou = -(ceu?.getBoundingClientRect().top ?? 0) / innerHeight;
      const dia = !!ceu && document.documentElement.classList.contains("anima") && passou > 0.8 && sob(ceu);
      topo.classList.toggle("dia", dia && passou < 1.5);
      topo.classList.toggle("escuro", !dia && escuros.some(sob));
      topo.classList.toggle("solido", !ceu || !sob(ceu) || (passou > 0.1 && !document.documentElement.classList.contains("anima")));
    };
    addEventListener("scroll", ver, { passive: true });
    addEventListener("resize", ver);
    ver();
  }

  $("[data-copiar]")?.addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText($("code", b.parentElement).textContent);
      b.textContent = "Copiado";
    } catch {
      getSelection().selectAllChildren($("code", b.parentElement));
      b.textContent = "Use Ctrl+C";
    }
    setTimeout(() => (b.textContent = "Copiar"), 2000);
  });

  // a questão de exemplo responde de verdade
  const calmo = matchMedia("(prefers-reduced-motion: reduce)");
  const gsap = window.gsap;
  const questao = $(".questao");
  if (questao) {
    const botoes = $$("button", questao);
    const retorno = $(".retorno", questao);
    const responder = (b) => {
      const acertou = b.dataset.r === "E";
      for (const x of botoes) {
        x.disabled = true;
        if (x.dataset.r === "E") x.classList.add("certa");
      }
      if (!acertou) b.classList.add("errada");
      retorno.classList.toggle("nao", !acertou);
      retorno.innerHTML = `<b>${acertou ? "Acertou! +3 XP" : "Era Errado. Ela volta amanhã."}</b>Por ordem judicial, só durante o dia. À noite, apenas em flagrante delito, desastre ou para prestar socorro (CF, art. 5º, XI).`;
      if (gsap && !calmo.matches) {
        gsap.from(retorno, { height: 0, marginTop: 0, opacity: 0, duration: 0.5, ease: "expo.out", clearProps: "all" });
        gsap.fromTo($("b", b), { scale: 0.5 }, { scale: 1, duration: 0.45, ease: "back.out(2.5)" });
      }
    };
    for (const b of botoes) b.addEventListener("click", () => responder(b));
  }

  if (!gsap || !window.ScrollTrigger || !window.SplitText || !$(".ceu")) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const mm = gsap.matchMedia();

  // vem primeiro: o ScrollTrigger mede na ordem de criação, e o que está abaixo precisa contar a altura que o pin acrescenta
  mm.add("(prefers-reduced-motion: no-preference) and (min-width: 900px) and (min-height: 620px)", () => {
    const sec = $(".telas");
    const trilho = $(".trilho");
    sec.classList.add("solto");
    trilho.removeAttribute("tabindex");
    const falta = () => trilho.scrollWidth - innerWidth;
    gsap.to(trilho, { x: () => -falta(), ease: "none", scrollTrigger: { trigger: sec, start: "top top", end: () => `+=${falta()}`, pin: true, scrub: 0.5, invalidateOnRefresh: true } });
    return () => { sec.classList.remove("solto"); trilho.tabIndex = 0; };
  });

  mm.add("(prefers-reduced-motion: no-preference)", () => {
    document.documentElement.classList.add("anima");
    const soltar = [];
    abertura(soltar);
    cenas();
    manifesto();
    escudos();
    nuvem();
    cafe();
    coruja(soltar);
    return () => {
      document.documentElement.classList.remove("anima");
      for (const f of soltar) f();
    };
  });

  addEventListener("load", () => ScrollTrigger.refresh());
  document.fonts?.ready.then(() => ScrollTrigger.refresh());

  /** Da noite ao dia: o título sai, as peças se afastam, o sol nasce e a janela do app sobe até o centro. */
  function abertura(soltar) {
    const titulo = SplitText.create("h1", { type: "lines", mask: "lines", autoSplit: true, onSplit: (s) => gsap.from(s.lines, { yPercent: 105, duration: 1.1, stagger: 0.09, ease: "expo.out" }) });
    soltar.push(() => titulo.revert());
    gsap.from(".abertura p", { opacity: 0, y: 18, duration: 0.9, delay: 0.35, stagger: 0.1, ease: "expo.out" });
    gsap.from(".peca div", { scale: 0.7, opacity: 0, duration: 1.3, delay: 0.2, stagger: 0.1, ease: "expo.out" });
    gsap.from(".janela .coruja", { yPercent: 100, duration: 0.7, delay: 1, ease: "back.out(1.6)" });

    const subir = () => -($(".janela").offsetTop - Math.max(150, (innerHeight - $(".janela").offsetHeight) / 2 + 40));
    const tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: ".ceu", start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true } });
    tl.fromTo(".abertura", { yPercent: -50 }, { yPercent: -95, scale: 0.92, autoAlpha: 0, duration: 0.34 }, 0.04);
    for (const p of $$(".peca")) tl.to(p, { x: () => (innerWidth * p.dataset.x) / 100, y: () => (innerHeight * p.dataset.y) / 100, scale: 1.35, duration: 0.55, ease: "power1.in" }, 0);
    tl.fromTo(".janela", { scale: 0.74 }, { y: subir, scale: 1, duration: 0.66, ease: "power2.out" }, 0.08)
      .to(".aurora", { opacity: 1, duration: 0.4 }, 0.05)
      .to(".estrelas", { opacity: 0, duration: 0.35 }, 0.1)
      .fromTo(".sol", { yPercent: 95 }, { yPercent: -120, duration: 0.8, ease: "power1.out" }, 0)
      .to(".longe", { yPercent: 22, fill: "#9db8dd", duration: 0.9 }, 0.05)
      .to(".meio", { yPercent: 45, fill: "#7a9bcb", duration: 0.9 }, 0.05)
      .to(".dia", { opacity: 1, duration: 0.35 }, 0.5)
      .fromTo(".claro", { yPercent: 101 }, { yPercent: 0, duration: 0.35, ease: "power1.out" }, 0.62)
      .to({}, { duration: 0.06 });

    // as peças respiram e seguem o cursor de leve; param fora da tela
    const flutua = $$(".peca div").map((el, i) => gsap.to(el, { y: i % 2 ? 14 : -14, duration: 3.2 + i * 0.5, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 1.6 }));
    ScrollTrigger.create({ trigger: ".ceu", start: "top bottom", end: "bottom top", onToggle: (s) => flutua.forEach((t) => t.paused(!s.isActive)) });
    if (matchMedia("(pointer: fine)").matches) {
      const x = gsap.quickTo(".pecas", "x", { duration: 1.2, ease: "power3" });
      const y = gsap.quickTo(".pecas", "y", { duration: 1.2, ease: "power3" });
      const mover = (e) => { x((e.clientX / innerWidth - 0.5) * -34); y((e.clientY / innerHeight - 0.5) * -24); };
      addEventListener("pointermove", mover, { passive: true });
      soltar.push(() => removeEventListener("pointermove", mover));
    }
  }

  /** Cada quadro conta o próprio recurso, uma vez, quando aparece. */
  function cenas() {
    const cena = (nome, opts) => gsap.timeline({ scrollTrigger: { trigger: `[data-cena=${nome}]`, start: "top 62%", once: true }, ...opts });
    const de = (nome) => (s) => $$(`[data-cena=${nome}] ${s}`);

    const e = de("edital");
    const t1 = cena("edital").from(e(".papel"), { yPercent: 18, rotate: 4, duration: 0.8, ease: "expo.out" }).from(e(".lista"), { yPercent: 40, opacity: 0, duration: 0.7, ease: "expo.out" }, 0.25);
    e("mark").forEach((m, i) => {
      const li = e(".lista li")[i];
      t1.from(m, { backgroundSize: "0% 82%", duration: 0.45, ease: "power2.inOut" }, 0.8 + i * 0.5)
        .from(li, { x: -26, opacity: 0, duration: 0.4, ease: "expo.out" }, 1.1 + i * 0.5)
        .from($("i", li), { scale: 0, duration: 0.35, ease: "back.out(2.5)" }, 1.25 + i * 0.5);
    });

    cena("questao").from(".questao", { yPercent: 14, rotateX: 24, transformPerspective: 1100, transformOrigin: "50% 100%", duration: 0.9, ease: "expo.out" });

    // a ficha pula para os dias 1, 3 e 7
    const r = de("erro");
    const [ficha] = r(".ficha");
    const dias = r(".dias span");
    dias.forEach((d) => d.classList.remove("feito"));
    const alvo = (i) => () => { const d = dias[i].getBoundingClientRect(); const q = ficha.parentElement.getBoundingClientRect(); return d.left + d.width / 2 - (q.left + ficha.offsetLeft + ficha.offsetWidth / 2); };
    const chao = () => dias[0].parentElement.offsetTop - ficha.offsetTop - ficha.offsetHeight * 0.62;
    const t2 = cena("erro").set(ficha, { x: alvo(0), scale: 0.5 }).from(ficha, { y: -60, opacity: 0, duration: 0.35 }).to(ficha, { y: chao, duration: 0.3, ease: "power2.in" });
    [1, 3, 7].forEach((d) => {
      t2.to(ficha, { x: alvo(d), duration: 0.62, ease: "power1.inOut" }, ">0.18")
        .to(ficha, { y: () => chao() - 90, duration: 0.31, ease: "power2.out" }, "<")
        .to(ficha, { y: chao, duration: 0.31, ease: "power2.in" }, "<0.31")
        .add(() => dias[d].classList.add("feito"));
    });
    t2.to(ficha, { x: 0, y: 0, scale: 1, duration: 0.7, ease: "expo.out" }, ">0.25").from(r(".saiu"), { opacity: 0, y: 16, duration: 0.5, ease: "expo.out" }, "<0.2");

    const t3 = cena("sala");
    de("sala")(".balao").forEach((b, i) => t3.from(b, { scale: 0.6, opacity: 0, transformOrigin: b.classList.contains("eu") ? "100% 100%" : "0% 100%", duration: 0.5, ease: "back.out(1.5)" }, i * 0.75));

    const d = de("redacao");
    cena("redacao").from(d(".folha"), { yPercent: 14, rotate: -5, duration: 0.8, ease: "expo.out" })
      .from(d("u"), { backgroundSize: "0% 3px", duration: 0.5, ease: "power2.inOut" }, 0.8)
      .from(d(".parecer"), { yPercent: 40, opacity: 0, duration: 0.7, ease: "expo.out" }, 1.2);

    gsap.fromTo("[data-cena=concurso] img", { yPercent: 16, rotate: -5 }, { yPercent: -3, rotate: 2, ease: "none", scrollTrigger: { trigger: "[data-cena=concurso]", start: "top bottom", end: "bottom top", scrub: 0.5 } });
  }

  function manifesto() {
    SplitText.create(".manifesto", { type: "words", autoSplit: true, onSplit: (s) => gsap.from(s.words, { opacity: 0.16, stagger: 0.1, ease: "none", scrollTrigger: { trigger: ".manifesto", start: "top 78%", end: "bottom 52%", scrub: true } }) });
  }

  /** Um escudo por antivírus, acendendo do centro para fora. */
  function escudos() {
    gsap.from(".escudos svg", { scale: 0, opacity: 0, duration: 0.5, ease: "back.out(1.8)", stagger: { amount: 1.3, grid: "auto", from: "center" }, scrollTrigger: { trigger: ".escudos", start: "top 78%", once: true } });
  }

  /** A nuvem traz o Grifinho para cima e os ganhos aparecem; a cópia dos estudos viaja de um PC ao outro. */
  function nuvem() {
    gsap.from(".voando", { y: 170, opacity: 0, duration: 1.3, ease: "expo.out", scrollTrigger: { trigger: ".nuvem-topo", start: "top 72%", once: true } });
    gsap.from(".ganhos article", { y: 70, opacity: 0, duration: 0.9, stagger: 0.12, ease: "expo.out", scrollTrigger: { trigger: ".ganhos", start: "top 80%", once: true } });
    gsap.from(".mural p", { scale: 0.6, opacity: 0, transformOrigin: (i) => (i % 2 ? "100% 100%" : "0% 100%"), duration: 0.5, stagger: 0.55, ease: "back.out(1.5)", scrollTrigger: { trigger: ".mural", start: "top 80%", once: true } });
    const voltas = [
      gsap.to(".voando > *", { y: 0.8, duration: 2.4, ease: "sine.inOut", yoyo: true, repeat: -1, paused: true }),
      gsap.to(".longinho", { x: (i) => (i ? -60 : 60), duration: 14, ease: "sine.inOut", yoyo: true, repeat: -1, paused: true }),
      gsap.fromTo(".copia", { x: 0 }, { x: 22, duration: 1.6, ease: "steps(11)", repeat: -1, repeatDelay: 1.8, paused: true }),
    ];
    ScrollTrigger.create({ trigger: ".nuvem", start: "top bottom", end: "bottom top", onToggle: (t) => voltas.forEach((a) => a.paused(!t.isActive)) });
  }

  /** O Grifinho leva a caneca ao bico, fecha os olhos, engole e devolve à mesa. Em degraus, como pixel; para fora da tela. */
  function cafe() {
    const s = (q) => `.tomando ${q}`;
    const passo = "steps(6)";
    gsap.set(s(".pupilas"), { x: 1, y: 1 });
    const gole = gsap.timeline({ repeat: -1, repeatDelay: 1.6, paused: true })
      .to(s(".caneca"), { x: -7, y: -1, duration: 0.6, ease: passo }, 0.6)
      .to(s(".pupilas"), { x: 0, duration: 0.01 }, 0.9)
      .set(s(".sono"), { opacity: 1 }, 1.2)
      .to(s(".caneca"), { rotation: -38, transformOrigin: "20% 10%", duration: 0.3, ease: "steps(3)" }, 1.2)
      .to(s(".corpo"), { y: 0.5, duration: 0.18, ease: "steps(1)", yoyo: true, repeat: 5 }, 1.5)
      .to(s(".caneca"), { rotation: 0, duration: 0.3, ease: "steps(3)" }, 2.7)
      .to(s(".caneca"), { x: 0, y: 0, duration: 0.6, ease: passo }, 3)
      .set(s(".sono"), { opacity: 0 }, 3.7)
      .set(s(".pupilas"), { x: 1 }, 3.7);
    const fumaca = $$(s(".fumaca path")).map((p, i) => gsap.fromTo(p, { y: 1.5 }, { y: -2.5, duration: 1.8, delay: i * 0.6, ease: "steps(8)", repeat: -1, paused: true }));
    gsap.set(s(".fumaca"), { opacity: 1 });
    // a fumaça some enquanto a caneca está no bico
    gole.to(s(".fumaca"), { opacity: 0, duration: 0.15 }, 0.6).to(s(".fumaca"), { opacity: 1, duration: 0.3 }, 3.6);
    ScrollTrigger.create({ trigger: ".nota-dev", start: "top bottom", end: "bottom top", onToggle: (t) => [gole, ...fumaca].forEach((a) => a.paused(!t.isActive)) });
  }

  /** A coruja pisca e olha para o cursor. */
  function coruja(soltar) {
    gsap.timeline({ repeat: -1, repeatDelay: 3.4, delay: 2 }).set(".coruja .palpebra", { opacity: 1 }).set(".coruja .palpebra", { opacity: 0 }, 0.13);
    if (!matchMedia("(pointer: fine)").matches) return;
    const olhos = $$(".coruja").map((c) => [c, $(".pupilas", c)]);
    const olhar = (e) => {
      for (const [c, p] of olhos) {
        const b = c.getBoundingClientRect();
        const lado = (d) => (Math.abs(d) < b.width * 0.4 ? 0 : Math.sign(d));
        p.setAttribute("transform", `translate(${lado(e.clientX - b.x - b.width / 2)} ${lado(e.clientY - b.y - b.height * 0.35)})`);
      }
    };
    addEventListener("pointermove", olhar, { passive: true });
    soltar.push(() => removeEventListener("pointermove", olhar));
  }
})();
