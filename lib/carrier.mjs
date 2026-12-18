import { check } from "./commerce.mjs";
export function parcel(order, fields, env = process.env) {
  check(
    env.SHIPROCKET_TOKEN &&
      env.SHIPROCKET_PICKUP &&
      env.SHIPROCKET_CREATE === "true",
    "Shipment submission disabled.",
  );
  const { city, state, pin } = fields;
  check(
    /^\d{6}$/.test(pin) &&
      typeof city === "string" &&
      city.trim() &&
      typeof state === "string" &&
      state.trim(),
    "Check delivery city, state and PIN.",
  );
  const data = {
    order_id: order.id,
    order_date: new Date(order.createdAt.getTime() + 19800000)
      .toISOString()
      .slice(0, 16)
      .replace("T", " "),
    pickup_location: env.SHIPROCKET_PICKUP,
    billing_customer_name: order.customer,
    billing_last_name: "",
    billing_address: order.address,
    billing_city: city,
    billing_state: state,
    billing_pincode: pin,
    billing_country: "India",
    billing_email: order.receiptEmail || "",
    billing_phone: order.phone,
    shipping_is_billing: true,
    order_items: order.items.map((i) => ({
      name: i.name,
      sku: i.sku || String(i.productId),
      units: i.quantity,
      selling_price: i.pricePaise / 100,
    })),
    payment_method: order.method === "COD" ? "COD" : "Prepaid",
    total_discount: order.discount / 100,
    sub_total: order.totalPaise / 100,
  };
  for (const key of ["length", "breadth", "height", "weight"]) {
    const n = Number(fields[key]);
    check(
      Number.isFinite(n) && n > 0 && n <= 1000,
      "Invalid parcel dimensions.",
    );
    data[key] = n;
  }
  return data;
}
export async function bookShipment(data, env = process.env, request = fetch) {
  const response = await request(
    "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.SHIPROCKET_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    },
  );
  const result = await response.json();
  check(
    response.ok && result.shipment_id,
    "Check the carrier dashboard before retrying.",
  );
  return String(result.shipment_id);
}
