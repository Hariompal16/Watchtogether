import { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track, MediaDeviceFailure } from "livekit-client";
import { Camera, CameraOff, Mic, MicOff, Radio, Square } from "lucide-react";
import api from "../services/api";
import LoadingButton from "./LoadingButton";
const log = (event, data = {}) =>
  console.debug(`[WatchTogether LiveKit] ${event}`, data);

export default function LiveBroadcast({
  roomId,
  isHost,
  broadcast,
  socket,
  onNotice,
}) {
  const lkRoom = useRef(null),
    videoRef = useRef(null),
    audioRef = useRef(null),
    localVideo = useRef(null),
    mounted = useRef(false);
  const [connected, setConnected] = useState(false),
    [camera, setCamera] = useState(false),
    [muted, setMuted] = useState(false),
    [loading, setLoading] = useState(""),
    [error, setError] = useState("");
  const explainError = (e) => {
    const failure = MediaDeviceFailure.getFailure?.(e);
    return failure
      ? `Media device error: ${failure}`
      : e?.message || "Unable to start live broadcast";
  };
  const attachTrack = useCallback((track, element, label) => {
    if (!track || !element) return;
    track.attach(element);
    element.autoplay = true;
    element.playsInline = true;
    if (label === "local") element.muted = true;
    element.play?.().catch(() => {});
    log(`${label} track attached`, { kind: track.kind });
  }, []);
  useEffect(() => {
    if (localVideo.current)
      attachTrack(localVideo.current, videoRef.current, "local");
  }, [camera, attachTrack]);
  const attachExistingRemoteTracks = useCallback(
    (room) => {
      for (const participant of room.remoteParticipants.values())
        for (const publication of participant.trackPublications.values())
          if (publication.isSubscribed && publication.track)
            attachTrack(
              publication.track,
              publication.kind === Track.Kind.Video
                ? videoRef.current
                : audioRef.current,
              "remote",
            );
    },
    [attachTrack],
  );
  const disconnect = useCallback(async ({ stopLocal = false } = {}) => {
    const room = lkRoom.current;
    if (!room) return;
    if (stopLocal) {
      await room.localParticipant.setCameraEnabled(false).catch(() => {});
      await room.localParticipant.setMicrophoneEnabled(false).catch(() => {});
    }
    room.removeAllListeners();
    room.disconnect();
    lkRoom.current = null;
    localVideo.current = null;
    setConnected(false);
    setCamera(false);
    setMuted(false);
  }, []);
  const connect = useCallback(
    async (publish) => {
      if (lkRoom.current) return;
      try {
        setError("");
        log("requesting token", { roomId, publish });
        const { data } = await api.post(`/rooms/${roomId}/livekit-token`);
        log("token received", {
          roomName: data.roomName,
          canPublish: data.canPublish,
        });
        if (publish && !data.canPublish)
          throw Error("Only the current host can publish a broadcast");
        const room = new Room({ adaptiveStream: true, dynacast: true });
        lkRoom.current = room;
        room.on(
          RoomEvent.TrackSubscribed,
          (track, publication, participant) => {
            log("remote TrackSubscribed", {
              identity: participant.identity,
              kind: track.kind,
              source: publication.source,
            });
            attachTrack(
              track,
              track.kind === Track.Kind.Video
                ? videoRef.current
                : audioRef.current,
              "remote",
            );
          },
        );
        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          log("remote TrackUnsubscribed", { kind: track.kind });
          track.detach();
        });
        await room.connect(data.url, data.token);
        if (!mounted.current) {
          room.disconnect();
          return;
        }
        setConnected(true);
        log("connected", {
          identity: room.localParticipant.identity,
          roomName: data.roomName,
        });
        if (publish) {
          const cameraPublication =
            await room.localParticipant.setCameraEnabled(true);
          log("camera enabled", { published: !!cameraPublication });
          const microphonePublication =
            await room.localParticipant.setMicrophoneEnabled(true);
          log("microphone enabled", {
            published: !!microphonePublication,
            publications: [
              ...room.localParticipant.trackPublications.values(),
            ].map((p) => ({
              kind: p.kind,
              source: p.source,
              muted: p.isMuted,
            })),
          });
          if (!cameraPublication || !microphonePublication)
            throw Error("Camera or microphone track was not published");
          localVideo.current = cameraPublication.track;
          setCamera(true);
          setMuted(false);
          socket?.emit("broadcast_start", {}, (result) => {
            if (!result?.ok)
              onNotice(result?.message || "Broadcast status update failed");
          });
        } else attachExistingRemoteTracks(room);
      } catch (e) {
        log("connection or publication failed", {
          message: e?.message,
          failure: MediaDeviceFailure.getFailure?.(e),
        });
        setError(explainError(e));
        await disconnect({ stopLocal: true });
      }
    },
    [roomId, socket, onNotice, attachExistingRemoteTracks, disconnect],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      disconnect({ stopLocal: isHost });
    };
  }, []);
  useEffect(() => {
    if (broadcast?.isLive && !isHost) connect(false);
    if (!broadcast?.isLive && !isHost && lkRoom.current) disconnect();
  }, [broadcast?.isLive, isHost, connect, disconnect]);
  const start = async () => { setLoading("start"); await connect(true); setLoading(""); };
  const stop = async () => {
    setLoading("stop");
    await disconnect({ stopLocal: true });
    socket?.emit("broadcast_stop", {}, (r) => { if (!r?.ok) onNotice(r?.message); setLoading(""); });
  };
  const toggleCamera = async () => {
    try {
      const enabled = !camera;
      const publication =
        await lkRoom.current?.localParticipant.setCameraEnabled(enabled);
      if (enabled && !publication) throw Error("Camera could not be published");
      localVideo.current = publication?.track || null;
      setCamera(enabled);
      socket?.emit("broadcast_update", { cameraEnabled: enabled });
    } catch (e) {
      setError(explainError(e));
    }
  };
  const toggleMic = async () => {
    try {
      const enabled = muted;
      const publication =
        await lkRoom.current?.localParticipant.setMicrophoneEnabled(enabled);
      if (enabled && !publication)
        throw Error("Microphone could not be published");
      setMuted(!enabled);
      socket?.emit("broadcast_update", { microphoneMuted: !enabled });
    } catch (e) {
      setError(explainError(e));
    }
  };
  if (!isHost && !broadcast?.isLive) return null;
  const showVideo = (isHost && camera) || (!isHost && broadcast?.isLive);
  return (
    <section className="live-panel">
      <div className="live-head">
        <span>
          <Radio size={15} />{" "}
          {broadcast?.isLive ? "LIVE · Host camera" : "Host broadcast"}
        </span>
        {isHost && !broadcast?.isLive && (
          <LoadingButton className="small" loading={loading === "start"} onClick={start}>
            Go live
          </LoadingButton>
        )}
        {isHost && broadcast?.isLive && (
          <LoadingButton className="small danger" loading={loading === "stop"} onClick={stop}>
            <Square size={12} /> Stop live
          </LoadingButton>
        )}
      </div>
      <div className="live-video">
        {showVideo ? (
          <video ref={videoRef} autoPlay playsInline muted={isHost} />
        ) : (
          <span className="live-placeholder">
            <CameraOff /> {connected ? "Camera is off" : "Host is not live"}
          </span>
        )}
        <audio ref={audioRef} autoPlay />
      </div>
      {isHost && broadcast?.isLive && (
        <div className="live-controls">
          <button className="small" onClick={toggleCamera}>
            {camera ? <Camera size={14} /> : <CameraOff size={14} />}{" "}
            {camera ? "Camera on" : "Camera off"}
          </button>
          <button className="small" onClick={toggleMic}>
            {muted ? <MicOff size={14} /> : <Mic size={14} />}{" "}
            {muted ? "Unmute mic" : "Mute mic"}
          </button>
        </div>
      )}
      {error && <p className="live-error">{error}</p>}
    </section>
  );
}
