import { useState, useEffect } from "react";

import "./App.css";

const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:5000").replace(/\/$/, "");

// Format PostgreSQL DATE values as calendar dates without UTC timezone shifts.
function formatAnalyticsDate(value) {
  const dateText = String(value).slice(0, 10);
  const [year, month, day] = dateText.split("-").map(Number);
  if (!year || !month || !day) return dateText;
  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

// Get the current local date and time for the expiry input

function getCurrentLocalDateTime() {

  // Round up to the next minute because datetime-local has minute precision.

  const now = new Date(Date.now() + 60000);

  now.setSeconds(0, 0);

  const localTime = new Date(

    now.getTime() - now.getTimezoneOffset() * 60000

  );

  return localTime.toISOString().slice(0, 16);

}

// Get a readable hostname for each destination URL.

function getDestinationHost(value) {

  try {

    return new URL(value).hostname.replace(/^www\./, "");

  } catch {

    return "Website";

  }

}

// Reusable doughnut chart for analytics breakdowns


function DoughnutChart({ title, description, data, labelKey }) {
  const colors = [
    "#8b5cf6",
    "#38bdf8",
    "#22c55e",
    "#f59e0b",
    "#ec4899",
    "#14b8a6",
    "#f97316",
    "#a3e635",
  ];

  const items = (data || []).map((item) => ({
    label: item[labelKey] || "Unknown",
    value: Math.max(0, Number(item.clicks) || 0),
  }));

  const total = items.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="links-section" style={{ minWidth: 0 }}>
      <div className="links-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>

      {total > 0 ? (
        <div style={{ padding: "12px 0 4px" }}>
          {items.map((item, index) => {
            const percentage =
              total > 0
                ? (item.value / total) * 100
                : 0;

            return (
              <div
                key={`${item.label}-${index}`}
                style={{ marginBottom: "22px" }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    marginBottom: "9px",
                  }}
                >
                  <span>{item.label}</span>

                  <strong style={{ whiteSpace: "nowrap" }}>
                    {item.value.toLocaleString()} clicks
                    <span
                      style={{
                        color: "#a78bfa",
                        marginLeft: "8px",
                      }}
                    >
                      {percentage.toFixed(1)}%
                    </span>
                  </strong>
                </div>

                <div
                  style={{
                    height: "10px",
                    width: "100%",
                    background: "#252d42",
                    borderRadius: "999px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${percentage}%`,
                      background: `linear-gradient(90deg, ${
                        colors[index % colors.length]
                      }, #a78bfa)`,
                      borderRadius: "999px",
                      transition: "width 0.5s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}

          <div
            style={{
              borderTop: "1px solid #293248",
              paddingTop: "12px",
              color: "#8b9bb8",
              fontSize: "13px",
            }}
          >
            Total: {total.toLocaleString()} clicks
          </div>
        </div>
      ) : (
        <p>No {title.toLowerCase()} data available yet.</p>
      )}
    </div>
  );
}


function getAnalyticsRangeLabel(range) {
  const labels = {
    today: "Today",
    "7d": "Last 7 days",
    "30d": "Last 30 days",
    "90d": "Last 90 days",
    all: "All time",
  };

  return labels[range] || "Last 7 days";
}

function App() {

  const [url, setUrl] = useState("");
  const [customAlias, setCustomAlias] = useState("");

  const [expiresAt, setExpiresAt] = useState(getCurrentLocalDateTime());

  const [expiryEnabled, setExpiryEnabled] = useState(false);

  const [links, setLinks] = useState([]);

  const [message, setMessage] = useState("");

  const [activePage, setActivePage] = useState("Overview");

  const [analytics, setAnalytics] = useState(null);

  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const [analyticsRange, setAnalyticsRange] = useState("7d");

  const [selectedLink, setSelectedLink] = useState(null);

  const [linkAnalytics, setLinkAnalytics] = useState(null);

  const [linkAnalyticsLoading, setLinkAnalyticsLoading] = useState(false);

  const [editingLink, setEditingLink] = useState(null);

  const [editUrl, setEditUrl] = useState("");

  const [editAlias, setEditAlias] = useState("");
  const [editExpiresAt, setEditExpiresAt] = useState("");
  const [editExpiryEnabled, setEditExpiryEnabled] = useState(false);

  const [editLoading, setEditLoading] = useState(false);

  const [deletingLinkId, setDeletingLinkId] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");

  const [statusFilter, setStatusFilter] = useState("All");

  const [sortOrder, setSortOrder] = useState("newest");

  const [openOptionsId, setOpenOptionsId] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const linksPerPage = 10;

  // Fetch all saved links

  async function fetchLinks() {

    try {

      const response = await fetch(`${API_URL}/api/links`);

      const result = await response.json();

      if (!response.ok) {

        throw new Error(result.message || "Failed to fetch links");

      }

      const formattedLinks = result.data.map((link) => {

        const isExpired = link.expires_at && new Date(link.expires_at) <= new Date();

        return {

          id: link.id,

          original: link.original_url,

          short: link.short_url,

          shortCode: link.short_code,

          customAlias: link.custom_alias,

          expiresAt: link.expires_at,

          clicks: Number(link.clicks),

          status: isExpired ? "Expired" : "Active",

        };

      });

      setLinks(formattedLinks);

    } catch (error) {

      console.error("Fetch links error:", error);

      setMessage("Could not load saved links. Check your backend.");

    }

  }

  // Fetch analytics data based on the selected date range

  async function fetchAnalytics(range = analyticsRange) {

    setAnalyticsLoading(true);

    try {

      const response = await fetch(

        `${API_URL}/api/analytics?range=${range}`

      );

      const result = await response.json();

      if (!response.ok) {

        throw new Error(

          result.message || "Failed to fetch analytics"

        );

      }

      setAnalytics(result.data);

    } catch (error) {

      console.error("Analytics fetch error:", error);

      setMessage("Could not load analytics data.");

    } finally {

      setAnalyticsLoading(false);

    }

  }

  // Fetch analytics for one specific short link

  async function fetchLinkAnalytics(link) {

    setSelectedLink(link);

    setLinkAnalytics(null);

    setLinkAnalyticsLoading(true);

    setMessage("");

    setActivePage("Link Analytics");

    try {

      const response = await fetch(

        `${API_URL}/api/analytics/link/${link.id}`

      );

      const result = await response.json();

      if (!response.ok) {

        throw new Error(

          result.message || "Failed to fetch individual link analytics"

        );

      }

      setLinkAnalytics(result.data);

    } catch (error) {

      console.error("Individual analytics error:", error);

      setMessage(error.message || "Could not load link analytics.");

    } finally {

      setLinkAnalyticsLoading(false);

    }

  }

  // Load data when dashboard opens

  useEffect(() => {
    queueMicrotask(() => {
      fetchLinks();
      fetchAnalytics();
    });

  // Initial load functions are intentionally defined once for this component.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Create a new short link

  async function createShortLink(event) {

    event.preventDefault();

    if (!url.trim()) {

      setMessage("Please enter a URL.");

      return;

    }

    // Validate expiration date

    if (expiryEnabled && expiresAt && new Date(expiresAt).getTime() <= Date.now()) {

      setMessage("Expiry date and time must be in the future.");

      return;

    }

    try {

      const parsedUrl = new URL(url);

      if (!["http:", "https:"].includes(parsedUrl.protocol)) {

        setMessage("Only HTTP and HTTPS URLs are supported.");

        return;

      }

      const response = await fetch(`${API_URL}/api/links`, {

        method: "POST",

        headers: {

          "Content-Type": "application/json",

        },

body: JSON.stringify({
  url: parsedUrl.href,
  custom_alias: customAlias.trim() || null,
  expires_at: expiryEnabled && expiresAt
    ? new Date(expiresAt).toISOString()
    : null,
}),

      });

      const result = await response.json();

      if (!response.ok) {

        throw new Error(

          result.message || "Failed to create short link."

        );

      }

      setUrl("");
      setCustomAlias("");

      setExpiresAt(getCurrentLocalDateTime());

      setExpiryEnabled(false);

      setMessage("Your short link has been created!");

      await fetchLinks();

      await fetchAnalytics();

    } catch (error) {

      setMessage(error.message || "Something went wrong.");

    }

  }

  // Copy short URL

  async function copyLink(shortLink) {

    try {

      await navigator.clipboard.writeText(shortLink);

      setMessage("Short link copied!");

    } catch {

      setMessage("Copy failed. Please copy the link manually.");

    }

  }

  // Open the edit form for an existing link

function openEditLink(link) {
  setEditingLink(link);
  setEditUrl(link.original);
  setEditAlias(link.customAlias || "");

  setEditExpiryEnabled(!!link.expiresAt);

  if (link.expiresAt) {
    const expiryDate = new Date(link.expiresAt);

    const localDate = new Date(
      expiryDate.getTime() -
      expiryDate.getTimezoneOffset() * 60000
    );

    setEditExpiresAt(localDate.toISOString().slice(0, 16));
  } else {
    setEditExpiresAt("");
  }

  setMessage("");
}

  // Save changes to an existing link

  async function saveEditedLink(event) {

    event.preventDefault();

    if (!editingLink) return;

    if (!editUrl.trim()) {

      setMessage("Destination URL is required.");

      return;

    }
    if (
  editExpiryEnabled &&
  (!editExpiresAt || new Date(editExpiresAt).getTime() <= Date.now())
) {
  setMessage("Expiry date and time must be in the future.");
  return;
}

    setEditLoading(true);

    setMessage("");

    try {

      const response = await fetch(`${API_URL}/api/links/${editingLink.id}`, {

        method: "PUT",

        headers: { "Content-Type": "application/json" },

body: JSON.stringify({
  url: editUrl.trim(),
  custom_alias: editAlias.trim() || null,
  expires_at: editExpiryEnabled && editExpiresAt
    ? new Date(editExpiresAt).toISOString()
    : null,
}),

      });

      const result = await response.json();

      if (!response.ok) throw new Error(result.message || "Failed to update link.");

      setEditingLink(null);

      setEditUrl("");

      setEditAlias("");
      setEditExpiresAt("");
      setEditExpiryEnabled(false);

      setMessage("Link updated successfully!");

      await fetchLinks();

      await fetchAnalytics();

    } catch (error) {

      setMessage(error.message || "Could not update link.");

    } finally {

      setEditLoading(false);

    }

  }

  // Delete a link after explicit confirmation

  async function removeLink(link) {

    const confirmed = window.confirm(

      `Delete this short link? Its click history will also be deleted.\n\n${link.short}`

    );

    if (!confirmed) return;

    setDeletingLinkId(link.id);

    setMessage("");

    try {

      const response = await fetch(`${API_URL}/api/links/${link.id}`, {

        method: "DELETE",

      });

      const result = await response.json();

      if (!response.ok) throw new Error(result.message || "Failed to delete link.");

      if (selectedLink?.id === link.id) {

        setSelectedLink(null);

        setLinkAnalytics(null);

        setActivePage("My Links");

      }

      setMessage("Link and its click history deleted successfully.");

      await fetchLinks();

      await fetchAnalytics();

    } catch (error) {

      setMessage(error.message || "Could not delete link.");

    } finally {

      setDeletingLinkId(null);

    }

  }

  // Filter links by destination, domain, short code, or custom alias

const filteredLinks = links.filter((link) => {

  const search = searchTerm.trim().toLowerCase();

  const matchesSearch =

    (link.original || "").toLowerCase().includes(search) ||

    getDestinationHost(link.original).toLowerCase().includes(search) ||

    (link.short || "").toLowerCase().includes(search) ||

    (link.shortCode || "").toLowerCase().includes(search) ||

    (link.customAlias || "").toLowerCase().includes(search);

  const matchesStatus =

    statusFilter === "All" || link.status === statusFilter;

  return matchesSearch && matchesStatus;

});

const sortedLinks = [...filteredLinks].sort((a, b) => {

  switch (sortOrder) {

    case "oldest":

      return a.id - b.id;

    case "mostClicks":

      return b.clicks - a.clicks;

    case "leastClicks":

      return a.clicks - b.clicks;

    case "newest":
      return b.id - a.id;

    default:

      return b.id - a.id;

  }

});

  const totalPages = Math.max(1, Math.ceil(sortedLinks.length / linksPerPage));
  const startIndex = (currentPage - 1) * linksPerPage;
  const paginatedLinks = sortedLinks.slice(startIndex, startIndex + linksPerPage);

  // Dashboard statistics

  const totalClicks = links.reduce(

    (total, link) => total + link.clicks,

    0

  );

  const activeLinks = links.filter(

    (link) => link.status === "Active"

  ).length;

  // Find maximum value for chart scaling

  const maxDailyClicks = Math.max(

    1,

    ...(analytics?.dailyClicks || []).map(

      (day) => Number(day.clicks)

    )

  );

  return (

    <div className="app">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <div className="brand">

          <div className="brand-icon">↗</div>

          <span>Linkly</span>

        </div>

        <div className="nav-label">WORKSPACE</div>

        <nav>

          {[

            ["▦", "Overview"],

            ["↗", "My Links"],

            ["◷", "Analytics"],

          ].map(([icon, name]) => (

            <button

              key={name}

              className={`nav-item ${

                activePage === name ? "selected" : ""

              }`}

              onClick={() => {

                setActivePage(name);

                setMessage("");

                if (name === "Analytics") {

                  fetchAnalytics();

                }

                if (name === "My Links") {

                  fetchLinks();

                }

              }}

            >

              <span>{icon}</span>

              {name}

            </button>

          ))}

        </nav>

        <div className="sidebar-bottom">

          <div className="profile-avatar">H</div>

          <div>

            <strong>My Workspace</strong>

            <small>Free Plan</small>

          </div>

        </div>

      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">

        {/* HEADER */}

        <header className="topbar">

          <div>

            <div className="breadcrumb">

              Workspace / {activePage}

            </div>

            <h1>{activePage}</h1>

            <p>

              Manage your links and track their performance.

            </p>

          </div>

          <div className="user-avatar">H</div>

        </header>

        {/* OVERVIEW PAGE */}

        {activePage === "Overview" && (

          <>

            {/* CREATE SHORT LINK */}

            <section className="create-section">

              <div className="section-heading">

                <div>

                  <h2>Create a short link</h2>

                  <p>

                    Turn long URLs into short, shareable links.

                  </p>

                </div>

                <span className="sparkle">✦</span>

              </div>

              <form

                className="url-form"

                onSubmit={createShortLink}

                style={{

                  display: "flex",

                  flexDirection: "column",

                  alignItems: "stretch",

                  gap: "16px",

                  padding: "12px",

                }}

              >

                <div

                  style={{

                    display: "flex",

                    alignItems: "center",

                    gap: "12px",

                    minWidth: 0,

                  }}

                >

                  <span className="url-icon">↗</span>

                  <input

                    type="url"

                    placeholder="Paste your long URL here..."

                    value={url}

                    onChange={(event) => setUrl(event.target.value)}

                    required

                    style={{ flex: 1, minWidth: 0 }}

                  />

                  <button type="submit">Shorten URL →</button>

                </div>

<div
  className="expiry-options"
  style={{
    borderTop: "1px solid rgba(177,190,231,.14)",
    paddingTop: "14px",
  }}
>
  <label
    htmlFor="customAlias"
    style={{
      display: "block",
      color: "#dce3f8",
      fontSize: "13px",
      fontWeight: 700,
      marginBottom: "10px",
    }}
  >
    Custom alias (optional)
  </label>

  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
    <span style={{ color: "#a78bfa", whiteSpace: "nowrap" }}>
      {new URL(API_URL).host}/
    </span>

    <input
      id="customAlias"
      type="text"
      placeholder="e.g. summer-sale"
      value={customAlias}
      onChange={(event) => setCustomAlias(event.target.value)}
      maxLength={30}
      pattern="[A-Za-z0-9\-]{3,30}"
      title="Use 3–30 letters, numbers or hyphens."
      style={{ flex: 1, minWidth: 0 }}
    />
  </div>

  <small
    style={{
      display: "block",
      color: "#8b9bb8",
      marginTop: "7px",
    }}
  >
    Use 3–30 letters, numbers or hyphens. Leave blank for an automatic short code.
  </small>

  {/* KEEP YOUR EXISTING EXPIRATION SETTINGS BELOW THIS LINE */}

                  <span

                    style={{

                      display: "block",

                      color: "#dce3f8",

                      fontSize: "13px",

                      fontWeight: 700,

                      marginBottom: "10px",

                    }}

                  >

                    Link expiration

                  </span>

                  <div

                    role="group"

                    aria-label="Choose whether this link expires"

                    style={{

                      display: "flex",

                      flexWrap: "wrap",

                      gap: "10px",

                    }}

                  >

                    <button

                      type="button"

                      onClick={() => {

                        setExpiryEnabled(false);

                        setMessage("");

                      }}

                      aria-pressed={!expiryEnabled}

                      style={{

                        padding: "9px 14px",

                        borderRadius: "9px",

                        border: expiryEnabled

                          ? "1px solid #3a4661"

                          : "1px solid #987bff",

                        background: expiryEnabled

                          ? "rgba(20,27,46,.7)"

                          : "rgba(139,92,246,.2)",

                        color: "#f5f6ff",

                        boxShadow: "none",

                        cursor: "pointer",

                      }}

                    >

                      Never expires

                    </button>

                    <button

                      type="button"

                      onClick={() => {

                        setExpiryEnabled(true);

                        setMessage("");

                      }}

                      aria-pressed={expiryEnabled}

                      style={{

                        padding: "9px 14px",

                        borderRadius: "9px",

                        border: expiryEnabled

                          ? "1px solid #987bff"

                          : "1px solid #3a4661",

                        background: expiryEnabled

                          ? "rgba(139,92,246,.2)"

                          : "rgba(20,27,46,.7)",

                        color: "#f5f6ff",

                        boxShadow: "none",

                        cursor: "pointer",

                      }}

                    >

                      Set expiration

                    </button>

                  </div>

                  {expiryEnabled && (

                    <div style={{ marginTop: "13px", maxWidth: "320px" }}>

                      <label

                        htmlFor="expiresAt"

                        style={{

                          display: "block",

                          color: "#aebbd6",

                          fontSize: "12px",

                          marginBottom: "7px",

                        }}

                      >

                        Expiration date and time

                      </label>

                      <input

                        type="datetime-local"

                        id="expiresAt"

                        value={expiresAt}

                        min={getCurrentLocalDateTime()}

 onChange={(event) => {

  setExpiresAt(event.target.value);

  setMessage("");

}}

                        required

                        style={{

                          width: "100%",

                          boxSizing: "border-box",

                          padding: "10px 12px",

                          border: "1px solid #3a4661",

                          borderRadius: "9px",

                          background: "#0e1526",

                          color: "#f5f6ff",

                        }}

                      />

                      <small

                        style={{

                          display: "block",

                          color: "#8b9bb8",

                          marginTop: "7px",

                        }}

                      >

                        Choose a future date and time for this link to expire.

                      </small>

                    </div>

                  )}

                </div>

              </form>

              {message && (

                <p className="message">{message}</p>

              )}

            </section>

            {/* STATISTICS */}

            <section className="stats-grid">

              <div className="stat-card">

                <div className="stat-top">

                  <span>Total Links</span>

                  <span className="stat-icon purple">↗</span>

                </div>

                <h2>{links.length}</h2>

                <small>Your created links</small>

              </div>

              <div className="stat-card">

                <div className="stat-top">

                  <span>Total Clicks</span>

                  <span className="stat-icon blue">⌁</span>

                </div>

                <h2>{totalClicks.toLocaleString()}</h2>

                <small>Total recorded clicks</small>

              </div>

              <div className="stat-card">

                <div className="stat-top">

                  <span>Active Links</span>

                  <span className="stat-icon green">✓</span>

                </div>

                <h2>{activeLinks}</h2>

                <small>Currently active</small>

              </div>

              <div className="stat-card">

                <div className="stat-top">

                  <span>Expired Links</span>

                  <span className="stat-icon orange">⌛</span>

                </div>

                <h2>{links.filter((link) => link.status === "Expired").length}</h2>

                <small>Past their expiry date</small>

              </div>

            </section>

            {/* PERFORMANCE OVERVIEW */}

            <section className="overview-grid">

              <div className="links-section chart-panel">

                <div className="links-heading">

                  <div><h2>Clicks over time</h2><p>Daily click activity · {getAnalyticsRangeLabel(analyticsRange).toLowerCase()}</p></div>

                  <span className="chart-period">{getAnalyticsRangeLabel(analyticsRange)}</span>

                </div>

                {(analytics?.dailyClicks || []).length ? (

                  <div className="line-chart-wrap">

                    <svg className="line-chart" viewBox="0 0 700 230" preserveAspectRatio="none" role="img" aria-label="Daily clicks chart">

                      {[35, 85, 135, 185].map((y) => <line key={y} x1="35" y1={y} x2="685" y2={y} className="chart-gridline" />)}

                      {(() => {

                        const rows = analytics.dailyClicks;

                        const max = Math.max(1, ...rows.map((d) => Number(d.clicks)));

                        const pts = rows.map((d, i) => `${35 + (i * 650 / Math.max(1, rows.length - 1))},${185 - (Number(d.clicks) / max) * 145}`).join(" ");

                        return <><polygon points={`35,185 ${pts} 685,185`} className="chart-area"/><polyline points={pts} className="chart-line"/>{rows.map((d,i) => <circle key={d.date} cx={35 + (i * 650 / Math.max(1, rows.length - 1))} cy={185 - (Number(d.clicks) / max) * 145} r="4" className="chart-dot"><title>{`${d.clicks} clicks`}</title></circle>)}</>;

                      })()}

                    </svg>

                    <div className="chart-xlabels">{analytics.dailyClicks.map((day) => <span key={day.date}>{formatAnalyticsDate(day.date)}</span>)}</div>

                  </div>

                ) : <div className="empty-chart">Click activity will appear here as your links get visits.</div>}

              </div>

              <div className="links-section breakdown-panel">

                <div className="links-heading"><div><h2>Traffic by country</h2><p>Where your audience clicks from</p></div></div>

                {(analytics?.countries || []).length ? analytics.countries.slice(0,5).map((item, i) => {

                  const max = Math.max(1, ...analytics.countries.map((x) => Number(x.clicks)));

                  return <div className="country-row" key={`${item.country}-${i}`}><div><span>{item.country || "Unknown"}</span><strong>{Number(item.clicks).toLocaleString()}</strong></div><div className="country-track"><i style={{width:`${Math.max(2, Number(item.clicks) / max * 100)}%`}} /></div></div>;

                }) : <div className="empty-chart">Country insights will appear after clicks are recorded.</div>}

              </div>

            </section>

            <section className="overview-lower-grid">

              <div className="links-section mini-insight"><div className="links-heading"><div><h2>Devices</h2><p>Visitor device distribution</p></div></div>{(analytics?.devices || []).length ? analytics.devices.slice(0,4).map((d,i) => <div className="simple-row" key={`${d.device}-${i}`}><span>{d.device || "Unknown"}</span><strong>{Number(d.clicks).toLocaleString()} clicks</strong></div>) : <p className="muted-note">Device data will appear as visitors use your links.</p>}</div>

              <div className="links-section mini-insight"><div className="links-heading"><div><h2>Browsers</h2><p>Browser distribution</p></div></div>{(analytics?.browsers || []).length ? analytics.browsers.slice(0,4).map((d,i) => <div className="simple-row" key={`${d.browser}-${i}`}><span>{d.browser || "Unknown"}</span><strong>{Number(d.clicks).toLocaleString()} clicks</strong></div>) : <p className="muted-note">Browser data will appear as visitors use your links.</p>}</div>

            </section>

            {/* RECENT LINKS */}

            <section className="links-section">

              <div className="links-heading">

                <div>

                  <h2>Recent Links</h2>

                  <p>Your recently created short URLs.</p>

                </div>

                <button

                  className="filter-button"

                  onClick={() => setActivePage("My Links")}

                >

                  All links →

                </button>

              </div>

              <div className="table-wrapper">

                <table>

                  <thead>

                    <tr>

                      <th>DESTINATION</th>

                      <th>SHORT LINK</th>

                      <th>CLICKS</th>

                      <th>STATUS</th>

                      <th>ACTION</th>

                    </tr>

                  </thead>

                  <tbody>

                    {links.length > 0 ? (

                      links.slice(0, 5).map((link) => (

                        <tr key={link.id}>

                          <td className="destination">

                            {link.original}

                          </td>

                          <td className="short-link">

                            {link.short}

                          </td>

                          <td>

                            {link.clicks.toLocaleString()}

                          </td>

                          <td>

                            <span className="status" style={link.status === "Expired" ? { color: "#f87171" } : undefined}>{link.status}</span>

                          </td>

                          <td>

                            <button

                              className="copy-button"

                              onClick={() => copyLink(link.short)}

                            >

                              Copy

                            </button>

                          </td>

                        </tr>

                      ))

                    ) : (

                      <tr>

                        <td colSpan="5">

                          No links created yet.

                        </td>

                      </tr>

                    )}

                  </tbody>

                </table>

              </div>

            </section>

          </>

        )}

        {/* MY LINKS PAGE */}

        {activePage === "My Links" && (

          <section className="links-section my-links-panel">

            <div className="links-heading">

              <div>

                <h2>All Your Links</h2>

                <p>Manage all your created short URLs.</p>

              </div>

<div className="my-links-controls">

  <div className="search-box">

    <span>⌕</span>

    <input

      type="search"

      placeholder="Search links, domains or aliases..."

      value={searchTerm}

      onChange={(event) => {
        setSearchTerm(event.target.value);
        setCurrentPage(1);
      }}

    />

  </div>

<div className="status-filters">

  {["All", "Active", "Expired"].map((status) => (

    <button

      key={status}

      type="button"

      className={`status-filter ${

        statusFilter === status ? "selected" : ""

      }`}

      onClick={() => {
        setStatusFilter(status);
        setCurrentPage(1);
      }}

    >

      {status}

    </button>

  ))}

</div>

<select

  className="sort-select"

  value={sortOrder}

  onChange={(event) => {
    setSortOrder(event.target.value);
    setCurrentPage(1);
  }}

>

  <option value="newest">Newest first</option>

  <option value="oldest">Oldest first</option>

  <option value="mostClicks">Most clicks</option>

  <option value="leastClicks">Least clicks</option>

</select>

  <button className="filter-button" onClick={fetchLinks}>

    Refresh ↻

  </button>

</div>

            </div>

            <div className="table-wrapper links-table-wrapper">

              <table className="links-table">

                <thead>

                  <tr>

                    <th>DESTINATION</th>

                    <th>SHORT LINK</th>

                    <th>CLICKS</th>

                    <th>STATUS</th>

                    <th className="actions-heading">ACTIONS</th>

                  </tr>

                </thead>

                <tbody>

{sortedLinks.length > 0 ? (

  paginatedLinks.map((link) => (

                      <tr key={link.id}>

                        <td className="destination-cell">

                          <div className="destination-identity">

                            <img

                              className="destination-favicon"

                              src="/favicon.svg"

                              alt=""

                              loading="lazy"

                              onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}

                            />

                            <div className="destination-copy">

                              <span className="destination-host">{getDestinationHost(link.original)}</span>

                              <a href={link.original} target="_blank" rel="noreferrer" title={link.original}>

                                {link.original}

                              </a>

                            </div>

                          </div>

                        </td>

                        <td className="short-link-cell">

                          <div className="short-link-content">

                            <span className="short-link-value" title={link.short}>{link.short}</span>

                          <button

                            className="icon-copy-button"

                            type="button"

                            aria-label="Copy short link"

                            title="Copy short link"

                            onClick={() => copyLink(link.short)}

                          >

                            ⧉

                          </button>

                          </div>

                        </td>

                        <td className="click-count">{link.clicks.toLocaleString()}</td>

                        <td>

                          <span className={`status ${link.status === "Expired" ? "status-expired" : "status-active"}`}>

                            {link.status}

                          </span>

                        </td>

                        <td className="actions-cell">

                          <details

                            className="action-menu"

                            open={openOptionsId === link.id}

                          >

                            <summary

                              onClick={(event) => {

                                event.preventDefault();

                                setOpenOptionsId((currentId) =>

                                  currentId === link.id ? null : link.id

                                );

                              }}

                            >

                              Options <span aria-hidden="true">⌄</span>

                            </summary>

                            <div className="action-menu-popover">

                              <button

                                type="button"

                                onClick={() => {

                                  setOpenOptionsId(null);

                                  fetchLinkAnalytics(link);

                                }}

                              >

                                View analytics

                              </button>

                              <button

                                type="button"

                                onClick={() => {

                                  setOpenOptionsId(null);

                                  copyLink(link.short);

                                }}

                              >

                                Copy short link

                              </button>

                              <button

                                type="button"

                                onClick={() => {

                                  setOpenOptionsId(null);

                                  openEditLink(link);

                                }}

                              >

                                Edit link

                              </button>

                              <button

                                type="button"

                                className="delete-action"

                                onClick={() => {

                                  setOpenOptionsId(null);

                                  removeLink(link);

                                }}

                                disabled={deletingLinkId === link.id}

                              >

                                {deletingLinkId === link.id ? "Deleting…" : "Delete link"}

                              </button>

                            </div>

                          </details>

                        </td>

                      </tr>

                    ))

                  ) : (

                    <tr>

                      <td colSpan="5" className="empty-links-cell">No links found. Create your first short link from Overview.</td>

                    </tr>

                  )}

                </tbody>

              </table>

            </div>

              {sortedLinks.length > 0 && (
                <div
                  className="pagination-controls"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "12px",
                    padding: "18px 4px 4px",
                  }}
                >
                  <span style={{ color: "#8b9bb8", fontSize: "13px" }}>
                    Showing {startIndex + 1}–{Math.min(startIndex + linksPerPage, sortedLinks.length)} of {sortedLinks.length} links
                  </span>

                  <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                    <button
                      type="button"
                      className="filter-button"
                      disabled={currentPage === 1}
                      onClick={() => {
                        setCurrentPage((page) => Math.max(1, page - 1));
                        setOpenOptionsId(null);
                      }}
                    >
                      ← Previous
                    </button>

                    {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                      <button
                        key={page}
                        type="button"
                        className="filter-button"
                        aria-current={currentPage === page ? "page" : undefined}
                        onClick={() => {
                          setCurrentPage(page);
                          setOpenOptionsId(null);
                        }}
                        style={{
                          minWidth: "36px",
                          padding: "8px 11px",
                          border: currentPage === page
                            ? "1px solid #987bff"
                            : "1px solid #3a4661",
                          background: currentPage === page
                            ? "rgba(139,92,246,.22)"
                            : "transparent",
                          color: "#f5f6ff",
                        }}
                      >
                        {page}
                      </button>
                    ))}

                    <button
                      type="button"
                      className="filter-button"
                      disabled={currentPage === totalPages}
                      onClick={() => {
                        setCurrentPage((page) => Math.min(totalPages, page + 1));
                        setOpenOptionsId(null);
                      }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}

          </section>

        )}

        {/* INDIVIDUAL LINK ANALYTICS PAGE */}

        {activePage === "Link Analytics" && (

          <section className="analytics-page">

            <div className="links-heading" style={{ marginBottom: "24px" }}>

              <div>

                <h2>Individual Link Analytics</h2>

                <p style={{ overflowWrap: "anywhere", wordBreak: "break-word", maxWidth: "100%" }}>{linkAnalytics?.link?.original_url || selectedLink?.original || "Performance details for this short link."}</p>

              </div>

              <button

                className="filter-button"

                onClick={() => {

                  setActivePage("My Links");

                  setLinkAnalytics(null);

                }}

              >

                ← Back to My Links

              </button>

            </div>

            {linkAnalyticsLoading && <p>Loading link analytics...</p>}

            {message && <p className="message">{message}</p>}

            {linkAnalytics && (

              <>

                <section className="links-section" style={{ marginBottom: "24px" }}>

                  <p><strong>Short link:</strong> {`${API_URL}/${linkAnalytics.link.custom_alias || linkAnalytics.link.short_code}`}</p>

                  <p><strong>Short code:</strong> {linkAnalytics.link.short_code}</p>

                </section>

                <section className="stats-grid">

                  <div className="stat-card">

                    <div className="stat-top">

                      <span>Total Clicks</span>

                      <span className="stat-icon blue">⌁</span>

                    </div>

                    <h2>{Number(linkAnalytics.summary.total_clicks).toLocaleString()}</h2>

                    <small>Clicks on this link</small>

                  </div>

                  <div className="stat-card">

                    <div className="stat-top">

                      <span>Unique Visitors</span>

                      <span className="stat-icon purple">◉</span>

                    </div>

                    <h2>{Number(linkAnalytics.summary.unique_visitors).toLocaleString()}</h2>

                    <small>Distinct browser IDs</small>

                  </div>

                </section>

                <section className="links-section" style={{ marginTop: "24px" }}>

                  <div className="links-heading">

                    <div>

                      <h2>Daily Click Trends</h2>

                      <p>Click activity for this link over the last 7 days.</p>

                    </div>

                  </div>

                  <div style={{ display: "flex", alignItems: "end", gap: "16px", height: "230px", padding: "20px 10px" }}>

                    {linkAnalytics.dailyClicks.map((day) => {

                      const value = Number(day.clicks);

                      const max = Math.max(1, ...linkAnalytics.dailyClicks.map((item) => Number(item.clicks)));

                      const height = Math.max(5, (value / max) * 160);

                      const label = formatAnalyticsDate(day.date);

                      return (

                        <div key={day.date} style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "end", gap: "8px" }}>

                          <strong>{value}</strong>

                          <div title={`${value} clicks`} style={{ width: "65%", height: `${height}px`, minHeight: "5px", background: "linear-gradient(180deg, #a78bfa, #7047e8)", borderRadius: "7px 7px 0 0" }} />

                          <small>{label}</small>

                        </div>

                      );

                    })}

                  </div>

                </section>

                <section className="stats-grid" style={{ marginTop: "24px" }}>

                  <DoughnutChart

                    title="Devices"

                    description="Click distribution by device type."

                    data={linkAnalytics.devices}

                    labelKey="device"

                  />

                  <DoughnutChart

                    title="Browsers"

                    description="Click distribution by browser."

                    data={linkAnalytics.browsers}

                    labelKey="browser"

                  />

                </section>

                <section className="links-section" style={{ marginTop: "24px" }}>

                  <div className="links-heading"><div><h2>Countries</h2><p>Visitor locations estimated from IP addresses.</p></div></div>

                  <div className="table-wrapper">

                    <table>

                      <thead><tr><th>COUNTRY</th><th>CLICKS</th><th>UNIQUE VISITORS</th></tr></thead>

                      <tbody>

                        {linkAnalytics.countries.length ? linkAnalytics.countries.map((item, index) => (

                          <tr key={`${item.country}-${index}`}>

                            <td>{item.country}</td>

                            <td>{Number(item.clicks).toLocaleString()}</td>

                            <td>{Number(item.unique_visitors).toLocaleString()}</td>

                          </tr>

                        )) : <tr><td colSpan="3">No country data available.</td></tr>}

                      </tbody>

                    </table>

                  </div>

                </section>

              </>

            )}

            {!linkAnalytics && !linkAnalyticsLoading && !message && (

              <p>Select a link from My Links to view its analytics.</p>

            )}

          </section>

        )}

        {/* ANALYTICS PAGE */}

        {activePage === "Analytics" && (

          <section className="analytics-page">

            {/* ANALYTICS DATE FILTER */}

            <div className="links-heading" style={{ marginBottom: "24px" }}>

              <div>

                <h2>Analytics Overview</h2>

                <p>Track your link performance over time.</p>

              </div>

              <select

                className="filter-button"

                value={analyticsRange}

                onChange={(event) => {

                  const selectedRange = event.target.value;

                  setAnalyticsRange(selectedRange);

                  fetchAnalytics(selectedRange);

                }}

              >

                <option value="today">Today</option>

                <option value="7d">Last 7 Days</option>

                <option value="30d">Last 30 Days</option>

                <option value="90d">Last 90 Days</option>

                <option value="all">All Time</option>

              </select>

            </div>

            {analyticsLoading && !analytics && (

              <p>Loading analytics...</p>

            )}

            {analytics && (

              <>

                {/* ANALYTICS SUMMARY */}

                <section className="stats-grid">

                  <div className="stat-card">

                    <div className="stat-top">

                      <span>Total Clicks</span>

                      <span className="stat-icon blue">⌁</span>

                    </div>

                    <h2>

                      {Number(

                        analytics.summary.total_clicks

                      ).toLocaleString()}

                    </h2>

                    <small>Clicks in selected period</small>

                  </div>

                  <div className="stat-card">

                    <div className="stat-top">

                      <span>Unique Visitors</span>

                      <span className="stat-icon purple">◉</span>

                    </div>

                    <h2>

                      {Number(

                        analytics.summary.unique_visitors

                      ).toLocaleString()}

                    </h2>

                    <small>Unique visitors in selected period</small>

                  </div>

                  <div className="stat-card">

                    <div className="stat-top">

                      <span>Total Links</span>

                      <span className="stat-icon green">↗</span>

                    </div>

                    <h2>{links.length}</h2>

                    <small>Created short URLs</small>

                  </div>

                </section>

                {/* DAILY CLICKS CHART */}

                <section className="links-section">

                  <div className="links-heading">

                    <div>

                      <h2>Daily Click Trends</h2>

                      <p>

                        Click activity · {getAnalyticsRangeLabel(analyticsRange)}.

                      </p>

                    </div>

                  </div>

                  <div

                    style={{

                      display: "flex",

                      alignItems: "end",

                      gap: "16px",

                      height: "230px",

                      padding: "20px 10px",

                    }}

                  >

                    {analytics.dailyClicks.map((day) => {

                      const value = Number(day.clicks);

                      const height = Math.max(

                        5,

                        (value / maxDailyClicks) * 160

                      );

                      return (

                        <div

                          key={day.date}

                          style={{

                            flex: 1,

                            height: "100%",

                            display: "flex",

                            flexDirection: "column",

                            alignItems: "center",

                            justifyContent: "end",

                            gap: "8px",

                          }}

                        >

                          <strong>{value}</strong>

                          <div

                            title={`${value} clicks`}

                            style={{

                              width: "65%",

                              height: `${height}px`,

                              minHeight: "5px",

                              background:

                                "linear-gradient(180deg, #a78bfa, #7047e8)",

                              borderRadius: "7px 7px 0 0",

                            }}

                          />

                          <small>

                            {formatAnalyticsDate(day.date)}

                          </small>

                        </div>

                      );

                    })}

                  </div>

                </section>

                {/* DEVICE AND BROWSER ANALYTICS */}

                <section

                  className="stats-grid"

                  style={{ marginTop: "24px", alignItems: "stretch" }}

                >

                  <DoughnutChart

                    title="Devices"

                    description="Click distribution by device type."

                    data={analytics.devices}

                    labelKey="device"

                  />

                  <DoughnutChart

                    title="Browsers"

                    description="Click distribution by browser."

                    data={analytics.browsers}

                    labelKey="browser"

                  />

                </section>

                {/* COUNTRY DISTRIBUTION */}

                <section

                  className="links-section"

                  style={{ marginTop: "24px" }}

                >

                  <div className="links-heading">

                    <div>

                      <h2>Visitor Locations</h2>

                      <p>Clicks grouped by estimated visitor country.</p>

                    </div>

                  </div>

                  {analytics.countries?.length > 0 ? (

[...analytics.countries]
  .sort((a, b) => Number(b.clicks) - Number(a.clicks))
  .map((item, index) => {
                      const value = Number(item.clicks);

                      const percentage = analytics.summary.total_clicks

                        ? Math.round(

                            (value / Number(analytics.summary.total_clicks)) * 100

                          )

                        : 0;

                      return (

                        <div

                          key={`${item.country}-${index}`}

                          style={{ marginBottom: "18px" }}

                        >

                          <div

                            style={{

                              display: "flex",

                              justifyContent: "space-between",

                              gap: "12px",

                              marginBottom: "8px",

                            }}

                          >

                            <span>{item.country}</span>

                            <strong>{value.toLocaleString()} · {percentage}%</strong>

                          </div>

                          <div

                            style={{

                              height: "10px",

                              background: "#252d42",

                              borderRadius: "999px",

                              overflow: "hidden",

                            }}

                            title={`${item.country}: ${value} clicks (${percentage}%)`}

                          >

                            <div

                              style={{

                                height: "100%",

width: `${percentage}%`,
                                background: "linear-gradient(90deg, #38bdf8, #8b5cf6)",

                                borderRadius: "999px",

                                transition: "width 300ms ease",

                              }}

                            />

                          </div>

                          <small style={{ display: "block", marginTop: "5px", color: "#8b9bb8" }}>

                            {Number(item.unique_visitors).toLocaleString()} unique visitors

                          </small>

                        </div>

                      );

                    })

                  ) : (

                    <p>No country data available yet.</p>

                  )}

                </section>

                {/* TOP LINKS */}

                <section

                  className="links-section"

                  style={{ marginTop: "24px" }}

                >

                  <div className="links-heading">

                    <div>

                      <h2>Top Performing Links</h2>

                      <p>Your most-clicked short URLs.</p>

                    </div>

                  </div>

                  <div className="table-wrapper">

                    <table>

                      <thead>

                        <tr>

                          <th>DESTINATION</th>

                          <th>SHORT CODE</th>

                          <th>TOTAL CLICKS</th>

                        </tr>

                      </thead>

                      <tbody>

                        {analytics.topLinks.length > 0 ? (

                          analytics.topLinks.map((link) => (

                            <tr key={link.id}>

                              <td className="destination">

                                {link.original_url}

                              </td>

                              <td className="short-link">

                                {link.short_code}

                              </td>

                              <td>

                                {Number(link.clicks).toLocaleString()}

                              </td>

                            </tr>

                          ))

                        ) : (

                          <tr>

                            <td colSpan="3">

                              No click data available yet.

                            </td>

                          </tr>

                        )}

                      </tbody>

                    </table>

                  </div>

                </section>

                <button

                  className="filter-button"

                  style={{ marginTop: "20px" }}

                  onClick={fetchAnalytics}

                >

                  Refresh Analytics ↻

                </button>

              </>

            )}

            {!analytics && !analyticsLoading && (

              <p>Analytics could not be loaded. Please try again.</p>

            )}

          </section>

        )}

        {/* EDIT LINK MODAL */}

        {editingLink && (

          <div role="presentation"

            onClick={(event) => {

              if (event.target === event.currentTarget && !editLoading) setEditingLink(null);

            }}

            style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.72)",

              display: "grid", placeItems: "center", padding: "20px" }}>

            <section role="dialog" aria-modal="true" aria-labelledby="edit-link-title"

              className="links-section"

              style={{ width: "min(100%, 520px)", background: "#141b2e",

                border: "1px solid #303b55", boxShadow: "0 20px 60px rgba(0,0,0,.4)" }}>

              <div className="links-heading">

                <div><h2 id="edit-link-title">Edit short link</h2>

                  <p>Update the destination or custom alias.</p></div>

                <button type="button" className="filter-button"

                  onClick={() => setEditingLink(null)} disabled={editLoading}>✕</button>

              </div>

              <form onSubmit={saveEditedLink}>

                <label style={{ display: "block", margin: "16px 0 8px" }}>Destination URL</label>

                <input type="url" value={editUrl}

                  onChange={(event) => setEditUrl(event.target.value)} required

                  style={{ width: "100%", boxSizing: "border-box", padding: "13px",

                    borderRadius: "9px", border: "1px solid #3a4661",

                    background: "#0e1526", color: "#f8fafc" }} />

                <label style={{ display: "block", margin: "16px 0 8px" }}>Custom alias (optional)</label>

                <input type="text" value={editAlias}

                  onChange={(event) => setEditAlias(event.target.value)}

                  placeholder="e.g. my-instagram" maxLength={30}

                  style={{ width: "100%", boxSizing: "border-box", padding: "13px",

                    borderRadius: "9px", border: "1px solid #3a4661",

                    background: "#0e1526", color: "#f8fafc" }} />

                <small style={{ display: "block", color: "#8b9bb8", marginTop: "7px" }}>

                  Use 3–30 letters, numbers or hyphens. Leave blank to use the generated short code.

                </small>
                <div style={{ marginTop: "20px" }}>
  <label
    style={{
      display: "flex",
      alignItems: "center",
      gap: "10px",
      color: "#cbd5e1",
      cursor: "pointer",
      marginBottom: "12px",
    }}
  >
    <input
      type="checkbox"
      checked={editExpiryEnabled}
      onChange={(e) => setEditExpiryEnabled(e.target.checked)}
    />
    Set expiration date
  </label>

  {editExpiryEnabled && (
    <div>
      <label
        style={{
          display: "block",
          color: "#cbd5e1",
          marginBottom: "8px",
        }}
      >
        Expiration date and time
      </label>

      <input
        type="datetime-local"
        value={editExpiresAt}
        min={getCurrentLocalDateTime()}
        onChange={(e) => setEditExpiresAt(e.target.value)}
        required
        style={{
          width: "100%",
          padding: "12px",
          borderRadius: "8px",
          background: "#111827",
          color: "#fff",
          border: "1px solid #374151",
        }}
      />
    </div>
  )}
</div>

                {message && <p className="message" role="status">{message}</p>}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "22px" }}>

                  <button type="button" className="filter-button"

                    onClick={() => setEditingLink(null)} disabled={editLoading}>Cancel</button>

                  <button type="submit" disabled={editLoading}>

                    {editLoading ? "Saving..." : "Save changes"}

                  </button>

                </div>

              </form>

            </section>

          </div>

        )}

      </main>

    </div>

  );

}

export default App;
