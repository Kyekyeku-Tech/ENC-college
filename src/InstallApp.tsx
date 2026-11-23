import { useCallback, useEffect, useState } from "react";
import {
  Download,
  Monitor,
  MoreVertical,
  RefreshCw,
  Share,
  Smartphone,
  X,
} from "lucide-react";
import { Button, Modal } from "./components";
import { serviceWorkerUpdateEvent } from "./pwa";
import "./install-app.css";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const dismissalKey = "enc-college:install-invitation-dismissed";
const installListeners = new Set<() => void>();
let deferredPrompt: InstallPromptEvent | null = null;
let installed = false;

// Capture the browser event before React mounts, including during StrictMode.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    installListeners.forEach((listener) => listener());
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    installListeners.forEach((listener) => listener());
  });
}

function isInstalled() {
  return (
    installed ||
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function invitationDismissed() {
  try {
    return sessionStorage.getItem(dismissalKey) === "true";
  } catch {
    return false;
  }
}

function installationPlatform() {
  if (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  ) {
    return "ios";
  }
  return /Android/i.test(navigator.userAgent) ? "android" : "desktop";
}

export default function InstallApp() {
  const [isAppInstalled, setIsAppInstalled] = useState(isInstalled);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(
    deferredPrompt,
  );
  const [dismissed, setDismissed] = useState(invitationDismissed);
  const [showHelp, setShowHelp] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const platform = installationPlatform();
  const closeHelp = useCallback(() => setShowHelp(false), []);

  useEffect(() => {
    const showUpdate = () => setUpdateAvailable(true);
    window.addEventListener(serviceWorkerUpdateEvent, showUpdate);
    return () =>
      window.removeEventListener(serviceWorkerUpdateEvent, showUpdate);
  }, []);

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const update = () => {
      setIsAppInstalled(isInstalled());
      setPrompt(deferredPrompt);
    };
    installListeners.add(update);
    displayMode.addEventListener("change", update);
    update();
    return () => {
      installListeners.delete(update);
      displayMode.removeEventListener("change", update);
    };
  }, []);

  function dismissInvitation() {
    setDismissed(true);
    try {
      sessionStorage.setItem(dismissalKey, "true");
    } catch {
      // Installation remains available if browser storage is disabled.
    }
  }

  async function installApp() {
    const browserPrompt = deferredPrompt;
    if (!browserPrompt) {
      setShowHelp(true);
      return;
    }
    deferredPrompt = null;
    installListeners.forEach((listener) => listener());
    setInstalling(true);
    try {
      await browserPrompt.prompt();
      const choice = await browserPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsAppInstalled(true);
      } else {
        dismissInvitation();
      }
      setShowHelp(false);
    } catch {
      setShowHelp(true);
    } finally {
      setInstalling(false);
    }
  }

  if (isAppInstalled) {
    if (!updateAvailable) return null;
    return (
      <aside className="app-update" role="status" aria-live="polite">
        <div className="app-update-copy">
          <strong>ENC College has an update</strong>
          <p>
            Save any work in progress, then refresh to load the latest version.
          </p>
        </div>
        <Button
          className="app-update-action"
          onClick={() => window.location.reload()}
          type="button"
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh
        </Button>
        <button
          type="button"
          className="app-update-dismiss"
          aria-label="Dismiss update notice"
          onClick={() => setUpdateAvailable(false)}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </aside>
    );
  }

  return (
    <>
      <aside className="install-app" aria-label="Install Enc College">
        {dismissed ? (
          <button
            type="button"
            className="install-app-shortcut"
            onClick={() => void installApp()}
            disabled={installing}
          >
            <Download size={16} aria-hidden="true" />
            Install app
          </button>
        ) : (
          <div className="install-app-banner">
            <img
              className="install-app-icon"
              src="/icons/icon-192.png"
              width="44"
              height="44"
              alt=""
            />
            <div className="install-app-copy">
              <strong>Keep Enc College close</strong>
              <p>Save to your home screen or desktop.</p>
            </div>
            <Button
              className="install-app-action"
              onClick={() => void installApp()}
              loading={installing}
              type="button"
            >
              Install app
            </Button>
            <button
              type="button"
              className="install-app-dismiss"
              aria-label="Dismiss install invitation"
              onClick={dismissInvitation}
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
      {showHelp && (
        <Modal
          title="Install Enc College"
          subtitle="Open your portal straight from your home screen or desktop."
          className="install-dialog"
          onClose={closeHelp}
        >
          <div className="install-help-device">
            {platform === "desktop" ? (
              <Monitor size={24} aria-hidden="true" />
            ) : (
              <Smartphone size={24} aria-hidden="true" />
            )}
            <strong>
              {platform === "ios"
                ? "On iPhone or iPad"
                : platform === "android"
                  ? "On Android"
                  : "On your computer"}
            </strong>
          </div>
          {platform === "ios" ? (
            <ol className="install-help-steps">
              <li>Open this website in Safari.</li>
              <li>
                Tap <Share size={15} aria-hidden="true" />{" "}
                <strong>Share</strong> (or open Safari’s menu, then Share).
              </li>
              <li>
                Choose <strong>Add to Home Screen</strong>, then tap{" "}
                <strong>Add</strong>. If offered, keep{" "}
                <strong>Open as Web App</strong> switched on.
              </li>
            </ol>
          ) : platform === "android" ? (
            <ol className="install-help-steps">
              <li>Open this website in Chrome.</li>
              <li>
                Tap the <MoreVertical size={15} aria-hidden="true" />{" "}
                <strong>menu</strong> at the top right.
              </li>
              <li>
                Choose <strong>Install app</strong> or{" "}
                <strong>Add to Home screen</strong>, then confirm.
              </li>
            </ol>
          ) : (
            <ol className="install-help-steps">
              <li>Open this website in Chrome or Microsoft Edge.</li>
              <li>
                Click the <strong>install icon</strong> in the address bar, or
                open the browser menu and find{" "}
                <strong>Install Enc College</strong> (Edge:{" "}
                <strong>Apps</strong> →{" "}
                <strong>Install this site as an app</strong>).
              </li>
              <li>
                Confirm installation. Open Enc College from your desktop or app
                launcher; choose a desktop shortcut if the browser offers it.
              </li>
            </ol>
          )}
          <p className="install-help-note">
            Free to install. An internet connection is needed to sign in and
            view your records.
          </p>
          <div className="install-help-actions">
            {prompt ? (
              <Button
                type="button"
                loading={installing}
                onClick={() => void installApp()}
              >
                <Download size={16} aria-hidden="true" /> Install app
              </Button>
            ) : (
              <Button type="button" onClick={closeHelp}>
                Got it
              </Button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
