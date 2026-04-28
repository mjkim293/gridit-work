// Public edge function that returns dynamic OpenGraph metadata for project
// share links so messengers (KakaoTalk, Slack, Twitter, Facebook…) display
// a project-specific preview. Real users get redirected to the SPA route.
//
// URL shape: https://<project-ref>.supabase.co/functions/v1/share-preview/<shareCode>
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

// Where the SPA lives. Falls back to the published Lovable URL.
const APP_ORIGIN = Deno.env.get("APP_ORIGIN") ?? "https://gridit.work";

const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|kakaotalk|kakaostory|whatsapp|telegram|line\/|discord|slack|twitter|linkedin|pinterest|embed|preview|fetch|http/i;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildHtml(opts: {
  title: string;
  description: string;
  url: string;
  image: string;
  redirect?: string;
}): string {
  const { title, description, url, image, redirect } = opts;
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(url);
  const i = escapeHtml(image);
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${t}</title>
<meta name="description" content="${d}" />
<link rel="canonical" href="${u}" />

<meta property="og:type" content="website" />
<meta property="og:site_name" content="Gridit" />
<meta property="og:title" content="${t}" />
<meta property="og:description" content="${d}" />
<meta property="og:url" content="${u}" />
<meta property="og:image" content="${i}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />

<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${t}" />
<meta name="twitter:description" content="${d}" />
<meta name="twitter:image" content="${i}" />

${redirect ? `<meta http-equiv="refresh" content="0; url=${escapeHtml(redirect)}" />` : ""}
</head>
<body>
<p><a href="${redirect ? escapeHtml(redirect) : u}">${t}</a></p>
${redirect ? `<script>location.replace(${JSON.stringify(redirect)});</script>` : ""}
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  // Path: /share-preview/<code>  (or /functions/v1/share-preview/<code>)
  const parts = url.pathname.split("/").filter(Boolean);
  const shareCode = parts[parts.length - 1];

  const ua = req.headers.get("user-agent") ?? "";
  const isBot = BOT_UA.test(ua);
  const spaUrl = `${APP_ORIGIN}/p/${shareCode ?? ""}`;

  // Default fallback metadata
  let title = "Gridit - 공유된 프로젝트";
  let description = "참여자의 가용 시간을 모아 자동으로 일정을 배정합니다.";
  const image = `${APP_ORIGIN}/og-image.png`;

  if (shareCode && shareCode !== "share-preview") {
    try {
      const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      const { data } = await supabase.rpc("get_project_by_share_code", { _code: shareCode });
      const proj = Array.isArray(data) ? data[0] : data;
      if (proj?.name) {
        title = `${proj.name} · Gridit`;
        const desc = (proj.description ?? "").toString().trim();
        description = desc
          ? desc.slice(0, 150)
          : `'${proj.name}' 프로젝트의 가용 시간을 입력해 주세요.`;
      }
    } catch (e) {
      console.error("share-preview lookup failed", e);
    }
  }

  // Real users → instant 302 redirect to the SPA (no flash of raw HTML).
  // Bots → static HTML with project-specific OpenGraph tags for previews.
  if (!isBot) {
    return new Response(null, {
      status: 302,
      headers: {
        ...corsHeaders,
        location: spaUrl,
        "cache-control": "no-store",
      },
    });
  }

  const html = buildHtml({ title, description, url: spaUrl, image });

  return new Response(html, {
    status: 200,
    headers: {
      ...corsHeaders,
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
});
