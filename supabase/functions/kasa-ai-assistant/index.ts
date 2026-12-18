// Supabase Edge Function: AI assistant for Parishkar Purulia civic reports.
//
// Provides:
// 1. Report summarization — plain-language summary of a report and its history
// 2. Follow-up suggestions — what to do next (RTI, contact official, escalate)
// 3. Draft generation — RTI applications, grievance letters, escalation emails
// 4. Photo description — describe what the photo shows (garbage level, safety issues)
//
// Deploy:  supabase functions deploy kasa-ai-assistant
// Secrets: FREELLM_API_KEY   (required - from freellmapi.co)
//          FREELLM_API_BASE  (optional - default: https://api.freellmapi.co/v1)

import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const FREELLM_API_KEY = Deno.env.get('FREELLM_API_KEY') ?? '';
const FREELLM_API_BASE = (Deno.env.get('FREELLM_API_BASE') || 'https://api.freellmapi.co/v1').replace(/\/$/, '');
const MAX_TOKENS = 2048;
const MAX_BODY_BYTES = 16_384;
const LLM_TIMEOUT_MS = 20_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const rateHits = new Map<string, number[]>();
function isRateLimited(key: string): boolean {
  const now = Date.now();
  const hits = (rateHits.get(key) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (hits.length >= RATE_LIMIT_MAX) {
    rateHits.set(key, hits);
    return true;
  }
  hits.push(now);
  rateHits.set(key, hits);
  return false;
}

function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('Origin') ?? '';
  const allow = !ALLOWED_ORIGINS.length
    ? '*'
    : (ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]);
  return {
    'Access-Control-Allow-Origin': allow,
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

function reply(status: number, body: unknown, req?: Request) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(req), 'Content-Type': 'application/json' } });
}

interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

async function callFreeLLM(messages: ChatMessage[], temperature = 0.3): Promise<string> {
  if (!FREELLM_API_KEY) throw new Error('FREELLM_API_KEY not configured');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${FREELLM_API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${FREELLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages,
        temperature,
        max_tokens: MAX_TOKENS,
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`FreeLLM ${res.status}: ${err}`);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

function escapeHtml(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatDateLocal(d: string): string {
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

async function getReportDetails(admin: any, reportId: string) {
  const { data, error } = await admin
    .from('kasa_public_reports')
    .select('id,created_at,category,severity,status,resolution,resolution_method,resolved_at,ward_no,block_name,landmark,description,photo_url,resolved_photo_url,sla_days,rejected_claims,flags,claim,ratings,onsite_ratings,auth_avg,sev_avg,parent_report_id,is_duplicate,recurrence_count,area_kind')
    .eq('id', reportId)
    .single();
  if (error || !data) return null;
  
  // Get timeline events
  const { data: events } = await admin
    .from('kasa_report_events')
    .select('kind,created_at,detail,actor_tag,photo_url')
    .eq('report_id', reportId)
    .order('created_at', { ascending: true });
  
  // Get replies
  const { data: replies } = await admin
    .from('kasa_replies')
    .select('name,role,created_at,detail')
    .eq('report_id', reportId)
    .order('created_at', { ascending: true });
    
  return { ...data, events: events ?? [], replies: replies ?? [] };
}

async function getWardInfo(admin: any, wardNo: number) {
  const { data } = await admin
    .from('wards')
    .select('councillor_name,party')
    .eq('ward_no', wardNo)
    .single();
  return data;
}

function buildSystemPrompt(role: 'summarize' | 'suggest' | 'draft' | 'describe'): string {
  const base = `You are an AI assistant for Parishkar Purulia, a civic accountability platform in Purulia district, West Bengal, India. 
Residents report civic problems (garbage, drains, roads, streetlights, water supply, illegal activities) with photos and GPS.
Reports are resolved only when neighbors confirm fixes on-site with their own live photos.
The system tracks SLA deadlines, recurrences, and has a moderation system.
All communication should be in clear, simple English suitable for citizens and officials.`;
  
  switch (role) {
    case 'summarize':
      return base + ` Summarize the report and its history in 3-5 sentences. Focus on: what was reported, current status, key events, and whether it's overdue.`;
    case 'suggest':
      return base + ` Suggest 3-5 concrete next steps the citizen can take. Options include: filing RTI, contacting the ward councillor, escalating to BDO/Municipality, using the grievance mechanism, or waiting for community verification. Be specific with names/links where possible.`;
    case 'draft':
      return base + ` Generate a formal document (RTI application, grievance letter, or escalation email). Use proper formatting with placeholders for the citizen's name/address. Include the report reference and link.`;
    case 'describe':
      return base + ` Describe what the photo shows based on the vision analysis data (garbage score, labels, unsafe content). Focus on civic relevance: garbage level, safety hazards, whether it matches the reported category.`;
    default:
      return base;
  }
}

function buildUserPrompt(task: string, report: any): string {
  const catLabels: Record<string, string> = {
    garbage: 'Garbage / dumping',
    dumpsite: 'Dumping ground',
    toilet: 'Public toilet — locked, unusable or unclean',
    drain: 'Blocked drain / sewage',
    road: 'Pothole / broken road',
    streetlight: 'Streetlight not working',
    water: 'Water supply / leak',
    missing: 'Missing or broken public property',
    encroachment: 'Encroachment',
    illegal_construction: 'Illegal construction',
    illegal_mining: 'Illegal sand / stone mining',
    illegal_other: 'Other illegal activity',
    other: 'Other civic problem',
  };
  
  const place = report.ward_no ? `Ward ${report.ward_no}` : report.block_name ? `${report.block_name} block` : 'unknown location';
  const catLabel = catLabels[report.category] || report.category;
  const statusMap: Record<string, string> = {
    reported: 'Open',
    pending: 'Pending moderation',
    claimed: 'Fix claimed — awaiting verification',
    resolved: 'Resolved',
    rejected: 'Rejected',
    moderated: 'Hidden by moderator',
  };
  const status = statusMap[report.status] || report.status;
  
  const lines = [
    `Report ID: ${report.id}`,
    `Category: ${catLabel}`,
    `Location: ${place}${report.landmark ? ' — ' + report.landmark : ''}`,
    `Filed: ${formatDateLocal(report.created_at)}`,
    `Status: ${status}`,
    `SLA: ${report.sla_days || 7} days`,
    `Description: ${report.description || '(none)'}`,
  ];
  
  if (report.status === 'resolved') {
    lines.push(`Resolved: ${formatDateLocal(report.resolved_at)}`);
    lines.push(`Method: ${report.resolution_method || report.resolution}`);
  }
  
  if (report.events?.length) {
    lines.push('\nTimeline:');
    for (const e of report.events) {
      const d = e.detail || {};
      let detail = '';
      if (e.kind === 'reported') detail = d.gps ? ` (GPS accuracy: ${d.accuracy_m}m)` : '';
      else if (e.kind === 'claimed') detail = ` by ${d.capture === 'live' ? 'live camera' : 'file upload'}${d.distance_m ? `, ${d.distance_m}m away` : ''}`;
      else if (e.kind === 'verified') detail = ` by ${d.capture === 'live' ? 'live camera' : 'file'}${d.distance_m ? `, ${d.distance_m}m away` : ''}`;
      else if (e.kind === 'disputed') detail = ' — on-site dispute';
      else if (e.kind === 'resolved') detail = d.by === 'photo_check' ? ' (photo check)' : d.by === 'moderator' ? ' (moderator)' : ` (${d.verify_count} confirmations)`;
      else if (e.kind === 'flagged') detail = ` — ${d.reason}`;
      else if (e.kind === 'official_reply') detail = ` — ${d.name}${d.role ? ` (${d.role})` : ''}`;
      lines.push(`  ${formatDateLocal(e.created_at)}: ${e.kind}${detail}`);
    }
  }
  
  if (report.replies?.length) {
    lines.push('\nOfficial replies:');
    for (const r of report.replies) {
      lines.push(`  ${formatDateLocal(r.created_at)}: ${r.name}${r.role ? ` (${r.role})` : ''}: ${r.detail}`);
    }
  }
  
  if (task === 'describe' && report.photo_url) {
    lines.push(`\nPhoto URL: ${report.photo_url}`);
    if (report.garbage_score != null) lines.push(`Garbage score (0-1): ${report.garbage_score}`);
    if (report.labels?.length) lines.push(`Vision labels: ${report.labels.join(', ')}`);
    if (report.unsafe) lines.push('⚠️ Unsafe content detected');
    if (report.face_count > 0) lines.push(`Faces detected: ${report.face_count}`);
  }
  
  return lines.join('\n');
}

async function generateDraft(type: 'rti' | 'grievance' | 'escalation', report: any, admin: any): Promise<string> {
  const catLabels: Record<string, string> = {
    garbage: 'Garbage / dumping',
    dumpsite: 'Dumping ground',
    toilet: 'Public toilet — locked, unusable or unclean',
    drain: 'Blocked drain / sewage',
    road: 'Pothole / broken road',
    streetlight: 'Streetlight not working',
    water: 'Water supply / leak',
    missing: 'Missing or broken public property',
    encroachment: 'Encroachment',
    illegal_construction: 'Illegal construction',
    illegal_mining: 'Illegal sand / stone mining',
    illegal_other: 'Other illegal activity',
    other: 'Other civic problem',
  };
  
  const catLabel = catLabels[report.category] || report.category;
  const place = report.ward_no ? `Ward ${report.ward_no}` : report.block_name ? `${report.block_name} block` : 'unknown location';
  const link = `https://archiboltmusk.github.io/parishkar/kasa.html?report=${report.id}`;
  
  let chainInfo = '';
  if (report.ward_no) {
    const ward = await getWardInfo(admin, report.ward_no);
    if (ward) chainInfo = `Ward Councillor: ${ward.councillor_name} (${ward.party})`;
  }
  
  let systemPrompt = buildSystemPrompt('draft');
  
  if (type === 'rti') {
    systemPrompt += `\n\nGenerate an RTI application under the Right to Information Act, 2005. 
Include: PIO address (${chainInfo || 'relevant department'}), subject line, numbered questions, fee mention (₹10 IPO/court fee stamp), BPL exemption note, 30-day deadline, appeal info.
Use formal letter format with placeholders for applicant name/address.`;
  } else if (type === 'grievance') {
    systemPrompt += `\n\nGenerate a grievance letter to the Purulia Municipality Grievance Officer.
Include: report reference, request for action, request for written response, reference to grievance redressal mechanism.
Use formal letter format.`;
  } else {
    systemPrompt += `\n\nGenerate an escalation email to the District Magistrate / BDO / Municipal Chairman.
Include: report reference, history of inaction, specific ask (inspection, timeline, accountability), reference to public record link.
Use formal email format.`;
  }
  
  const userPrompt = buildUserPrompt(type, report);
  
  const response = await callFreeLLM([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]);
  
  return response;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });

  if (!FREELLM_API_KEY) return reply(503, { error: 'AI service not configured (set FREELLM_API_KEY)' });

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const asUser = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
  const { data: { user } } = await asUser.auth.getUser(jwt);
  if (!user) return reply(401, { error: 'sign-in required' }, req);
  let allowed = !isRateLimited(user.id);
  try {
    const adminForRate = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: ok, error: rateErr } = await adminForRate.rpc('kasa_ai_rate_take', {
      p_key: user.id,
      p_window_seconds: Math.floor(RATE_LIMIT_WINDOW_MS / 1000),
      p_max_hits: RATE_LIMIT_MAX,
    });
    if (!rateErr && typeof ok === 'boolean') allowed = ok;
  } catch (_) {
    // Migration may not be applied yet; keep in-memory fallback active.
  }
  if (!allowed) return reply(429, { error: 'rate limit exceeded' }, req);
  const contentLen = Number(req.headers.get('content-length') || 0);
  if (contentLen > MAX_BODY_BYTES) return reply(413, { error: 'payload too large' }, req);

  let body: { task: string; report_id?: string; draft_type?: 'rti' | 'grievance' | 'escalation' } = {};
  try { body = await req.json(); } catch (_) { return reply(400, { error: 'invalid JSON' }); }

  const { task, report_id, draft_type } = body;
  if (!task || !report_id) return reply(400, { error: 'task and report_id required' });

  const admin = createClient(SUPABASE_URL, SERVICE_KEY);
  const report = await getReportDetails(admin, report_id);
  if (!report) return reply(404, { error: 'report not found' });

  try {
    let result: string;
    
    switch (task) {
      case 'summarize': {
        const userPrompt = buildUserPrompt('summarize', report);
        result = await callFreeLLM([
          { role: 'system', content: buildSystemPrompt('summarize') },
          { role: 'user', content: userPrompt },
        ]);
        break;
      }
      case 'suggest': {
        const userPrompt = buildUserPrompt('suggest', report);
        result = await callFreeLLM([
          { role: 'system', content: buildSystemPrompt('suggest') },
          { role: 'user', content: userPrompt },
        ]);
        break;
      }
      case 'draft': {
        if (!draft_type) return reply(400, { error: 'draft_type required for draft task' });
        result = await generateDraft(draft_type, report, admin);
        break;
      }
      case 'describe': {
        const userPrompt = buildUserPrompt('describe', report);
        result = await callFreeLLM([
          { role: 'system', content: buildSystemPrompt('describe') },
          { role: 'user', content: userPrompt },
        ]);
        break;
      }
      default:
        return reply(400, { error: 'unknown task' });
    }
    
    return reply(200, { ok: true, result });
  } catch (e) {
    console.error('AI assistant error:', e);
    return reply(500, { error: 'AI request failed', detail: String(e).slice(0, 200) });
  }
});
