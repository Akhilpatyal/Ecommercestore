export default function AddToCartButton({ product, add, busy }) {
  const available =
    product.inStock && product.stock > 0 && product.currency === "INR";
  return (
    <button
      className="add"
      disabled={!available || busy}
      onClick={() => add(product.id)}
    >
      {available ? "Add to bag  ＋" : "Unavailable"}
    </button>
  );
}
