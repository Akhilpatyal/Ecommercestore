// Catalog filters use rupees, while comparisons and chat replies use integer paise.
const amount = String.raw`(?:₹|rs\.?|inr)?\s*(\d{1,8}(?:\.\d{1,2})?)\s*(?:rupees?|rs\.?|inr)?`;
const range = new RegExp(
  "(?:between|from)\\s*" + amount + "(?:and|to|-)\\s*" + amount,
  "i",
);
const bound = new RegExp(
  "\\b(up to|upto|within|at most|max(?:imum)?|budget(?: of)?|under|below|less than|above|over|more than|at least|minimum|min)\\s*" +
    amount,
  "ig",
);
const paise = (n) => Math.round(Number(n) * 100);
const words =
  /\b(?:i|i'd|would|like|show|me|my|please|can|you|find|us|looking|look|for|buy|want|need|some|any|the|a|an|to|is|are|do|have|what|what's|which|give|suggest|recommend|good|great|best|of|in|products?|items?|options?|something|anything|available|stock|only|that|costs?|priced|and|with|your|from|mora|get)\b/gi;
export function parseShopping(text) {
  let min,
    max,
    sort = "",
    rating = 0;
  let t = text.trim().replace(/(\d),(?=\d{2,3}\b)/g, "$1");
  t = t.replace(range, (_, a, b) => {
    min = paise(a);
    max = paise(b);
    return " ";
  });
  t = t.replace(bound, (_, op, n) => {
    const value = paise(n);
    if (/above|over|more than/i.test(op)) min = value + 1;
    else if (/at least|^min/i.test(op)) min = value;
    else max = value - Number(/under|below|less than/i.test(op));
    return " ";
  });
  t = t.replace(
    /\b([1-5])\s*\+?\s*[- ]?stars?(?:\s*(?:or higher|and up))?\b/i,
    (_, n) => {
      rating = Number(n);
      return " ";
    },
  );
  t = t.replace(
    /\b(cheapest|cheap|affordable|lowest price|low to high|most expensive|high to low|newest arrivals|newest|latest|new arrivals)\b/i,
    (_, s) => {
      sort = /new|latest/i.test(s)
        ? "new"
        : /expensive|high to low/i.test(s)
          ? "desc"
          : "asc";
      return " ";
    },
  );
  const natural =
    min != null ||
    max != null ||
    rating > 0 ||
    !!sort ||
    /\b(show me|find me|looking for|can you|recommend|suggest|i want|i need|in stock|best)\b/i.test(
      text,
    );
  const q = t
    .replace(words, " ")
    .replace(/[?!,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { min, max, sort, rating, q, natural };
}

export function smartParams(params) {
  const text = (params.get("q") || "").trim().slice(0, 100);
  const p = parseShopping(text);
  if (!p.natural || /^[\w]+[-_]\w+$/.test(text)) return params;
  const result = new URLSearchParams(params);
  result.set("q", p.q);
  result.set("available", "1");
  if (p.max != null)
    result.set(
      "max",
      String(
        Math.max(
          0,
          Math.min(p.max / 100, Number(result.get("max") || 21474836.47)),
        ),
      ),
    );
  if (p.min != null)
    result.set(
      "min",
      String(
        Math.min(
          21474836.47,
          Math.max(p.min / 100, Number(result.get("min") || 0)),
        ),
      ),
    );
  if (p.rating)
    result.set(
      "rating",
      String(Math.max(p.rating, Number(result.get("rating") || 0))),
    );
  if (p.sort && !result.get("sort")) result.set("sort", p.sort);
  return result;
}
