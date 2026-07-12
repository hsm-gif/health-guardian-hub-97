import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, useRef } from "react";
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
  ImagePlus,
  X,
  MessageCircle,
  Search,
  MapPin,
  Package,
  Users,
  Sparkles,
  BarChart3,
  Share2,
} from "lucide-react";
import { PollBlock } from "@/components/social/PollBlock";
import { PollComposer } from "@/components/social/PollComposer";
import { AdSlot } from "@/components/ads/AdSlot";
import { SponsorPostDialog } from "@/components/ads/SponsorPostDialog";
import React from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/social/")({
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
  image_url: string | null;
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

async function uploadImage(userId: string, file: File): Promise<string> {
  const ext = file.name.split(".").pop() || "jpg";
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from("social-media").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from("social-media").getPublicUrl(path);
  return data.publicUrl;
}

function SocialFeedPage() {
  const { lang } = useI18n();
  const { user, roles } = useAuth();
  const qc = useQueryClient();
  const isDoctor = roles.includes("doctor") || roles.includes("clinic_admin");

  const [content, setContent] = useState("");
  const [audience, setAudience] = useState<Audience>("public");
  const [anonymous, setAnonymous] = useState(false);
  const [sickSeverity, setSickSeverity] = useState(0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [sponsorPostId, setSponsorPostId] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const canSponsor = roles.some((r) => ["doctor", "clinic_admin", "lab_technician", "supplier"].includes(r));
  const canPoll = roles.some((r) => ["doctor", "clinic_admin", "lab_technician", "supplier", "platform_admin"].includes(r));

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

  const pollsIndexQuery = useQuery({
    queryKey: ["posts_with_polls_v2", postIds],
    enabled: postIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_post_polls")
        .select("post_id")
        .in("post_id", postIds);
      if (error) throw error;
      return (data ?? []).map((r: { post_id: string }) => r.post_id);
    },
  });

  const commentsQuery = useQuery({
    queryKey: ["social_comments", postIds],
    enabled: postIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_posts")
        .select("*")
        .in("parent_id", postIds)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Post[];
    },
  });

  const allAuthorIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of postsQuery.data ?? []) set.add(p.author_id);
    for (const c of commentsQuery.data ?? []) set.add(c.author_id);
    return Array.from(set);
  }, [postsQuery.data, commentsQuery.data]);

  const profilesQuery = useQuery({
    queryKey: ["social_profiles", allAuthorIds],
    enabled: allAuthorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, specialty, verified_badge")
        .in("id", allAuthorIds);
      if (error) throw error;
      const map: Record<string, { full_name: string | null; specialty: string | null; verified_badge: boolean | null }> = {};
      for (const p of data ?? []) map[p.id] = { full_name: p.full_name, specialty: p.specialty, verified_badge: p.verified_badge };
      return map;
    },
  });

  const onPickImage = (file: File | null) => {
    if (!file) {
      setImageFile(null);
      setImagePreview(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error(lang === "ar" ? "يجب أن تكون صورة" : "Must be an image");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(lang === "ar" ? "الحد الأقصى 5 ميجا" : "Max size 5MB");
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const createPost = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not signed in");
      const trimmed = content.trim();
      if (!trimmed && !imageFile) throw new Error("Empty");
      let image_url: string | null = null;
      if (imageFile) image_url = await uploadImage(user.id, imageFile);
      const { error } = await supabase.from("social_posts").insert({
        author_id: user.id,
        content: trimmed,
        audience,
        is_anonymous: anonymous,
        sick_severity: sickSeverity,
        image_url,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setContent("");
      setSickSeverity(0);
      setImageFile(null);
      setImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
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

  const addComment = useMutation({
    mutationFn: async ({ postId, text }: { postId: string; text: string }) => {
      if (!user) throw new Error("Not signed in");
      const trimmed = text.trim();
      if (!trimmed) throw new Error("Empty");
      const { error } = await supabase.from("social_posts").insert({
        author_id: user.id,
        content: trimmed,
        audience: "public",
        is_anonymous: false,
        sick_severity: 0,
        parent_id: postId,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["social_comments"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const reactionsByPost = useMemo(() => {
    const map: Record<string, Reaction[]> = {};
    for (const r of reactionsQuery.data ?? []) {
      (map[r.post_id] ||= []).push(r);
    }
    return map;
  }, [reactionsQuery.data]);

  const commentsByPost = useMemo(() => {
    const map: Record<string, Post[]> = {};
    for (const c of commentsQuery.data ?? []) {
      if (c.parent_id) (map[c.parent_id] ||= []).push(c);
    }
    return map;
  }, [commentsQuery.data]);

  return (
    <div className="mx-auto flex w-full max-w-6xl gap-6">
      <div className="flex-1 min-w-0 space-y-4">

      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild variant="outline" size="sm">
          <Link to="/reels"><Activity className="h-4 w-4" /> {lang === "ar" ? "الفيديوهات" : "Reels"}</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/live"><Sparkles className="h-4 w-4 text-red-500" /> {lang === "ar" ? "البث المباشر" : "Live"}</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/social/groups"><Users className="h-4 w-4" /> {lang === "ar" ? "المجموعات" : "Groupes"}</Link>
        </Button>
      </div>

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

          {imagePreview && (
            <div className="relative inline-block">
              <img
                src={imagePreview}
                alt="preview"
                className="max-h-64 rounded-lg border"
              />
              <button
                type="button"
                onClick={() => onPickImage(null)}
                className="absolute right-2 top-2 rounded-full bg-background/90 p-1 shadow"
                aria-label="remove"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onPickImage(e.target.files?.[0] ?? null)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="h-4 w-4" />
              {lang === "ar" ? "صورة" : "Image"}
            </Button>

            {canPoll && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPollOpen(true)}
              >
                <BarChart3 className="h-4 w-4" />
                Sondage
              </Button>
            )}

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
              disabled={(!content.trim() && !imageFile) || createPost.isPending}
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
        const comments = commentsByPost[post.id] ?? [];
        const showComments = openComments[post.id];

        return (
          <Card key={post.id} id={`post-${post.id}`} className={cn("scroll-mt-20", post.treated && "border-emerald-500/50")}>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-start gap-3">
                <Avatar className="h-10 w-10">
                  <AvatarFallback>{initials}</AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      {displayName}
                      {!post.is_anonymous && <VerifiedBadge verified={profile?.verified_badge} size={14} />}
                    </span>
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
                  {post.content && (
                    <p className="mt-2 whitespace-pre-wrap text-sm">{post.content}</p>
                  )}
                  {post.image_url && (
                    <a
                      href={post.image_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 block"
                    >
                      <img
                        src={post.image_url}
                        alt="post"
                        className="max-h-96 w-full rounded-lg border object-cover"
                        loading="lazy"
                      />
                    </a>
                  )}
                  {Array.isArray(pollsIndexQuery.data) && pollsIndexQuery.data.includes(post.id) && <PollBlock postId={post.id} />}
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

                <button
                  onClick={() =>
                    setOpenComments((o) => ({ ...o, [post.id]: !o[post.id] }))
                  }
                  className="flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent"
                >
                  <MessageCircle className="h-4 w-4" />
                  {comments.length > 0 && (
                    <span className="tabular-nums">{comments.length}</span>
                  )}
                </button>

                <button
                  onClick={() => {
                    const url = `${window.location.origin}/u/${post.author_id}#post-${post.id}`;
                    if (navigator.share) {
                      navigator.share({ url, title: "Publication" }).catch(() => undefined);
                    } else {
                      navigator.clipboard.writeText(url);
                      toast.success(lang === "ar" ? "تم نسخ الرابط" : "Lien copié");
                    }
                  }}
                  className="flex items-center gap-1 rounded-full px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent"
                  title="Partager"
                >
                  <Share2 className="h-4 w-4" />
                </button>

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
                {canSponsor && user && post.author_id === user.id && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className={cn("h-7 text-xs text-primary", !(isDoctor && !post.treated && post.sick_severity > 0) && "ms-auto")}
                    onClick={() => setSponsorPostId(post.id)}
                  >
                    <Sparkles className="h-4 w-4" /> Sponsoriser
                  </Button>
                )}
              </div>

              {/* Comments */}
              {showComments && (
                <div className="space-y-3 border-t pt-3">
                  {comments.map((c) => {
                    const cp = profilesQuery.data?.[c.author_id];
                    const cname = cp?.full_name || "Member";
                    const cinit = cname
                      .split(" ")
                      .map((s) => s[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <div key={c.id} className="flex items-start gap-2">
                        <Avatar className="h-7 w-7">
                          <AvatarFallback className="text-xs">{cinit}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 rounded-lg bg-muted px-3 py-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              {cname}
                              <VerifiedBadge verified={cp?.verified_badge} size={12} />
                            </span>
                            <span className="text-muted-foreground">
                              {formatDistanceToNow(new Date(c.created_at), {
                                addSuffix: true,
                              })}
                            </span>
                          </div>
                          <p className="mt-0.5 whitespace-pre-wrap text-sm">{c.content}</p>
                        </div>
                      </div>
                    );
                  })}
                  <CommentComposer
                    onSubmit={(text) =>
                      addComment.mutate(
                        { postId: post.id, text },
                        { onSuccess: () => undefined },
                      )
                    }
                    pending={addComment.isPending}
                    placeholder={
                      lang === "ar" ? "اكتب تعليقاً..." : "Write a comment..."
                    }
                  />
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {!postsQuery.isLoading && (postsQuery.data ?? []).length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {lang === "ar" ? "لا توجد منشورات بعد." : "No posts yet — be the first."}
        </p>
      )}
      <AdSlot surface="feed" count={1} className="my-4" />
      </div>
      <DirectorySidebar />
      <SponsorPostDialog
        open={!!sponsorPostId}
        onOpenChange={(v) => !v && setSponsorPostId(null)}
        postId={sponsorPostId ?? ""}
      />
      <PollComposer open={pollOpen} onOpenChange={setPollOpen} />
    </div>
  );
}

function DirectorySidebar() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [tab, setTab] = useState<"doctors" | "providers">("doctors");
  const [q, setQ] = useState("");

  const directoryQuery = useQuery({
    queryKey: ["directory", tab],
    queryFn: async () => {
      // Doctors = users with role doctor or clinic_admin
      // Providers = users with role lab_technician or supplier
      const targetRoles =
        tab === "doctors" ? ["doctor", "clinic_admin"] : ["lab_technician", "supplier"];
      const { data: roleRows, error: e1 } = await supabase
        .from("user_roles")
        .select("user_id, role")
        .in("role", targetRoles as never);
      if (e1) throw e1;
      const ids = Array.from(new Set((roleRows ?? []).map((r) => r.user_id)));
      if (ids.length === 0) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, full_name, avatar_url, specialty, region, specialties, products, verified_badge",
        )
        .in("id", ids)
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const filtered = useMemo(() => {
    const list = directoryQuery.data ?? [];
    const needle = q.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((p) => {
      const hay = [
        p.full_name,
        p.specialty,
        p.region,
        ...(p.specialties ?? []),
        ...(p.products ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [directoryQuery.data, q]);

  return (
    <aside className="hidden lg:block w-72 shrink-0">
      <div className="sticky top-4 space-y-3">
        <Card>
          <CardContent className="space-y-3 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4 text-primary" />
              {ar ? "الدليل الطبي" : "Medical directory"}
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-xs">
              <button
                onClick={() => setTab("doctors")}
                className={cn(
                  "rounded-md py-1.5 transition-colors",
                  tab === "doctors" ? "bg-background shadow-sm font-medium" : "text-muted-foreground",
                )}
              >
                <Stethoscope className="me-1 inline h-3.5 w-3.5" />
                {ar ? "أطباء" : "Doctors"}
              </button>
              <button
                onClick={() => setTab("providers")}
                className={cn(
                  "rounded-md py-1.5 transition-colors",
                  tab === "providers" ? "bg-background shadow-sm font-medium" : "text-muted-foreground",
                )}
              >
                <Package className="me-1 inline h-3.5 w-3.5" />
                {ar ? "موردون" : "Providers"}
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute start-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={
                  tab === "doctors"
                    ? ar
                      ? "بحث بالتخصص أو المنطقة..."
                      : "Search specialty or region..."
                    : ar
                      ? "بحث بالمنتج أو المنطقة..."
                      : "Search product or region..."
                }
                className="ps-7 h-8 text-xs"
              />
            </div>

            {directoryQuery.isLoading && (
              <div className="flex justify-center py-4">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            )}

            <div className="-mx-1 max-h-[60vh] space-y-1 overflow-y-auto">
              {filtered.map((p) => {
                const initials = (p.full_name || "U")
                  .split(" ")
                  .map((s) => s[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                const tags =
                  tab === "doctors"
                    ? (p.specialties ?? []).slice(0, 2)
                    : (p.products ?? []).slice(0, 2);
                return (
                  <Link
                    key={p.id}
                    to="/u/$id"
                    params={{ id: p.id }}
                    className="flex items-start gap-2 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-accent"
                  >
                    <Avatar className="h-9 w-9">
                      {p.avatar_url && <AvatarImage src={p.avatar_url} alt="" />}
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 truncate font-medium">
                        <span className="truncate">{p.full_name || (ar ? "عضو" : "Member")}</span>
                        <VerifiedBadge verified={p.verified_badge} size={12} />
                      </div>
                      {p.specialty && (
                        <div className="truncate text-xs text-muted-foreground">
                          {p.specialty}
                        </div>
                      )}
                      {p.region && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          {p.region}
                        </div>
                      )}
                      {tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {tags.map((t) => (
                            <Badge key={t} variant="outline" className="text-[10px]">
                              {t}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
              {!directoryQuery.isLoading && filtered.length === 0 && (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {ar ? "لا نتائج" : "No matches"}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </aside>
  );
}


function CommentComposer({
  onSubmit,
  pending,
  placeholder,
}: {
  onSubmit: (text: string) => void;
  pending: boolean;
  placeholder: string;
}) {
  const [text, setText] = useState("");
  const submit = () => {
    if (!text.trim()) return;
    onSubmit(text);
    setText("");
  };
  return (
    <div className="flex items-center gap-2">
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        maxLength={500}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <Button size="sm" onClick={submit} disabled={!text.trim() || pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </Button>
    </div>
  );
}
