import { useEffect, useRef, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import type { NetworkClient } from "../network/NetworkClient";

export function ChatBox({ network }: { network: NetworkClient }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter") return;
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
      event.preventDefault();
      setOpen(true);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function submit() {
    const trimmed = message.trim();
    if (!trimmed) return;
    network.sendChat(trimmed);
    setMessage("");
  }

  return (
    <div className={`chat-box ${open ? "open" : ""}`}>
      <button className="chat-toggle" onClick={() => setOpen((value) => !value)} title="Chat">
        <MessageSquare size={18} />
      </button>
      <div className="chat-log">
        {network.chatMessages.slice(-6).map((chat) => (
          <p key={chat.id}>
            <strong>{chat.playerName}</strong>
            {chat.message}
          </p>
        ))}
      </div>
      {open && (
        <div className="chat-input-row">
          <input
            ref={inputRef}
            value={message}
            maxLength={180}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
              if (event.key === "Escape") setOpen(false);
            }}
            placeholder="Party chat"
          />
          <button onClick={submit} title="Send">
            <Send size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
