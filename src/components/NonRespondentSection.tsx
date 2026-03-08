import { useState, useEffect, useMemo } from "react";
import { AlertCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";

interface NonRespondentSectionProps {
  project: {
    id: string;
    survey_type: string;
    meeting_mode: string;
  };
  members: { user_id: string; display_name: string | null }[];
  gridAvailability: { user_id: string }[];
  refreshKey: number;
}

const NonRespondentSection = ({ project, members, gridAvailability, refreshKey }: NonRespondentSectionProps) => {
  const [respondentIds, setRespondentIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  // For regular/meeting-vote: use gridAvailability directly
  // For meeting-free: check meeting_availability table
  // For long_term: check weekly_availability table
  useEffect(() => {
    const fetchRespondents = async () => {
      if (project.survey_type === "long_term") {
        setLoading(true);
        const { data } = await supabase
          .from("weekly_availability")
          .select("user_id")
          .eq("project_id", project.id);
        const ids = new Set((data || []).map((d) => d.user_id));
        setRespondentIds(ids);
        setLoading(false);
      } else if (project.survey_type === "meeting" && project.meeting_mode === "free") {
        setLoading(true);
        const { data } = await supabase
          .from("meeting_availability")
          .select("user_id")
          .eq("project_id", project.id);
        const ids = new Set((data || []).map((d) => d.user_id));
        setRespondentIds(ids);
        setLoading(false);
      } else {
        // Use gridAvailability passed from parent
        const ids = new Set(gridAvailability.map((a) => a.user_id));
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
    <Card className="p-4 border border-destructive/20 bg-destructive/5 mb-6">
      <div className="flex items-center gap-2 mb-2">
        <AlertCircle className="h-4 w-4 text-destructive" />
        <h4 className="text-sm font-semibold text-foreground">
          미응답자 ({nonRespondents.length}명)
        </h4>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {nonRespondents.map((m) => (
          <span
            key={m.user_id}
            className="px-2.5 py-1 text-xs font-medium rounded-full bg-destructive/10 text-destructive border border-destructive/20"
          >
            {m.display_name || "이름 없음"}
          </span>
        ))}
      </div>
    </Card>
  );
};

export default NonRespondentSection;
