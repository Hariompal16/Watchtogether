import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import {
  Copy,
  LogOut,
  Send,
  Users,
  Settings,
  MessageCircle,
  Link as LinkIcon,
} from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import YouTubePlayer from "../components/YouTubePlayer";
import LiveBroadcast from "../components/LiveBroadcast";
import { getYouTubeVideoId } from "../utils/youtube";
export default function Room() {
  const { roomId } = useParams(),
    { user, logout } = useAuth(),
    nav = useNavigate(),
    sock = useRef(),
    [room, setRoom] = useState(),
    [state, setState] = useState(),
    [messages, setMessages] = useState([]),
    [tab, setTab] = useState("people"),
    [url, setUrl] = useState(""),
    [text, setText] = useState(""),
    [notice, setNotice] = useState(""),
    [requests, setRequests] = useState([]);
  const role =
    state?.participants?.find((p) => String(p.id) === String(user?.id))?.role ||
    room?.membership?.role;
  const canControl = ["host", "moderator"].includes(role);
  const isHost = role === "host";
  useEffect(() => {
    api
      .get(`/rooms/resolve/${roomId}`)
      .then((r) => {
        setRoom(r.data.room);
        return api.get(`/rooms/${roomId}/messages`);
      })
      .then((r) => setMessages(r.data.messages))
      .catch(() => nav("/dashboard"));
    const s = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", {
      withCredentials: true,
    });
    sock.current = s;
    s.on("connect", () => s.emit("join_room", { roomId }));
    [
      "sync_state",
      "playback_updated",
      "video_changed",
      "role_assigned",
      "host_transferred",
      "participant_removed",
    ].forEach((e) => s.on(e, setState));
    s.on("broadcast_started", (b) =>
      setState((x) => ({
        ...x,
        broadcast: { ...x?.broadcast, ...b, isLive: true },
      })),
    );
    s.on("broadcast_stopped", () =>
      setState((x) => ({
        ...x,
        broadcast: { ...x?.broadcast, isLive: false },
      })),
    );
    s.on("broadcast_camera_updated", (b) =>
      setState((x) => ({ ...x, broadcast: { ...x?.broadcast, ...b } })),
    );
    s.on("broadcast_microphone_updated", (b) =>
      setState((x) => ({ ...x, broadcast: { ...x?.broadcast, ...b } })),
    );
    s.on("new_message", (m) => setMessages((x) => [...x, m]));
    s.on("action_request_received", (r) => setRequests((x) => [...x, r]));
    s.on("action_request_updated", (r) => {
      setRequests((x) => x.filter((x) => x.requestId !== r.requestId));
      setNotice(`Request ${r.status}`);
    });
    s.on("room_ended", (e) => {
      setNotice(e.message);
      setTimeout(() => nav("/dashboard"), 1200);
    });
    s.on("participant_kicked", (e) => {
      setNotice(e.message);
      nav("/dashboard");
    });
    s.on("room_error", (e) => setNotice(e.message));
    return () => s.disconnect();
  }, [roomId, nav]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const action = (action, currentTime = 0, extra = {}) => {
    if (!canControl)
      return setNotice("Only the host or a moderator can control playback");
    sock.current.emit(
      "playback",
      { action, currentTime, ...extra },
      (r) => !r.ok && setNotice(r.message),
    );
  };
  const requestAction = (action) =>
    sock.current.emit(
      "request_action",
      {
        action,
        actionId: crypto.randomUUID(),
        data: { currentTime: state?.currentTime || 0 },
      },
      (r) =>
        setNotice(r?.ok ? "Request sent to host and moderators" : r?.message),
    );
  const review = (r) =>
    sock.current.emit(
      "review_action",
      { requestId: r.requestId, approve: true },
      (x) => !x?.ok && setNotice(x?.message),
    );
  const changeVideo = (e) => {
    e.preventDefault();
    const videoId = getYouTubeVideoId(url);
    if (!videoId)
      return setNotice(
        "Enter a valid YouTube watch, short, embed, or youtu.be URL",
      );
    action("change_video", 0, { videoId, videoUrl: url });
    setUrl("");
  };
  const transferHost = (p) => {
    if (
      !isHost ||
      !confirm(`Make ${p.name} the host? You will become a participant.`)
    )
      return;
    sock.current.emit("transfer_host", { userId: p.id }, (r) =>
      setNotice(
        r?.ok
          ? `${p.name} is now the host`
          : r?.message || "Host transfer failed",
      ),
    );
  };
  const remove = (p) => {
    if (confirm(`Remove ${p.name} from this room?`))
      sock.current.emit(
        "remove_participant",
        { userId: p.id },
        (r) => !r?.ok && setNotice(r?.message),
      );
  };
  const leaveRoom = () => {
    if (confirm("Leave this watch party?"))
      sock.current.emit("leave_room", {}, (r) => {
        if (r?.ok) nav("/dashboard");
        else setNotice(r?.message);
      });
  };
  const endRoom = () => {
    if (confirm("End this watch party for everyone? This cannot be undone."))
      sock.current.emit("end_room", {}, (r) => {
        if (!r?.ok) setNotice(r?.message);
      });
  };
  const send = (e) => {
    e.preventDefault();
    if (text.trim())
      sock.current.emit("send_message", { message: text }, () => setText(""));
  };
  const copy = () =>
    navigator.clipboard
      .writeText(location.href)
      .then(() => setNotice("Invite link copied"));
  const endSession = async () => {
    await logout();
    nav("/login");
  };
  return (
    <main className="room-shell">
      <header>
        <button className="logo" onClick={() => nav("/dashboard")}>
          ◉ WatchTogether
        </button>
        <span className="crumb">/ {room?.name}</span>
        <div className="header-actions">
          <button className="outline" onClick={copy}>
            <Copy size={15} /> Invite
          </button>
          <button
            className="outline room-exit"
            onClick={isHost ? endRoom : leaveRoom}
          >
            {isHost ? "End room" : "Leave room"}
          </button>
          <button className="icon" onClick={endSession} aria-label="Log out">
            <LogOut size={18} />
          </button>
        </div>
      </header>
      {notice && (
        <div className="toast" onClick={() => setNotice("")}>
          {notice}
        </div>
      )}
      <section className="room-layout">
        <div className="stage">
          <div className="room-title">
            <div>
              <span className="eyebrow">LIVE ROOM</span>
              <h1>{room?.name}</h1>
            </div>
            <span
              className={
                "sync " + (state?.playState === "playing" ? "live" : "")
              }
            >
              ● {state?.playState || "connecting"}
            </span>
          </div>
          <YouTubePlayer
            state={state}
            onAction={action}
            canControl={canControl}
          />
          <LiveBroadcast
            roomId={roomId}
            isHost={isHost}
            broadcast={state?.broadcast}
            socket={sock.current}
            onNotice={setNotice}
          />
          {canControl && (
            <form className="video-input" onSubmit={changeVideo}>
              <LinkIcon size={18} />
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Paste a YouTube link to play it for everyone"
              />
              <button>Load video</button>
            </form>
          )}
          {!canControl && (
            <div className="viewer-note">
              You’re watching in sync.{" "}
              <button
                className="small"
                onClick={() =>
                  requestAction(
                    state?.playState === "playing" ? "pause" : "play",
                  )
                }
              >
                Request {state?.playState === "playing" ? "pause" : "play"}
              </button>
            </div>
          )}
          {canControl &&
            requests.map((r) => (
              <div className="viewer-note" key={r.requestId}>
                {r.requesterName} requests {r.action}.{" "}
                <button className="small" onClick={() => review(r)}>
                  Approve
                </button>
                <button
                  className="small"
                  onClick={() =>
                    sock.current.emit("review_action", {
                      requestId: r.requestId,
                      approve: false,
                    })
                  }
                >
                  Reject
                </button>
              </div>
            ))}
        </div>
        <aside>
          <nav className="tabs">
            <button
              className={tab === "people" ? "active" : ""}
              onClick={() => setTab("people")}
            >
              <Users size={17} /> People
            </button>
            <button
              className={tab === "chat" ? "active" : ""}
              onClick={() => setTab("chat")}
            >
              <MessageCircle size={17} /> Chat
            </button>
            <button
              className={tab === "settings" ? "active" : ""}
              onClick={() => setTab("settings")}
            >
              <Settings size={17} />
            </button>
          </nav>
          {tab === "people" && (
            <div className="panel">
              {state?.participants?.map((p) => (
                <div className="person" key={p.id}>
                  <div className="avatar">{p.name?.[0]}</div>
                  <div>
                    <b>
                      {p.name}
                      {String(p.id) === String(user?.id) && " (you)"}
                    </b>
                    <small>@{p.username}</small>
                  </div>
                  <span className="pill">{p.role}</span>
                  {isHost && String(p.id) !== String(user?.id) && (
                    <>
                      {p.role !== "host" && (
                        <button
                          className="small"
                          onClick={() =>
                            sock.current.emit("assign_role", {
                              userId: p.id,
                              role:
                                p.role === "moderator"
                                  ? "participant"
                                  : "moderator",
                            })
                          }
                        >
                          {p.role === "moderator" ? "Demote" : "Make mod"}
                        </button>
                      )}
                      <button className="small" onClick={() => transferHost(p)}>
                        Make host
                      </button>
                      <button className="small" onClick={() => remove(p)}>
                        Remove
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
          {tab === "chat" && (
            <div className="chat">
              <div className="messages">
                {messages.map((m) => (
                  <div className="message" key={m._id}>
                    <b>{m.senderId?.name || "Someone"}</b>
                    <p>{m.message}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={send}>
                <input
                  value={text}
                  maxLength="1000"
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Message everyone…"
                />
                <button>
                  <Send size={17} />
                </button>
              </form>
            </div>
          )}
          {tab === "settings" && (
            <div className="panel">
              <h3>Room details</h3>
              <p>
                <b>Room ID</b>
                <br />
                {roomId}
              </p>
              <p>
                <b>Invite code</b>
                <br />
                {room?.inviteCode}
              </p>
              <button className="outline wide" onClick={copy}>
                <Copy size={15} /> Copy invite link
              </button>
            </div>
          )}
        </aside>
      </section>
    </main>
  );
}
