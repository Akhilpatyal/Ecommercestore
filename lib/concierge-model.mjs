// Small local text model. Weight terms by rarity, then classify by a vote
// among the three closest labelled examples. No chat text leaves the store.
const examples = {
  reviews: [
    "reviews",
    "review summary",
    "customer feedback",
    "what did buyers think",
    "what do people say",
    "summarize the ratings",
    "how is it rated",
  ],
  similar: [
    "other options",
    "alternatives",
    "something similar",
    "like this one",
    "something else",
    "cheaper alternative",
    "similar to",
    "instead of",
    "another one",
    "less expensive",
  ],
  personal: [
    "for me",
    "personalized suggestions",
    "based on my wishlist",
    "my favorites",
    "based on my recent views",
    "my history",
    "my saved items",
    "my picks",
  ],
  browse: [
    "show products",
    "cheapest",
    "recommend something",
    "browse the pantry",
    "what is available",
    "best rated",
    "under budget",
    "shop",
    "new arrivals",
    "show me",
    "what can i buy",
    "top picks",
  ],
  help: ["help", "hello", "hi", "hey", "what can you do", "how does this work"],
};
const tokens = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
function vectors(documents) {
  const freq = new Map();
  for (const doc of documents)
    for (const t of new Set(doc)) freq.set(t, (freq.get(t) || 0) + 1);
  return (doc) => {
    const result = new Map();
    for (const t of doc) {
      const weight =
        1 + Math.log((documents.length + 1) / (1 + (freq.get(t) || 0)));
      result.set(t, (result.get(t) || 0) + weight);
    }
    const norm = Math.hypot(...result.values()) || 1;
    for (const [key, value] of result) result.set(key, value / norm);
    return result;
  };
}
const cosine = (a, b) =>
  [...a].reduce((n, [t, value]) => n + value * (b.get(t) || 0), 0);
const samples = Object.entries(examples).flatMap(([intent, phrases]) =>
  phrases.map((phrase) => ({ intent, words: tokens(phrase) })),
);
const vector = vectors(samples.map((s) => s.words));
const training = samples.map((s) => ({ ...s, v: vector(s.words) }));
export function classify(text) {
  const input = vector(tokens(text));
  const matches = training
    .map(({ intent, v }) => ({ intent, score: cosine(input, v) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const votes = { browse: 0 };
  for (const { intent, score } of matches)
    if (score >= 0.28) votes[intent] = (votes[intent] || 0) + score ** 2;
  return Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
}

// Extract one representative sentence per rating group without rewriting claims.
export function reviewDigest(reviews) {
  if (!reviews.length) return null;
  const sentences = reviews
    .flatMap((r, i) =>
      (r.body.slice(0, 1500).match(/[^.!?]+[.!?]?/g) || [])
        .slice(0, 5)
        .map((s) => ({ i, s: s.trim(), stars: r.stars })),
    )
    .filter((row) => row.s.length >= 3);
  const docs = sentences.map((row) =>
    tokens(row.s).filter(
      (w) =>
        w.length > 2 &&
        !["the", "and", "was", "this", "for", "with", "but"].includes(w),
    ),
  );
  const encode = vectors(docs);
  const vectorsBySentence = docs.map(encode);
  const center = encode(docs.flat());
  const ranked = sentences
    .map((row, i) => ({ ...row, score: cosine(center, vectorsBySentence[i]) }))
    .sort((a, b) => b.score - a.score);
  const quotes = [
    ranked.find((r) => r.stars >= 4),
    ranked.find((r) => r.stars < 4),
  ]
    .filter(Boolean)
    .map((r) => (r.s.length > 155 ? r.s.slice(0, 152) + "…" : r.s));
  const avg = reviews.reduce((n, r) => n + r.stars, 0) / reviews.length;
  return [
    avg.toFixed(1) +
      " / 5 from " +
      reviews.length +
      " verified review" +
      (reviews.length === 1 ? "" : "s") +
      ".",
    ...quotes.map((q) => "“" + q + "”"),
  ].join(" ");
}
