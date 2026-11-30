import React, { useEffect, useRef } from "react";
import "../../styles/customcursor.css";

const INTERACTIVE_SELECTOR = [
  "button",
  "a",
  "input",
  "textarea",
  "select",
  "[role='button']",
  ".clickable",
  ".workspace-card-item",
  ".template-card",
  ".rr-nav-center",
  ".vocode-pill-btn",
  ".dash-nav-item",
  ".sidebar-nav-item",
  ".dash-overlay-link",
  ".workspace-menu-trigger",
  ".rr-menu-btn",
  ".bugatti-enter-link",
  ".bugatti-user-btn",
  ".dash-menu-circle",
  ".dash-back-circle",
  ".category-pill-btn",
  ".welcome-btn",
  ".tab",
  ".terminal-tab",
].join(", ");

export default function CustomCursor() {
  const containerRef = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    // Only enable on fine-pointer (mouse/trackpad) devices so touch devices never lose their cursor
    if (window.matchMedia("(pointer: coarse)").matches) {
      return;
    }

    const style = document.createElement("style");
    style.id = "global-no-native-cursor";
    style.textContent = `
      @media (hover: hover) and (pointer: fine) {
        *, *::before, *::after, html, body, #root, button, a, input, textarea, select, label, svg, .monaco-editor, .monaco-editor *, .xterm, .xterm * {
          cursor: none !important;
        }
      }
    `;
    document.head.appendChild(style);

    const showCursor = () => {
      if (containerRef.current && !containerRef.current.classList.contains("visible")) {
        containerRef.current.classList.add("visible");
      }
    };

    const hideCursor = () => {
      if (containerRef.current) {
        containerRef.current.classList.remove("visible", "hovered", "clicked");
      }
    };

    const updatePosition = (clientX, clientY) => {
      if (typeof clientX !== "number" || typeof clientY !== "number") return;
      showCursor();
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${clientX}px, ${clientY}px, 0) translate(-50%, -50%)`;
      }
    };

    const onPointerMove = (e) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      updatePosition(e.clientX, e.clientY);
    };

    const onMouseMove = (e) => {
      updatePosition(e.clientX, e.clientY);
    };

    const onMouseDown = () => {
      showCursor();
      containerRef.current?.classList.add("clicked");
    };

    const onMouseUp = () => {
      containerRef.current?.classList.remove("clicked");
    };

    const onMouseLeave = (e) => {
      // Only hide when pointer actually leaves the browser viewport, not internal nodes
      if (!e.relatedTarget && !e.toElement) {
        hideCursor();
      }
    };

    const onMouseEnter = (e) => {
      updatePosition(e.clientX, e.clientY);
    };

    const onPointerOver = (e) => {
      const target = e.target;
      if (!containerRef.current) return;
      if (target && typeof target.closest === "function" && target.closest(INTERACTIVE_SELECTOR)) {
        containerRef.current.classList.add("hovered");
      } else {
        containerRef.current.classList.remove("hovered");
      }
    };

    // Use capture: true so stopPropagation() in Monaco Editor, xterm.js, or modals cannot swallow events
    window.addEventListener("pointermove", onPointerMove, { passive: true, capture: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true, capture: true });
    window.addEventListener("mousedown", onMouseDown, { passive: true, capture: true });
    window.addEventListener("mouseup", onMouseUp, { passive: true, capture: true });
    window.addEventListener("blur", hideCursor);
    document.addEventListener("mouseleave", onMouseLeave);
    document.addEventListener("mouseenter", onMouseEnter, { passive: true });
    document.addEventListener("mouseover", onPointerOver, { passive: true, capture: true });

    return () => {
      style.remove();
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("mousemove", onMouseMove, true);
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("mouseup", onMouseUp, true);
      window.removeEventListener("blur", hideCursor);
      document.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("mouseenter", onMouseEnter);
      document.removeEventListener("mouseover", onPointerOver, true);
    };
  }, []);

  return (
    <div ref={containerRef} className="custom-cursor-container" aria-hidden="true">
      <div ref={ringRef} className="custom-cursor-ring" />
    </div>
  );
}
