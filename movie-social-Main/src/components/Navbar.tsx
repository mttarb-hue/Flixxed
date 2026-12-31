"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import Avatar from "@/components/Avatar";
import FlixxedLogo from "@/components/FlixxedLogo";
import { FLIXXED_LOGO_SRC } from "@/lib/brand";
import UnreadBadge from "@/components/UnreadBadge";
import ConfirmDialog from "@/components/ConfirmDialog";
import { PROFILE_UPDATED_EVENT, displayName } from "@/lib/profile";
import {
  MESSAGES_READ_EVENT,
  countUnreadMessages,
  markMessagesDelivered,
  unreadMessageGroups,
} from "@/lib/messages";
import { decideFollowRequestNotification } from "@/lib/followRequestNotifications";
import { respondToDmRequestNotification } from "@/lib/dmRequestNotifications";

interface UnreadGroup {
  conversationId: string;
  count: number;
  profile: {
    id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
}

export default function Navbar() {
  const [user, setUser] = useState<User | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string>("U");
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifCount, setNotifCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [adminDecision, setAdminDecision] = useState<{ item: any; approve: boolean } | null>(null);
  const [followDecision, setFollowDecision] = useState<{ item: any; approve: boolean } | null>(null);
  const [dmDecision, setDmDecision] = useState<{ item: any; approve: boolean } | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [messageGroups, setMessageGroups] = useState<UnreadGroup[]>([]);
  const [mounted, setMounted] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const supabase = createClient();

  function leaveProfileEdit(href: string) {
    return (event: React.MouseEvent<HTMLAnchorElement>) => {
      window.dispatchEvent(new Event("flixxed:leave-profile-edit"));
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      router.push(href);
    };
  }

  function mobileNavClick(href: string) {
    return (event: React.MouseEvent<HTMLAnchorElement>) => {
      setMobileMenuOpen(false);
      setSettingsMenuOpen(false);
      leaveProfileEdit(href)(event);
    };
  }

  async function loadNotifCount(userId: string) {
    const { count, error } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null);
    setNotifCount(error ? 0 : count || 0);
  }

  async function loadUnreadMessages(userId: string) {
    await markMessagesDelivered(supabase);
    const count = await countUnreadMessages(supabase, userId);
    setUnreadMessages(count);
  }

  async function loadProfile(userId: string) {
    const { data } = await supabase
      .from("profiles")
      .select("avatar_url, display_name, username")
      .eq("id", userId)
      .maybeSingle();
    setAvatarUrl(data?.avatar_url || null);
    setProfileName(displayName(data) || "U");
  }

  async function openNotifications() {
    if (!user) return;
    setShowNotifications(true);
    const [{ data }, groups] = await Promise.all([
      supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
      unreadMessageGroups(supabase, user.id),
    ]);
    setNotifications(data || []);
    setMessageGroups(groups);

    const unread = (data || []).filter((item) => !item.read_at).map((item) => item.id);
    if (unread.length > 0) {
      await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .in("id", unread);
      setNotifCount(0);
    }
  }

  async function decideDmRequest(item: any, approve: boolean) {
    try {
      await respondToDmRequestNotification(supabase, item, approve);
    } catch {
      return;
    }
    setNotifications((current) => current.filter((row) => row.id !== item.id));
    if (user) await loadNotifCount(user.id);
  }

  async function decideFollowRequest(item: any, approve: boolean) {
    if (!user?.id || !item.actor_id) return;
    try {
      await decideFollowRequestNotification(supabase, user.id, item, approve);
    } catch {
      return;
    }
    setNotifications((current) => current.filter((row) => row.id !== item.id));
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
    setNotifications((current) => current.filter((row) => row.id !== item.id));
  }

  useEffect(() => {
    setMounted(true);
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      if (user) {
        await loadNotifCount(user.id);
        await loadUnreadMessages(user.id);
        await loadProfile(user.id);
      } else {
        setAvatarUrl(null);
      }
      setLoading(false);
    };
    getUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null);
        if (session?.user) {
          void loadNotifCount(session.user.id);
          void loadUnreadMessages(session.user.id);
          void loadProfile(session.user.id);
        } else {
          setNotifCount(0);
          setUnreadMessages(0);
          setAvatarUrl(null);
        }
      }
    );

    const onProfileUpdated = () => {
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user) void loadProfile(user.id);
      });
    };
    const onMessagesRead = () => {
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user) void loadUnreadMessages(user.id);
      });
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, onProfileUpdated);
    window.addEventListener(MESSAGES_READ_EVENT, onMessagesRead);

    const channel = supabase
      .channel("navbar-unread-messages")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        () => {
          supabase.auth.getUser().then(({ data: { user } }) => {
            if (user) void loadUnreadMessages(user.id);
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "messages" },
        () => {
          supabase.auth.getUser().then(({ data: { user } }) => {
            if (user) void loadUnreadMessages(user.id);
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        () => {
          supabase.auth.getUser().then(({ data: { user } }) => {
            if (user) void loadNotifCount(user.id);
          });
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
      window.removeEventListener(PROFILE_UPDATED_EVENT, onProfileUpdated);
      window.removeEventListener(MESSAGES_READ_EVENT, onMessagesRead);
      supabase.removeChannel(channel);
    };
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
  };

  useEffect(() => {
    if (!settingsMenuOpen) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        !settingsMenuRef.current?.contains(target) &&
        !mobileMenuRef.current?.contains(target)
      ) {
        setSettingsMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [settingsMenuOpen]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  const badgeCount = notifCount + unreadMessages;

  const notificationBellIcon = (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
      />
    </svg>
  );

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border)] bg-[var(--bg-secondary)]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto pl-2 pr-4 sm:pl-3 sm:pr-6">
        <div className="flex items-center justify-between h-16 gap-2 sm:gap-3">
          <div className="hidden sm:flex items-center shrink-0 -ml-0.5 sm:ml-0">
            <FlixxedLogo variant="nav" linkToHome priority />
          </div>

          <form onSubmit={handleSearch} autoComplete="off" className="flex-1 min-w-0 max-w-none sm:max-w-md mx-0 sm:mx-2">
            <div className="relative flex items-center">
              <svg className="absolute left-3.5 w-4 h-4 text-[var(--text-muted)] pointer-events-none z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                name="site_search"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search movies, TV, people, communities..."
                className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-primary)] rounded-lg py-2.5 pl-11 pr-4 text-sm focus:outline-none focus:border-[var(--gold)] focus:ring-1 focus:ring-[var(--gold-glow)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </form>

          <button
            type="button"
            className="lg:hidden flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--gold)]"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            onClick={() => {
              if (mobileMenuOpen) setSettingsMenuOpen(false);
              setMobileMenuOpen(!mobileMenuOpen);
            }}
          >
            <span className="block h-0.5 w-6 rounded bg-white" />
            <span className="block h-0.5 w-6 rounded bg-white" />
            <span className="block h-0.5 w-6 rounded bg-white" />
          </button>

          <nav className="hidden lg:flex items-center gap-1 sm:gap-2 flex-shrink-0">
            {user && (
              <button
                type="button"
                onClick={() => void openNotifications()}
                className="notif-trigger relative hidden md:inline-flex p-2 text-[var(--text-secondary)]"
                title="Notifications"
                aria-label="Notifications"
              >
                {notificationBellIcon}
                <UnreadBadge count={badgeCount} />
              </button>
            )}

            <Link
              href="/search"
              className="px-2 sm:px-3 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--gold)] transition-colors"
              onClick={leaveProfileEdit("/search")}
            >
              Discover
            </Link>

            <Link
              href="/communities"
              className="px-2 sm:px-3 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--gold)] transition-colors hidden sm:block"
              onClick={leaveProfileEdit("/communities")}
            >
              Communities
            </Link>

            {loading ? (
              <div className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] animate-pulse" />
            ) : user ? (
              <>
                <Link
                  href="/messages"
                  className="px-2 sm:px-3 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--gold)] transition-colors"
                  onClick={leaveProfileEdit("/messages")}
                >
                  Messages
                </Link>
                <Link
                  href="/watchlists"
                  className="px-2 sm:px-3 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--gold)] transition-colors hidden lg:block"
                  onClick={leaveProfileEdit("/watchlists")}
                >
                  My Watchlists
                </Link>
                <Link
                  href="/my-reviews"
                  className="px-2 sm:px-3 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--gold)] transition-colors"
                  onClick={leaveProfileEdit("/my-reviews")}
                >
                  My reviews
                </Link>
                <Link
                  href="/profile/me"
                  className="ml-1"
                  title="Your profile"
                  onClick={leaveProfileEdit("/profile/me")}
                >
                  <Avatar url={avatarUrl} name={profileName} size={36} />
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(true)}
                  className="hover-sign-out text-xs font-medium text-red-400 ml-1"
                >
                  Sign out
                </button>
                <div className="relative ml-1" ref={settingsMenuRef}>
                  <button
                    type="button"
                    aria-label="Settings and legal"
                    aria-expanded={settingsMenuOpen}
                    onClick={() => setSettingsMenuOpen((open) => !open)}
                    className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                      />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </button>
                  {settingsMenuOpen && (
                    <div className="nav-settings-menu absolute right-0 mt-1 min-w-[12rem] w-max rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] shadow-lg py-1 z-30">
                      <Link
                        href="/settings"
                        className="block px-4 py-2.5 text-sm text-white no-link-hover whitespace-nowrap"
                        onClick={() => setSettingsMenuOpen(false)}
                      >
                        Settings
                      </Link>
                      <Link
                        href="/terms"
                        className="block px-4 py-2.5 text-sm text-white no-link-hover whitespace-nowrap"
                        onClick={() => setSettingsMenuOpen(false)}
                      >
                        Terms &amp; Conditions
                      </Link>
                      <Link
                        href="/privacy"
                        className="block px-4 py-2.5 text-sm text-white no-link-hover whitespace-nowrap"
                        onClick={() => setSettingsMenuOpen(false)}
                      >
                        Privacy Policy
                      </Link>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <Link href="/auth" className="ml-2 btn-gold text-sm">Login / Sign up</Link>
            )}
          </nav>
        </div>
        {mobileMenuOpen && (
          <nav
            id="mobile-navigation"
            ref={mobileMenuRef}
            aria-label="Mobile navigation"
            className="lg:hidden flex flex-col border-t border-[var(--border)] py-2"
          >
            <Link href="/" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/")}>
              Home
            </Link>
            {user && (
              <Link href="/profile/me" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/profile/me")}>
                Profile
              </Link>
            )}
            <Link
              href="/settings"
              className="px-3 py-2.5 text-sm text-white"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsMenuOpen(false);
              }}
            >
              Settings
            </Link>
            <Link
              href="/terms"
              className="px-3 py-2.5 text-sm text-white"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsMenuOpen(false);
              }}
            >
              Terms &amp; Conditions
            </Link>
            <Link
              href="/privacy"
              className="px-3 py-2.5 text-sm text-white"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsMenuOpen(false);
              }}
            >
              Privacy Policy
            </Link>
            <Link href="/search" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/search")}>
              Discover
            </Link>
            <Link href="/communities" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/communities")}>
              Communities
            </Link>
            {user ? (
              <>
                <Link href="/messages" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/messages")}>
                  Messages
                </Link>
                <Link href="/watchlists" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/watchlists")}>
                  My Watchlists
                </Link>
                <Link href="/my-reviews" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/my-reviews")}>
                  My reviews
                </Link>
                <button
                  type="button"
                  className="px-3 py-2.5 text-left text-sm text-red-400 hover-sign-out"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setConfirmSignOut(true);
                  }}
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link href="/auth" className="px-3 py-2.5 text-sm text-white" onClick={mobileNavClick("/auth")}>
                Login / Sign up
              </Link>
            )}
          </nav>
        )}
      </div>

      {mounted && user && createPortal(
        <button
          type="button"
          onClick={() => void openNotifications()}
          className="notif-trigger notif-trigger-fab relative text-[var(--text-secondary)]"
          title="Notifications"
          aria-label="Notifications"
        >
          {notificationBellIcon}
          <UnreadBadge count={badgeCount} />
        </button>,
        document.body
      )}

      {mounted && showNotifications && createPortal(
        <div
          className="fixed inset-0 z-[85] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setShowNotifications(false)}
        >
          <div
            className="cinema-card p-6 w-full max-w-md max-h-[75vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Notifications</h2>
              <button onClick={() => setShowNotifications(false)} className="text-2xl text-[var(--text-muted)] hover:text-white">×</button>
            </div>

            {messageGroups.length === 0 && notifications.length === 0 && (
              <p className="text-sm text-[var(--text-muted)]">No notifications yet.</p>
            )}

            <div className="space-y-3">
              {messageGroups.map((group) => (
                <button
                  key={group.conversationId}
                  onClick={() => {
                    setShowNotifications(false);
                    router.push(`/messages?to=${group.profile?.id || ""}`);
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded bg-[var(--bg-elevated)] text-left hover:border-[var(--gold)]"
                >
                  <Avatar url={group.profile?.avatar_url} name={displayName(group.profile)} size={40} />
                  <div className="min-w-0 flex items-center gap-2">
                    <p className="text-sm font-medium truncate">{displayName(group.profile)}</p>
                    <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" aria-label="Unread messages" />
                  </div>
                </button>
              ))}

              {notifications.map((item) => (
                <div key={item.id} className="p-3 rounded bg-[var(--bg-elevated)]">
                  <p className="text-sm mb-2">{item.body}</p>
                  <div className="flex items-center gap-3">
                    {item.link && (
                      <Link
                        href={item.link}
                        onClick={() => setShowNotifications(false)}
                        className="text-xs text-gold hover:underline"
                      >
                        Open
                      </Link>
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
          </div>
        </div>,
        document.body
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
            void decideFollowRequest(next.item, next.approve);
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
            void decideDmRequest(next.item, next.approve);
          }}
        />
      )}

      {mounted && confirmSignOut && createPortal(
        <div className="fixed inset-0 z-[80] bg-black/70 flex items-center justify-center p-4">
          <div className="cinema-card p-6 w-full max-w-sm text-center">
            <img src={FLIXXED_LOGO_SRC} alt="Flixxed" className="mx-auto mb-4 h-12 w-auto" />
            <h2 className="text-lg font-semibold mb-2">Are you sure you want to sign out?</h2>
            <p className="text-sm text-[var(--text-secondary)] mb-5">You will need to sign in again to use your account.</p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => setConfirmSignOut(false)} className="btn-outline-gold text-sm">
                Cancel
              </button>
              <button onClick={handleSignOut} className="btn-gold text-sm">
                Sign out
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </header>
  );
}
