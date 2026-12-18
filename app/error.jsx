"use client";
export default function ErrorPage({reset}) {
  return <main><h2 role="alert">The pantry could not load.</h2>
    <button className="pill" onClick={reset}>Try again</button></main>;
}