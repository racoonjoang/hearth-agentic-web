// The desk's own pages list the four sites and link to each peer.
//
// In the checked-in subpath layout (desk/sites.js holds "") those links are "clinic/…" and
// stay as written. When a peer lives on its own origin, the same link goes to that host, so a
// visitor who follows "Hanbit Care Hospital" lands on the hospital's own site rather than a
// copy of it served from the desk's origin.
import { PEER_ORIGINS } from "./sites.js";

const FOLDERS = { clinic: "clinic/", pharmacy: "pharmacy/", insurer: "insurer/" };

function rewrite() {
  const anchors = document.querySelectorAll("a[href]");
  for (const [peer, folder] of Object.entries(FOLDERS)) {
    const origin = PEER_ORIGINS[peer];
    if (!origin) continue;
    for (const anchor of anchors) {
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith(folder)) continue;
      anchor.setAttribute("href", `${origin}${href.slice(folder.length)}`);
    }
  }
}

rewrite();
