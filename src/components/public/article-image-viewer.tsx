"use client";

import { useEffect, useRef } from "react";
import "./article-image-viewer.css";

type Point = { x: number; y: number };

function gesture(points: Map<number, Point>) {
  const [a, b = a] = points.values();
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
}

// Only offer an existing, same-asset public derivative. Never infer a URL
// for private previews, external images, Next Image or arbitrary srcsets.
function detailVariant(image: HTMLImageElement) {
  const src = image.getAttribute("src");
  if (!src || !/^\/api\/assets\/posts\/[\w-]+\/[\w.-]+$/.test(src) || src.includes("..")) return;
  const suffix = src.slice("/api/assets/".length);
  const candidate = "/api/media/v1/1200/" + suffix;
  const set = image.closest("picture")?.querySelector("source")?.srcset ?? image.srcset;
  if (!set.split(",").some((item) => item.trim() === candidate + " 1200w")) return;
  if ([480, 768].some((w) => image.currentSrc === location.origin + "/api/media/v1/" + w + "/" + suffix))
    return location.origin + candidate;
}

// Mount beside the server-rendered article. Keep its HTML and image elements
// intact: even cloning an img can revalidate a private, no-store response.
export function ArticleImageViewer({ revision }: { revision?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const root = dialog.parentElement!;
    if (typeof dialog.showModal !== "function") return;
    const canvas = dialog.querySelector("canvas")!;
    const output = dialog.querySelector("output")!;
    const hd = dialog.querySelector<HTMLButtonElement>("[data-detail]")!;
    const close = dialog.querySelector<HTMLButtonElement>("[data-close]")!;
    const status = dialog.querySelector("[role=status]")!;
    const pointers = new Map<number, Point>();
    let source: HTMLImageElement | undefined;
    let bitmap: HTMLImageElement | undefined;
    let pending: HTMLImageElement | undefined;
    let scale = 1,
      x = 0,
      y = 0,
      frame = 0;
    let overflow = "",
      top = 0,
      left = 0;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };

    function draw() {
      frame = 0;
      if (!bitmap || !source) return;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h || !bitmap.naturalWidth) return;
      const ratio = Math.min(devicePixelRatio, 4096 / Math.max(w, h), Math.sqrt(8000000 / (w * h)));
      const width = Math.round(w * ratio),
        height = Math.round(h * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const fit = Math.min(w / bitmap.naturalWidth, h / bitmap.naturalHeight) * scale;
      const dw = bitmap.naturalWidth * fit,
        dh = bitmap.naturalHeight * fit;
      const clamp = (offset: number, space: number) =>
        Math.sign(offset) * Math.min(Math.abs(offset), Math.max(0, space / 2));
      x = clamp(x, dw - w);
      y = clamp(y, dh - h);
      const ctx = canvas.getContext("2d")!;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bitmap, (w - dw) / 2 + x, (h - dh) / 2 + y, dw, dh);
      output.value = Math.round(scale * 100) + "%";
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function zoom(factor: number, anchorX = 0, anchorY = 0) {
      const next = Math.min(8, Math.max(1, scale * factor));
      x = anchorX + ((x - anchorX) * next) / scale;
      y = anchorY + ((y - anchorY) * next) / scale;
      scale = next;
      schedule();
    }
    const resize = new ResizeObserver(() => {
      pointers.clear();
      schedule();
    });
    function finish() {
      if (!source) return;
      const trigger = source;
      if (pending) {
        pending.onload = pending.onerror = null;
        pending.removeAttribute("src");
        pending = undefined;
      }
      source = bitmap = undefined;
      resize.disconnect();
      pointers.clear();
      cancelAnimationFrame(frame);
      frame = 0;
      canvas.width = canvas.height = 0;
      canvas.removeAttribute("aria-label");
      dialog.close();
      document.documentElement.style.overflow = overflow;
      trigger.focus({ preventScroll: true });
      window.scrollTo({ top, left, behavior: "instant" });
    }
    function open(image: HTMLImageElement) {
      if (source || !image.complete || !image.naturalWidth) return;
      source = bitmap = image;
      top = window.scrollY;
      left = window.scrollX;
      overflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      scale = 1;
      x = y = 0;
      canvas.setAttribute("aria-label", image.alt || "Article image");
      hd.hidden = !detailVariant(image);
      hd.disabled = false;
      status.textContent = "";
      dialog.showModal();
      close.focus({ preventScroll: true });
      resize.observe(canvas);
      draw();
    }
    hd.addEventListener(
      "click",
      () => {
        const url = source && detailVariant(source);
        if (!url || !source) return;
        hd.disabled = true;
        const original = source;
        const detail = new Image();
        pending = detail;
        detail.referrerPolicy = "no-referrer";
        status.textContent = "Loading detail…";
        detail.onload = () => {
          if (source !== original || !hd.disabled) return;
          pending = undefined;
          bitmap = detail;
          status.textContent = "High resolution";
          schedule();
        };
        detail.onerror = () => {
          if (source !== original || !hd.disabled) return;
          pending = undefined;
          status.textContent = "Detail unavailable";
        };
        detail.src = url;
      },
      options,
    );
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button || pointers.size >= 2) return;
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      },
      options,
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        if (!pointers.has(e.pointerId)) return;
        const before = gesture(pointers);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const after = gesture(pointers);
        const box = canvas.getBoundingClientRect();
        if (before.distance)
          zoom(
            after.distance / before.distance,
            before.x - box.left - box.width / 2,
            before.y - box.top - box.height / 2,
          );
        x += after.x - before.x;
        y += after.y - before.y;
        schedule();
      },
      options,
    );
    canvas.addEventListener("lostpointercapture", (e) => pointers.delete(e.pointerId), options);
    close.addEventListener("click", finish, options);
    dialog.addEventListener(
      "cancel",
      (e) => {
        e.preventDefault();
        finish();
      },
      options,
    );
    dialog.addEventListener(
      "close",
      () => {
        if (!dialog.open) finish();
      },
      options,
    );
    dialog.querySelector("[data-in]")!.addEventListener("click", () => zoom(1.5), options);
    dialog.querySelector("[data-out]")!.addEventListener("click", () => zoom(1 / 1.5), options);
    dialog.addEventListener(
      "keydown",
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
          case "+":
          case "=":
            zoom(1.5);
            break;
          case "-":
            zoom(1 / 1.5);
            break;
          case "ArrowLeft":
            x += 60;
            break;
          case "ArrowRight":
            x -= 60;
            break;
          case "ArrowUp":
            y += 60;
            break;
          case "ArrowDown":
            y -= 60;
            break;
          default:
            return;
        }
        e.preventDefault();
        schedule();
      },
      options,
    );
    const images = Array.from(root.querySelectorAll("img")).filter(
      (img) => !img.closest("a,button,[role],[tabindex]:not(main[tabindex='-1']),[usemap],[aria-label],[aria-hidden=true]"),
    );
    for (const img of images) {
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-haspopup", "dialog");
      img.setAttribute("aria-label", "Enlarge image" + (img.alt ? ": " + img.alt : ""));
      img.addEventListener("click", () => open(img), options);
      img.addEventListener(
        "load",
        () => {
          if (source === img) schedule();
        },
        options,
      );
      img.addEventListener(
        "error",
        () => {
          if (source === img) finish();
        },
        options,
      );
      img.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open(img);
          }
        },
        options,
      );
    }
    return () => {
      listeners.abort();
      finish();
      for (const img of images)
        for (const key of ["tabindex", "role", "aria-haspopup", "aria-label"]) img.removeAttribute(key);
    };
  }, [revision]);

  return (
    <dialog ref={ref} className="pf-viewer" aria-label="Image viewer">
      <canvas role="img" />
      <div className="pf-viewer-tools">
        <button type="button" data-out aria-label="Zoom out">
          −
        </button>
        <output aria-label="Zoom level">100%</output>
        <button type="button" data-in aria-label="Zoom in">
          +
        </button>
        <button type="button" data-detail aria-label="Load higher resolution" hidden>
          HD
        </button>
        <button type="button" data-close aria-label="Close image viewer">
          ×
        </button>
      </div>
      <span role="status" />
    </dialog>
  );
}
