// TODO(perf): temporary on-screen readout for the slow-upload investigation; remove when done.
// Mirrors every timing line onto a visible panel too, since there's no cable to the iPhone for
// Safari's remote inspector. The To-Let dialog is a native <dialog> (top layer), so a plain
// position:fixed element elsewhere in the page would render underneath it; this re-parents the
// panel into whichever <dialog> is currently open so it's always visible on top.
let panel: HTMLDivElement | null = null;
let watchingCloses = false;

function reparentToCurrentHost(): void {
  if (!panel) return;
  const host = document.querySelector<HTMLElement>('dialog[open]') ?? document.body;
  if (panel.parentElement !== host) host.appendChild(panel);
}

function ensurePanel(): HTMLDivElement {
  if (!panel) {
    panel = document.createElement('div');
    panel.setAttribute('aria-hidden', 'true'); // debug-only readout; never announced
    panel.style.cssText =
      'position:fixed;left:0;right:0;bottom:0;max-height:45vh;overflow:auto;' +
      'background:rgba(0,0,0,0.88);color:#4f8;font:11px/1.45 ui-monospace,monospace;' +
      'padding:6px 8px;z-index:2147483647;white-space:pre-wrap;pointer-events:none;' +
      'margin:0;';
  }
  if (!watchingCloses) {
    // A closing dialog (e.g. right after a successful submit) drops out of the top layer; move
    // the panel back to <body> at that moment so the final lines don't vanish with it.
    document.addEventListener('close', reparentToCurrentHost, true);
    watchingCloses = true;
  }
  reparentToCurrentHost();
  return panel;
}

/** console.log, plus the same line on the visible panel. */
export function toletTiming(msg: string): void {
  console.log(msg);
  // Visitors never see the panel: it needs ?timing in the address.
  if (!new URLSearchParams(location.search).has('timing')) return;
  const p = ensurePanel();
  const line = document.createElement('div');
  line.textContent = msg;
  p.appendChild(line);
  while (p.childElementCount > 40) {
    if (p.firstChild) p.removeChild(p.firstChild); // keep it readable
  }
  p.scrollTop = p.scrollHeight;
}
