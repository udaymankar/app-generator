import { useEffect, useState } from "react";
import { getConfig, setAuthToken } from "./api";
import Auth from "./components/Auth";
import DynamicForm from "./components/DynamicForm";
import EntityTable from "./components/EntityTable";

export type FieldConfig = {
  name: string;
  type?: "string" | "number" | "boolean" | "date";
  required?: boolean;
  default?: unknown;
};

export type EntityConfig = {
  name: string;
  label?: string;
  fields?: FieldConfig[];
  ui?: {
    list?: string[];
    form?: string[];
  };
};

export type AppConfig = {
  appName?: string;
  entities?: EntityConfig[];
};

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const cfg = await getConfig();
        setConfig(cfg);
        if (cfg.entities?.length) setSelected(cfg.entities[0].name);
      } catch (err: any) {
        setError(err?.message || "Failed to load config");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  useEffect(() => {
    if (token) setAuthToken(token);
  }, [token]);

  if (loading) return <div className="container">Loading config…</div>;
  if (error) return <div className="container error">{error}</div>;
  if (!config) return <div className="container">No config found.</div>;

  if (!token) {
    return (
      <Auth
        onAuth={(newToken) => {
          localStorage.setItem("token", newToken);
          setToken(newToken);
        }}
      />
    );
  }

  const entities = config.entities || [];
  const current = entities.find((e) => e.name === selected) || entities[0];

  return (
    <div className="container">
      <header>
        <h1>{config.appName || "Config App"}</h1>
        <button
          className="secondary"
          onClick={() => {
            localStorage.removeItem("token");
            setToken(null);
          }}
        >
          Sign out
        </button>
      </header>

      <div className="layout">
        <aside>
          <h3>Entities</h3>
          {entities.length === 0 && <p>No entities defined.</p>}
          <ul>
            {entities.map((entity) => (
              <li key={entity.name}>
                <button
                  className={entity.name === current?.name ? "active" : ""}
                  onClick={() => setSelected(entity.name)}
                >
                  {entity.label || entity.name}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <main>
          {!current ? (
            <p>No entity selected.</p>
          ) : (
            <>
              <h2>{current.label || current.name}</h2>
              <DynamicForm entity={current} />
              <EntityTable entity={current} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}
