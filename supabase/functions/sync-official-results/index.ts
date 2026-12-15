import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const SOURCE = "https://jntuacep.ac.in/results/";
const ALLOWED_HOSTS = new Set(["jntuacep.ac.in", "www.jntuacep.ac.in"]);
const CACHE_MS = 10 * 60 * 1000;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const roman = (value: string) => ({ I: 1, II: 2, III: 3, IV: 4 } as Record<string, number>)[value.toUpperCase()] || 0;
function decodeEntities(value: string): string {
  return value.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_m, code) => {
      const n = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    });
}
function parseSemesters(title: string): string[] {
  const multi = title.match(/\bI,\s*II,\s*III,\s*IV\s+B\.Tech\s+(I{1,2})\s+Semester\b/i);
  if (multi) return [1, 2, 3, 4].map((year) => String(year) + "-" + roman(multi[1]));
  const m = title.match(/\b(I{1,3}|IV)\s+(?:B\.Tech|M\.Tech)\s+(I{1,2})\s+Semester\b/i)
    || title.match(/\b(I{1,3}|IV)\s+B\.Tech\s+(I{1,2})\s*[- ]?Sem(?:ester)?\b/i)
    || title.match(/\bB\.Tech\s+(I{1,2})\s+Year\s+(I{1,2})\s*[- ]?Sem(?:ester)?\b/i);
  if (m) return [String(roman(m[1])) + "-" + roman(m[2])];
  return [];
}
function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw, SOURCE);
    if (!["http:", "https:"].includes(url.protocol) || !ALLOWED_HOSTS.has(url.hostname.toLowerCase())) return "";
    if (url.pathname.toLowerCase().replace(/\/+$/, "") !== "/results/get-results") return "";
    const rid = url.searchParams.get("rid") || "";
    if (!/^r[a-z0-9_-]+$/i.test(rid)) return "";
    return "https://jntuacep.ac.in/results/get-results?rid=" + encodeURIComponent(rid);
  } catch { return ""; }
}
function parseNotices(html: string) {
  const records: Array<{ title: string; regulation_code: string; semester_code: string; result_url: string; source_order: number; source: string }> = [];
  const seen = new Set<string>();
  const anchors = /<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  let order = 0;
  while ((match = anchors.exec(html))) {
    const url = normalizeUrl(decodeEntities(match[2]));
    if (!url) continue;
    const title = decodeEntities(match[3].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
    if (title.length < 12 || title.length > 300) continue;
    const regulationMatch = title.match(/\b(R13|R15|R17|R19|R20|R21|R23|R25)\b/i)?.[1];
    const regulation = regulationMatch ? regulationMatch.toUpperCase() : "Other";
    const semesters = parseSemesters(title);
    for (const semester of semesters) {
      if (!/^[1-4]-[1-2]$/.test(semester)) continue;
      const key = url + "|" + semester;
      if (seen.has(key)) continue;
      seen.add(key);
      records.push({
        title,
        regulation_code: regulation,
        semester_code: semester,
        result_url: url,
        source_order: order,
        source: "JNTUA College of Engineering official results portal",
      });
    }
    order++;
  }
  return records;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return new Response(JSON.stringify({ error: "GET only" }), { status: 405, headers: corsHeaders });
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) return new Response(JSON.stringify({ error: "Server database credentials are unavailable." }), { status: 500, headers: corsHeaders });
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data: state } = await db.from("official_result_sync_state").select("last_synced_at,last_notice_count").eq("id", 1).maybeSingle();
    const lastSync = state?.last_synced_at ? Date.parse(state.last_synced_at) : 0;
    if (lastSync && Date.now() - lastSync < CACHE_MS) {
      const { count } = await db.from("official_result_notices").select("*", { count: "exact", head: true });
      return new Response(JSON.stringify({ ok: true, cached: true, noticeCount: count ?? state.last_notice_count, lastSyncedAt: state.last_synced_at }), { headers: corsHeaders });
    }
    const response = await fetch(SOURCE, {
      headers: { "User-Agent": "JNTUA-Student-Hub-Official-Results-Archive/1.0", "Accept": "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) throw new Error("Official JNTUA results page returned HTTP " + response.status);
    const html = await response.text();
    const records = parseNotices(html);
    if (!records.length) throw new Error("No direct individual result links could be parsed; existing archive was left unchanged.");
    const { error: upsertError } = await db.from("official_result_notices").upsert(records, { onConflict: "result_url,semester_code" });
    if (upsertError) throw upsertError;
    const syncedAt = new Date().toISOString();
    const { error: stateError } = await db.from("official_result_sync_state").upsert({ id: 1, last_synced_at: syncedAt, last_notice_count: records.length });
    if (stateError) throw stateError;
    const { count } = await db.from("official_result_notices").select("*", { count: "exact", head: true });
    return new Response(JSON.stringify({ ok: true, cached: false, fetchedLinks: records.length, noticeCount: count ?? records.length, lastSyncedAt: syncedAt }), { headers: corsHeaders });
  } catch (error) {
    console.error("Official result sync failed:", error);
    return new Response(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : "Official result sync failed" }), { status: 502, headers: corsHeaders });
  }
});