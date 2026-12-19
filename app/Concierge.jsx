"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import "./concierge.css";

const historyKey = "mora-concierge-v1";
const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
function remember(turns) {
  try {
    if (turns.length) sessionStorage.setItem(historyKey, JSON.stringify(turns));
    else sessionStorage.removeItem(historyKey);
  } catch {}
}
export default function Concierge({ selected, account, recent }) {
  const panel = useRef(null),
    body = useRef(null),
    input = useRef(null);
  const [turns, setTurns] = useState([]),
    [question, setQuestion] = useState(""),
    [pending, setPending] = useState(""),
    [error, setError] = useState("");
  const [focus, setFocus] = useState(selected?.id);
  const [provider, setProvider] = useState(null),
    [cloud, setCloud] = useState(false);
  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [turns, pending, error]);
  function show() {
    if (pending) {
      panel.current.showModal();
      return;
    }
    setCloud(false);
    fetch("/api/concierge", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => setProvider(data.provider))
      .catch(() => setProvider(null));
    let history = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(historyKey) || "[]");
      if (Array.isArray(saved))
        history = saved
          .filter(
            (t) =>
              typeof t?.question === "string" &&
              typeof t.text === "string" &&
              Array.isArray(t.products) &&
              t.products.every(
                (p) =>
                  Number.isSafeInteger(p?.id) &&
                  typeof p.name === "string" &&
                  Number.isFinite(p.pricePaise),
              ),
          )
          .slice(-8);
    } catch {}
    setTurns(history);
    setFocus(focus || selected?.id || history.at(-1)?.focus);
    panel.current.showModal();
    input.current.focus({ preventScroll: true });
  }
  async function ask(raw, useHistory = false) {
    const message = raw.trim();
    if (!message || pending) return;
    setPending(message);
    setQuestion("");
    setError("");
    const ids =
      useHistory || /my (picks|wishlist|recent|saved)|for me/i.test(message)
        ? [...new Set([...(account?.saved || []), ...recent])].slice(0, 12)
        : [];
    try {
      const res = await fetch("/api/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          focus,
          recent: ids,
          provider: cloud ? provider : null,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data?.error || "Please try again.");
      const next = [...turns, { ...data, question: message }].slice(-8);
      remember(next);
      setTurns(next);
      setFocus(data.focus);
    } catch (e) {
      setError(
        e.name === "Error"
          ? e.message
          : "I couldn’t reach the store. Please try again.",
      );
      setQuestion(message);
    } finally {
      setPending("");
    }
  }
  return (
    <>
      <button
        className="askMora"
        aria-label="Open Mora Concierge"
        aria-haspopup="dialog"
        onClick={show}
      >
        <span aria-hidden>✳</span>
        <span>Ask Mora</span>
      </button>
      <dialog
        ref={panel}
        className="concierge"
        aria-labelledby="concierge-title"
      >
        <div className="conciergeTop">
          <span aria-hidden>✳</span>
          <h2 id="concierge-title">Mora Concierge</h2>
          <button
            disabled={!!pending || !turns.length}
            onClick={() => {
              remember([]);
              setTurns([]);
              setFocus(selected?.id);
              setError("");
              setQuestion("");
              setCloud(false);
            }}
          >
            Clear
          </button>
          <button
            aria-label="Close Concierge"
            onClick={() => panel.current.close()}
          >
            ×
          </button>
        </div>
        <div className="chatBody" ref={body} role="log" aria-live="polite">
          <div className="chatWelcome">
            <strong>What are you looking for?</strong>
            <p>
              {selected
                ? "Ask about " +
                  selected.name +
                  ", read a review summary or explore alternatives."
                : "Tell me what you like and what you’d like to spend. I’ll check the pantry."}
            </p>
          </div>
          {turns.map((turn, i) => (
            <div className="chatTurn" key={i}>
              <p className="asked">{turn.question}</p>
              <p>{turn.text}</p>
              {turn.provider && <small>Interpreted by {turn.provider}</small>}
              {Array.isArray(turn.products) &&
                turn.products.map((p) => (
                  <Link
                    key={p.id}
                    className="chatProduct"
                    href={"/products/" + p.id}
                    onClick={() => panel.current.close()}
                  >
                    <span>
                      {p.name}
                      {p.rating != null && <small>★ {p.rating} / 5</small>}
                    </span>
                    <strong>{price.format(p.pricePaise / 100)}</strong>
                    <span aria-hidden>→</span>
                  </Link>
                ))}
            </div>
          ))}
          {pending && (
            <>
              <p className="asked">{pending}</p>
              <p role="status">Checking the pantry…</p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="conciergeControls">
          <div className="chatPrompts">
            {(focus
              ? ["Cheaper alternatives", "Reviews", "Similar products"]
              : ["Under ₹500", "Newest arrivals"]
            ).map((s) => (
              <button key={s} disabled={!!pending} onClick={() => ask(s)}>
                {s}
              </button>
            ))}
            <button
              disabled={!!pending}
              onClick={() => {
                ask("Picks for me", true);
              }}
            >
              Picks for me
            </button>
          </div>
          {provider && (
            <label className="cloudOpt">
              <input
                type="checkbox"
                checked={cloud}
                onChange={(e) => setCloud(e.target.checked)}
              />{" "}
              Let {provider === "groq" ? "Groq" : "Gemini"} interpret new
              questions. Keep personal details out.
            </label>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
          >
            <input
              ref={input}
              aria-label="Ask Mora"
              value={question}
              maxLength={240}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Try “coffee under ₹500”"
              autoComplete="off"
              required
            />
            <button
              disabled={!!pending || !question.trim()}
              aria-label="Send question"
            >
              ↑
            </button>
          </form>
          <small>
            Catalog AI · Last 8 exchanges in this tab. Prices can change. “Picks
            for me” uses saved and recent items.
          </small>
        </div>
      </dialog>
    </>
  );
}
