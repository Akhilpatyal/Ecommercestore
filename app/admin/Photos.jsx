"use client";
import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { photoUrl } from "../../lib/photo-url.mjs";
import "./photos.css";

const uploaded = new WeakMap();
export async function savePhotos(photos, progress) {
  const urls = [];
  for (const [i, p] of photos.entries()) {
    if (p.file && !uploaded.has(p.file)) {
      progress("Uploading photo " + (i + 1) + " of " + photos.length + "…");
      const data = new FormData();
      data.append("photo", p.file);
      const res = await fetch("/api/admin/photos", {
        method: "POST",
        body: data,
      });
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.url)
        throw Error(
          result?.error ||
            "Could not upload photo " + (i + 1) + ". Retry saving.",
        );
      uploaded.set(p.file, result.url);
    }
    urls.push(p.file ? uploaded.get(p.file) : p.url);
  }
  return urls.join("\n");
}
function Preview({ photo, i }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!photo.file) return;
    const reader = new FileReader();
    reader.onload = () => setSrc(reader.result);
    reader.readAsDataURL(photo.file);
    return () => reader.abort();
  }, [photo.file]);
  const source = photo.file ? src : photoUrl(photo.url, 160);
  return source ? (
    <Image
      alt={"Photo " + (i + 1)}
      src={source}
      width={64}
      height={64}
      unoptimized
      referrerPolicy="no-referrer"
    />
  ) : null;
}
export default function Photos({ photos, setPhotos, busy }) {
  const picker = useRef(null);
  const [error, setError] = useState(""),
    [drag, setDrag] = useState(false);
  const [replace, setReplace] = useState(null);
  function select(files, index) {
    if (busy || !files.length) return;
    setError("");
    if (index === null && photos.length + files.length > 6)
      return setError("Choose up to six photos in total.");
    const add = Array.from(files).map((file) => ({
      file,
      key: crypto.randomUUID(),
    }));
    if (
      add.some(
        ({ file }) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          !file.size ||
          file.size > 4194304,
      )
    )
      return setError("Choose JPEG, PNG or WebP files up to 4 MB each.");
    setPhotos(
      index === null
        ? [...photos, ...add]
        : photos.map((p, i) => (i === index ? add[0] : p)),
    );
  }
  function choose(i = null) {
    setReplace(i);
    picker.current.multiple = i === null;
    picker.current.click();
  }
  function move(i, to) {
    const next = [...photos];
    next.splice(to, 0, ...next.splice(i, 1));
    setPhotos(next);
  }
  return (
    <fieldset className="wide photoPanel" disabled={busy}>
      <legend>Product photos · {photos.length}/6</legend>
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Choose product photos"
        multiple
        style={{ display: "none" }}
        onChange={(e) => {
          select(e.target.files, replace);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className="photoDrop"
        data-active={drag}
        disabled={photos.length >= 6}
        onClick={() => choose()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          select(e.dataTransfer.files, null);
        }}
      >
        <strong>
          {photos.length === 6
            ? "All six slots filled"
            : "Drop photos here or choose files"}
        </strong>
        <small>JPEG, PNG or WebP · 4 MB each · Uploads on save</small>
      </button>
      {error && <p role="alert">{error}</p>}
      {photos.map((p, i) => (
        <div className="photoRow" key={p.key}>
          <Preview photo={p} i={i} />
          <div>
            <strong>{i === 0 ? "Cover" : "Photo " + (i + 1)}</strong>
            <div className="photoActions">
              {i > 0 && (
                <button type="button" onClick={() => move(i, 0)}>
                  Make cover
                </button>
              )}
              {i > 0 && (
                <button
                  type="button"
                  aria-label={"Move photo " + (i + 1) + " up"}
                  onClick={() => move(i, i - 1)}
                >
                  ↑
                </button>
              )}
              {i < photos.length - 1 && (
                <button
                  type="button"
                  aria-label={"Move photo " + (i + 1) + " down"}
                  onClick={() => move(i, i + 1)}
                >
                  ↓
                </button>
              )}
              <button type="button" onClick={() => choose(i)}>
                Replace
              </button>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setPhotos(photos.filter((x) => x !== p));
                }}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ))}
      <details>
        <summary>Use existing HTTPS links</summary>
        <label>
          One URL per line, after the photos above
          <textarea name="images" placeholder="https://…" />
        </label>
      </details>
    </fieldset>
  );
}
