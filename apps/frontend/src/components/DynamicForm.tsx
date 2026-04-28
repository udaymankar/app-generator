import { useEffect, useState } from "react";
import { createEntity, listEntities } from "../api";
import type { EntityConfig } from "../App";

type Props = {
  entity: EntityConfig;
};

export default function DynamicForm({ entity }: Props) {
  const [values, setValues] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, any> = {};
    for (const field of entity.fields || []) {
      if (field.default !== undefined) next[field.name] = field.default;
    }
    setValues(next);
  }, [entity]);

  function handleChange(name: string, value: any) {
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await createEntity(entity.name, values);
      setSuccess("Saved successfully");
      await listEntities(entity.name);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  }

  if (!entity.fields?.length) {
    return <div className="card">No fields configured for this entity.</div>;
  }

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h3>Create {entity.label || entity.name}</h3>
      <div className="grid">
        {(entity.fields || []).map((field) => (
          <label key={field.name}>
            {field.name}
            <input
              value={values[field.name] ?? ""}
              onChange={(e) => handleChange(field.name, e.target.value)}
              placeholder={field.type || "string"}
            />
          </label>
        ))}
      </div>
      {error && <div className="error">{error}</div>}
      {success && <div className="success">{success}</div>}
      <button type="submit" disabled={loading}>
        {loading ? "Saving…" : "Create"}
      </button>
    </form>
  );
}
