"use client";

import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "../../_lib/api";
import app from "../_components/app.module.css";
import { RequirePermission } from "../_components/Can";
import styles from "./whatsapp.module.css";

type Chat = {
  id: string;
  waId: string;
  name: string | null;
  lastMessageAt: string;
  messages: { text: string | null; sender: "CUSTOMER" | "USER"; createdAt: string }[];
};
type Message = {
  id: string;
  sender: "CUSTOMER" | "USER";
  text: string | null;
  status: string | null;
  createdAt: string;
  user: { name: string } | null;
};

const DAY = 24 * 60 * 60 * 1000;
const TICKS: Record<string, string> = { sent: "✓", delivered: "✓✓", read: "✓✓", failed: "!" };
const STATUS: Record<string, string> = { sent: "Sent", delivered: "Delivered", read: "Read", failed: "Not sent" };

const who = (chat: Chat) => chat.name ?? `+${chat.waId}`;
const initials = (chat: Chat) =>
  chat.name ? chat.name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") : "#";
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

// list time: 10:42 today, "Yesterday", then a date
function listTime(iso: string) {
  const d = new Date(iso);
  if (sameDay(d, new Date())) return clock(iso);
  if (sameDay(d, new Date(Date.now() - DAY))) return "Yesterday";
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

// day divider inside a chat
function dayLabel(iso: string) {
  const d = new Date(iso);
  if (sameDay(d, new Date())) return "Today";
  if (sameDay(d, new Date(Date.now() - DAY))) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
}

// Only roles with the WhatsApp permission can open the inbox (the owner always can).
export default function WhatsAppPage() {
  return (
    <RequirePermission permission="whatsapp.management">
      <WhatsAppInbox />
    </RequirePermission>
  );
}

// Inbox: customers on the left, the open customer's chat on the right.
function WhatsAppInbox() {
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [listError, setListError] = useState("");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  // chat list, refreshed every 5 seconds so new customers and messages appear
  useEffect(() => {
    const load = () =>
      api
        .get("/whatsapp/conversations")
        .then((res) => {
          setChats(res.data.conversations);
          setListError("");
        })
        .catch((err) => setListError(errorMessage(err)));
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  function loadMessages(id: string) {
    return api.get(`/whatsapp/conversations/${id}/messages`).then((res) => setMessages(res.data.messages));
  }

  // the open chat, refreshed every 5 seconds (new messages, delivered/read ticks)
  useEffect(() => {
    if (!openId) return;
    setMessages(null);
    setText("");
    setSendError("");
    loadMessages(openId).catch(() => setMessages([]));
    const timer = setInterval(() => loadMessages(openId).catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, [openId]);

  // keep the newest message in view
  const count = messages?.length ?? 0;
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [count, openId]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!openId || !text.trim() || sending) return;
    setSending(true);
    setSendError("");
    try {
      await api.post(`/whatsapp/conversations/${openId}/reply`, { text });
      setText("");
      await loadMessages(openId);
    } catch (err) {
      setSendError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  const open = chats?.find((c) => c.id === openId) ?? null;
  const windowClosed = open ? Date.now() - new Date(open.lastMessageAt).getTime() > DAY : false;
  const q = search.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = (chats ?? []).filter((c) => !q || (c.name ?? "").toLowerCase().includes(q) || (digits !== "" && c.waId.includes(digits)));

  return (
    <>
      <header className={app.pageHead}>
        <div>
          <p className={app.eyebrow}>Workspace</p>
          <h1 className={app.title}>WhatsApp</h1>
          <p className={app.sub}>Customers who message your business number. Open a chat to reply.</p>
        </div>
      </header>

      <div className={styles.inbox} data-open={open ? "" : undefined}>
        {/* Left: one row per customer */}
        <aside className={styles.list} aria-label="Chats">
          <div className={styles.search}>
            <input
              className={app.input}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or number"
              aria-label="Search chats"
            />
          </div>

          {listError && !chats && <p className={styles.note}>{listError}</p>}
          {!chats && !listError && (
            <div aria-busy="true" className={styles.note}>
              <div className={app.skeleton} style={{ height: 44 }} />
              <div className={app.skeleton} style={{ height: 44, marginTop: 10 }} />
            </div>
          )}
          {chats && chats.length === 0 && <p className={styles.note}>No chats yet. When a customer writes to your WhatsApp number, they appear here.</p>}
          {chats && chats.length > 0 && shown.length === 0 && <p className={styles.note}>No chat matches “{search}”.</p>}

          <ul className={styles.rows}>
            {shown.map((c) => {
              const last = c.messages[0];
              const waiting = last?.sender === "CUSTOMER";
              return (
                <li key={c.id}>
                  <button type="button" className={styles.row} aria-current={c.id === openId || undefined} onClick={() => setOpenId(c.id)}>
                    <span className={styles.avatar} aria-hidden="true">{initials(c)}</span>
                    <span className={styles.rowText}>
                      <span className={styles.rowTop}>
                        <b className={styles.rowName}>{who(c)}</b>
                        {last && <time className={styles.rowTime} dateTime={last.createdAt}>{listTime(last.createdAt)}</time>}
                      </span>
                      <span className={styles.rowBottom}>
                        <span className={styles.preview}>
                          {last?.sender === "USER" && "You: "}
                          {last ? last.text ?? "Media message" : "No messages"}
                        </span>
                        {waiting && (
                          <span className={styles.waiting} title="Waiting for your reply">
                            <span className={styles.srOnly}>Waiting for your reply</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right: the open customer's whole chat */}
        <section className={styles.thread} aria-label={open ? `Chat with ${who(open)}` : "Chat"}>
          {!open ? (
            <div className={styles.placeholder}>
              <p className={app.emptyTitle}>Choose a chat</p>
              <p className={app.emptyText}>Pick a customer on the left to read the conversation and reply.</p>
            </div>
          ) : (
            <>
              <header className={styles.head}>
                <button type="button" className={styles.back} onClick={() => setOpenId(null)} aria-label="Back to chats">
                  ←
                </button>
                <span className={styles.avatar} aria-hidden="true">{initials(open)}</span>
                <div className={styles.headText}>
                  <b>{who(open)}</b>
                  <span>+{open.waId}</span>
                </div>
              </header>

              <div className={styles.messages}>
                {!messages && <div className={app.skeleton} style={{ height: 40, width: "50%" }} />}
                {messages?.map((m, i) => {
                  const mine = m.sender === "USER";
                  const prev = messages[i - 1];
                  const newDay = !prev || !sameDay(new Date(prev.createdAt), new Date(m.createdAt));
                  return (
                    <div key={m.id} className={styles.group}>
                      {newDay && <p className={styles.day}>{dayLabel(m.createdAt)}</p>}
                      <div className={mine ? styles.mine : styles.theirs}>
                        <p className={styles.text}>{m.text ?? <em>Media message (not shown yet)</em>}</p>
                        <span className={styles.meta}>
                          {mine && m.user && <span>{m.user.name} · </span>}
                          <time dateTime={m.createdAt}>{clock(m.createdAt)}</time>
                          {mine && m.status && (
                            <span className={styles.tick} data-status={m.status} title={STATUS[m.status]} aria-label={STATUS[m.status]}>
                              {TICKS[m.status] ?? ""}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottom} />
              </div>

              {windowClosed ? (
                <p className={styles.closed}>
                  More than 24 hours since {who(open)}’s last message. WhatsApp only allows approved templates until they write again.
                </p>
              ) : (
                <form className={styles.composer} onSubmit={send}>
                  <textarea
                    className={`${app.textarea} ${styles.box}`}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      // Enter sends, Shift+Enter makes a new line
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    placeholder="Write a reply"
                    rows={1}
                    aria-label={`Reply to ${who(open)}`}
                  />
                  <button type="submit" className={app.btn} disabled={sending || !text.trim()}>
                    {sending ? "Sending…" : "Send"}
                  </button>
                  {sendError && (
                    <p role="alert" className={styles.error}>
                      {sendError}
                    </p>
                  )}
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
