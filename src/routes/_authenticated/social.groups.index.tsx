import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, Users, Globe2, Lock, EyeOff, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CreateGroupDialog } from "@/components/social/CreateGroupDialog";
import { useI18n, fmt } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/social/groups/")({
  component: GroupsDiscoveryPage,
});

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
};

const PRIVACY_META = {
  public: { icon: Globe2, label: "grp_privacy_public" },
  private: { icon: Lock, label: "grp_privacy_private" },
  secret: { icon: EyeOff, label: "grp_privacy_secret" },
} as const;

function GroupsDiscoveryPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const groupsQuery = useQuery({
    queryKey: ["social_groups"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_groups")
        .select(
          "id, name, slug, description, avatar_url, cover_url, privacy, members_count, created_by",
        )
        .order("members_count", { ascending: false })
        .limit(80);
      if (error) throw error;
      return (data ?? []) as Group[];
    },
  });

  const myGroupsQuery = useQuery({
    queryKey: ["social_my_groups", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_group_members")
        .select("group_id, role")
        .eq("user_id", user!.id)
        .eq("status", "active");
      if (error) throw error;
      return (data ?? []) as { group_id: string; role: string }[];
    },
  });

  const myIds = useMemo(
    () => new Set((myGroupsQuery.data ?? []).map((m) => m.group_id)),
    [myGroupsQuery.data],
  );

  const filtered = useMemo(() => {
    const list = groupsQuery.data ?? [];
    const needle = q.trim().toLowerCase();
    if (!needle) return list;
    return list.filter(
      (g) =>
        g.name.toLowerCase().includes(needle) ||
        (g.description ?? "").toLowerCase().includes(needle),
    );
  }, [groupsQuery.data, q]);

  const mine = filtered.filter((g) => myIds.has(g.id));
  const others = filtered.filter((g) => !myIds.has(g.id));

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Users className="h-6 w-6 text-primary" /> {t("grp_groups")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("grp_discover_desc")}</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("grp_create")}
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("grp_search")}
          className="ps-9"
        />
      </div>

      {groupsQuery.isLoading && (
        <div className="flex justify-center p-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      )}

      {mine.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground">{t("grp_mine")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((g) => (
              <GroupCard key={g.id} group={g} joined />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {mine.length > 0 ? t("grp_discover_more") : t("grp_all")}
        </h2>
        {others.length === 0 && !groupsQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("grp_none_to_discover")}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((g) => (
              <GroupCard key={g.id} group={g} joined={false} />
            ))}
          </div>
        )}
      </section>

      <CreateGroupDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function GroupCard({ group, joined }: { group: Group; joined: boolean }) {
  const { t } = useI18n();
  const meta = PRIVACY_META[group.privacy];
  const Icon = meta.icon;
  const initials = group.name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <Link to="/social/groups/$slug" params={{ slug: group.slug }}>
      <Card className="h-full overflow-hidden transition-shadow hover:shadow-md">
        <div className="h-20 bg-gradient-to-br from-primary/20 to-primary/5">
          {group.cover_url && (
            <img src={group.cover_url} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <CardContent className="space-y-2 p-4">
          <div className="flex items-start gap-3">
            <Avatar className="-mt-8 h-12 w-12 border-2 border-background">
              {group.avatar_url && <AvatarImage src={group.avatar_url} />}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{group.name}</div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon className="h-3 w-3" /> {t(meta.label)} ·{" "}
                {fmt(t(group.members_count > 1 ? "grp_member_many" : "grp_member_one"), {
                  n: group.members_count,
                })}
              </div>
            </div>
            {joined && (
              <Badge variant="secondary" className="text-[10px]">
                {t("cm_member")}
              </Badge>
            )}
          </div>
          {group.description && (
            <p className="line-clamp-2 text-sm text-muted-foreground">{group.description}</p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
