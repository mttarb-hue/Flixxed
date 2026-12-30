"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import ConfirmDialog from "@/components/ConfirmDialog";
import { decideFollowRequestNotification } from "@/lib/followRequestNotifications";
import { respondToDmRequestNotification } from "@/lib/dmRequestNotifications";

export default function NotificationsPage() {
  const supabase = createClient();
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminDecision, setAdminDecision] = useState<{ item: any; approve: boolean } | null>(null);
  const [followDecision, setFollowDecision] = useState<{ item: any; approve: boolean } | null>(null);
  const [dmDecision, setDmDecision] = useState<{ item: any; approve: boolean } | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.push("/auth");
      return;
    }
    setCurrentUserId(user.id);
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setItems(data || []);
    setLoading(false);

    const unread = (data || []).filter((item) => !item.read_at).map((item) => item.id);
    if (unread.length > 0) {
      await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .in("id", unread);
    }
  }

  async function decideAdmin(item: any, approve: boolean) {
    if (!item.community_id || !item.actor_id) return;
    if (approve) {
      await supabase
        .from("community_members")
        .update({ role: "mod" })
        .eq("community_id", item.community_id)
        .eq("user_id", item.actor_id);
    }
    await supabase
      .from("community_admin_requests")
      .update({ status: approve ? "approved" : "denied" })
      .eq("community_id", item.community_id)
      .eq("user_id", item.actor_id);
    setItems((current) => current.filter((row) => row.id !== item.id));
  }

  async function decideDm(item: any, approve: boolean) {
    try {
      await respondToDmRequestNotification(supabase, item, approve);
    } catch {
      return;
    }
    setItems((current) => current.filter((row) => row.id !== item.id));
  }

  async function decideFollow(item: any, approve: boolean) {
    if (!currentUserId || !item.actor_id) return;
    try {
      await decideFollowRequestNotification(supabase, currentUserId, item, approve);
    } catch {
      return;
    }
    setItems((current) => current.filter((row) => row.id !== item.id));
  }

  if (loading) {
    return <div className="max-w-3xl mx-auto px-4 py-20 text-center text-[var(--text-muted)]">Loading notifications...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-bold mb-6">Notifications</h1>
      {items.length === 0 ? (
        <p className="text-[var(--text-muted)]">No notifications yet.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="cinema-card p-4">
              <p className="text-sm mb-2">{item.body}</p>
              <div className="flex items-center gap-3">
                {item.link && (
                  <Link href={item.link} className="text-xs text-gold hover:underline">Open</Link>
                )}
                {item.type === "admin_request" && (
                  <>
                    <button onClick={() => setAdminDecision({ item, approve: true })} className="btn-gold text-xs">Make admin</button>
                    <button onClick={() => setAdminDecision({ item, approve: false })} className="btn-outline-gold text-xs">Decline</button>
                  </>
                )}
                {item.type === "follow_request" && (
                  <>
                    <button onClick={() => setFollowDecision({ item, approve: true })} className="btn-gold text-xs">Accept</button>
                    <button onClick={() => setFollowDecision({ item, approve: false })} className="btn-outline-gold text-xs">Decline</button>
                  </>
                )}
                {item.type === "dm_request" && (
                  <>
                    <button onClick={() => setDmDecision({ item, approve: true })} className="btn-gold text-xs">Accept</button>
                    <button onClick={() => setDmDecision({ item, approve: false })} className="btn-outline-gold text-xs">Decline</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {adminDecision && (
        <ConfirmDialog
          title={adminDecision.approve
            ? "Are you sure you want to give this person admin?"
            : "Are you sure you want to deny this person admin?"}
          confirmLabel={adminDecision.approve ? "Give admin" : "Deny"}
          onCancel={() => setAdminDecision(null)}
          onConfirm={() => {
            const next = adminDecision;
            setAdminDecision(null);
            void decideAdmin(next.item, next.approve);
          }}
        />
      )}
      {followDecision && (
        <ConfirmDialog
          title={followDecision.approve ? "Accept follow request?" : "Decline follow request?"}
          confirmLabel={followDecision.approve ? "Accept" : "Decline"}
          onCancel={() => setFollowDecision(null)}
          onConfirm={() => {
            const next = followDecision;
            setFollowDecision(null);
            void decideFollow(next.item, next.approve);
          }}
        />
      )}
      {dmDecision && (
        <ConfirmDialog
          title={dmDecision.approve ? "Accept message request?" : "Decline message request?"}
          confirmLabel={dmDecision.approve ? "Accept" : "Decline"}
          onCancel={() => setDmDecision(null)}
          onConfirm={() => {
            const next = dmDecision;
            setDmDecision(null);
            void decideDm(next.item, next.approve);
          }}
        />
      )}
    </div>
  );
}
