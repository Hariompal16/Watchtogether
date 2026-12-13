import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, ArrowRight, LogOut, Users } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import Modal from "../components/Modal";
export default function Dashboard() {
  const [rooms, setRooms] = useState([]),
    [modal, setModal] = useState(false),
    [form, setForm] = useState({ visibility: "private" }),
    [join, setJoin] = useState(""),
    { user, logout } = useAuth(),
    nav = useNavigate();
  useEffect(() => {
    api.get("/rooms").then((r) => setRooms(r.data.rooms));
  }, []);
  const create = async (e) => {
    e.preventDefault();
    const r = await api.post("/rooms", form);
    nav(`/room/${r.data.room.roomId}`);
  };
  const resolve = async (e) => {
    e.preventDefault();
    const key = join.split("/").filter(Boolean).pop();
    const r = await api.get(`/rooms/resolve/${key}`);
    nav(`/room/${r.data.room.roomId}`);
  };
  return (
    <main className="shell">
      <header>
        <span className="logo">◉ WatchTogether</span>
        <form onSubmit={resolve} className="join">
          <input
            placeholder="Room ID or invite link"
            value={join}
            onChange={(e) => setJoin(e.target.value)}
          />
          <button>Join</button>
        </form>
        <div className="profile">
          <span>{user?.name}</span>
          <button
            className="icon"
            onClick={async () => {
              await logout();
              nav("/login");
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <section className="dashboard">
        <div className="hero">
          <div>
            <span className="eyebrow">YOUR WATCH SPACE</span>
            <h1>Good evening, {user?.name?.split(" ")[0]}.</h1>
            <p>Bring people together around the videos they love.</p>
          </div>
          <button className="primary" onClick={() => setModal(true)}>
            <Plus size={18} /> Create watch party
          </button>
        </div>
        <div className="section-title">
          <h2>Active watch parties</h2>
          <span>{rooms.length} spaces</span>
        </div>
        <div className="room-grid">
          {rooms.map((r) => (
            <article
              className="room-card"
              key={r._id}
              onClick={() => nav(`/room/${r.roomId}`)}
            >
              <div className="room-art">▶</div>
              <div>
                <span className="pill">{r.membership?.role || "public"}</span>
                <h3>{r.name}</h3>
                <p>{r.description || "No description yet"}</p>
                <footer>
                  <Users size={15} /> Watch together <ArrowRight size={16} />
                </footer>
              </div>
            </article>
          ))}
          {!rooms.length && (
            <div className="blank">
              No active rooms yet. Create one and invite your people.
            </div>
          )}
        </div>
      </section>
      {modal && (
        <Modal onClose={() => setModal(false)}>
          <form onSubmit={create}>
            <h2>Start a watch party</h2>
            <p>Set up a private cinema in seconds.</p>
            <input
              required
              autoFocus
              placeholder="Room name"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <textarea
              placeholder="A short description (optional)"
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
            <select
              value={form.visibility}
              onChange={(e) => setForm({ ...form, visibility: e.target.value })}
            >
              <option value="private">Private — invite only</option>
              <option value="public">Public — discoverable</option>
            </select>
            <button className="primary">Create room</button>
          </form>
        </Modal>
      )}
    </main>
  );
}
