"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Bottle, { sideGeometry } from "@/components/Bottle";
import type { BottleShape } from "@/lib/bottle";
import { COMPANY } from "@/lib/company";
import { Logo } from "./Logo";

// Cortina de entrada da página inicial (docs/design/entrada/ESPEC.md).
// Um pano escuro com o h1 "Cheira a ti." e o frasco do Âmbar Amadeirado que se vira para
// o rato (efeito "montra"). Puxa-se para cima e a loja, que já está renderizada por baixo,
// aparece. Só apresentação: não lê o catálogo nem chama o SAP.
//
// Quando aparece: o script em app/layout.tsx põe data-cortina no <html> se a página for
// "/" e a cortina ainda não tiver sido aberta nesta sessão (sessionStorage fg-curtain=1).
// Sem esse atributo (ou sem JavaScript), o CSS esconde-a e a loja fica logo à vista.
//
// Desempenho: um único requestAnimationFrame; o estado do movimento vive num objeto
// local (não em estado React) e cada frame escreve só transform/opacity em ref.style e
// atributos SVG com setAttribute. O único setState acontece uma vez, ao abrir.

const STORAGE_KEY = "fg-curtain";
const CODE = "PERF001-093";
const SHAPE: BottleShape = "square";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
// ≈ cubic-bezier(.25,1,.5,1)
const outQuart = (t: number) => 1 - Math.pow(1 - t, 4);
const inOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
// ≈ cubic-bezier(.34,1.4,.64,1): passa um pouco e volta
const outBack = (t: number) =>
  1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
const linear = (t: number) => t;
const r1 = (v: number) => Math.round(v * 10) / 10;

type Anim = {
  kind: "to" | "peek";
  from: number;
  to: number;
  t0: number;
  dur: number;
  ease: (t: number) => number;
};

// Decide uma vez por montagem se a cortina aparece. No servidor responde sempre que sim
// (o HTML leva a cortina e o CSS esconde-a se não for para mostrar); no browser lê o
// atributo que o script do layout pôs. Numa navegação dentro da app, também vale.
const noSubscribe = () => () => {};
const readShow = () => document.documentElement.hasAttribute("data-cortina");
const serverShow = () => true;

// Põe inert em tudo o que não é a cortina (a loja, o cabeçalho, o rodapé): o Tab só
// encontra o link "Saltar para a loja" e a pega. Devolve a função que desfaz.
function inertOthers(el: HTMLElement) {
  const changed: HTMLElement[] = [];
  let node: HTMLElement = el;
  while (node.parentElement && node !== document.body) {
    for (const sib of Array.from(node.parentElement.children)) {
      if (sib === node || !(sib instanceof HTMLElement) || sib.inert) continue;
      if (
        ["SCRIPT", "STYLE", "TEMPLATE", "NEXTJS-PORTAL"].includes(sib.tagName)
      )
        continue;
      sib.inert = true;
      changed.push(sib);
    }
    node = node.parentElement;
  }
  return () => changed.forEach((s) => (s.inert = false));
}

export function EntryCurtain({ children }: { children: React.ReactNode }) {
  const show = useSyncExternalStore(noSubscribe, readShow, serverShow);
  const [aberta, setAberta] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const clothRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const hemSvgRef = useRef<SVGSVGElement>(null);
  const skirtRef = useRef<SVGPathElement>(null);
  const edgeRef = useRef<SVGPathElement>(null);
  const bottleRef = useRef<HTMLDivElement>(null);
  const glowARef = useRef<HTMLDivElement>(null);
  const glowBRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const puxaRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLAnchorElement>(null);
  const shopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!show) return;
    const root = rootRef.current!,
      cloth = clothRef.current!,
      text = textRef.current!;
    const hemSvg = hemSvgRef.current!,
      skirt = skirtRef.current!,
      edge = edgeRef.current!;
    const bottle = bottleRef.current!,
      glowA = glowARef.current!,
      glowB = glowBRef.current!;
    const beam = beamRef.current!,
      tab = tabRef.current!,
      puxa = puxaRef.current!;

    const skip = skipRef.current!;
    const part = (k: string) =>
      bottle.querySelector<SVGElement>(`[data-fg="${k}"]`);
    const parts = {
      side: part("side"),
      sideLiquid: part("side-liquid"),
      capSide: part("cap-side"),
      hl: part("hl"),
      hl2: part("hl2"),
      shadow: part("shadow"),
      liquid: part("liquid"),
    };

    window.scrollTo({ top: 0, behavior: "instant" });
    const restoreInert = inertOthers(root);

    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqCoarse = window.matchMedia("(pointer: coarse)");
    let red = mqReduced.matches;

    // ---- Medidas (recalculadas ao redimensionar) ----
    // W×H = janela; REST = faixa da loja à vista por baixo (0: a cortina ocupa tudo); HC = altura do pano.
    let W = 0,
      H = 0,
      mobile = false,
      REST = 48,
      SAG = 150,
      LIFT = 90,
      HC = 0,
      TRAVEL = 0,
      sc = 1,
      ga = 0,
      gb = 0;
    // A = frasco na cortina (posição dada pelo CSS); B = círculo do hero da loja
    let A = { x: 0, y: 0, w: 1, h: 1 };
    let B = { x: 0, y: 0, w: 1, visible: true };
    // A loja (o conteúdo da página) está dentro do <div> que este componente renderiza.
    // A cortina só mexe nesse <div> (transform, opacidade e --sv para os chips, no CSS):
    // o que está dentro de <Suspense> pode ainda não estar hidratado, e mexer-lhe antes
    // dava erros de hidratação.
    const shop = shopRef.current!;

    // Mede o hero da loja sem o transform que a cortina lhe aplica
    const clearShop = () => {
      shop.style.transform =
        shop.style.opacity =
        shop.style.transformOrigin =
          "";
      shop.style.removeProperty("--sv");
    };
    const measureShop = () => {
      const palco = document.querySelector<HTMLElement>("[data-hero-palco]");
      const frasco = document.querySelector<HTMLElement>("[data-hero-frasco]");
      if (!palco || !frasco) {
        B = { x: A.x, y: A.y, w: A.w, visible: false };
        return;
      }
      const t = shop.style.transform;
      shop.style.transform = "none";
      const r = palco.getBoundingClientRect();
      shop.style.transform = t;
      const y = r.top + r.height / 2;
      // No telemóvel o hero pode ficar abaixo do ecrã: aí o frasco desvanece pelo caminho
      B = {
        x: r.left + r.width / 2,
        y,
        w: frasco.offsetWidth || A.w,
        visible: y < H - 40,
      };
    };

    const measure = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      mobile = W < 768;
      REST = 0; // a cortina ocupa a página toda
      SAG = mobile ? 90 : 150;
      LIFT = mobile ? 60 : 90;
      HC = H - REST;
      TRAVEL = HC + SAG + 90;
      const t = bottle.style.transform;
      bottle.style.transform = "none";
      const r = bottle.getBoundingClientRect();
      bottle.style.transform = t;
      A = {
        x: r.left + r.width / 2,
        y: r.top + r.height / 2,
        w: r.width,
        h: r.height,
      };
      sc = A.w / (mobile ? 220 : 380);
      hemSvg.setAttribute("viewBox", `0 0 ${W} ${SAG + 12}`);
      hemSvg.style.height = `${SAG + 12}px`;
      ga = (mobile ? 420 : 820) * sc;
      gb = (mobile ? 420 : 700) * sc;
      glowA.style.width = glowA.style.height = `${ga}px`;
      glowB.style.width = glowB.style.height = `${gb}px`;
      beam.style.width = `${(mobile ? 240 : 420) * sc}px`;
      beam.style.left = `${A.x - ((mobile ? 240 : 420) * sc) / 2}px`;
      measureShop();
      lastShopP = -1;
    };

    // ---- Estado do movimento (nunca vai para o React) ----
    const t0 = performance.now();
    const s = {
      now: t0,
      p: 0,
      anim: null as Anim | null,
      mode: "rest" as "rest" | "anim" | "drag" | "wheel",
      mx: 0,
      my: 0,
      hasPointer: false,
      lastMove: -1e9,
      rot: 0,
      rotV: 0,
      liq: 0,
      liqV: 0,
      yaw: 0,
      yawV: 0,
      pitch: 0,
      pitchV: 0,
      gx: 0,
      gy: 0,
      edgeX: 0,
      peeks: 0,
      nextPeek: t0 + 2500,
      interacted: false,
      down: null as null | { y: number; p: number; tab: boolean },
      dragging: false,
      hist: [] as { t: number; y: number }[],
      wheelEnd: 0,
      gamma: null as number | null,
      beta: null as number | null,
      land: -1e9,
      opened: false,
      landed: false,
      focusAfter: false,
      askedGyro: false,
    };
    let lastShopP = -1;
    let will = false;

    measure();
    s.mx = W * 0.62;
    s.my = H * 0.5;
    s.edgeX = W / 2;
    s.gx = A.x + 60 * sc;
    s.gy = A.y - 140 * sc;

    const setWill = (on: boolean) => {
      if (on === will) return;
      will = on;
      const v = on ? "transform" : "";
      cloth.style.willChange =
        text.style.willChange =
        bottle.style.willChange =
          v;
    };

    const animTo = (to: number, dur: number, ease: (t: number) => number) => {
      s.anim = {
        kind: "to",
        from: s.p,
        to,
        t0: performance.now(),
        dur: Math.max(1, dur),
        ease,
      };
      s.mode = "anim";
      s.dragging = false;
      if (to === 1) measureShop();
    };

    // Soltar: completa se passou o limiar ou se foi atirada para cima; senão volta
    const release = (v: number, thr: number) => {
      s.dragging = false;
      s.mode = "rest";
      delete root.dataset.arrastar;
      if (s.p > thr || v > 0.6)
        animTo(
          1,
          red ? 200 : clamp((1 - s.p) * 900, 280, 650),
          red ? linear : outQuart,
        );
      else animTo(0, red ? 200 : 520, red ? linear : outBack);
    };

    const openNow = (focus: boolean) => {
      if (s.opened) return;
      s.interacted = true;
      s.focusAfter ||= focus;
      if (!(s.anim && s.anim.kind === "to" && s.anim.to === 1))
        animTo(1, red ? 200 : 650, red ? linear : outQuart);
    };

    const finishOpen = (now: number) => {
      s.opened = true;
      s.land = now;
      root.dataset.aberta = "";
      try {
        sessionStorage.setItem(STORAGE_KEY, "1");
      } catch {
        /* sem storage: volta a aparecer no próximo carregamento */
      }
      restoreInert();
      root.removeEventListener("wheel", onWheel);
      // Fora do ecrã mesmo que a janela cresça depois
      cloth.style.transform = text.style.transform =
        "translateY(calc(-100% - 400px))";
      clearShop();
      setWill(false);
      setAberta(true);
      if (s.focusAfter)
        document.getElementById("loja")?.focus({ preventScroll: true });
    };

    // O frasco aterrou no hero: o da loja aparece e o da cortina sai
    const finishLanding = () => {
      s.landed = true;
      root.dataset.pousado = "";
      bottle.style.opacity = "0";
    };

    // ---- Desenho de um frame ----
    const render = (now: number) => {
      const p = clamp(s.p, -0.05, 1),
        pp = clamp(p, 0, 1);

      if (!s.opened) {
        const cy = -p * TRAVEL;
        cloth.style.transform =
          text.style.transform = `translate3d(0,${r1(cy)}px,0)`;

        // Bainha: cantos descem com o arrasto e o pico fica no x do dedo
        const sag = red ? 0 : SAG * Math.sin(Math.PI * pp);
        const ex = s.edgeX,
          sg = r1(sag);
        const d = `M${W} ${sg} C${r1(W - (W - ex) * 0.45)} ${sg} ${r1(ex + (W - ex) * 0.22)} 0 ${r1(ex)} 0 C${r1(ex * 0.78)} 0 ${r1(ex * 0.45)} ${sg} 0 ${sg}`;
        edge.setAttribute("d", d);
        skirt.setAttribute("d", `M0 -2 L${W} -2 L${d.slice(1)} Z`);

        const tabX = r1(clamp(ex, 60, W - 60) - 40);
        // A pega está pousada na bainha, por dentro do pano; ao agarrar estica para cima
        tab.style.transform = `translate(${tabX}px,${s.dragging ? -8 : 0}px)`;
        puxa.style.transform = `translateX(${tabX}px)`;
        tab.style.height = `${s.dragging ? 52 : 44}px`;
        const peeking = s.anim?.kind === "peek";
        tab.style.boxShadow = `0 -12px 34px rgba(212,255,63,${peeking || s.dragging ? 0.65 : 0.28})`;

        // Luzes: violeta no cursor, âmbar em espelho; o cone roda para o lado do cursor
        glowA.style.transform = `translate3d(${r1(s.gx - ga / 2)}px,${r1(s.gy - ga / 2)}px,0)`;
        const gbx = W - s.gx * 0.7 - gb / 2 + W * 0.2;
        const gby =
          H * (mobile ? 560 / 844 : 560 / 900) + (s.gy - A.y) * -0.3 - gb / 2;
        glowB.style.transform = `translate3d(${r1(gbx)}px,${r1(gby)}px,0)`;
        beam.style.transform = `rotate(${r1(clamp((-(s.gx - A.x) / W) * 40, -18, 18))}deg)`;
      }

      // Frasco: da cortina (A) para o círculo do hero (B), a subir como se fosse preso ao pano
      if (!s.landed) {
        const t = inOutCubic(pp);
        const w = lerp(A.w, B.w, t);
        const k = w / A.w;
        const cx = lerp(A.x, B.x, t);
        const cyb =
          lerp(A.y, B.y, t) - (red ? 0 : Math.sin(Math.PI * pp) * LIFT);
        let sx = 1,
          sy = 1;
        const lu = (now - s.land) / 320;
        if (!red && lu >= 0 && lu < 1) {
          const q = Math.sin(Math.PI * lu) * (1 - lu);
          sy = 1 - 0.07 * q;
          sx = 1 + 0.05 * q;
        }
        // transform-origin está a 70% da altura: corrige a deslocação que a escala provoca
        const dx = cx - A.x,
          dy = cyb - A.y - (1 - k) * 0.2 * A.h;
        bottle.style.transform =
          `translate3d(${r1(dx)}px,${r1(dy)}px,0) perspective(1100px) rotateY(${r1(s.yaw * 24)}deg) ` +
          `rotateX(${r1(-s.pitch * 9)}deg) rotate(${r1(s.rot)}deg) scale(${(k * sx).toFixed(4)},${(k * sy).toFixed(4)})`;
        if (!B.visible) bottle.style.opacity = (1 - t).toFixed(3);

        // Face lateral, reflexos e sombra (unidades do viewBox 160×220)
        const ay = Math.abs(s.yaw),
          sw = 22 * ay;
        const g = sideGeometry(SHAPE, sw, s.yaw < 0);
        parts.side?.setAttribute("x", `${r1(g.x)}`);
        parts.side?.setAttribute("width", `${r1(sw)}`);
        parts.sideLiquid?.setAttribute("x", `${r1(g.x)}`);
        parts.sideLiquid?.setAttribute("width", `${r1(sw)}`);
        parts.capSide?.setAttribute("x", `${r1(g.capX)}`);
        parts.capSide?.setAttribute("width", `${r1(g.capW)}`);
        const ld = clamp((s.gx - (A.x + dx)) / (W * 0.4), -1, 1);
        const hx = red ? 34 : lerp(34, 116, (ld + 1) / 2);
        parts.hl?.setAttribute("x", `${r1(hx)}`);
        parts.hl2?.setAttribute("x", `${r1(152 - hx)}`);
        parts.shadow?.setAttribute("cx", `${r1(red ? 80 : 80 - ld * 16)}`);
        parts.liquid?.setAttribute("transform", `rotate(${r1(s.liq)} 80 150)`);
      }

      // Loja por baixo: entre p=0,25 e 1 sobe 50 px e cresce; os chips entram em cascata
      if (!s.opened && pp !== lastShopP) {
        lastShopP = pp;
        const sv = red ? 1 : outCubic(clamp((pp - 0.25) / 0.75, 0, 1));
        shop.style.transformOrigin = "50% 0";
        shop.style.transform = `translateY(${r1((1 - sv) * 50)}px) scale(${(0.965 + 0.035 * sv).toFixed(4)})`;
        shop.style.opacity = (0.4 + 0.6 * sv).toFixed(3);
        shop.style.setProperty("--sv", sv.toFixed(3));
      }
    };

    // ---- Física de um frame ----
    const tick = (now: number) => {
      const dt = clamp((now - s.now) / 1000, 0, 0.05);
      s.now = now;
      const t = (now - t0) / 1000;

      if (s.anim) {
        const a = s.anim,
          u = clamp((now - a.t0) / a.dur, 0, 1);
        if (a.kind === "peek") {
          // Pista: sobe até 0,075 em 35 % do tempo e desce com uma oscilação amortecida
          const v =
            u < 0.35
              ? outCubic(u / 0.35)
              : (() => {
                  const w = (u - 0.35) / 0.65;
                  return Math.exp(-5 * w) * Math.cos(w * Math.PI * 2.5);
                })();
          s.p = 0.075 * v;
        } else s.p = lerp(a.from, a.to, a.ease(u));
        if (u >= 1) {
          s.p = a.kind === "peek" ? 0 : a.to;
          s.anim = null;
          s.mode = "rest";
          if (a.kind === "to" && a.to === 1) finishOpen(now);
        }
      }
      if (s.mode === "wheel" && now > s.wheelEnd) release(0, 0.12);
      if (
        !s.interacted &&
        !s.anim &&
        s.mode === "rest" &&
        s.p === 0 &&
        now > s.nextPeek &&
        s.peeks < 3 &&
        !red
      ) {
        s.anim = {
          kind: "peek",
          from: 0,
          to: 0,
          t0: now,
          dur: 1300,
          ease: linear,
        };
        s.peeks++;
        s.nextPeek = now + 1300 + 6500;
      }
      setWill(s.dragging || s.mode === "wheel" || s.anim?.kind === "to");

      const ex = s.dragging ? clamp(s.mx, 120, W - 120) : W / 2;
      s.edgeX += (ex - s.edgeX) * (1 - Math.exp(-dt * (s.dragging ? 10 : 4)));

      if (!red) {
        // Montra: o frasco vira-se para o cursor (ou para o giroscópio); parado, roda sozinho
        const idle = now - s.lastMove > 2500;
        let ty: number, tp: number, lx: number, ly: number;
        if (s.gamma !== null) {
          ty = clamp(s.gamma / 30, -1, 1);
          tp = clamp(((s.beta ?? 45) - 45) / 30, -1, 1);
        } else if (s.hasPointer && !idle) {
          ty = clamp((s.mx - A.x) / (W * 0.4), -1, 1);
          tp = clamp((s.my - A.y) / (H * 0.55), -1, 1);
        } else {
          ty = Math.sin(t * 0.45) * 0.55;
          tp = Math.sin(t * 0.3) * 0.15;
        }
        // Molas com integração semi-implícita (velocidade primeiro, depois posição)
        s.yawV += (40 * (ty - s.yaw) - 10 * s.yawV) * dt;
        s.yaw += s.yawV * dt;
        s.pitchV += (40 * (tp - s.pitch) - 10 * s.pitchV) * dt;
        s.pitch += s.pitchV * dt;
        const rt = clamp(-s.yawV * 3, -5, 5);
        s.rotV += (140 * (rt - s.rot) - 9 * s.rotV) * dt;
        s.rot += s.rotV * dt;
        const lt = clamp(-s.rot * 1.6 + s.yawV * 4, -20, 20);
        s.liqV += (50 * (lt - s.liq) - 3.5 * s.liqV) * dt;
        s.liq += s.liqV * dt;

        if (s.gamma !== null) {
          lx = A.x + s.yaw * W * 0.35;
          ly = A.y - H * 0.2 + s.pitch * H * 0.15;
        } else if (s.hasPointer && !idle) {
          lx = s.mx;
          ly = s.my;
        } else {
          lx = A.x + Math.sin(t * 0.45) * W * 0.18;
          ly = A.y - H * 0.18;
        }
        const kl = 1 - Math.exp(-dt * 3);
        s.gx += (lx - s.gx) * kl;
        s.gy += (ly - s.gy) * kl;
      } else {
        s.yaw =
          s.pitch =
          s.rot =
          s.liq =
          s.yawV =
          s.pitchV =
          s.rotV =
          s.liqV =
            0;
      }

      render(now);
      if (s.opened && !s.landed && (red || now - s.land > 340)) finishLanding();
    };

    // ---- Um único rAF, parado com o separador escondido ou depois de aterrar ----
    let raf = 0;
    const loop = (now: number) => {
      tick(now);
      raf = s.landed ? 0 : requestAnimationFrame(loop);
    };
    const start = () => {
      if (!raf && !s.landed && !document.hidden) {
        s.now = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    // ---- Gestos ----
    const onDown = (e: PointerEvent) => {
      if (s.opened || e.button > 0) return;
      const now = performance.now();
      s.down = {
        y: e.clientY,
        p: s.p,
        tab: !!(e.target as Element).closest?.("[data-cortina-pega]"),
      };
      s.hist = [{ t: now, y: e.clientY }];
      s.mx = e.clientX;
      s.my = e.clientY;
      // iOS só dá o giroscópio depois de pedir autorização num toque
      if (mqCoarse.matches && !s.askedGyro) {
        s.askedGyro = true;
        const DOE = window.DeviceOrientationEvent as unknown as
          { requestPermission?: () => Promise<string> } | undefined;
        DOE?.requestPermission?.().catch(() => {});
      }
    };
    const onMove = (e: PointerEvent) => {
      if (s.opened) return;
      const now = performance.now();
      if (e.pointerType === "mouse") {
        s.hasPointer = true;
        s.lastMove = now;
      }
      s.mx = e.clientX;
      s.my = e.clientY;
      const d = s.down;
      if (!d) return;
      if (!s.dragging && Math.abs(d.y - e.clientY) > 6 && s.p < 1) {
        // Começa o arrasto: a partir daqui é manipulação direta
        s.dragging = true;
        s.mode = "drag";
        s.anim = null;
        s.interacted = true;
        d.p = Math.max(0, s.p);
        d.y = e.clientY;
        root.dataset.arrastar = "";
        try {
          root.setPointerCapture(e.pointerId);
        } catch {
          /* o ponteiro já saiu */
        }
        measureShop();
      }
      if (s.dragging) {
        s.p = clamp(d.p + (d.y - e.clientY) / (H * 0.7), 0, 1);
        s.hist.push({ t: now, y: e.clientY });
        if (s.hist.length > 6) s.hist.shift();
      }
    };
    const onUp = (e: PointerEvent) => {
      const d = s.down;
      if (s.opened || !d) return;
      s.down = null;
      if (s.dragging) {
        const a = s.hist[0],
          b = s.hist[s.hist.length - 1];
        release((a.y - b.y) / Math.max(1, b.t - a.t), 0.33);
        try {
          root.releasePointerCapture(e.pointerId);
        } catch {
          /* já libertado */
        }
        return;
      }
      if (d.tab) {
        openNow(true);
        return;
      }
      // Toque sem arrasto: o frasco abana
      if (!red && s.p < 0.5) s.rotV += (e.clientX < A.x ? 1 : -1) * 90;
    };
    const onLeave = () => {
      s.hasPointer = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (s.opened) return;
      e.preventDefault();
      if (s.anim?.kind === "to" && s.anim.to === 1) return;
      const d = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
      if (s.mode !== "wheel") measureShop();
      s.anim = null;
      s.mode = "wheel";
      s.interacted = true;
      s.p = clamp(s.p + d * (mobile ? 0.0015 : 0.0011), 0, 1);
      s.wheelEnd = performance.now() + 160;
    };
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma !== "number") return;
      s.gamma = e.gamma;
      s.beta = typeof e.beta === "number" ? e.beta : 45;
    };
    const onTabKey = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageDown", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openNow(true);
      }
    };
    // Clique sem rato (leitores de ecrã, teclado); o clique do rato é tratado em onUp
    const onTabClick = (e: MouseEvent) => {
      if (e.detail === 0) openNow(true);
    };
    const onSkip = (e: MouseEvent) => {
      e.preventDefault();
      openNow(true);
    };
    const onReduced = () => {
      red = mqReduced.matches;
      lastShopP = -1;
    };
    const onResize = () => {
      if (!s.opened) {
        measure();
        lastShopP = -1;
      }
    };

    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);
    root.addEventListener("pointerleave", onLeave);
    // passive:false só enquanto a cortina está fechada (é retirado em finishOpen)
    root.addEventListener("wheel", onWheel, { passive: false });
    tab.addEventListener("keydown", onTabKey);
    tab.addEventListener("click", onTabClick);
    skip.addEventListener("click", onSkip);
    mqReduced.addEventListener("change", onReduced);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    if (mqCoarse.matches)
      window.addEventListener("deviceorientation", onOrientation);
    render(t0);
    start();

    return () => {
      stop();
      if (!s.opened) restoreInert();
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onUp);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("wheel", onWheel);
      tab.removeEventListener("keydown", onTabKey);
      tab.removeEventListener("click", onTabClick);
      skip.removeEventListener("click", onSkip);
      mqReduced.removeEventListener("change", onReduced);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("deviceorientation", onOrientation);
      clearShop();
      // Se a cortina já foi aberta, não volta a aparecer ao regressar a "/" sem recarregar
      if (s.opened) document.documentElement.removeAttribute("data-cortina");
    };
  }, [show]);

  // O <div> da loja existe sempre (com ou sem cortina), para a árvore não mudar depois de hidratar
  return (
    <>
      {show && (
        <div
          ref={rootRef}
          className="cortina-entrada fixed inset-0 z-[60] touch-none overflow-hidden select-none"
        >
          {/* 1.º elemento focável; só aparece com foco */}
          <a
            ref={skipRef}
            href="#loja"
            tabIndex={aberta ? -1 : undefined}
            aria-hidden={aberta || undefined}
            className="absolute -top-24 left-4 z-50 rounded-full bg-lima px-5.5 py-3.5 font-extrabold text-ink focus:top-4 focus:outline-3 focus:outline-offset-3 focus:outline-white"
          >
            Saltar para a loja
          </a>

          {/* Pano: fundo, pregas, luzes e bainha */}
          <div
            ref={clothRef}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-full"
          >
            <div className="absolute inset-0 overflow-hidden bg-noite shadow-[0_18px_40px_rgba(14,11,20,0.45)]">
              <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0)_0px,rgba(255,255,255,0.035)_60px,rgba(255,255,255,0)_120px)]" />
              <div
                ref={glowARef}
                className="absolute top-0 left-0 rounded-full bg-[radial-gradient(circle,rgba(91,46,255,0.55)_0%,rgba(91,46,255,0)_65%)]"
              />
              <div
                ref={glowBRef}
                className="absolute top-0 left-0 rounded-full bg-[radial-gradient(circle,rgba(255,122,26,0.38)_0%,rgba(255,122,26,0)_65%)]"
              />
              {/* Foco de luz por cima do frasco */}
              <div
                ref={beamRef}
                className="absolute top-0 h-[84%] origin-top bg-[linear-gradient(180deg,rgba(255,255,255,0.15),rgba(255,255,255,0)_85%)] [clip-path:polygon(42%_0,58%_0,100%_100%,0_100%)]"
              />
            </div>
            <svg
              ref={hemSvgRef}
              viewBox="0 0 1440 162"
              preserveAspectRatio="none"
              className="absolute top-full left-0 h-[162px] w-full overflow-visible"
            >
              <path
                ref={skirtRef}
                d="M0 -2 L1440 -2 L1440 0 L0 0 Z"
                fill="#0E0B14"
              />
              <path
                ref={edgeRef}
                d="M1440 0 L0 0"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.16}
                strokeWidth={2}
              />
            </svg>
          </div>

          {/* Frasco: começa na cortina e voa para o círculo do hero da loja */}
          <div
            ref={bottleRef}
            aria-hidden
            className="pointer-events-none absolute top-[66.4%] left-[55.1%] z-[2] w-[min(220px,56vw,30vh)] origin-[50%_70%] -translate-1/2 md:top-[52.2%] md:left-[70.1%] md:w-[min(380px,26.4vw,42vh)]"
          >
            <Bottle
              code={CODE}
              width={380}
              className="block h-auto w-full"
              side={{ width: 0, right: false }}
              highlightX={75}
              shadowX={80}
              liquidTilt={0}
              onDark
            />
          </div>

          {/* Texto e pega (sobem com o pano) */}
          <div
            ref={textRef}
            className="pointer-events-none absolute inset-x-0 top-0 z-[4] h-full text-white"
          >
            <Logo
              className="absolute top-[22px] left-0 w-full text-center text-2xl md:top-[30px] md:left-10 md:w-auto md:text-left md:text-[28px]"
              accent="text-lima"
            />
            <p className="absolute top-[38px] right-10 hidden text-[13px] font-bold tracking-[0.16em] text-muted-escuro md:block">
              PERFUMARIA ONLINE · {COMPANY.city.toUpperCase()}
            </p>
            <div className="absolute top-[92px] left-[22px] md:top-[21vh] md:left-[6.4vw]">
              {/* O único h1 da página inicial; o hero da loja usa h2 */}
              <h1 className="font-display text-[min(100px,25.6vw)] leading-[0.84] font-extrabold tracking-[-0.06em] md:text-[min(200px,13.9vw,22.2vh)]">
                Cheira
                <br />a{" "}
                <span className="font-accent font-normal tracking-[-0.03em] text-lima italic">
                  ti.
                </span>
              </h1>
              <p className="mt-[18px] w-[220px] text-base leading-normal text-balance text-muted-claro md:mt-[min(64px,4.4vw,7vh)] md:ml-1.5 md:w-[420px] md:text-xl">
                Há um perfume que só faz sentido na tua pele.
              </p>
            </div>

            {/* Pista por cima da pega: "PUXA" (ou o texto completo, com menos movimento) */}
            <div
              ref={puxaRef}
              aria-hidden
              className="absolute top-[calc(100%-44px-30px)] left-0 w-20 motion-reduce:hidden"
            >
              <p className="cortina-puxa text-center text-xs font-extrabold tracking-[0.22em] text-muted-claro">
                PUXA
              </p>
            </div>
            <p
              aria-hidden
              className="absolute top-[calc(100%-44px-38px)] inset-x-0 hidden items-center justify-center gap-2 text-[15px] font-bold motion-reduce:flex"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#D4FF3F"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
              Puxa para cima para abrir a loja
            </p>

            <button
              ref={tabRef}
              type="button"
              data-cortina-pega
              aria-label="Abrir a loja (também podes puxar a cortina para cima)"
              tabIndex={aberta ? -1 : 0}
              aria-hidden={aberta || undefined}
              className="pointer-events-auto absolute top-[calc(100%-44px)] left-0 flex h-11 w-20 cursor-grab items-center justify-center rounded-t-[22px] bg-lima text-ink focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M6 15l6-6 6 6" />
              </svg>
            </button>
          </div>
        </div>
      )}
      <div ref={shopRef} className="cortina-loja flex flex-col">
        {children}
      </div>
    </>
  );
}
