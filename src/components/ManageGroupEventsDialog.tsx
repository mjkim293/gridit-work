import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { Settings2, Pencil, Trash2, X, Check, MapPin, Clock } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";

interface GroupEvent {
  id: string;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  location: string | null;
  memo: string | null;
  category: string | null;
  created_by: string;
}

interface ManageGroupEventsDialogProps {
  groupId: string;
  isAdmin: boolean;
  onUpdated: () => void;
}

const formatDate = (d: string) => {
  try {
    return format(parseISO(d), "M/d (EEE)", { locale: ko });
  } catch {
    return d;
  }
};

const formatTime = (t: string) => t.slice(0, 5);

const ManageGroupEventsDialog = ({ groupId, isAdmin, onUpdated }: ManageGroupEventsDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<GroupEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ title: "", location: "", memo: "", category: "" });

  const fetchEvents = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("group_events")
      .select("id, title, date, start_time, end_time, location, memo, category, created_by")
      .eq("group_id", groupId)
      .order("date", { ascending: true })
      .order("start_time", { ascending: true });
    setEvents(data || []);
    setLoading(false);
  };

  useEffect(() => {
    if (open) fetchEvents();
  }, [open]);

  const canManage = (evt: GroupEvent) => isAdmin || evt.created_by === user?.id;

  const startEdit = (evt: GroupEvent) => {
    setEditingId(evt.id);
    setEditForm({
      title: evt.title,
      location: evt.location || "",
      memo: evt.memo || "",
      category: evt.category || "",
    });
  };

  const saveEdit = async () => {
    if (!editingId || !editForm.title.trim()) return;
    const { error } = await supabase
      .from("group_events")
      .update({
        title: editForm.title.trim(),
        location: editForm.location.trim() || null,
        memo: editForm.memo.trim() || null,
        category: editForm.category.trim() || "그룹 일정",
      })
      .eq("id", editingId);
    if (error) {
      toast({ title: "수정 실패", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "일정이 수정되었습니다" });
      setEditingId(null);
      fetchEvents();
      onUpdated();
    }
  };

  const deleteEvent = async (id: string) => {
    if (!confirm("이 일정을 삭제하시겠습니까?")) return;
    const { error } = await supabase.from("group_events").delete().eq("id", id);
    if (error) {
      toast({ title: "삭제 실패", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "일정이 삭제되었습니다" });
      fetchEvents();
      onUpdated();
    }
  };

  // Group events by category
  const eventsByCategory = events.reduce<Record<string, GroupEvent[]>>((acc, evt) => {
    const cat = evt.category || "그룹 일정";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(evt);
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1 text-xs px-2 sm:px-3">
          <Settings2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">일정관리</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">일정관리</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="text-center py-8 text-sm text-muted-foreground">로딩 중...</div>
        ) : events.length === 0 ? (
          <div className="text-center py-8 text-sm text-muted-foreground">등록된 일정이 없습니다</div>
        ) : (
          <div className="space-y-4 mt-2">
            {Object.entries(eventsByCategory).map(([category, catEvents]) => (
              <div key={category}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 rounded-full bg-muted-foreground" />
                  <span className="text-xs font-semibold text-foreground">{category}</span>
                  <span className="text-[10px] text-muted-foreground">{catEvents.length}개</span>
                </div>
                <div className="space-y-1.5">
                  {catEvents.map((evt) => (
                    <div key={evt.id} className="border rounded-lg p-2.5 bg-card">
                      {editingId === evt.id ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <Label className="text-[10px]">제목</Label>
                              <Input
                                value={editForm.title}
                                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                className="h-8 text-xs mt-0.5"
                              />
                            </div>
                            <div>
                              <Label className="text-[10px]">범주</Label>
                              <Input
                                value={editForm.category}
                                onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                                className="h-8 text-xs mt-0.5"
                                placeholder="그룹 일정"
                              />
                            </div>
                          </div>
                          <div>
                            <Label className="text-[10px]">장소</Label>
                            <Input
                              value={editForm.location}
                              onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                              className="h-8 text-xs mt-0.5"
                            />
                          </div>
                          <div>
                            <Label className="text-[10px]">메모</Label>
                            <Input
                              value={editForm.memo}
                              onChange={(e) => setEditForm({ ...editForm, memo: e.target.value })}
                              className="h-8 text-xs mt-0.5"
                            />
                          </div>
                          <div className="flex gap-1.5 justify-end">
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditingId(null)}>
                              <X className="h-3 w-3 mr-1" />취소
                            </Button>
                            <Button size="sm" className="h-7 px-2 text-xs" onClick={saveEdit}>
                              <Check className="h-3 w-3 mr-1" />저장
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-foreground truncate">{evt.title}</span>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                              <span>{formatDate(evt.date)}</span>
                              <span className="flex items-center gap-0.5">
                                <Clock className="h-2.5 w-2.5" />
                                {formatTime(evt.start_time)}-{formatTime(evt.end_time)}
                              </span>
                            </div>
                            {evt.location && (
                              <div className="flex items-center gap-0.5 mt-0.5 text-[11px] text-muted-foreground">
                                <MapPin className="h-2.5 w-2.5 shrink-0" />{evt.location}
                              </div>
                            )}
                            {evt.memo && (
                              <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{evt.memo}</div>
                            )}
                          </div>
                          {canManage(evt) && (
                            <div className="flex gap-0.5 shrink-0">
                              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => startEdit(evt)}>
                                <Pencil className="h-3 w-3 text-muted-foreground" />
                              </Button>
                              <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => deleteEvent(evt.id)}>
                                <Trash2 className="h-3 w-3 text-destructive" />
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ManageGroupEventsDialog;
