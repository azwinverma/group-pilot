import { approvedOrigin } from "./approved-origin.js";
document.getElementById("workspace").href =
  approvedOrigin + "/app/browser-automation";
document.getElementById("origin").textContent =
  approvedOrigin + " · " + chrome.runtime.getManifest().version;
