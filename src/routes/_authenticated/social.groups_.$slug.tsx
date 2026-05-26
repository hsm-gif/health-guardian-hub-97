import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import {
  Globe2, Lock, EyeOff, Users, Loader2, Send, Settings, LogOut,
  ShieldCheck, UserPlus, MoreVertical, Crown, Shield, Trash2, UserMinus, Check, X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  joinGroup, leaveGroup, setMemberRole, removeMember,
  processJoinRequest, updateGroup, createGroupPost,
} from "@/lib/social-groups.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/social/groups_/$slug")({
  component: GroupDetailPage,
  notFoundComponent: () => (
    <div className="py-20 text-center text-sm text-muted-foreground">Groupe introuvable.</div>
  ),
});

type Group = {
  id: string; name: string; slug: string; description: string | null;
  avatar_url: string | null; cover_url: string | null;
  privacy: "public" | "private" | "secret";
  members_count: number; created_by: string;
};
type Member = { group_id: string; user_id: string; role: "admin" | "moderator" | "member"; status: string; joined_at: string };
type JoinRequest = { id: string; group_id: string; user_id: string; message: string | null; created_at: string };

const PRIVACY = {
  public: { icon: Globe2, label: "Public" },
  private: { icon: Lock, label: "Privé" },
  secret: { icon: EyeOff, label: "Secret" },
} as const;

function GroupDetailPage() {
  const { slug } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();

  const groupQuery = useQuery({
    queryKey: ["social_group", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_groups").select("*").eq("slug", slug).maybeSingle();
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
        .select("post_id")
        .eq("group_id", groupId!);
      if (e1) throw e1;
      const ids = (links ?? []).map((l) => l.post_id);
      if (ids.length === 0) return [];
      const { data, error } = await supabase
        .from("social_posts")
        .select("id, author_id, content, image_url, created_at")
        .in("id", ids)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const profileIds = useMemo(() => {
    const s = new Set<string>();
    (membersQuery.data ?? []).forEach((m) => s.add(m.user_id));
    (requestsQuery.data ?? []).forEach((r) => s.add(r.user_id));
    (postsQuery.data ?? []).forEach((p) => s.add(p.author_id));
    return Array.from(s);
  }, [membersQuery.data, requestsQuery.data, postsQuery.data]);

  const profilesQuery = useQuery({
    queryKey: ["sg_profiles", profileIds],
    enabled: profileIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles").select("id, full_name, avatar_url, specialty")
        .in("id", profileIds);
      if (error) throw error;
      const map: Record<string, { full_name: string | null; avatar_url: string | null; specialty: string | null }> = {};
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

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["social_group", slug] });
    qc.invalidateQueries({ queryKey: ["social_group_members", groupId] });
    qc.invalidateQueries({ queryKey: ["social_group_requests", groupId] });
    qc.invalidateQueries({ queryKey: ["my_pending", groupId] });
    qc.invalidateQueries({ queryKey: ["social_my_groups"] });
  };

  const joinMut = useMutation({
    mutationFn: () => join({ data: { group_id: groupId! } }),
    onSuccess: (r) => { toast.success(r.joined ? "Vous avez rejoint le groupe" : "Demande envoyée"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const leaveMut = useMutation({
    mutationFn: () => leave({ data: { group_id: groupId! } }),
    onSuccess: () => { toast.success("Vous avez quitté le groupe"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const setRoleMut = useMutation({
    mutationFn: (v: { user_id: string; role: "admin" | "moderator" | "member" }) =>
      setRole({ data: { group_id: groupId!, ...v } }),
    onSuccess: () => { toast.success("Rôle mis à jour"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const removeMut = useMutation({
    mutationFn: (v: { user_id: string; ban?: boolean }) =>
      remove({ data: { group_id: groupId!, ...v } }),
    onSuccess: () => { toast.success("Membre retiré"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const reqMut = useMutation({
    mutationFn: (v: { request_id: string; decision: "approve" | "reject" }) =>
      process({ data: v }),
    onSuccess: () => { toast.success("Traité"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (groupQuery.isLoading) {
    return <div className="py-20 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }
  if (!group) return null;

  const PIcon = PRIVACY[group.privacy].icon;
  const initials = group.name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();
  const canViewContent = group.privacy === "public" || isMember;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <Card className="overflow-hidden">
        <div className="h-40 bg-gradient-to-br from-primary/30 to-primary/5 sm:h-56">
          {group.cover_url && <img src={group.cover_url} className="h-full w-full object-cover" alt="" />}
        </div>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <Avatar className="-mt-12 h-20 w-20 border-4 border-background">
              {group.avatar_url && <AvatarImage src={group.avatar_url} />}
              <AvatarFallback className="text-xl">{initials}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-semibold">{group.name}</h1>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <PIcon className="h-4 w-4" /> {PRIVACY[group.privacy].label}
                <span>·</span>
                <Users className="h-4 w-4" /> {group.members_count} membre{group.members_count > 1 ? "s" : ""}
              </div>
            </div>
            <div className="flex gap-2">
              {!isMember && !pendingQuery.data && (
                <Button onClick={() => joinMut.mutate()} disabled={joinMut.isPending}>
                  <UserPlus className="h-4 w-4" />
                  {group.privacy === "public" ? "Rejoindre" : "Demander à rejoindre"}
                </Button>
              )}
              {!isMember && pendingQuery.data && (
                <Button variant="outline" disabled>Demande envoyée</Button>
              )}
              {isMember && !isAdmin && (
                <Button variant="outline" onClick={() => leaveMut.mutate()} disabled={leaveMut.isPending}>
                  <LogOut className="h-4 w-4" /> Quitter
                </Button>
              )}
              {isAdmin && (
                <Button variant="outline" onClick={() => leaveMut.mutate()} disabled={leaveMut.isPending}>
                  <LogOut className="h-4 w-4" /> Quitter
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
        <TabsList>
          <TabsTrigger value="discussion">Discussion</TabsTrigger>
          <TabsTrigger value="about">À propos</TabsTrigger>
          <TabsTrigger value="members">Membres</TabsTrigger>
          {isMod && (
            <TabsTrigger value="requests">
              Demandes {(requestsQuery.data?.length ?? 0) > 0 && (
                <Badge variant="secondary" className="ms-2">{requestsQuery.data!.length}</Badge>
              )}
            </TabsTrigger>
          )}
          {isAdmin && <TabsTrigger value="settings"><Settings className="h-3.5 w-3.5" /></TabsTrigger>}
        </TabsList>

        <TabsContent value="discussion" className="space-y-3">
          {!canViewContent ? (
            <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">
              Le contenu de ce groupe est réservé aux membres.
            </CardContent></Card>
          ) : (
            <>
              {isMember && (
                <GroupComposer
                  pending={false}
                  onSubmit={async (text) => {
                    await createPost({ data: { group_id: groupId!, content: text } });
                    qc.invalidateQueries({ queryKey: ["social_group_posts", groupId] });
                  }}
                />
              )}
              {postsQuery.isLoading && (
                <div className="flex justify-center p-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
              )}
              {(postsQuery.data ?? []).map((p) => {
                const prof = profilesQuery.data?.[p.author_id];
                const name = prof?.full_name ?? "Membre";
                const init = name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();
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
                      </div>
                      <p className="whitespace-pre-wrap text-sm">{p.content}</p>
                      {p.image_url && (
                        <img src={p.image_url} alt="" className="max-h-96 w-full rounded-lg border object-cover" />
                      )}
                    </CardContent>
                  </Card>
                );
              })}
              {!postsQuery.isLoading && (postsQuery.data ?? []).length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">Aucune publication encore.</p>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="about">
          <Card><CardContent className="space-y-2 p-4 text-sm">
            <div><strong>Confidentialité :</strong> {PRIVACY[group.privacy].label}</div>
            <div><strong>Membres :</strong> {group.members_count}</div>
            {group.description ? (
              <div><strong>Description :</strong><br />{group.description}</div>
            ) : (
              <div className="text-muted-foreground">Aucune description.</div>
            )}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="members" className="space-y-2">
          {(membersQuery.data ?? []).filter((m) => m.status === "active").map((m) => {
            const prof = profilesQuery.data?.[m.user_id];
            const name = prof?.full_name ?? "Membre";
            const init = name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();
            return (
              <Card key={m.user_id}>
                <CardContent className="flex items-center gap-3 p-3">
                  <Link to="/u/$id" params={{ id: m.user_id }} className="flex flex-1 items-center gap-3 min-w-0">
                    <Avatar className="h-10 w-10">
                      {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                      <AvatarFallback>{init}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{name}</div>
                      {prof?.specialty && <div className="text-xs text-muted-foreground">{prof.specialty}</div>}
                    </div>
                  </Link>
                  {m.role === "admin" && (
                    <Badge variant="default" className="gap-1"><Crown className="h-3 w-3" />Admin</Badge>
                  )}
                  {m.role === "moderator" && (
                    <Badge variant="secondary" className="gap-1"><Shield className="h-3 w-3" />Modo</Badge>
                  )}
                  {isAdmin && m.user_id !== user?.id && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {m.role !== "admin" && (
                          <DropdownMenuItem onClick={() => setRoleMut.mutate({ user_id: m.user_id, role: "admin" })}>
                            <Crown className="h-4 w-4" /> Promouvoir admin
                          </DropdownMenuItem>
                        )}
                        {m.role !== "moderator" && (
                          <DropdownMenuItem onClick={() => setRoleMut.mutate({ user_id: m.user_id, role: "moderator" })}>
                            <Shield className="h-4 w-4" /> Nommer modérateur
                          </DropdownMenuItem>
                        )}
                        {m.role !== "member" && (
                          <DropdownMenuItem onClick={() => setRoleMut.mutate({ user_id: m.user_id, role: "member" })}>
                            Rétrograder en membre
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => removeMut.mutate({ user_id: m.user_id })}>
                          <UserMinus className="h-4 w-4" /> Retirer du groupe
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => removeMut.mutate({ user_id: m.user_id, ban: true })}
                        >
                          <Trash2 className="h-4 w-4" /> Bannir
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
          <TabsContent value="requests" className="space-y-2">
            {(requestsQuery.data ?? []).length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucune demande en attente.</p>
            )}
            {(requestsQuery.data ?? []).map((r) => {
              const prof = profilesQuery.data?.[r.user_id];
              const name = prof?.full_name ?? "Utilisateur";
              const init = name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase();
              return (
                <Card key={r.id}>
                  <CardContent className="flex items-center gap-3 p-3">
                    <Avatar className="h-10 w-10">
                      {prof?.avatar_url && <AvatarImage src={prof.avatar_url} />}
                      <AvatarFallback>{init}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="truncate font-medium">{name}</div>
                      {r.message && <div className="truncate text-xs text-muted-foreground">"{r.message}"</div>}
                    </div>
                    <Button size="sm" onClick={() => reqMut.mutate({ request_id: r.id, decision: "approve" })}>
                      <Check className="h-4 w-4" /> Accepter
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => reqMut.mutate({ request_id: r.id, decision: "reject" })}>
                      <X className="h-4 w-4" /> Refuser
                    </Button>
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
    </div>
  );
}

function GroupComposer({ onSubmit, pending }: { onSubmit: (text: string) => Promise<void> | void; pending: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { await onSubmit(text.trim()); setText(""); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Card><CardContent className="space-y-2 p-3">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={1000}
        placeholder="Écrire une publication dans ce groupe..."
      />
      <div className="flex justify-end">
        <Button size="sm" onClick={submit} disabled={busy || pending || !text.trim()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Publier
        </Button>
      </div>
    </CardContent></Card>
  );
}

function GroupSettingsForm({
  group, onSaved, updateFn,
}: {
  group: Group;
  onSaved: () => void;
  updateFn: ReturnType<typeof useServerFn<typeof updateGroup>>;
}) {
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? "");
  const [privacy, setPrivacy] = useState(group.privacy);
  const mut = useMutation({
    mutationFn: () => updateFn({ data: { group_id: group.id, name, description: description || null, privacy } }),
    onSuccess: () => { toast.success("Groupe mis à jour"); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Card><CardContent className="space-y-4 p-4">
      <div className="space-y-1.5">
        <Label htmlFor="s-name">Nom</Label>
        <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-desc">Description</Label>
        <Textarea id="s-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={500} />
      </div>
      <div className="space-y-1.5">
        <Label>Confidentialité</Label>
        <Select value={privacy} onValueChange={(v) => setPrivacy(v as Group["privacy"])}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="public">Public</SelectItem>
            <SelectItem value="private">Privé</SelectItem>
            <SelectItem value="secret">Secret</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex justify-end">
        <Button onClick={() => mut.mutate()} disabled={mut.isPending || name.trim().length < 3}>
          {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          Enregistrer
        </Button>
      </div>
    </CardContent></Card>
  );
}
