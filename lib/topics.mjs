export const topics = {
  cart: "Remind me about items left in my bag",
  price: "Price drops on products I watch",
  stock: "Restocks on products I watch",
  review: "Ask me to review delivered purchases",
  picks: "Recommend products based on delivered purchases",
};
export function validTopics(input) {
  return (
    Array.isArray(input) &&
    input.length <= Object.keys(topics).length &&
    input.every((t) => typeof t === "string" && Object.hasOwn(topics, t)) &&
    new Set(input).size === input.length
  );
}
