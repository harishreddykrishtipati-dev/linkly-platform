import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";

const API = (import.meta.env.VITE_API_URL || "http://127.0.0.1:5000").replace(/\/$/, "");
const ranges = ["today", "7d", "30d", "90d", "all"];

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || `Request failed (${response.status})`);
  return payload;
}

function shortDate(value) {
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return year && month && day
    ? new Date(year, month - 1, day).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
    : value;
}

function Metric({ label, value, note }) {
  return <article className="metric"><span>{label}</span><strong>{Number(value || 0).toLocaleString("en-IN")}</strong><small>{note}</small></article>;
}

function Breakdown({ title, rows, field }) {
  const total = (rows || []).reduce((sum, row) => sum + Number(row.clicks || 0), 0);
  return <section className="panel">
    <div className="panel-heading"><h3>{title}</h3><span>{total.toLocaleString("en-IN")} clicks</span></div>
    {(rows || []).length ? rows.map((row) => {
      const value = Number(row.clicks || 0);
      return <div className="breakdown-row" key={row[field] || "unknown"}>
        <div><span>{row[field] || "Unknown"}</span><b>{value.toLocaleString("en-IN")}</b></div>
        <div className="track"><i style={{ width: `${total ? value / total * 100 : 0}%` }} /></div>
      </div>;
    }) : <p className="muted">No data for this period yet.</p>}
  </section>;
}

export default function App() {
  const [links, setLinks] = useState([]);
  const [analytics, setAnalytics] = useState({});
  const [range, setRange] = useState("7d");
  const [url, setUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [expiry, setExpiry] = useState("");
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [linkData, analyticsData] = await Promise.all([
        request("/api/links"),
        request(`/api/analytics?range=${range}`),
      ]);
      setLinks(linkData.data || []);
      setAnalytics(analyticsData.data || {});
    } catch (err) {
      setError(err.message);
    }
  }, [range]);

  // Loading is intentionally initiated after mount and whenever the selected range changes.\n  // eslint-disable-next-line react-hooks/set-state-in-effect\n  useEffect(() => { load(); }, [load]);

  const visibleLinks = useMemo(() => {
    const filtered = links.filter((link) =>
      `${link.original_url} ${link.short_code} ${link.custom_alias || ""}`.toLowerCase().includes(query.toLowerCase())
    );
    return filtered.sort((a, b) => sort === "clicks"
      ? Number(b.clicks) - Number(a.clicks)
      : sort === "oldest"
        ? new Date(a.created_at) - new Date(b.created_at)
        : new Date(b.created_at) - new Date(a.created_at));
  }, [links, query, sort]);

  async function submitLink(event) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const body = { url, custom_alias: alias || null, expires_at: expiry || null };
      if (editing) {
        await request(`/api/links/${editing.id}`, { method: "PUT", body: JSON.stringify(body) });
        setNotice("Link updated successfully.");
      } else {
        await request("/api/links", { method: "POST", body: JSON.stringify(body) });
        setNotice("Short link created successfully.");
      }
      resetForm();
      await load();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function resetForm() {
    setUrl(""); setAlias(""); setExpiry(""); setEditing(null);
  }

  function editLink(link) {
    setEditing(link); setUrl(link.original_url); setAlias(link.custom_alias || "");
    setExpiry(link.expires_at ? new Date(new Date(link.expires_at).getTime() - new Date(link.expires_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function removeLink(link) {
    if (!window.confirm("Delete this link and its click history? This cannot be undone.")) return;
    setError(""); setNotice("");
    try {
      await request(`/api/links/${link.id}`, { method: "DELETE" });
      setNotice("Link deleted."); await load();
    } catch (err) { setError(err.message); }
  }

  async function copyLink(link) {
    const value = link.short_url || `${API}/${link.custom_alias || link.short_code}`;
    try { await navigator.clipboard.writeText(value); setNotice("Short link copied."); }
    catch { setError("Clipboard access was blocked by the browser."); }
  }

  const summary = analytics.summary || {};\n  const daily = analytics.dailyClicks || [];
  const maxDaily = Math.max(1, ...daily.map((item) => Number(item.clicks || 0)));

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="/" aria-label="Linkly home"><span className="brand-mark">↗</span><span>linkly</span></a>
      <div className="topbar-right"><span className="local-pill"><i /> Local workspace</span><button className="refresh" onClick={load}>↻ Refresh</button></div>
    </header>

    <section className="intro">
      <div><p className="eyebrow">LINK MANAGEMENT WORKSPACE</p><h1>Your links, <em>in focus.</em></h1><p className="subheading">Create short URLs, manage destinations, and understand every click.</p></div>
      <div className="range-picker" aria-label="Analytics date range">{ranges.map((item) => <button key={item} className={range === item ? "selected" : ""} onClick={() => setRange(item)}>{item === "all" ? "All time" : item === "today" ? "Today" : item.toUpperCase()}</button>)}</div>
    </section>

    {error && <div className="alert error" role="alert">{error}</div>}
    {notice && <div className="alert success" role="status">{notice}</div>}

    <section className="metrics-grid">
      <Metric label="Total clicks" value={summary.total_clicks} note="Across your tracked links" />
      <Metric label="Unique visitors" value={summary.unique_visitors} note="Based on anonymous visitor IDs" />
      <Metric label="Active links" value={links.length} note="Links in your local workspace" />
      <Metric label="Clicks per visitor" value={analytics.unique_visitors ? (Number(analytics.total_clicks || 0) / Number(analytics.unique_visitors)).toFixed(1) : "0.0"} note="Average engagement" />
    </section>

    <section className="charts-grid">
      <section className="panel trend-panel">
        <div className="panel-heading"><div><h3>Click activity</h3><p>Daily traffic · {range === "all" ? "All time" : range}</p></div><strong>{Number(summary.total_clicks || 0).toLocaleString("en-IN")} <small>clicks</small></strong></div>
        {daily.length ? <div className="chart" role="img" aria-label="Daily click activity bar chart">{daily.map((item) => <div className="chart-column" key={item.date} title={`${shortDate(item.date)}: ${item.clicks} clicks`}><span>{item.clicks || ""}</span><i style={{ height: `${Math.max(3, Number(item.clicks || 0) / maxDaily * 100)}%` }} /><small>{shortDate(item.date)}</small></div>)}</div> : <p className="muted">No click activity for this period yet.</p>}
      </section>
      <Breakdown title="Top links" rows={analytics.topLinks} field="short_code" />
    </section>

    <section className="charts-grid breakdown-grid">
      <Breakdown title="Devices" rows={analytics.devices} field="device" />
      <Breakdown title="Browsers" rows={analytics.browsers} field="browser" />
      <Breakdown title="Countries" rows={analytics.countries} field="country" />
    </section>

    <section className="workspace-grid">
      <section className="panel create-panel">
        <div className="panel-heading"><div><p className="eyebrow">LINK BUILDER</p><h2>{editing ? "Edit destination" : "Create a short link"}</h2></div><span className="step-number">01</span></div>
        <form onSubmit={submitLink}>
          <label htmlFor="destination">Destination URL</label>
          <input id="destination" type="url" placeholder="https://example.com/your-long-url" value={url} onChange={(e) => setUrl(e.target.value)} required />
          <label htmlFor="alias">Custom alias <span>Optional</span></label>
          <div className="alias-input"><span>{API.replace(/^https?:\/\//, "")}/</span><input id="alias" value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="my-link" maxLength={30} /></div>
          <label htmlFor="expiry">Expiration date <span>Optional</span></label>
          <input id="expiry" type="datetime-local" value={expiry} min={new Date(Date.now() + 60000).toISOString().slice(0, 16)} onChange={(e) => setExpiry(e.target.value)} />
          <button className="primary-button" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Create short link"} <span>→</span></button>
          {editing && <button type="button" className="text-button" onClick={resetForm}>Cancel editing</button>}
        </form>
      </section>

      <section className="panel links-panel">
        <div className="panel-heading"><div><p className="eyebrow">YOUR LIBRARY</p><h2>Recent links <span className="count">{links.length}</span></h2></div><span className="step-number">02</span></div>
        <div className="list-tools"><input aria-label="Search links" placeholder="Search destination or alias…" value={query} onChange={(e) => setQuery(e.target.value)} /><select aria-label="Sort links" value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="clicks">Most clicks</option></select></div>
        <div className="link-list">
          {visibleLinks.length ? visibleLinks.map((link) => <article className="link-item" key={link.id}>
            <div className="link-main"><div className="link-icon">↗</div><div className="link-copy"><strong>{link.custom_alias || link.short_code}</strong><a href={link.original_url} target="_blank" rel="noreferrer">{link.original_url}</a><small>{Number(link.clicks || 0).toLocaleString("en-IN")} clicks · {link.expires_at ? `Expires ${new Date(link.expires_at).toLocaleDateString("en-IN")}` : "No expiration"}</small></div></div>
            <div className="link-actions"><button title="Copy short link" onClick={() => copyLink(link)}>Copy</button><button title="Edit link" onClick={() => editLink(link)}>Edit</button><button title="Delete link" className="danger-button" onClick={() => removeLink(link)}>Delete</button></div>
          </article>) : <div className="empty-state"><span>↗</span><strong>{query ? "No matching links" : "Your link library is empty"}</strong><p>{query ? "Try another search term." : "Create your first short link to see it here."}</p></div>}
        </div>
      </section>
    </section>

    <footer><span>linkly</span><span>Private by design · Runs on this device</span><span>Analytics are estimates, not personal identification.</span></footer>
  </main>;
}
