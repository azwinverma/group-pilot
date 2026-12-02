import { approvedOrigin } from "./approved-origin.js";
document.getElementById("workspace").href =
  approvedOrigin + "/app/browser-automation?mode=live";
document.getElementById("sandbox").href =
  approvedOrigin + "/app/browser-automation";
document.getElementById("origin").textContent =
  approvedOrigin + " · " + chrome.runtime.getManifest().version;
