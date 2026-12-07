import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./ui-kit.css";
import App from "./App";
import { GalleryPage } from "./gallery/GalleryPage";

function isGalleryRoute() {
  return window.location.hash.startsWith("#/gallery");
}

function Root() {
  const [gallery, setGallery] = useState(isGalleryRoute);
  useEffect(() => {
    const sync = () => setGallery(isGalleryRoute());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return gallery ? <GalleryPage /> : <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
