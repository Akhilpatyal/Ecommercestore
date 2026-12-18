"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export default function Bulk() {
  const [csv, setCsv] = useState(""),
    [rows, setRows] = useState([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function upload(commit) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(
        "/api/admin/catalog" + (commit ? "?commit=yes" : ""),
        { method: "POST", headers: { "Content-Type": "text/csv" }, body: csv },
      );
      const result = await r.json();
      if (!r.ok) {
        setRows([]);
        return setMessage(result.error);
      }
      if (commit) {
        setMessage(result.changes.length + " products saved.");
        setRows([]);
        setCsv("");
        router.refresh();
      } else setRows(result.changes);
    } catch {
      setMessage("Could not complete import. Check your connection.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Import or export inventory</summary>
      <p>
        INR products · 100 rows per page. Keep the revision for updates and
        leave it empty for new products.
      </p>
      <form className="commerce" action="/api/admin/catalog">
        <input
          aria-label="Export page"
          type="number"
          name="page"
          min="1"
          defaultValue="1"
        />
        <button className="add">Export CSV</button>
        <a href="/api/admin/catalog?template">Blank template ↓</a>
      </form>
      <div className="commerce">
        <input
          aria-label="Inventory CSV"
          type="file"
          accept=".csv"
          disabled={busy}
          onChange={async (e) => {
            setRows([]);
            setCsv("");
            setMessage("");
            const file = e.target.files[0];
            if (!file) return;
            if (file.size > 1000000) return setMessage("Maximum 1 MB");
            setCsv(await file.text());
          }}
        />
        <button
          className="add"
          disabled={!csv || busy}
          onClick={() => upload(false)}
        >
          Preview import
        </button>
      </div>
      {rows.length > 0 && (
        <>
          <div className="tablebox">
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>SKU</th>
                  <th>Stock</th>
                  <th>Price</th>
                  <th>Visible</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.sku}>
                    <td>{r.kind}</td>
                    <td>{r.sku}</td>
                    <td>{r.stock}</td>
                    <td>₹{r.price}</td>
                    <td>{r.published ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button disabled={busy} className="pill" onClick={() => upload(true)}>
            Save {rows.length} products
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
