import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Megaphone, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PollBlock } from "@/components/social/PollBlock";

type Post = {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  audience: string;
  created_at: string;
};

export function UserPosts({ userId, ar }: { userId: string; ar: boolean }) {
  const initialScrollDoneRef = useRef(false);

  const postsQuery = useQuery({
    queryKey: ["user_public_posts", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("social_posts")
        .select("id, author_id, content, image_url, audience, created_at")
        .eq("author_id", userId)
        .eq("audience", "public")
        .eq("is_anonymous", false)
        .is("parent_id", null)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as Post[];
    },
  });

  const postIds = (postsQuery.data ?? []).map((p) => p.id);

  const pollsIndexQuery = useQuery({
    queryKey: ["user_posts_with_polls_v2", postIds],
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

  // Scroll to anchor #post-{id} when present
  useEffect(() => {
    if (initialScrollDoneRef.current) return;
    if (postsQuery.isLoading) return;
    const hash = window.location.hash;
    if (!hash.startsWith("#post-")) return;
    const el = document.getElementById(hash.slice(1));
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-primary");
      setTimeout(() => el.classList.remove("ring-2", "ring-primary"), 2500);
      initialScrollDoneRef.current = true;
    }
  }, [postsQuery.isLoading, postsQuery.data]);

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Megaphone className="h-4 w-4 text-primary" />
          {ar ? "المنشورات" : "Publications"}
        </div>

        {postsQuery.isLoading && (
          <div className="flex justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}

        {!postsQuery.isLoading && (postsQuery.data ?? []).length === 0 && (
          <p className="py-4 text-center text-xs text-muted-foreground">
            {ar ? "لا توجد منشورات عامة" : "Aucune publication publique"}
          </p>
        )}

        <div className="space-y-3">
          {(postsQuery.data ?? []).map((post) => (
            <div
              key={post.id}
              id={`post-${post.id}`}
              className="scroll-mt-20 rounded-lg border p-3 transition-shadow"
            >
              <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                <span>
                  {formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}
                </span>
                <Badge variant="outline" className="text-[10px]">Public</Badge>
              </div>
              {post.content && (
                <p className="whitespace-pre-wrap text-sm">{post.content}</p>
              )}
              {post.image_url && (
                <a href={post.image_url} target="_blank" rel="noreferrer">
                  <img
                    src={post.image_url}
                    alt=""
                    loading="lazy"
                    className="mt-2 max-h-80 w-full rounded-md border object-cover"
                  />
                </a>
              )}
              {Array.isArray(pollsIndexQuery.data) && pollsIndexQuery.data.includes(post.id) && <PollBlock postId={post.id} />}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
