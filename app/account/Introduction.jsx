import Link from "next/link";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-600-italic.css";
import "@fontsource/cormorant-garamond/latin-700.css";

const benefits = [
  [
    "Shop Exclusive Collections",
    "/products",
    "M3 8h18l1 14H2L3 8ZM8 11V6a4 4 0 1 1 8 0v5",
  ],
  [
    "Track Your Orders",
    "#access",
    "M1 6l11-4 11 4-11 5L1 6Zm1 1v10l10 5 10-5V7M12 11v11M7 4l10 5v4",
  ],
  [
    "Manage Your Wishlist",
    "#access",
    "M12 22C9 19 1 14 1 8a6 6 0 0 1 11-3 6 6 0 0 1 11 3c0 6-8 11-11 14Z",
  ],
];

function Split({ text, start = 0, letters = false }) {
  const separator = letters ? "" : " ";
  return text.split(separator).map((part, i) => (
    <span key={i}>
      {i > 0 && separator}
      <span className="revealPart" style={{ "--step": start + i }}>
        {part}
      </span>
    </span>
  ));
}
export default function Introduction({ register }) {
  const first = register ? "Join" : "Welcome Back";
  const last = register ? "Mora" : "to Mora";
  return (
    <>
      <Link className="luxeHome" aria-label="Mora home" href="/">
        <span aria-hidden="true">
          <Split text="mora" letters />
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.15"
        >
          <path d="M16 0v32M0 16h32M5 5l22 22M5 27 27 5" />
        </svg>
      </Link>
      <div className="luxeIntro">
        <div className="luxeKicker">Premium Lifestyle Store</div>
        <h1 key={first} className="luxeHeading" aria-label={first + " " + last}>
          <span className="luxeLine" aria-hidden="true">
            <Split text={first} start={3} />
          </span>{" "}
          <em className="luxeLine" aria-hidden="true">
            <Split text={last} start={register ? 4 : 5} />
          </em>
        </h1>
        <div className="luxeRule" />
        <p className="luxeDescription" key={last}>
          {register ? (
            <>
              <Split text="Create your account and" start={8} />
              <br />
              <Split text="discover our collections." start={12} />
            </>
          ) : (
            <>
              <Split text="Sign in to your account and" start={8} />
              <br />
              <Split text="continue your shopping experience." start={14} />
            </>
          )}
        </p>
        <div className="luxeBenefits">
          {benefits.map(([text, href, path], i) => (
            <Link
              key={text}
              href={href}
              style={{ "--step": 14 + i * 2 }}
              onClick={
                i === 0
                  ? undefined
                  : (event) => {
                      event.preventDefault();
                      document
                        .querySelector("#access input[type=email]")
                        ?.focus();
                    }
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              >
                <path d={path} />
              </svg>
              {text}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
