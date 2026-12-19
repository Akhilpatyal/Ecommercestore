import test from "node:test";
import assert from "node:assert/strict";
import { classify, reviewDigest } from "./concierge-model.mjs";
import { parseShopping } from "./shop-language.mjs";
import { catalogQuery } from "./catalog.mjs";
import { provider, interpret } from "./concierge-provider.mjs";

test("budgets are converted to paise and remain strict", () => {
  assert.equal(parseShopping("Best coffee under ₹500").max, 49999);
  assert.equal(parseShopping("tea up to ₹33.33").max, 3333);
  assert.equal(parseShopping("above Rs. 1,000").min, 100001);
  const { filters, query } = catalogQuery(
    new URLSearchParams({ q: "Tea between ₹20 and ₹100", max: "50" }),
  );
  assert.equal(filters.q, "Tea");
  assert.deepEqual(query.where.pricePaise, { gte: 2000, lte: 5000 });
  assert.equal(query.where.inStock, true);
  assert.equal(parseShopping("Newest arrivals").q, "");
});
test("shopping intent includes common follow-ups", () => {
  for (const [q, expected] of [
    ["What do buyers think?", "reviews"],
    ["Cheaper alternatives", "similar"],
    ["Picks for me", "personal"],
    ["Show products", "browse"],
  ])
    assert.equal(classify(q), expected);
});
test("extractive review digest preserves both sides and never invents a review", () => {
  assert.equal(reviewDigest([]), null);
  const digest = reviewDigest([
    { stars: 5, body: "Rich coffee aroma." },
    { stars: 2, body: "Too bitter." },
  ]);
  assert.match(digest, /3\.5 \/ 5/);
  assert.match(digest, /Rich coffee aroma/);
  assert.match(digest, /Too bitter/);
});
test("both providers get one question and produce only bounded search terms", async () => {
  assert.equal(provider({ GEMINI_API_KEY: "test" }), null);
  for (const id of ["gemini", "groq"]) {
    const env = {
      CONCIERGE_PROVIDER: id,
      GEMINI_API_KEY: "test",
      GROQ_API_KEY: "test",
    };
    const response = JSON.stringify({
      intent: "browse",
      term: "coffee",
      max: 300,
      price: 1,
      id: 999,
    });
    const parsed = await interpret(
      "something for my morning",
      env,
      async (url, options) => {
        assert.ok(
          url.startsWith(
            id === "gemini"
              ? "https://generativelanguage.googleapis.com/"
              : "https://api.groq.com/",
          ),
        );
        assert.ok(!url.includes("test"));
        assert.ok(!options.body.includes("test"));
        return Response.json(
          id === "gemini"
            ? { candidates: [{ content: { parts: [{ text: response }] } }] }
            : { choices: [{ message: { content: response } }] },
        );
      },
    );
    assert.deepEqual(parsed, { intent: "browse", term: "coffee", max: 30000 });
  }
});
test("provider quota, invalid JSON and personal information use the local model", async () => {
  const env = { CONCIERGE_PROVIDER: "groq", GROQ_API_KEY: "test" };
  assert.equal(
    await interpret(
      "tea",
      env,
      async () => new Response(null, { status: 429 }),
    ),
    null,
  );
  assert.equal(
    await interpret("tea", env, async () => new Response("not json")),
    null,
  );
  let calls = 0;
  await interpret("email me at test@example.invalid", env, async () => {
    calls++;
  });
  assert.equal(calls, 0);
});
