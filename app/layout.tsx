import "./globals.css";
export const metadata = {
  metadataBase: new URL(process.env.APP_ORIGIN || "http://127.0.0.1:3102"),
  title: "Mora — Coffee, tea & more",
  description: "Shop the Mora pantry.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
import "./shop.css";
import "./results.css";
import "./inventory.css";
import "./commerce.css";
import "./discovery.css";
