import { useState, useEffect, useCallback, useRef } from "react";
import { Search, Shield, AlertTriangle, Activity, Globe, Loader2, ChevronRight, X } from "lucide-react";

// ─────────────────────────────────────────────────────────────
// CONFIG — replace with your real API Gateway URL
// ─────────────────────────────────────────────────────────────
const API_BASE = "https://6k3vg3mil2.execute-api.us-east-1.amazonaws.com/Prod";

const SEVERITY_STYLES = {
  CRITICAL: { color: "#FF4D4D", glow: "rgba(255,77,77,0.15)", label: "Critical" },
  HIGH:     { color: "#FF9F43", glow: "rgba(255,159,67,0.15)", label: "High" },
  MEDIUM:   { color: "#F7C948", glow: "rgba(247,201,72,0.15)", label: "Medium" },
  LOW:      { color: "#5FB3D9", glow: "rgba(95,179,217,0.15)", label: "Low" },
  CLEAN:    { color: "#3DDC97", glow: "rgba(61,220,151,0.15)", label: "Clean" },
};

function severityStyle(sev) {
  return SEVERITY_STYLES[sev] || { color: "#7A8290", glow: "rgba(122,130,144,0.1)", label: sev || "Unknown" };
}

function timeAgo(iso) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ─────────────────────────────────────────────────────────────
// Mock data fallback — used if the API call fails, so the
// dashboard always has something to render for a portfolio demo
// ─────────────────────────────────────────────────────────────
const MOCK_THREATS = [
  { indicator: "185.220.101.45", type: "ip", source: "abuseipdb", severity: "CRITICAL", abuse_score: 100, country: "DE", fetched_at: new Date(Date.now() - 4 * 60000).toISOString() },
  { indicator: "tsbazeny.cz", type: "domain", source: "alienvault_otx", severity: "LOW", country: null, fetched_at: new Date(Date.now() - 9 * 60000).toISOString(), tags: "ClickFix, fake CAPTCHA, InfoStealer" },
  { indicator: "45.142.212.100", type: "ip", source: "abuseipdb", severity: "CRITICAL", abuse_score: 97, country: "RU", fetched_at: new Date(Date.now() - 14 * 60000).toISOString() },
  { indicator: "lock-smith.ae", type: "domain", source: "alienvault_otx", severity: "LOW", country: null, fetched_at: new Date(Date.now() - 22 * 60000).toISOString(), tags: "phishing, server-side polymorphism" },
  { indicator: "194.165.16.11", type: "ip", source: "abuseipdb", severity: "HIGH", abuse_score: 78, country: "NL", fetched_at: new Date(Date.now() - 31 * 60000).toISOString() },
  { indicator: "ipinfo.io", type: "domain", source: "virustotal", severity: "CLEAN", abuse_score: 0, country: "US", fetched_at: new Date(Date.now() - 40 * 60000).toISOString() },
];

const MOCK_STATS = {
  total: 251,
  by_severity: { CRITICAL: 20, HIGH: 1, MEDIUM: 2, LOW: 224, CLEAN: 4 },
  by_source: { abuseipdb: 20, alienvault_otx: 224, virustotal: 7 },
};

export default function ThreatDashboard() {
  const [threats, setThreats] = useState(MOCK_THREATS);
  const [stats, setStats] = useState(MOCK_STATS);
  const [loading, setLoading] = useState(true);
  const [usingMock, setUsingMock] = useState(false);
  const [query, setQuery] = useState("");
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState(null);
  const [severityFilter, setSeverityFilter] = useState(null);
  const [pulse, setPulse] = useState(false);
  const tickerRef = useRef(null);

  const fetchData = useCallback(async () => {
    try {
      const [threatsRes, statsRes] = await Promise.all([
        fetch(`${API_BASE}/threats?limit=40`),
        fetch(`${API_BASE}/stats`),
      ]);
      if (!threatsRes.ok || !statsRes.ok) throw new Error("API unreachable");
      const threatsData = await threatsRes.json();
      const statsData = await statsRes.json();
      setThreats(threatsData.threats || []);
      setStats(statsData);
      setUsingMock(false);
    } catch (e) {
      setUsingMock(true);
    } finally {
      setLoading(false);
      setPulse(true);
      setTimeout(() => setPulse(false), 600);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData]);

  const handleLookup = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await fetch(`${API_BASE}/lookup?indicator=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      if (!data.found) {
        setLookupError("No record found for this indicator in the last 7 days.");
      } else {
        setLookupResult(data.data);
      }
    } catch {
      setLookupError("Could not reach the API. Showing cached results below.");
    } finally {
      setLookupLoading(false);
    }
  };

  const filteredThreats = severityFilter
    ? threats.filter((t) => t.severity === severityFilter)
    : threats;

  const totalThreats = stats.total || threats.length;
  const severityCounts = stats.by_severity || {};

  return (
    <div style={styles.app}>
      <style>{fontImports}</style>

      {/* ── Header ───────────────────────────────────────── */}
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <div style={styles.logoMark}>
            <Shield size={18} strokeWidth={2.25} color="#0B0E11" />
          </div>
          <div>
            <div style={styles.brandName}>THREATWATCH</div>
            <div style={styles.brandSub}>Serverless threat intelligence</div>
          </div>
        </div>
        <div style={styles.headerRight}>
          <div style={{ ...styles.liveDot, opacity: pulse ? 1 : 0.5 }} />
          <span style={styles.liveText}>
            {loading ? "Connecting…" : usingMock ? "Demo data" : "Live"}
          </span>
        </div>
      </header>

      {/* ── Ticker ───────────────────────────────────────── */}
      <div style={styles.ticker}>
        <div style={styles.tickerTrack} ref={tickerRef}>
          {[...filteredThreats, ...filteredThreats].map((t, i) => {
            const s = severityStyle(t.severity);
            return (
              <span key={i} style={styles.tickerItem}>
                <span style={{ color: s.color }}>●</span>
                <span style={styles.tickerIndicator}>{t.indicator}</span>
                <span style={styles.tickerSev}>{s.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      <main style={styles.main}>
        {/* ── Stat cards ─────────────────────────────────── */}
        <section style={styles.statRow}>
          <StatCard
            icon={<Activity size={16} />}
            label="Indicators tracked"
            value={totalThreats.toLocaleString()}
            accent="#5FB3D9"
            sub="rolling 7-day window"
          />
          {["CRITICAL", "HIGH", "MEDIUM"].map((sev) => {
            const s = severityStyle(sev);
            return (
              <StatCard
                key={sev}
                icon={<AlertTriangle size={16} />}
                label={s.label}
                value={(severityCounts[sev] || 0).toLocaleString()}
                accent={s.color}
                active={severityFilter === sev}
                onClick={() => setSeverityFilter(severityFilter === sev ? null : sev)}
                clickable
              />
            );
          })}
        </section>

        <div style={styles.splitRow}>
          {/* ── Lookup panel ─────────────────────────────── */}
          <section style={styles.lookupPanel}>
            <div style={styles.panelLabel}>
              <Search size={13} />
              <span>INDICATOR LOOKUP</span>
            </div>
            <form onSubmit={handleLookup} style={styles.lookupForm}>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="IP address or domain…"
                style={styles.lookupInput}
                aria-label="Search for an IP address or domain"
              />
              <button type="submit" style={styles.lookupButton} disabled={lookupLoading}>
                {lookupLoading ? <Loader2 size={14} className="spin" /> : <ChevronRight size={14} />}
              </button>
            </form>

            {lookupError && (
              <div style={styles.lookupEmpty}>
                <Globe size={14} color="#7A8290" />
                <span>{lookupError}</span>
              </div>
            )}

            {lookupResult && (
              <div style={styles.lookupResult}>
                <button style={styles.lookupClose} onClick={() => { setLookupResult(null); setQuery(""); }} aria-label="Clear result">
                  <X size={12} />
                </button>
                <div style={styles.lookupResultIndicator}>{lookupResult.indicator}</div>
                <div style={{ ...styles.lookupBadge, color: severityStyle(lookupResult.severity).color, background: severityStyle(lookupResult.severity).glow }}>
                  {severityStyle(lookupResult.severity).label}
                </div>
                <dl style={styles.lookupMeta}>
                  <div style={styles.lookupMetaRow}>
                    <dt>Source</dt><dd>{lookupResult.source}</dd>
                  </div>
                  {lookupResult.abuse_score != null && (
                    <div style={styles.lookupMetaRow}>
                      <dt>Abuse score</dt><dd>{lookupResult.abuse_score}%</dd>
                    </div>
                  )}
                  {lookupResult.country && (
                    <div style={styles.lookupMetaRow}>
                      <dt>Country</dt><dd>{lookupResult.country}</dd>
                    </div>
                  )}
                  <div style={styles.lookupMetaRow}>
                    <dt>Seen</dt><dd>{timeAgo(lookupResult.fetched_at)}</dd>
                  </div>
                </dl>
              </div>
            )}

            {!lookupResult && !lookupError && (
              <p style={styles.lookupHint}>
                Check whether an IP or domain has been seen in AbuseIPDB, AlienVault OTX, or VirusTotal feeds.
              </p>
            )}
          </section>

          {/* ── Threat feed ───────────────────────────────── */}
          <section style={styles.feedPanel}>
            <div style={styles.feedHeader}>
              <div style={styles.panelLabel}>
                <Activity size={13} />
                <span>LIVE FEED</span>
              </div>
              {severityFilter && (
                <button style={styles.clearFilter} onClick={() => setSeverityFilter(null)}>
                  Clear filter: {severityStyle(severityFilter).label} <X size={11} />
                </button>
              )}
            </div>

            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Indicator</th>
                    <th style={styles.th}>Type</th>
                    <th style={styles.th}>Severity</th>
                    <th style={styles.th}>Source</th>
                    <th style={{ ...styles.th, textAlign: "right" }}>Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredThreats.slice(0, 20).map((t, i) => {
                    const s = severityStyle(t.severity);
                    return (
                      <tr key={i} style={styles.tr} onClick={() => setQuery(t.indicator)}>
                        <td style={{ ...styles.td, fontFamily: "'JetBrains Mono', monospace" }}>{t.indicator}</td>
                        <td style={styles.td}><span style={styles.typeTag}>{t.type}</span></td>
                        <td style={styles.td}>
                          <span style={{ ...styles.sevTag, color: s.color, background: s.glow }}>
                            {s.label}
                          </span>
                        </td>
                        <td style={{ ...styles.td, color: "#7A8290" }}>{t.source?.replace("_", " ")}</td>
                        <td style={{ ...styles.td, textAlign: "right", color: "#7A8290" }}>{timeAgo(t.fetched_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredThreats.length === 0 && (
                <div style={styles.emptyState}>No indicators match this filter.</div>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer style={styles.footer}>
        Sources: AbuseIPDB · AlienVault OTX · VirusTotal — refreshed hourly via AWS Lambda + EventBridge
      </footer>
    </div>
  );
}

function StatCard({ icon, label, value, accent, sub, onClick, active, clickable }) {
  return (
    <div
      onClick={onClick}
      style={{
        ...styles.statCard,
        borderColor: active ? accent : "#222831",
        cursor: clickable ? "pointer" : "default",
        boxShadow: active ? `0 0 0 1px ${accent}, 0 0 24px -8px ${accent}` : "none",
      }}
    >
      <div style={{ ...styles.statIcon, color: accent }}>{icon}</div>
      <div style={styles.statValue}>{value}</div>
      <div style={styles.statLabel}>{label}</div>
      {sub && <div style={styles.statSub}>{sub}</div>}
    </div>
  );
}

const fontImports = `
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Inter:wght@400;500;600&display=swap');
  @keyframes scroll-ticker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
  .spin { animation: spin 0.8s linear infinite; }
  table { border-collapse: collapse; width: 100%; }
  ::selection { background: #5FB3D9; color: #0B0E11; }
  @media (prefers-reduced-motion: reduce) {
    * { animation-duration: 0.01ms !important; }
  }
`;

const styles = {
  app: {
    minHeight: "100%",
    background: "#0B0E11",
    color: "#E4E7EB",
    fontFamily: "'Inter', system-ui, sans-serif",
    fontSize: 14,
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "16px 24px",
    borderBottom: "1px solid #1B2026",
  },
  headerLeft: { display: "flex", alignItems: "center", gap: 10 },
  logoMark: {
    width: 30, height: 30, borderRadius: 7,
    background: "linear-gradient(135deg, #5FB3D9, #3DDC97)",
    display: "flex", alignItems: "center", justifyContent: "center",
    flexShrink: 0,
  },
  brandName: {
    fontFamily: "'JetBrains Mono', monospace",
    fontWeight: 700, fontSize: 14, letterSpacing: "0.04em", lineHeight: 1.2,
  },
  brandSub: { fontSize: 11.5, color: "#7A8290", marginTop: 1 },
  headerRight: { display: "flex", alignItems: "center", gap: 7 },
  liveDot: {
    width: 7, height: 7, borderRadius: "50%", background: "#3DDC97",
    transition: "opacity 0.3s ease",
  },
  liveText: { fontSize: 12, color: "#7A8290", fontFamily: "'JetBrains Mono', monospace" },

  ticker: {
    borderBottom: "1px solid #1B2026",
    overflow: "hidden",
    background: "#0E1217",
    padding: "9px 0",
  },
  tickerTrack: {
    display: "flex",
    gap: 28,
    whiteSpace: "nowrap",
    animation: "scroll-ticker 40s linear infinite",
    width: "max-content",
  },
  tickerItem: {
    display: "inline-flex", alignItems: "center", gap: 7,
    fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: "#7A8290",
  },
  tickerIndicator: { color: "#C7CCD3" },
  tickerSev: { color: "#4B5563", fontSize: 10.5 },

  main: { maxWidth: 1180, margin: "0 auto", padding: "28px 24px 40px" },

  statRow: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    background: "#13171C",
    border: "1px solid #222831",
    borderRadius: 10,
    padding: "16px 16px 14px",
    transition: "box-shadow 0.2s ease, border-color 0.2s ease",
  },
  statIcon: { marginBottom: 10 },
  statValue: {
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 26, fontWeight: 700, lineHeight: 1,
    color: "#F4F6F8",
  },
  statLabel: { fontSize: 12.5, color: "#9AA1AC", marginTop: 6, fontWeight: 500 },
  statSub: { fontSize: 10.5, color: "#5B6470", marginTop: 3 },

  splitRow: {
    display: "grid",
    gridTemplateColumns: "280px 1fr",
    gap: 16,
    alignItems: "start",
  },

  panelLabel: {
    display: "flex", alignItems: "center", gap: 6,
    fontSize: 11, fontWeight: 600, color: "#6B7280",
    letterSpacing: "0.08em", marginBottom: 14,
    fontFamily: "'JetBrains Mono', monospace",
  },

  lookupPanel: {
    background: "#13171C",
    border: "1px solid #222831",
    borderRadius: 10,
    padding: 18,
  },
  lookupForm: { display: "flex", gap: 6, marginBottom: 12 },
  lookupInput: {
    flex: 1, background: "#0B0E11", border: "1px solid #2A313A",
    borderRadius: 7, padding: "9px 11px", color: "#E4E7EB",
    fontSize: 13, fontFamily: "'JetBrains Mono', monospace", outline: "none",
  },
  lookupButton: {
    background: "#5FB3D9", border: "none", borderRadius: 7,
    width: 36, display: "flex", alignItems: "center", justifyContent: "center",
    color: "#0B0E11", cursor: "pointer",
  },
  lookupHint: { fontSize: 12.5, color: "#6B7280", lineHeight: 1.6, margin: 0 },
  lookupEmpty: {
    display: "flex", alignItems: "flex-start", gap: 8,
    fontSize: 12.5, color: "#9AA1AC", lineHeight: 1.6,
    padding: "10px 0",
  },
  lookupResult: { position: "relative", paddingTop: 4 },
  lookupClose: {
    position: "absolute", top: -2, right: -2, background: "transparent",
    border: "none", color: "#5B6470", cursor: "pointer", padding: 4,
  },
  lookupResultIndicator: {
    fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 600,
    color: "#F4F6F8", marginBottom: 8, paddingRight: 16, wordBreak: "break-all",
  },
  lookupBadge: {
    display: "inline-block", fontSize: 11, fontWeight: 600,
    padding: "3px 9px", borderRadius: 5, marginBottom: 12,
  },
  lookupMeta: { margin: 0, display: "flex", flexDirection: "column", gap: 7 },
  lookupMetaRow: {
    display: "flex", justifyContent: "space-between",
    fontSize: 12.5, color: "#9AA1AC", borderTop: "1px solid #1B2026", paddingTop: 7,
  },

  feedPanel: {
    background: "#13171C",
    border: "1px solid #222831",
    borderRadius: 10,
    padding: 18,
    minHeight: 420,
  },
  feedHeader: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  clearFilter: {
    background: "transparent", border: "1px solid #2A313A", borderRadius: 6,
    color: "#9AA1AC", fontSize: 11.5, padding: "4px 9px", cursor: "pointer",
    display: "flex", alignItems: "center", gap: 5, marginBottom: 14,
  },
  tableWrap: { overflowX: "auto" },
  th: {
    textAlign: "left", fontSize: 10.5, fontWeight: 600, color: "#5B6470",
    letterSpacing: "0.06em", textTransform: "uppercase",
    padding: "0 10px 10px", borderBottom: "1px solid #1B2026",
  },
  tr: { cursor: "pointer", transition: "background 0.12s ease" },
  td: {
    padding: "11px 10px", fontSize: 13, borderBottom: "1px solid #161B21",
    color: "#D5D9DE",
  },
  typeTag: {
    fontSize: 11, color: "#7A8290", background: "#1B2026",
    padding: "2px 7px", borderRadius: 4, fontFamily: "'JetBrains Mono', monospace",
  },
  sevTag: {
    fontSize: 11, fontWeight: 600, padding: "3px 8px", borderRadius: 5,
    display: "inline-block",
  },
  emptyState: { padding: "40px 0", textAlign: "center", color: "#5B6470", fontSize: 13 },

  footer: {
    textAlign: "center", padding: "20px 24px 28px", fontSize: 11.5,
    color: "#4B5563", fontFamily: "'JetBrains Mono', monospace",
  },
};
