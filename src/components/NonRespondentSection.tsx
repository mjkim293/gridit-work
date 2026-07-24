import { useState, useEffect, useMemo } from "react";
import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";

interface NonRespondentSectionProps {
  project: {
    id: string;
    survey_type: string;
    meeting_mode: string;
  };
  members: {user_id: string;display_name: string | null;}[];
  gridAvailability: {user_id: string;}[];
  refreshKey: number;
}

const NonRespondentSection = ({ project, members, gridAvailability, refreshKey }: NonRespondentSectionProps) => {
  const [respondentIds, setRespondentIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchRespondents = async () => {
      // Users who explicitly marked "no availability" count as respondents
      const { data: naData } = await supabase
        .from("project_no_availability")
        .select("user_id")
        .eq("project_id", project.id);
      const naIds = (naData || []).map((d: any) => d.user_id);

      if (project.survey_type === "long_term") {
        setLoading(true);
        const { data } = await supabase.
        from("weekly_availability").
        select("user_id").
        eq("project_id", project.id);
        const ids = new Set<string>((data || []).map((d) => d.user_id));
        naIds.forEach((id) => ids.add(id));
        setRespondentIds(ids);
        setLoading(false);
      } else if (project.survey_type === "meeting" && project.meeting_mode === "free") {
        setLoading(true);
        const { data } = await supabase.
        from("meeting_availability").
        select("user_id").
        eq("project_id", project.id);
        const ids = new Set<string>((data || []).map((d) => d.user_id));
        naIds.forEach((id) => ids.add(id));
        setRespondentIds(ids);
        setLoading(false);
      } else {
        const ids = new Set<string>(gridAvailability.map((a) => a.user_id));
        naIds.forEach((id) => ids.add(id));
        setRespondentIds(ids);
      }
    };
    fetchRespondents();
  }, [project.id, project.survey_type, project.meeting_mode, gridAvailability, refreshKey]);

  const nonRespondents = useMemo(() => {
    return members.filter((m) => !respondentIds.has(m.user_id));
  }, [members, respondentIds]);

  if (loading || nonRespondents.length === 0) return null;

  return (
    <div className="mb-6 px-1">
      <div className="flex items-center gap-1.5 mb-3">
        <span className="text-[11px] text-muted-foreground font-medium tracking-wide sm:text-sm">미응답</span>
        <span className="text-[11px] font-semibold text-destructive sm:text-sm">{nonRespondents.length}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {nonRespondents.map((m) =>
        <span
          key={m.user_id}
          className="px-3 py-1 text-[11px] font-medium rounded-full text-muted-foreground/60 border border-dashed border-muted-foreground/25 bg-transparent sm:text-sm">
          
            {m.display_name || "이름 없음"}
          </span>
        )}
      </div>
    </div>);

};

export default NonRespondentSection;