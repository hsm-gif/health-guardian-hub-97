import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  Activity,
  ClipboardList,
  Stethoscope,
  Thermometer,
  CheckCircle2,
  Send,
  Globe2,
  ShieldCheck,
  EyeOff,
  Loader2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/social")({
  component: SocialFeedPage,
});

type Audience = "public" | "doctors_only" | "care_team";

type Post = {
  id: string;
  author_id: string;
  content: string;
  audience: Audience;
  is_anonymous: boolean;
  sick_severity: number;
  treated: boolean;
  treated_by: string | null;
  treated_at: string | null;
  tags: string[];
  parent_id: string | null;
  created_at: string;
};

type Reaction = {
  post_id: string;
  user_id: string;
  reaction: "pulse" | "refer" | "opinion" | "sick" | "treated";
};

const REACTIONS = [
  { key: "pulse", icon: Activity, color: "text-rose-500", label: "Pulse" },
  { key: "refer", icon: ClipboardList, color: "text-blue-500", label: "Refer" },
  { key: "opinion", icon: Stethoscope, color: "text-teal-500", label: "2nd Opinion" },
  { key: "sick", icon: Thermometer, color: "text-amber-500", label: "Sick" },
  { key: "treated", icon: CheckCircle2, color: "text-emerald-500", label: "Treated" },
] as const;

function SocialFeedPage() {
  const { lang } = useI18n();
  const { user, roles } = useAuth();
  const qc = useQueryClient();
  const isDoctor = roles.includes("doctor") || roles.includes("clinic_admin");

  const [content, setContent] = useState("");
  const [audience, setAudience] = useState<Audience>("public");
  const [anonymous, setAnonymous] = useState(false);
  const [sickSeverity, setSickSeverity] = useState(0);

  const postsQuery = useQuery({
    queryKey: ["social_posts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_posts")
        .select("*")
        .is("parent_id", null)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Post[];
    },
  });

  const postIds = useMemo(
    () => (postsQuery.data ?? []).map((p) => p.id),
    [postsQuery.data],
  );

  const reactionsQuery = useQuery({
    queryKey: ["post_reactions", postIds],
    enabled: postIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("post_reactions")
        .select("post_id, user_id, reaction")
        .in("post_id", postIds);
      if (error) throw error;
      return (data ?? []) as Reaction[];
    },
  });

  const authorIds = useMemo(
    () => Array.from(new Set((postsQuery.data ?? []).map((p) => p.author_id))),
    [postsQuery.data],
  );

  const profilesQuery = useQuery({
    queryKey: ["social_profiles", authorIds],
    enabled: authorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, specialty")
        .in("id", authorIds);
      if (error) throw error;
      const map: Record<string, { full_name: string | null; specialty: string | null }> = {};
      for (const p of data ?? []) map[p.id] = { full_name: p.full_name, specialty: p.specialty };
      return map;
    },
  });

  const createPost = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not signed in");
      const trimmed = content.trim();
      if (!trimmed) throw new Error("Empty");
      const { error } = await supabase.from("social_posts").insert({
        author_id: user.id,
        content: trimmed,
        audience,
        is_anonymous: anonymous,
        sick_severity: sickSeverity,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setContent("");
      setSickSeverity(0);
      qc.invalidateQueries({ queryKey: ["social_posts"] });
      toast.success(lang === "ar" ? "تم النشر" : "Posted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleReaction = useMutation({
    mutationFn: async ({
      postId,
      reaction,
      active,
    }: {
      postId: string;
      reaction: Reaction["reaction"];
      active: boolean;
    }) => {
      if (!user) throw new Error("Not signed in");
      if (active) {
        const { error } = await supabase
          .from("post_reactions")
          .delete()
          .eq("post_id", postId)
          .eq("user_id", user.id)
          .eq("reaction", reaction);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("post_reactions")
          .insert({ post_id: postId, user_id: user.id, reaction });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["post_reactions"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const markTreated = useMutation({
    mutationFn: async (postId: string) => {
      if (!user) throw new Error("Not signed in");
      const { error } = await supabase
        .from("social_posts")
        .update({ treated: true, treated_by: user.id, treated_at: new Date().toISOString() })
        .eq("id", postId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["social_posts"] });
      toast.success(lang === "ar" ? "تم وضع علامة شُفي" : "Marked as treated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reactionsByPost = useMemo(() => {
    const map: Record<string, Reaction[]> = {};
    for (const r of reactionsQuery.data ?? []) {
      (map[r.post_id] ||= []).push(r);
    }
    return map;
  }, [reactionsQuery.data]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Composer */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              lang === "ar"
                ? "ما الذي تشعر به اليوم؟ شارك حالتك أو نصيحتك الطبية..."
                : "How are you feeling today? Share a case, tip, or question..."
            }
            maxLength={1000}
            rows={3}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
              <SelectTrigger className="h-8 w-auto gap-1 border-dashed text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="public">
                  <span className="flex items-center gap-2"><Globe2 className="h-3.5 w-3.5" /> Public</span>
                </SelectItem>
                <SelectItem value="doctors_only">
                  <span className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5" /> Doctors only</span>
                </SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2">
              <Switch id="anon" checked={anonymous} onCheckedChange={setAnonymous} />
              <Label htmlFor="anon" className="flex items-center gap-1 text-xs">
                <EyeOff className="h-3.5 w-3.5" /> {lang === "ar" ? "مجهول" : "Anonymous"}
              </Label>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-xs text-muted-foreground">
                {lang === "ar" ? "شدة المرض" : "Sick"}:
              </span>
              {[0, 1, 2, 3].map((s) => (
                <button
                  key={s}
                  onClick={() => setSickSeverity(s)}
                  className={cn(
                    "h-6 w-6 rounded-full border text-xs",
                    sickSeverity === s
                      ? s === 0
                        ? "bg-muted"
                        : s === 1
                          ? "bg-yellow-200"
                          : s === 2
                            ? "bg-orange-300"
                            : "bg-red-400 text-white"
                      : "bg-background",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>

            <span className="ml-auto text-xs text-muted-foreground">
              {content.length}/1000
            </span>
            <Button
              size="sm"
              onClick={() => createPost.mutate()}
              disabled={!content.trim() || createPost.isPending}
            >
              {createPost.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {lang === "ar" ? "نشر" : "Post"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Feed */}
      {postsQuery.isLoading && (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      )}

      {(postsQuery.data ?? []).map((post) => {
        const profile = profilesQuery.data?.[post.author_id];
        const displayName = post.is_anonymous
          ? lang === "ar"
            ? "مريض مجهول"
            : "Anonymous patient"
          : profile?.full_name || "Member";
        const initials = displayName
          .split(" ")
          .map((s) => s[0])
          .join("")
          .slice(0, 2)
          .toUpperCase();
        const reactions = reactionsByPost[post.id] ?? [];

        return (
          <Card key={post.id} className={cn(post.treated && "border-emerald-500/50")}>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{displayName}</span>
                    {profile?.specialty && !post.is_anonymous && (
                      <Badge variant="secondary" className="text-xs">
                        {profile.specialty}
                      </Badge>
                    )}
                    {post.audience === "doctors_only" && (
                      <Badge variant="outline" className="gap-1 text-xs">
                        <ShieldCheck className="h-3 w-3" /> Doctors
                      </Badge>
                    )}
                    {post.sick_severity > 0 && (
                      <Badge
                        className={cn(
                          "gap-1 text-xs",
                          post.sick_severity === 1 && "bg-yellow-500",
                          post.sick_severity === 2 && "bg-orange-500",
                          post.sick_severity === 3 && "bg-red-600",
                        )}
                      >
                        <Thermometer className="h-3 w-3" /> Sick · {post.sick_severity}
                      </Badge>
                    )}
                    {post.treated && (
                      <Badge className="gap-1 bg-emerald-600 text-xs">
                        <CheckCircle2 className="h-3 w-3" /> Treated
                      </Badge>
                    )}
                    <span className="ms-auto text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{post.content}</p>
                </div>
              </div>

              {/* Reaction bar */}
              <div className="flex flex-wrap items-center gap-1 border-t pt-3">
                {REACTIONS.map(({ key, icon: Icon, color, label }) => {
                  const count = reactions.filter((r) => r.reaction === key).length;
                  const active = reactions.some(
                    (r) => r.reaction === key && r.user_id === user?.id,
                  );
                  return (
                    <button
                      key={key}
                      onClick={() =>
                        toggleReaction.mutate({ postId: post.id, reaction: key, active })
                      }
                      className={cn(
                        "group flex items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors hover:bg-accent",
                        active && "bg-accent",
                      )}
                      title={label}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 transition-transform group-hover:scale-110",
                          active ? color : "text-muted-foreground",
                        )}
                      />
                      {count > 0 && <span className="tabular-nums">{count}</span>}
                    </button>
                  );
                })}
                {isDoctor && !post.treated && post.sick_severity > 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ms-auto h-7 text-xs text-emerald-600 hover:text-emerald-700"
                    onClick={() => markTreated.mutate(post.id)}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Mark treated
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}

      {!postsQuery.isLoading && (postsQuery.data ?? []).length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {lang === "ar" ? "لا توجد منشورات بعد." : "No posts yet — be the first."}
        </p>
      )}
    </div>
  );
}
