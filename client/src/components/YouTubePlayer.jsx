import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Volume2, VolumeX, Maximize } from "lucide-react";
import { loadYouTubeApi } from "../utils/youtube";
const debug = (event, data) =>
  console.debug(`[WatchTogether YouTube] ${event} ${JSON.stringify(data)}`);

export default function YouTubePlayer({ state, onAction, canControl }) {
  const containerRef = useRef(null),
    playerRef = useRef(null),
    stateRef = useRef(state),
    actionRef = useRef(onAction),
    controlRef = useRef(canControl),
    mountedRef = useRef(false),
    suppressUntil = useRef(0);
  const playerId = useRef(`youtube-player-${crypto.randomUUID()}`).current;
  const [ready, setReady] = useState(false),
    [time, setTime] = useState(0),
    [duration, setDuration] = useState(0),
    [volume, setVolume] = useState(100),
    [muted, setMuted] = useState(false),
    [error, setError] = useState("");
  stateRef.current = state;
  actionRef.current = onAction;
  controlRef.current = canControl;
  const applyRemoteState = useCallback((next) => {
    const player = playerRef.current;
    if (!player || !next?.videoId) return;
    suppressUntil.current = Date.now() + 800;
    const currentId = player.getVideoData?.()?.video_id;
    const startSeconds = next.currentTime || 0;
    if (currentId !== next.videoId) {
      next.playState === "playing"
        ? player.loadVideoById({ videoId: next.videoId, startSeconds })
        : player.cueVideoById({ videoId: next.videoId, startSeconds });
    } else {
      player.seekTo(startSeconds, true);
      next.playState === "playing" ? player.playVideo() : player.pauseVideo();
    }
  }, []);
  useEffect(() => {
    mountedRef.current = true;
    loadYouTubeApi()
      .then((YT) => {
        if (!mountedRef.current || !containerRef.current || playerRef.current)
          return;
        playerRef.current = new YT.Player(playerId, {
          playerVars: { rel: 0, modestbranding: 1 },
          events: {
            onReady: (event) => {
              if (!mountedRef.current) return;
              setReady(true);
              setVolume(event.target.getVolume());
              setMuted(event.target.isMuted());
              applyRemoteState(stateRef.current);
            },
            onStateChange: (event) => {
              debug("state", {
                state: event.data,
                muted: event.target.isMuted?.(),
              });
              if (Date.now() < suppressUntil.current) return;
              if (!controlRef.current) {
                applyRemoteState(stateRef.current);
                return;
              }
              if (event.data === YT.PlayerState.PLAYING)
                actionRef.current("play", event.target.getCurrentTime());
              if (event.data === YT.PlayerState.PAUSED)
                actionRef.current("pause", event.target.getCurrentTime());
            },
            onError: (event) =>
              setError(
                `YouTube could not play this video (error ${event.data}).`,
              ),
          },
        });
      })
      .catch((e) => mountedRef.current && setError(e.message));
    return () => {
      mountedRef.current = false;
      playerRef.current?.destroy?.();
      playerRef.current = null;
    };
  }, [applyRemoteState, playerId]);
  useEffect(() => {
    if (ready) applyRemoteState(state);
  }, [state?.version, ready, applyRemoteState]);
  useEffect(() => {
    const timer = setInterval(() => {
      const p = playerRef.current;
      if (ready && p?.getCurrentTime) {
        setTime(p.getCurrentTime() || 0);
        setDuration(p.getDuration() || 0);
        setMuted(p.isMuted());
      }
    }, 500);
    return () => clearInterval(timer);
  }, [ready]);
  const setLocalVolume = (value) => {
    const next = Math.max(0, Math.min(100, Number(value)));
    playerRef.current?.setVolume(next);
    if (next > 0 && playerRef.current?.isMuted()) playerRef.current.unMute();
    setVolume(next);
    setMuted(next === 0 ? playerRef.current?.isMuted() || false : false);
  };
  const toggleMute = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (p.isMuted()) {
      p.unMute();
      setMuted(false);
    } else {
      p.mute();
      setMuted(true);
    }
  };
  const fmt = (n) =>
    `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
  return (
    <div className="player">
      <div id={playerId} ref={containerRef} />
      {!canControl && state?.videoId && (
        <div
          className="participant-shield"
          aria-label="Playback is controlled by the host"
        />
      )}
      {!state?.videoId && !error && (
        <div className="player-overlay empty">
          <div>
            <LoaderCircle size={30} />
            <h3>Ready for your first video</h3>
            <p>Paste a YouTube link to start the party.</p>
          </div>
        </div>
      )}
      {error && <div className="player-overlay error-state">{error}</div>}
      <div className="player-bar">
        <span>
          {fmt(time)} / {fmt(duration)}
        </span>
        {canControl && (
          <input
            aria-label="Seek video"
            type="range"
            min="0"
            max={duration || 1}
            value={time}
            disabled={!ready || !state?.videoId}
            onChange={(e) => onAction("seek", Number(e.target.value))}
          />
        )}
        <button
          className="audio-button"
          aria-label={muted ? "Unmute" : "Mute"}
          disabled={!ready}
          onClick={toggleMute}
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
        <input
          className="volume-slider"
          aria-label="Volume"
          type="range"
          min="0"
          max="100"
          value={muted ? 0 : volume}
          disabled={!ready}
          onChange={(e) => setLocalVolume(e.target.value)}
        />
        <Maximize size={17} />
      </div>
    </div>
  );
}
