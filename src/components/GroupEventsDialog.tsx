import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { CalendarDays, CalendarIcon, Pencil, Trash2, X, Check, MapPin, Clock } from "lucide-react";
import { addDays, addWeeks, format, parseISO } from "date-fns";
import { ko } from "date-fns/locale";

const TIME_OPTIONS: string[] = [];
for (let h = 0; h < 24; h++) {
  for (const m of [0, 30]) {
    TIME_OPTIONS.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
}

const formatDateDisplay = (d: string) => {
  try { return format(parseISO(d), "M월 d일 (EEE)", { locale: ko }); } catch { return d; }
};
const formatDateValue = (d: Date) => format(d, "yyyy-MM-dd");
const formatTimeInput = (raw: string): string => {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
};
const formatDate = (d: string) => {
  try { return format(parseISO(d), "M/d (EEE)", { locale: ko }); } catch { return d; }
};
const formatTime = (t: string) => t.slice(0, 5);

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

interface GroupEventsDialogProps {
  groupId: string;
  isAdmin: boolean;
  onUpdated: () => void;
}

const GroupEventsDialog = ({ groupId, isAdmin, onUpdated }: GroupEventsDialogProps) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"add" | "manage">("add");

  // Add form state
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");
  const [memo, setMemo] = useState("");
  const [category, setCategory] = useState("");
  const [recurrence, setRecurrence] = useState("none");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [existingCategories, setExistingCategories] = useState<string[]>([]);
  const [showCategoryInput, setShowCategoryInput] = useState(false);

  // Manage state
  const [events, setEvents] = useState<GroupEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ title: "", date: "", startTime: "", endTime: "", location: "", memo: "", category: "" });

  useEffect(() => {
    if (!open) return;
    supabase.from("group_events").select("category").eq("group_id", groupId).then(({ data }) => {
      if (data) setExistingCategories([...new Set(data.map((d) => d.category).filter(Boolean))] as string[]);
    });
    fetchEvents();
  }, [open, groupId]);

  const fetchEvents = async () => {
    setLoadingEvents(true);
    const { data } = await supabase
      .from("group_events")
      .select("id, title, date, start_time, end_time, location, memo, category, created_by")
      .eq("group_id", groupId)
      .order("date").order("start_time");
    setEvents(data || []);
    setLoadingEvents(false);
  };

  const resetAdd = () => {
    setTitle(""); setDate(""); setStartTime(""); setEndTime("");
    setLocation(""); setMemo(""); setCategory("");
    setShowCategoryInput(false); setRecurrence("none"); setRecurrenceEndDate("");
  };

  const generateDates = (): string[] => {
    if (!date) return [];
    if (recurrence === "none") return [date];
    const start = parseISO(date);
    const end = recurrenceEndDate ? parseISO(recurrenceEndDate) : addWeeks(start, 12);
    const dates: string[] = [];
    let current = start;
    while (current <= end) {
      dates.push(format(current, "yyyy-MM-dd"));
      if (recurrence === "weekly") current = addWeeks(current, 1);
      else if (recurrence === "biweekly") current = addWeeks(current, 2);
      else if (recurrence === "daily") current = addDays(current, 1);
      else break;
    }
    return dates;
  };

  const handleSubmit = async () => {
    if (!user || !title.trim() || !date) {
      toast({ title: "제목과 날짜를 입력해 주세요", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const dates = generateDates();
      const rows = dates.map((d) => ({
        group_id: groupId, created_by: user.id, title: title.trim(), date: d,
        start_time: startTime || "00:00", end_time: endTime || startTime || "00:00",
        location: location.trim() || null, memo: memo.trim() || null,
        category: category.trim() || "그룹 일정", recurrence,
        recurrence_end_date: recurrence !== "none" && recurrenceEndDate ? recurrenceEndDate : null,
      }));
      const { error } = await supabase.from("group_events").insert(rows as any);
      if (error) throw error;
      toast({ title: `${dates.length}개 일정이 추가되었습니다` });
      resetAdd();
      fetchEvents();
      onUpdated();
    } catch (e: any) {
      toast({ title: "오류", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const canManage = (evt: GroupEvent) => isAdmin || evt.created_by === user?.id;

  const startEdit = (evt: GroupEvent) => {
    setEditingId(evt.id);
    setEditForm({
      title: evt.title, date: evt.date,
      startTime: formatTime(evt.start_time), endTime: formatTime(evt.end_time),
      location: evt.location || "", memo: evt.memo || "", category: evt.category || "",
    });
  };

  const saveEdit = async () => {
    if (!editingId || !editForm.title.trim() || !editForm.date) return;
    const { error } = await supabase.from("group_events").update({
      title: editForm.title.trim(), date: editForm.date,
      start_time: editForm.startTime || "00:00", end_time: editForm.endTime || editForm.startTime || "00:00",
      location: editForm.location.trim() || null,
      memo: editForm.memo.trim() || null, category: editForm.category.trim() || "그룹 일정",
    }).eq("id", editingId);
    if (error) { toast({ title: "수정 실패", description: error.message, variant: "destructive" }); }
    else { toast({ title: "일정이 수정되었습니다" }); setEditingId(null); fetchEvents(); onUpdated(); }
  };

  const deleteEvent = async (id: string) => {
    if (!confirm("이 일정을 삭제하시겠습니까?")) return;
    const { error } = await supabase.from("group_events").delete().eq("id", id);
    if (error) { toast({ title: "삭제 실패", description: error.message, variant: "destructive" }); }
    else { toast({ title: "일정이 삭제되었습니다" }); fetchEvents(); onUpdated(); }
  };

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
          <CalendarDays className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">일정</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">그룹 일정</DialogTitle>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex items-center bg-muted/50 rounded-md p-0.5 mb-3">
          <button
            onClick={() => setTab("add")}
            className={cn(
              "flex-1 text-xs font-medium px-3 py-1.5 rounded transition-colors",
              tab === "add" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}>
            일정 추가
          </button>
          <button
            onClick={() => setTab("manage")}
            className={cn(
              "flex-1 text-xs font-medium px-3 py-1.5 rounded transition-colors",
              tab === "manage" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}>
            일정 관리 {events.length > 0 && <span className="text-muted-foreground ml-1">({events.length})</span>}
          </button>
        </div>

        {tab === "add" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">제목 *</Label>
                <Input placeholder="일정 제목" value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 text-sm mt-1" />
              </div>
              <div>
                <Label className="text-xs">범주</Label>
                {showCategoryInput ? (
                  <div className="flex gap-1 mt-1">
                    <Input placeholder="새 범주 입력" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 text-sm" autoFocus />
                    <Button type="button" variant="ghost" size="sm" className="h-9 px-2 text-xs shrink-0" onClick={() => { setShowCategoryInput(false); setCategory(""); }}>목록</Button>
                  </div>
                ) : (
                  <Select value={category} onValueChange={(v) => { if (v === "__new__") { setShowCategoryInput(true); setCategory(""); } else setCategory(v); }}>
                    <SelectTrigger className="h-9 text-sm mt-1"><SelectValue placeholder="그룹 일정" /></SelectTrigger>
                    <SelectContent>
                      {existingCategories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      <SelectItem value="__new__">+ 새 범주 입력</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">날짜 *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full h-9 text-sm mt-1 justify-start text-left font-normal", !date && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-3.5 w-3.5" />{date ? formatDateDisplay(date) : "날짜 선택"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={date ? parseISO(date) : undefined} onSelect={(d) => d && setDate(formatDateValue(d))} initialFocus className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
              </div>
              <div>
                <Label className="text-xs">반복</Label>
                <Select value={recurrence} onValueChange={setRecurrence}>
                  <SelectTrigger className="h-9 text-sm mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">반복 없음</SelectItem>
                    <SelectItem value="daily">매일</SelectItem>
                    <SelectItem value="weekly">매주</SelectItem>
                    <SelectItem value="biweekly">격주</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {recurrence !== "none" && (
              <div>
                <Label className="text-xs">반복 종료일</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full h-9 text-sm mt-1 justify-start text-left font-normal", !recurrenceEndDate && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-3.5 w-3.5" />{recurrenceEndDate ? formatDateDisplay(recurrenceEndDate) : "미입력 시 12주"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={recurrenceEndDate ? parseISO(recurrenceEndDate) : undefined} onSelect={(d) => d && setRecurrenceEndDate(formatDateValue(d))} initialFocus className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">시작 시간</Label>
                <Input type="text" inputMode="numeric" value={startTime} onChange={(e) => setStartTime(formatTimeInput(e.target.value))} placeholder="14:00" maxLength={5} className="h-9 text-sm mt-1" />
              </div>
              <div>
                <Label className="text-xs">종료 시간</Label>
                <Input type="text" inputMode="numeric" value={endTime} onChange={(e) => setEndTime(formatTimeInput(e.target.value))} placeholder="15:00" maxLength={5} className="h-9 text-sm mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs">장소</Label>
              <Input placeholder="장소 입력" value={location} onChange={(e) => setLocation(e.target.value)} className="h-9 text-sm mt-1" />
            </div>
            <div>
              <Label className="text-xs">메모</Label>
              <Textarea placeholder="간단한 메모" value={memo} onChange={(e) => setMemo(e.target.value)} className="text-sm mt-1 min-h-[60px]" />
            </div>
            <Button onClick={handleSubmit} disabled={saving} className="w-full h-9 text-sm">
              {saving ? "추가 중..." : "일정 추가"}
            </Button>
          </div>
        ) : (
          <>
            {loadingEvents ? (
              <div className="text-center py-8 text-sm text-muted-foreground">로딩 중...</div>
            ) : events.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">등록된 일정이 없습니다</div>
            ) : (
              <div className="space-y-4">
                {Object.entries(eventsByCategory).map(([cat, catEvents]) => (
                  <div key={cat}>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-2 h-2 rounded-full bg-muted-foreground" />
                      <span className="text-xs font-semibold text-foreground">{cat}</span>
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
                                  <Input value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="h-8 text-xs mt-0.5" />
                                </div>
                                <div>
                                  <Label className="text-[10px]">범주</Label>
                                  <Input value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} className="h-8 text-xs mt-0.5" placeholder="그룹 일정" />
                                </div>
                              </div>
                              <div>
                                <Label className="text-[10px]">날짜</Label>
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button variant="outline" className={cn("w-full h-8 text-xs mt-0.5 justify-start text-left font-normal", !editForm.date && "text-muted-foreground")}>
                                      <CalendarIcon className="mr-2 h-3 w-3" />{editForm.date ? formatDateDisplay(editForm.date) : "날짜 선택"}
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="single" selected={editForm.date ? parseISO(editForm.date) : undefined} onSelect={(d) => d && setEditForm({ ...editForm, date: formatDateValue(d) })} initialFocus className={cn("p-3 pointer-events-auto")} />
                                  </PopoverContent>
                                </Popover>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <Label className="text-[10px]">시작 시간</Label>
                                  <Input type="text" inputMode="numeric" value={editForm.startTime} onChange={(e) => setEditForm({ ...editForm, startTime: formatTimeInput(e.target.value) })} placeholder="14:00" maxLength={5} className="h-8 text-xs mt-0.5" />
                                </div>
                                <div>
                                  <Label className="text-[10px]">종료 시간</Label>
                                  <Input type="text" inputMode="numeric" value={editForm.endTime} onChange={(e) => setEditForm({ ...editForm, endTime: formatTimeInput(e.target.value) })} placeholder="15:00" maxLength={5} className="h-8 text-xs mt-0.5" />
                                </div>
                              </div>
                              <div>
                                <Label className="text-[10px]">장소</Label>
                                <Input value={editForm.location} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} className="h-8 text-xs mt-0.5" />
                              </div>
                              <div>
                                <Label className="text-[10px]">메모</Label>
                                <Input value={editForm.memo} onChange={(e) => setEditForm({ ...editForm, memo: e.target.value })} className="h-8 text-xs mt-0.5" />
                              </div>
                              <div className="flex gap-1.5 justify-end">
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditingId(null)}><X className="h-3 w-3 mr-1" />취소</Button>
                                <Button size="sm" className="h-7 px-2 text-xs" onClick={saveEdit}><Check className="h-3 w-3 mr-1" />저장</Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <span className="text-xs font-semibold text-foreground truncate">{evt.title}</span>
                                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                                  <span>{formatDate(evt.date)}</span>
                                  <span className="flex items-center gap-0.5"><Clock className="h-2.5 w-2.5" />{formatTime(evt.start_time)}-{formatTime(evt.end_time)}</span>
                                </div>
                                {evt.location && <div className="flex items-center gap-0.5 mt-0.5 text-[11px] text-muted-foreground"><MapPin className="h-2.5 w-2.5 shrink-0" />{evt.location}</div>}
                                {evt.memo && <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{evt.memo}</div>}
                              </div>
                              {canManage(evt) && (
                                <div className="flex gap-0.5 shrink-0">
                                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => startEdit(evt)}><Pencil className="h-3 w-3 text-muted-foreground" /></Button>
                                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => deleteEvent(evt.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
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
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default GroupEventsDialog;
