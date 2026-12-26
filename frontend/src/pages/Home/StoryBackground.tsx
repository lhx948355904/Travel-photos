import { useEffect, useRef, useState } from "react";

export interface StoryMedia {
  preview: string;
  poster: string;
  src: string;
  portrait: string;
}

// The parent keys this component by story so late media events cannot reveal a new video.
export default function StoryBackground({ media }: { media: StoryMedia }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [posterSettled, setPosterSettled] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    if (!video || !posterSettled || connection?.saveData) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const portrait = window.matchMedia("(max-aspect-ratio: 4/5)");
    const syncPlayback = () => {
      if (document.hidden || reducedMotion.matches) {
        video.pause();
        return;
      }
      const src = portrait.matches ? media.portrait : media.src;
      if (video.getAttribute("src") !== src) {
        setPlaying(false);
        video.src = src;
      }
      // Autoplay may be blocked. Keep the poster visible until playback really starts.
      void video.play().catch(() => {
        if (video.paused) setPlaying(false);
      });
    };

    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    reducedMotion.addEventListener("change", syncPlayback);
    portrait.addEventListener("change", syncPlayback);
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
      reducedMotion.removeEventListener("change", syncPlayback);
      portrait.removeEventListener("change", syncPlayback);
      video.removeAttribute("src");
      video.load();
    };
  }, [media, posterSettled]);

  return (
    <div className="landing-scene" style={{ backgroundImage: `url("${media.preview}")` }}>
      <img
        className="landing-poster"
        src={media.poster}
        alt=""
        decoding="async"
        onLoad={() => setPosterSettled(true)}
        onError={(event) => {
          event.currentTarget.hidden = true;
          setPosterSettled(true);
        }}
      />
      <video
        ref={videoRef}
        className={`landing-video${playing ? " landing-video--active" : ""}`}
        muted
        loop
        playsInline
        onPlaying={() => setPlaying(true)}
        onError={() => setPlaying(false)}
      />
    </div>
  );
}
