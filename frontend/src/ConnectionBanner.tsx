import { useEffect, useRef, useState } from "react";
import { useOnlineStatus } from "./useOnlineStatus";

export default function ConnectionBanner() {
  const online = useOnlineStatus();
  const wasOffline = useRef(false);
  const [showRestored, setShowRestored] = useState(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      setShowRestored(false);
      return;
    }
    if (!wasOffline.current) {
      return;
    }
    wasOffline.current = false;
    setShowRestored(true);
    const timeout = window.setTimeout(() => setShowRestored(false), 4000);
    return () => window.clearTimeout(timeout);
  }, [online]);

  if (!online) {
    return (
      <div className="connection-banner connection-banner--offline" role="alert">
        <span className="connection-banner__dot" aria-hidden="true" />
        You are offline. Changes cannot be saved until your connection returns.
      </div>
    );
  }

  if (showRestored) {
    return (
      <div className="connection-banner connection-banner--online" role="status">
        <span className="connection-banner__dot" aria-hidden="true" />
        Connection restored.
      </div>
    );
  }

  return null;
}
