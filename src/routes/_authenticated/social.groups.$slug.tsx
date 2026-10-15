import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import {
  Globe2,
  Lock,
  EyeOff,
  Users,
  Loader2,
  Send,
  Settings,
  LogOut,
  UserPlus,
  MoreVertical,
  Crown,
  Shield,
  Trash2,
  UserMinus,
  Check,
  X,
  Image as ImageIcon,
  Camera,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  joinGroup,
  leaveGroup,
  setMemberRole,
  removeMember,
  processJoinRequest,
  updateGroup,
  createGroupPost,
  inviteToGroup,
  respondToInvite,
  cancelInvite,
  moderateGroupPost,
  deleteGroupPost,
} from "@/lib/social-groups.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GroupImageUploader } from "@/components/social/GroupImageUploader";
import { InviteToGroupDialog } from "@/components/social/InviteToGroupDialog";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/social/groups/$slug")({
  component: GroupDetailPage,
  notFoundComponent: GroupNotFound,
});

function GroupNotFound() {
  const { t } = useI18n();
  return (
    <div className="py-20 text-center text-sm text-muted-foreground">{t("grp_not_found")}</div>
  );
}

type Group = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  privacy: "public" | "private" | "secret";
  members_count: number;
  created_by: string;
  post_approval: boolean;
};
type Member = {
  group_id: string;
  user_id: string;
  role: "admin" | "moderator" | "member";
  status: string;
  joined_at: string;
};
type JoinRequest = {
  id: string;
  group_id: string;
  user_id: string;
  message: string | null;
  created_at: string;
};
type Invite = {
  id: string;
  group_id: string;
  invited_by: string;
  invited_user_id: string;
  status: string;
  created_at: string;
};
type GroupPostRow = { post_id: string; status: "approved" | "pending" | "rejected" };

const PRIVACY = {
  public: { icon: Globe2, label: "grp_privacy_public" },
  private: { icon: Lock, label: "grp_privacy_private" },
  secret: { icon: EyeOff, label: "grp_privacy_secret" },
} as const;

function GroupDetailPage() {
  const { t } = useI18n();
  const { slug } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);

  const groupQuery = useQuery({
    queryKey: ["social_group", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_groups")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return data as Group;
    },
  });

  const group = groupQuery.data;
  const groupId = group?.id;

  const membersQuery = useQuery({
    queryKey: ["social_group_members", groupId],
    enabled: !!groupId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_group_members")
        .select("group_id, user_id, role, status, joined_at")
        .eq("group_id", groupId!)
        .order("joined_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Member[];
    },
  });

  const myMembership = useMemo(
    () => (membersQuery.data ?? []).find((m) => m.user_id === user?.id),
    [membersQuery.data, user?.id],
  );
  const isMember = myMembership?.status === "active";
  const isAdmin = isMember && myMembership?.role === "admin";
  const isMod = isMember && (myMembership?.role === "admin" || myMembership?.role === "moderator");

  const requestsQuery = useQuery({
    queryKey: ["social_group_requests", groupId],
    enabled: !!groupId && !!isMod,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_group_join_requests")
        .select("id, group_id, user_id, message, created_at")
        .eq("group_id", groupId!)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as JoinRequest[];
    },
  });

  const sentInvitesQuery = useQuery({
    queryKey: ["social_group_invites", groupId],
    enabled: !!groupId && !!isMod,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_group_invites")
        .select("id, group_id, invited_by, invited_user_id, status, created_at")
        .eq("group_id", groupId!)
        .eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Invite[];
    },
  });

  const myInviteQuery = useQuery({
    queryKey: ["my_group_invite", groupId, user?.id],
    enabled: !!groupId && !!user?.id && !isMember,
    queryFn: async () => {
      const { data } = await supabase
        .from("social_group_invites")
        .select("id, group_id, invited_by, invited_user_id, status, created_at")
        .eq("group_id", groupId!)
        .eq("invited_user_id", user!.id)
        .eq("status", "pending")
        .maybeSingle();
      return (data ?? null) as Invite | null;
    },
  });

  const pendingQuery = useQuery({
    queryKey: ["my_pending", groupId, user?.id],
    enabled: !!groupId && !!user?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from("social_group_join_requests")
        .select("id")
        .eq("group_id", groupId!)
        .eq("user_id", user!.id)
        .maybeSingle();
      return data?.id ?? null;
    },
  });

  const postsQuery = useQuery({
    queryKey: ["social_group_posts", groupId],
    enabled: !!groupId,
    queryFn: async () => {
      const { data: links, error: e1 } = await supabase
        .from("social_group_posts")
        .select("post_id, status")
        .eq("group_id", groupId!);
      if (e1) throw e1;
      const rows = (links ?? []) as GroupPostRow[];
      if (rows.length === 0) return { approved: [], pending: [] };
      const ids = rows.map((l) => l.post_id);
      const { data: posts, error } = await supabase
        .from("social_posts")
        .select("id, author_id, content, image_url, created_at")
        .in("id", ids)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const statusMap = new Map(rows.map((r) => [r.post_id, r.status]));
      const all = (posts ?? []).map((p) => ({ ...p, status: statusMap.get(p.id) ?? "approved" }));
      return {
        approved: all.filter((p) => p.status === "approved"),
        pending: all.filter((p) => p.status === "pending"),
      };
    },
  });

  const profileIds = useMemo(() => {
    const s = new Set<string>();
    (membersQuery.data ?? []).forEach((m) => s.add(m.user_id));
    (requestsQuery.data ?? []).forEach((r) => s.add(r.user_id));
    (sentInvitesQuery.data ?? []).forEach((i) => s.add(i.invited_user_id));
    (postsQuery.data?.approved ?? []).forEach((p) => s.add(p.author_id));
    (postsQuery.data?.pending ?? []).forEach((p) => s.add(p.author_id));
    if (myInviteQuery.data) s.add(myInviteQuery.data.invited_by);
    return Array.from(s);
  }, [
    membersQuery.data,
    requestsQuery.data,
    sentInvitesQuery.data,
    postsQuery.data,
    myInviteQuery.data,
  ]);

  const profilesQuery = useQuery({
    queryKey: ["sg_profiles", profileIds],
    enabled: profileIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, specialty")
        .in("id", profileIds);
      if (error) throw error;
      const map: Record<
        string,
        { full_name: string | null; avatar_url: string | null; specialty: string | null }
      > = {};
      for (const p of data ?? []) map[p.id] = p;
      return map;
    },
  });

  const join = useServerFn(joinGroup);
  const leave = useServerFn(leaveGroup);
  const setRole = useServerFn(setMemberRole);
  const remove = useServerFn(removeMember);
  const process = useServerFn(processJoinRequest);
  const update = useServerFn(updateGroup);
  const createPost = useServerFn(createGroupPost);
  const respondInv = useServerFn(respondToInvite);
  const cancelInv = useServerFn(cancelInvite);
  const moderatePost = useServerFn(moderateGroupPost);
  const deletePost = useServerFn(deleteGroupPost);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["social_group", slug] });
    qc.invalidateQueries({ queryKey: ["social_group_members", groupId] });
    qc.invalidateQueries({ queryKey: ["social_group_requests", groupId] });
    qc.invalidateQueries({ queryKey: ["social_group_invites", groupId] });
    qc.invalidateQueries({ queryKey: ["my_group_invite", groupId] });
    qc.invalidateQueries({ queryKey: ["my_pending", groupId] });
    qc.invalidateQueries({ queryKey: ["social_my_groups"] });
  };

  const joinMut = useMutation({
    mutationFn: () => join({ data: { group_id: groupId! } }),
    onSuccess: (r) => {
      toast.success(r.joined ? t("grp_joined") : t("staff_request_sent"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const leaveMut = useMutation({
    mutationFn: () => leave({ data: { group_id: groupId! } }),
    onSuccess: () => {
      toast.success(t("grp_left"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const setRoleMut = useMutation({
    mutationFn: (v: { user_id: string; role: "admin" | "moderator" | "member" }) =>
      setRole({ data: { group_id: groupId!, ...v } }),
    onSuccess: () => {
      toast.success(t("grp_role_updated"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const removeMut = useMutation({
    mutationFn: (v: { user_id: string; ban?: boolean }) =>
      remove({ data: { group_id: groupId!, ...v } }),
    onSuccess: () => {
      toast.success(t("grp_member_removed"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const reqMut = useMutation({
    mutationFn: (v: { request_id: string; decision: "approve" | "reject" }) => process({ data: v }),
    onSuccess: () => {
      toast.success(t("st_fulfilled"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const respondInvMut = useMutation({
    mutationFn: (v: { invite_id: string; decision: "accept" | "decline" }) =>
      respondInv({ data: v }),
    onSuccess: (_r, v) => {
      toast.success(v.decision === "accept" ? t("grp_invite_accepted") : t("grp_invite_declined"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const cancelInvMut = useMutation({
    mutationFn: (invite_id: string) => cancelInv({ data: { invite_id } }),
    onSuccess: () => {
      toast.success(t("grp_invite_cancelled"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const moderatePostMut = useMutation({
    mutationFn: (v: { post_id: string; decision: "approve" | "reject" }) =>
      moderatePost({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["social_group_posts", groupId] });
      toast.success(t("st_fulfilled"));
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const deletePostMut = useMutation({
    mutationFn: (post_id: string) => deletePost({ data: { post_id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["social_group_posts", groupId] });
      toast.success(t("grp_post_deleted"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (groupQuery.isLoading) {
    return (
      <div className="py-20 text-center">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!group) return null;

  const PIcon = PRIVACY[group.privacy].icon;
  const initials = group.name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const canViewContent = group.privacy === "public" || isMember;
  const pendingPostsCount = postsQuery.data?.pending.length ?? 0;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      {/* Pending invite banner */}
      {myInviteQuery.data && !isMember && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-sm">
              <strong>
                {profilesQuery.data?.[myInviteQuery.data.invited_by]?.full_name ??
                  t("grp_a_member")}
              </strong>{" "}
              {t("grp_invites_you")}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() =>
                  respondInvMut.mutate({ invite_id: myInviteQuery.data!.id, decision: "accept" })
                }
                disabled={respondInvMut.isPending}
              >
                <Check className="h-4 w-4" /> {t("common_accept")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  respondInvMut.mutate({ invite_id: myInviteQuery.data!.id, decision: "decline" })
                }
                disabled={respondInvMut.isPending}
              >
                <X className="h-4 w-4" /> {t("reject")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="relative h-40 bg-gradient-to-br from-primary/30 to-primary/5 sm:h-56">
          {group.cover_url && (
            <img src={group.cover_url} className="h-full w-full object-cover" alt="" />
          )}
          {isAdmin && (
            <div className="absolute right-3 top-3">
              <GroupImageUploader
                groupId={group.id}
                kind="cover"
                onUploaded={async (url) => {
                  await update({ data: { group_id: group.id, cover_url: url } });
                  invalidate();
                }}
              />
            </div>
          )}
        </div>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="relative">
              <Avatar className="-mt-12 h-20 w-20 border-4 border-background">
                {group.avatar_url && <AvatarImage src={group.avatar_url} />}
                <AvatarFallback className="text-xl">{initials}</AvatarFallback>
              </Avatar>
              {isAdmin && (
                <div className="absolute -bottom-1 -right-1">
                  <GroupImageUploader
                    groupId={group.id}
                    kind="avatar"
                    label=""
                    className="h-7 w-7 rounded-full p-0"
                    onUploaded={async (url) => {
                      await update({ data: { group_id: group.id, avatar_url: url } });
                      invalidate();
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-semibold">{group.name}</h1>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <PIcon className="h-4 w-4" /> {t(PRIVACY[group.privacy].label)}
                <span>·</span>
                <Users className="h-4 w-4" /> {group.members_count} membre
                {group.members_count > 1 ? "s" : ""}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {isMember && (
                <Button variant="outline" onClick={() => setInviteOpen(true)}>
                  <UserPlus className="h-4 w-4" /> {t("common_invite")}
                </Button>
              )}
              {!isMember && !pendingQuery.data && !myInviteQuery.data && (
                <Button onClick={() => joinMut.mutate()} disabled={joinMut.isPending}>
                  <UserPlus className="h-4 w-4" />
                  {group.privacy === "public" ? t("common_join") : t("tc_ask_to_join")}
                </Button>
              )}
              {!isMember && pendingQuery.data && (
                <Button variant="outline" disabled>
                  {t("staff_request_sent")}
                </Button>
              )}
              {isMember && (
                <Button
                  variant="outline"
                  onClick={() => leaveMut.mutate()}
                  disabled={leaveMut.isPending}
                >
                  <LogOut className="h-4 w-4" /> {t("grp_leave")}
                </Button>
              )}
            </div>
          </div>
          {group.description && (
            <p className="text-sm text-muted-foreground">{group.description}</p>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="discussion">
        <TabsList className="flex-wrap">
          <TabsTrigger value="discussion">{t("grp_discussion")}</TabsTrigger>
          <TabsTrigger value="about">{t("landing_nav_about")}</TabsTrigger>
          <TabsTrigger value="members">{t("grp_members")}</TabsTrigger>
          {isMod && (
            <TabsTrigger value="requests">
              {t("grp_requests")}{" "}
              {(requestsQuery.data?.length ?? 0) > 0 && (
                <Badge variant="secondary" className="ms-2">
                  {requestsQuery.data!.length}
                </Badge>
              )}
            </TabsTrigger>
          )}
          {isMod && (
            <TabsTrigger value="moderation">
              {t("grp_to_moderate")}{" "}
              {pendingPostsCount > 0 && (
                <Badge variant="secondary" className="ms-2">
                  {pendingPostsCount}
                </Badge>
              )}
            </TabsTrigger>
          )}
          {isAdmin && (
            <TabsTrigger value="settings">
              <Settings className="h-3.5 w-3.5" />
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="discussion" className="space-y-3">
          {!canViewContent ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                {t("grp_members_only")}
              </CardContent>
            </Card>
          ) : (
            <>
              {isMember && (
                <GroupComposer
                  postApproval={group.post_approval && !isMod}
                  onSubmit={async (text, imageUrl) => {
                    await createPost({
                      data: { group_id: groupId!, content: text, image_url: imageUrl },
                    });
                    qc.invalidateQueries({ queryKey: ["social_group_posts", groupId] });
                  }}
                />
              )}
              {postsQuery.isLoading && (
                <div className="flex justify-center p-4">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              )}
              {(postsQuery.data?.approved ?? []).map((p) => {
                const prof = profilesQuery.data?.[p.author_id];
                const name = prof?.full_name ?? t("cm_member");
                const init = name
                  .split(" ")
                  .map((s) => s[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                const canDelete = p.author_id === user?.id || isMod;
                return (
                  <Card key={p.id}>
                    <CardContent className="space-y-2 p-4">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10">
                          {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                          <AvatarFallback>{init}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <div className="text-sm font-semibold">{name}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}
                          </div>
                        </div>
                        {canDelete && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => {
                                  if (confirm(t("grp_confirm_delete_post")))
                                    deletePostMut.mutate(p.id);
                                }}
                              >
                                <Trash2 className="h-4 w-4" /> {t("delete")}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-sm">{p.content}</p>
                      {p.image_url && (
                        <img
                          src={p.image_url}
                          alt=""
                          className="max-h-96 w-full rounded-lg border object-cover"
                        />
                      )}
                    </CardContent>
                  </Card>
                );
              })}
              {!postsQuery.isLoading && (postsQuery.data?.approved ?? []).length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {t("grp_no_posts")}
                </p>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="about">
          <Card>
            <CardContent className="space-y-2 p-4 text-sm">
              <div>
                <strong>{t("grp_privacy_label")}</strong> {t(PRIVACY[group.privacy].label)}
              </div>
              <div>
                <strong>{t("grp_members_label")}</strong> {group.members_count}
              </div>
              <div>
                <strong>{t("grp_approval_label")}</strong>{" "}
                {group.post_approval ? t("grp_enabled") : t("grp_disabled")}
              </div>
              {group.description ? (
                <div>
                  <strong>{t("grp_description_label")}</strong>
                  <br />
                  {group.description}
                </div>
              ) : (
                <div className="text-muted-foreground">{t("grp_no_description")}</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="members" className="space-y-2">
          {(membersQuery.data ?? [])
            .filter((m) => m.status === "active")
            .map((m) => {
              const prof = profilesQuery.data?.[m.user_id];
              const name = prof?.full_name ?? t("cm_member");
              const init = name
                .split(" ")
                .map((s) => s[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              return (
                <Card key={m.user_id}>
                  <CardContent className="flex items-center gap-3 p-3">
                    <Link
                      to="/u/$id"
                      params={{ id: m.user_id }}
                      className="flex flex-1 items-center gap-3 min-w-0"
                    >
                      <Avatar className="h-10 w-10">
                        {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                        <AvatarFallback>{init}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{name}</div>
                        {prof?.specialty && (
                          <div className="text-xs text-muted-foreground">{prof.specialty}</div>
                        )}
                      </div>
                    </Link>
                    {m.role === "admin" && (
                      <Badge variant="default" className="gap-1">
                        <Crown className="h-3 w-3" />
                        {t("grp_admin")}
                      </Badge>
                    )}
                    {m.role === "moderator" && (
                      <Badge variant="secondary" className="gap-1">
                        <Shield className="h-3 w-3" />
                        {t("grp_mod")}
                      </Badge>
                    )}
                    {isAdmin && m.user_id !== user?.id && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {m.role !== "admin" && (
                            <DropdownMenuItem
                              onClick={() =>
                                setRoleMut.mutate({ user_id: m.user_id, role: "admin" })
                              }
                            >
                              <Crown className="h-4 w-4" /> {t("grp_promote_admin")}
                            </DropdownMenuItem>
                          )}
                          {m.role !== "moderator" && (
                            <DropdownMenuItem
                              onClick={() =>
                                setRoleMut.mutate({ user_id: m.user_id, role: "moderator" })
                              }
                            >
                              <Shield className="h-4 w-4" /> {t("grp_make_mod")}
                            </DropdownMenuItem>
                          )}
                          {m.role !== "member" && (
                            <DropdownMenuItem
                              onClick={() =>
                                setRoleMut.mutate({ user_id: m.user_id, role: "member" })
                              }
                            >
                              {t("grp_demote")}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => removeMut.mutate({ user_id: m.user_id })}
                          >
                            <UserMinus className="h-4 w-4" /> {t("grp_remove")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => removeMut.mutate({ user_id: m.user_id, ban: true })}
                          >
                            <Trash2 className="h-4 w-4" /> {t("grp_ban")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </CardContent>
                </Card>
              );
            })}
        </TabsContent>

        {isMod && (
          <TabsContent value="requests" className="space-y-4">
            <div className="space-y-2">
              <div className="text-sm font-semibold text-muted-foreground">
                {t("grp_join_requests")}
              </div>
              {(requestsQuery.data ?? []).length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  {t("grp_no_requests")}
                </p>
              )}
              {(requestsQuery.data ?? []).map((r) => {
                const prof = profilesQuery.data?.[r.user_id];
                const name = prof?.full_name ?? t("common_user");
                const init = name
                  .split(" ")
                  .map((s) => s[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <Card key={r.id}>
                    <CardContent className="flex items-center gap-3 p-3">
                      <Avatar className="h-10 w-10">
                        {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                        <AvatarFallback>{init}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="truncate font-medium">{name}</div>
                        {r.message && (
                          <div className="truncate text-xs text-muted-foreground">
                            "{r.message}"
                          </div>
                        )}
                      </div>
                      <Button
                        size="sm"
                        onClick={() => reqMut.mutate({ request_id: r.id, decision: "approve" })}
                      >
                        <Check className="h-4 w-4" /> {t("common_accept")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => reqMut.mutate({ request_id: r.id, decision: "reject" })}
                      >
                        <X className="h-4 w-4" /> {t("reject")}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <div className="space-y-2">
              <div className="text-sm font-semibold text-muted-foreground">
                {t("grp_sent_invites")}
              </div>
              {(sentInvitesQuery.data ?? []).length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  {t("grp_no_invites")}
                </p>
              )}
              {(sentInvitesQuery.data ?? []).map((inv) => {
                const prof = profilesQuery.data?.[inv.invited_user_id];
                const name = prof?.full_name ?? t("common_user");
                const init = name
                  .split(" ")
                  .map((s) => s[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <Card key={inv.id}>
                    <CardContent className="flex items-center gap-3 p-3">
                      <Avatar className="h-10 w-10">
                        {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                        <AvatarFallback>{init}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="truncate font-medium">{name}</div>
                        <div className="text-xs text-muted-foreground">
                          {t("grp_invited")}{" "}
                          {formatDistanceToNow(new Date(inv.created_at), { addSuffix: true })}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => cancelInvMut.mutate(inv.id)}
                      >
                        <X className="h-4 w-4" /> {t("cancel")}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        )}

        {isMod && (
          <TabsContent value="moderation" className="space-y-2">
            {pendingPostsCount === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t("grp_no_pending_posts")}
              </p>
            )}
            {(postsQuery.data?.pending ?? []).map((p) => {
              const prof = profilesQuery.data?.[p.author_id];
              const name = prof?.full_name ?? t("cm_member");
              const init = name
                .split(" ")
                .map((s) => s[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              return (
                <Card key={p.id} className="border-warning/40">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                        <AvatarFallback>{init}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <div className="text-sm font-semibold">{name}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}
                        </div>
                      </div>
                      <Badge variant="secondary">{t("status_pending")}</Badge>
                    </div>
                    <p className="whitespace-pre-wrap text-sm">{p.content}</p>
                    {p.image_url && (
                      <img
                        src={p.image_url}
                        alt=""
                        className="max-h-96 w-full rounded-lg border object-cover"
                      />
                    )}
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        onClick={() =>
                          moderatePostMut.mutate({ post_id: p.id, decision: "approve" })
                        }
                      >
                        <Check className="h-4 w-4" /> {t("approve")}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          moderatePostMut.mutate({ post_id: p.id, decision: "reject" })
                        }
                      >
                        <X className="h-4 w-4" /> {t("reject")}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="settings">
            <GroupSettingsForm group={group} onSaved={invalidate} updateFn={update} />
          </TabsContent>
        )}
      </Tabs>

      {isMember && groupId && (
        <InviteToGroupDialog open={inviteOpen} onOpenChange={setInviteOpen} groupId={groupId} />
      )}
    </div>
  );
}

function GroupComposer({
  onSubmit,
  postApproval,
}: {
  onSubmit: (text: string, imageUrl: string | null) => Promise<void> | void;
  postApproval: boolean;
}) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  const pickImage = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("grp_image_too_big"));
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `group-posts/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from("social-media")
        .upload(path, file, { cacheControl: "3600", upsert: false });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from("social-media").getPublicUrl(path);
      setImageUrl(data.publicUrl);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await onSubmit(text.trim(), imageUrl);
      setText("");
      setImageUrl(null);
      if (postApproval) toast.info(t("grp_post_pending"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-2 p-3">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={1000}
          placeholder={t("grp_write_placeholder")}
        />
        {imageUrl && (
          <div className="relative">
            <img src={imageUrl} alt="" className="max-h-60 w-full rounded-lg border object-cover" />
            <Button
              size="icon"
              variant="secondary"
              className="absolute right-2 top-2 h-7 w-7"
              onClick={() => setImageUrl(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        {postApproval && (
          <p className="text-xs text-muted-foreground">{t("grp_posts_need_approval")}</p>
        )}
        <div className="flex items-center justify-between">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ImageIcon className="h-4 w-4" />
            {uploading ? t("grp_sending") : t("grp_image")}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickImage(f);
                e.target.value = "";
              }}
            />
          </label>
          <Button size="sm" onClick={submit} disabled={busy || uploading || !text.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {t("grp_publish")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function GroupSettingsForm({
  group,
  onSaved,
  updateFn,
}: {
  group: Group;
  onSaved: () => void;
  updateFn: ReturnType<typeof useServerFn<typeof updateGroup>>;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? "");
  const [privacy, setPrivacy] = useState(group.privacy);
  const [postApproval, setPostApproval] = useState(group.post_approval);
  const mut = useMutation({
    mutationFn: () =>
      updateFn({
        data: {
          group_id: group.id,
          name,
          description: description || null,
          privacy,
          post_approval: postApproval,
        },
      }),
    onSuccess: () => {
      toast.success(t("grp_updated"));
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="space-y-2">
          <Label>{t("grp_cover")}</Label>
          <div className="flex items-center gap-3">
            {group.cover_url ? (
              <img src={group.cover_url} alt="" className="h-16 w-32 rounded border object-cover" />
            ) : (
              <div className="flex h-16 w-32 items-center justify-center rounded border bg-muted">
                <Camera className="h-6 w-6 text-muted-foreground" />
              </div>
            )}
            <GroupImageUploader
              groupId={group.id}
              kind="cover"
              onUploaded={async (url) => {
                await updateFn({ data: { group_id: group.id, cover_url: url } });
                onSaved();
              }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>{t("grp_avatar")}</Label>
          <div className="flex items-center gap-3">
            <Avatar className="h-16 w-16">
              {group.avatar_url && <AvatarImage src={group.avatar_url} />}
              <AvatarFallback>{group.name.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <GroupImageUploader
              groupId={group.id}
              kind="avatar"
              onUploaded={async (url) => {
                await updateFn({ data: { group_id: group.id, avatar_url: url } });
                onSaved();
              }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="s-name">{t("common_name")}</Label>
          <Input
            id="s-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="s-desc">{t("description")}</Label>
          <Textarea
            id="s-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={500}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t("grp_privacy")}</Label>
          <Select value={privacy} onValueChange={(v) => setPrivacy(v as Group["privacy"])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="public">{t("grp_privacy_public")}</SelectItem>
              <SelectItem value="private">{t("grp_privacy_private")}</SelectItem>
              <SelectItem value="secret">{t("grp_privacy_secret")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between rounded-lg border p-3">
          <div className="space-y-0.5">
            <Label>{t("grp_approval")}</Label>
            <p className="text-xs text-muted-foreground">{t("grp_approval_desc")}</p>
          </div>
          <Switch checked={postApproval} onCheckedChange={setPostApproval} />
        </div>
        <div className="flex justify-end">
          <Button onClick={() => mut.mutate()} disabled={mut.isPending || name.trim().length < 3}>
            {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
