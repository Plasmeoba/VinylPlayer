import { useState, useEffect } from "react";
import "./App.css";

const BRIDGE_URL = "http://127.0.0.1:4123";

const fallbackTracks = [
  {
    title: "golden hour",
    artist: "JVKE",
    album: "this is what ____ feels like",
    durationMs: 209000,
    artwork: "/album-art.jpg",
  },
  {
    title: "Another Love",
    artist: "Tom Odell",
    album: "Long Way Down",
    durationMs: 244000,
    artwork: "/another-love.jpg",
  },
];

function App() {
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [tonearmAngle, setTonearmAngle] = useState(-10);
  const [isDraggingArm, setIsDraggingArm] = useState(false);
  const [progressMs, setProgressMs] = useState(0);
  const [fallbackIndex, setFallbackIndex] = useState(0);
  const [track, setTrack] = useState(fallbackTracks[0]);

  useEffect(() => {
    let cancelled = false;

    const syncMedia = async () => {
      try {
        const res = await fetch(`${BRIDGE_URL}/status`);
        const data = await res.json();
        if (cancelled) return;

        if (data && data.active && data.title) {
          setBridgeConnected(true);

          setTrack({
            title: data.title,
            artist: data.artist || "Unknown Artist",
            album: data.album || "",
            durationMs: data.durationMs || 180000,
            artwork: data.artwork || "/album-art.jpg",
          });

          setProgressMs(data.progressMs || 0);
          setIsPlaying(Boolean(data.isPlaying));

          if (!isDraggingArm) {
            setTonearmAngle(data.isPlaying ? 20 : -10);
          }
        } else {
          setBridgeConnected(false);
        }
      } catch {
        if (!cancelled) setBridgeConnected(false);
      }
    };

    syncMedia();
    const interval = setInterval(syncMedia, 1500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isDraggingArm]);

  useEffect(() => {
    if (!isPlaying) return;

    const timer = setInterval(() => {
      setProgressMs((prev) => Math.min(prev + 500, track.durationMs));
    }, 500);

    return () => clearInterval(timer);
  }, [isPlaying, track.durationMs]);

  const togglePlay = async () => {
    const next = !isPlaying;
    setIsPlaying(next);
    setTonearmAngle(next ? 20 : -10);

    if (bridgeConnected) {
      await fetch(`${BRIDGE_URL}/toggle`, { method: "POST" }).catch(() => {});
    }
  };

  const changeTrack = async (direction) => {
    if (bridgeConnected) {
      const endpoint = direction > 0 ? "/next" : "/prev";
      await fetch(`${BRIDGE_URL}${endpoint}`, { method: "POST" }).catch(
        () => {},
      );
      setProgressMs(0);
    } else {
      const nextIdx =
        (fallbackIndex + direction + fallbackTracks.length) %
        fallbackTracks.length;
      setFallbackIndex(nextIdx);
      setTrack(fallbackTracks[nextIdx]);
      setProgressMs(0);
    }
  };

  const handleSeek = async (newMs) => {
    setProgressMs(newMs);
    if (bridgeConnected) {
      await fetch(`${BRIDGE_URL}/seek?ms=${Math.floor(newMs)}`, {
        method: "POST",
      }).catch(() => {});
    }
  };

  const formatTime = (ms) => {
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
  };

  const progressPercent =
    track.durationMs > 0 ? (progressMs / track.durationMs) * 100 : 0;

  return (
    <main className="desktop">
      <div className="ambient ambient-one"></div>
      <div className="ambient ambient-two"></div>

      <section className="turntable-unit">
        <div className="deck-surface">
          <div className="platter-well">
            <div className={`vinyl ${isPlaying ? "playing" : "paused"}`}>
              <div className="groove groove-one"></div>
              <div className="groove groove-two"></div>
              <div className="groove groove-three"></div>
              <div className="groove groove-four"></div>

              <div className="album-art">
                <img src={track.artwork} alt={`${track.title} album artwork`} />
              </div>

              <div className="spindle"></div>
            </div>
          </div>

          <div
            className={`tonearm ${isDraggingArm ? "dragging" : ""}`}
            style={{
              transform: `rotate(${tonearmAngle}deg)`,
            }}
            onPointerDown={(event) => {
              setIsDraggingArm(true);
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!isDraggingArm) return;

              const deck = event.currentTarget.parentElement;
              const rect = deck.getBoundingClientRect();

              const pivotX = rect.width - 68;
              const pivotY = 48;

              const dx = event.clientX - rect.left - pivotX;
              const dy = event.clientY - rect.top - pivotY;

              const angle = Math.atan2(-dx, dy) * (180 / Math.PI);
              const clampedAngle = Math.max(-12, Math.min(34, angle));

              setTonearmAngle(clampedAngle);
            }}
            onPointerUp={async () => {
              setIsDraggingArm(false);
              if (tonearmAngle >= 12) {
                if (!isPlaying) await togglePlay();
              } else {
                if (isPlaying) await togglePlay();
                setTonearmAngle(-10);
              }
            }}
          >
            <div className="tonearm-base"></div>
            <div className="tonearm-body"></div>
            <div className="tonearm-head">
              <div className="tonearm-needle"></div>
            </div>
          </div>
        </div>

        <div className="front-bezel">
          <div className="oled-screen">
            <div className="oled-art">
              <img src={track.artwork} alt={track.title} />
            </div>

            <div className="oled-meta">
              <div className="oled-text">
                <h1>{track.title}</h1>
                <p>{track.artist}</p>
              </div>

              <div className="oled-progress-row">
                <div
                  className="progress-track"
                  onPointerDown={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const percentage = (event.clientX - rect.left) / rect.width;
                    const clampedPct = Math.max(0, Math.min(1, percentage));
                    handleSeek(clampedPct * track.durationMs);
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                >
                  <div
                    className="progress-fill"
                    style={{
                      width: `${progressPercent}%`,
                    }}
                  >
                    <span className="progress-thumb"></span>
                  </div>
                </div>

                <span className="timestamps">
                  {formatTime(progressMs)} / {formatTime(track.durationMs)}
                </span>
              </div>
            </div>

            <div className="oled-controls">
              <button
                className="icon-button"
                onClick={() => changeTrack(-1)}
                title="Previous"
              >
                ⏮
              </button>
              <button
                className="play-button"
                onClick={togglePlay}
                title={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? "Ⅱ" : "▶"}
              </button>
              <button
                className="icon-button"
                onClick={() => changeTrack(1)}
                title="Next"
              >
                ⏭
              </button>

              <div className={`eq-bars ${isPlaying ? "active" : ""}`}>
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
