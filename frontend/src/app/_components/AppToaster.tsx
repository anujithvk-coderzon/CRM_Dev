"use client";

import { useEffect } from "react";
import { Toaster } from "react-hot-toast";

const LAYER_ID = "app-toasts";

// Modal dialogs live in the browser's "top layer", above the page and its dimmed backdrop.
// The toasts sit in the top layer too (as a popover); calling this after opening a dialog
// puts them back in front, so they're never dimmed or hidden behind the dialog.
export function raiseToasts() {
  const layer = document.getElementById(LAYER_ID);
  if (!layer || typeof layer.showPopover !== "function") return; // older browsers: toasts just stay in the page
  if (layer.matches(":popover-open")) layer.hidePopover();
  layer.showPopover();
}

// One toaster for the whole app, styled with the design tokens.
export default function AppToaster() {
  useEffect(() => raiseToasts(), []);

  return (
    <div
      id={LAYER_ID}
      popover="manual"
      style={{
        // undo the browser's default popover box: a transparent, click-through full-screen layer
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        margin: 0,
        padding: 0,
        border: 0,
        background: "transparent",
        overflow: "visible",
        pointerEvents: "none",
      }}
    >
      <Toaster
        position="top-right"
        gutter={10}
        toastOptions={{
          duration: 4000,
          style: {
            maxWidth: 380,
            padding: "12px 14px",
            borderRadius: "var(--radius)",
            border: "1px solid var(--line)",
            background: "var(--bg-elev)",
            color: "var(--ink)",
            fontFamily: "var(--font-sans)",
            fontSize: "0.9rem",
            lineHeight: 1.45,
            boxShadow: "0 12px 32px -12px oklch(21% 0.025 250 / 0.28)",
          },
          success: { iconTheme: { primary: "var(--ok)", secondary: "var(--bg-elev)" } },
          error: { duration: 5000, iconTheme: { primary: "var(--danger)", secondary: "var(--bg-elev)" } },
        }}
      />
    </div>
  );
}
