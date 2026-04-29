// Parse natural language Korean schedule input into time slots using Lovable AI
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { input, referenceDate } = await req.json();
    if (!input || typeof input !== "string" || input.trim().length === 0) {
      return new Response(JSON.stringify({ error: "input is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (input.length > 1000) {
      return new Response(JSON.stringify({ error: "input too long (max 1000 chars)" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const today = referenceDate || new Date().toISOString().slice(0, 10);
    // Korean day names: 일=Sunday(0), 월=1, 화=2, 수=3, 목=4, 금=5, 토=6
    const todayDate = new Date(today + "T00:00:00");
    const dayNames = ["일", "월", "화", "수", "목", "금", "토"];
    const todayDayName = dayNames[todayDate.getDay()];

    const systemPrompt = `당신은 한국어 일정 표현을 구조화된 시간 슬롯으로 변환하는 도우미입니다.

오늘 날짜는 ${today} (${todayDayName}요일)입니다.

규칙:
- 사용자의 자연어 입력을 분석하여 날짜별 시간대 목록을 생성합니다.
- 날짜는 YYYY-MM-DD 형식, 시간은 HH:MM 형식 (24시간제).
- "다음주 월요일" = 오늘 이후 가장 가까운 월요일이 이번주이면 그 다음주 월요일.
- "오후 2시" = 14:00, "오전 9시" = 09:00, "저녁 7시" = 19:00.
- "2-4시" 처럼 시간 범위를 입력하면 시작/종료 시간으로 구분.
- 같은 날짜에 여러 시간대가 있으면 각각 별도 슬롯으로.
- 여러 요일에 동일한 시간대를 적용하라고 하면 모든 요일에 슬롯 생성.
- 날짜를 특정할 수 없으면 빈 배열 반환.
- 추측하지 말고 명확한 정보만 사용.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: input },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "create_time_slots",
              description: "생성할 시간 슬롯 목록을 반환합니다.",
              parameters: {
                type: "object",
                properties: {
                  slots: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        date: { type: "string", description: "YYYY-MM-DD 형식의 날짜" },
                        start_time: { type: "string", description: "HH:MM 형식의 시작 시간" },
                        end_time: { type: "string", description: "HH:MM 형식의 종료 시간" },
                      },
                      required: ["date", "start_time", "end_time"],
                      additionalProperties: false,
                    },
                  },
                  notes: {
                    type: "string",
                    description: "사용자에게 보여줄 짧은 안내 (선택사항)",
                  },
                },
                required: ["slots"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "create_time_slots" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "요청이 많아요. 잠시 후 다시 시도해주세요." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI 사용 크레딧이 부족해요. 워크스페이스 설정에서 충전해주세요." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: "AI 호출 실패" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) {
      return new Response(JSON.stringify({ slots: [], notes: "이해하지 못했어요. 더 구체적으로 입력해주세요." }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const args = JSON.parse(toolCall.function.arguments);

    // Validate
    const slots = (args.slots || []).filter((s: any) => {
      return (
        typeof s.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
        typeof s.start_time === "string" &&
        /^\d{2}:\d{2}$/.test(s.start_time) &&
        typeof s.end_time === "string" &&
        /^\d{2}:\d{2}$/.test(s.end_time) &&
        s.start_time < s.end_time
      );
    });

    return new Response(JSON.stringify({ slots, notes: args.notes || null }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("parse-slots error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
