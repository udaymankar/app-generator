import { useEffect, useState } from "react";
import { deleteEntity, listEntities } from "../api";
import type { EntityConfig } from "../App";

type Props = {
  entity: EntityConfig;
};

export default function EntityTable({ entity }: Props) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await listEntities(entity.name);
      setRows(data);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Failed to load");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [entity.name]);

  const columns = entity.ui?.list || entity.fields?.map((f) => f.name) || [];

  if (loading) return <div className="card">Loading data…</div>;
  if (error) return <div className="card error">{error}</div>;

  return (
    <div className="card">
      <h3>Records</h3>
      {rows.length === 0 ? (
        <p>No records yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((col) => (
                  <td key={col}>{row[col]?.toString?.() ?? ""}</td>
                ))}
                <td>
                  <button
                    className="secondary"
                    onClick={async () => {
                      await deleteEntity(entity.name, row.id);
                      load();
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
