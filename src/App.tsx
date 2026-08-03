import { lazy, Suspense, useEffect, useState } from "react";
import { Landing } from "./components/Landing";

const Room = lazy(() => import("./components/Room").then((module) => ({ default: module.Room })));

export default function App() {
  const [path, setPath] = useState(location.pathname);

  useEffect(() => {
    const navigate = () => setPath(location.pathname);
    addEventListener("popstate", navigate);
    return () => removeEventListener("popstate", navigate);
  }, []);

  const roomMatch = path.match(/^\/r\/([a-f0-9-]+)$/i);
  return roomMatch ? (
    <Suspense fallback={<div className="route-loading"><span /><strong>Opening encrypted room…</strong></div>}>
      <Room roomId={roomMatch[1]} />
    </Suspense>
  ) : <Landing />;
}
