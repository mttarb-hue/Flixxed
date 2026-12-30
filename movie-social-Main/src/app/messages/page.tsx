"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Avatar from "@/components/Avatar";
import MessageTicks from "@/components/MessageTicks";
import TypingLabel from "@/components/TypingLabel";
import { displayName, profileHref, reportUsername } from "@/lib/profile";
import {
  markConversationRead,
  markMessagesDelivered,
  unreadCountsByConversation,
} from "@/lib/messages";
import { canEditChatMessage } from "@/lib/chatEdit";
import { deleteDirectMessage, editDirectMessage } from "@/lib/messageMutations";
import ReportModal from "@/components/ReportModal";
import ConfirmDialog from "@/components/ConfirmDialog";
import ChatReactions from "@/components/ChatReactions";
import {
  buildReactionMap,
  emptyReactionSummary,
  toggleReactionSummary,
  type ChatReactionEmoji,
  type ChatReactionSummary,
} from "@/lib/chatReactions";
import { fetchDmReactions, toggleDmReaction } from "@/lib/chatReactionMutations";
import BrandLoading from "@/components/BrandLoading";
import { notifyDmRequest } from "@/lib/dmRequestNotifications";

interface ConversationRow {
  id: string;
  status: "pending" | "accepted" | "declined";
  requested_by: string | null;
  other: {
    id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
  lastMessage?: string;
  unreadCount?: number;
}

function MessagesContent() {
  const supabase = createClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toUserId = searchParams.get("to");
  const conversationParam = searchParams.get("conversation");

  const [user, setUser] = useState<any>(null);
  const [myName, setMyName] = useState("Someone");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"inbox" | "requests">("inbox");
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const [requestDraft, setRequestDraft] = useState("");
  const [targetProfile, setTargetProfile] = useState<any>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [typingByConversation, setTypingByConversation] = useState<Record<string, string>>({});
  const typingTimers = useRef<Record<string, number>>({});
  const lastTypedAt = useRef(0);
  const typingChannel = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [confirmDeleteMessageId, setConfirmDeleteMessageId] = useState<string | null>(null);
  const [reportMessage, setReportMessage] = useState<any>(null);
  const [dmReactions, setDmReactions] = useState<Record<string, ChatReactionSummary>>({});
  const messagesRef = useRef<any[]>([]);

  const active = conversations.find((c) => c.id === activeId) || null;
  const showThread = !!(active || targetProfile);

  function closeThread() {
    setActiveId(null);
    setTargetProfile(null);
    setMessages([]);
    setEditingMessageId(null);
    setEditDraft("");
  }

  useEffect(() => {
    loadAll();
  }, [toUserId, conversationParam]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel("flixxed-typing")
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (!payload?.conversationId || payload.userId === user.id) return;
        setTypingByConversation((current) => ({
          ...current,
          [payload.conversationId]: payload.name || "Someone",
        }));
        window.clearTimeout(typingTimers.current[payload.conversationId]);
        typingTimers.current[payload.conversationId] = window.setTimeout(() => {
          setTypingByConversation((current) => {
            const next = { ...current };
            delete next[payload.conversationId];
            return next;
          });
        }, 1800);
      })
      .subscribe();
    typingChannel.current = channel;

    return () => {
      typingChannel.current = null;
      supabase.removeChannel(channel);
    };
  }, [user]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (!activeId) return;
    loadMessages(activeId);

    const receiptTimer = window.setInterval(() => {
      void supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", activeId)
        .order("created_at", { ascending: true })
        .then(({ data }) => {
          if (data) {
            setMessages(data);
            void refreshDmReactions(data);
          }
        });
    }, 2000);

    const channel = supabase
      .channel(`conversation:${activeId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeId}`,
        },
        (payload) => {
          const row = payload.new as any;
          setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
          if (row.sender_id !== user?.id) {
            void markConversationRead(supabase, activeId, user?.id);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeId}`,
        },
        (payload) => {
          const row = payload.new as any;
          setMessages((prev) => prev.map((msg) => (msg.id === row.id ? { ...msg, ...row } : msg)));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversations",
          filter: `id=eq.${activeId}`,
        },
        () => {
          loadAll();
        }
      )
      .subscribe();

    const reactionChannel = supabase
      .channel(`conversation-reactions:${activeId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_reactions" },
        () => {
          void refreshDmReactions();
        }
      )
      .subscribe();

    return () => {
      window.clearInterval(receiptTimer);
      supabase.removeChannel(channel);
      supabase.removeChannel(reactionChannel);
    };
  }, [activeId, user?.id]);

  async function refreshDmReactions(forMessages?: any[]) {
    const list = forMessages ?? messagesRef.current;
    const ids = list.map((m) => m.id);
    if (ids.length === 0) return;
    const { rows, missing } = await fetchDmReactions(supabase, ids);
    if (missing) return;
    const next = buildReactionMap(rows, ids, "message_id", user?.id);
    setDmReactions(next);
  }

  async function loadAll() {
    setLoading(true);
    setError("");
    const { data: { user } } = await supabase.auth.getUser();
    setUser(user);
    if (!user) {
      router.push("/auth");
      return;
    }

    const { data: me } = await supabase
      .from("profiles")
      .select("display_name, username")
      .eq("id", user.id)
      .maybeSingle();
    setMyName(displayName(me));
    await markMessagesDelivered(supabase);

    const { data: parts, error: partsError } = await supabase
      .from("conversation_participants")
      .select("conversation_id")
      .eq("user_id", user.id);

    if (partsError) {
      setError("Messages need the latest Supabase SQL. Run supabase-updates.sql, then enable Realtime.");
      setLoading(false);
      return;
    }

    const ids = (parts || []).map((p: any) => p.conversation_id);
    let rows: ConversationRow[] = [];

    if (ids.length > 0) {
      const { data: convos } = await supabase
        .from("conversations")
        .select("id, status, requested_by")
        .in("id", ids)
        .neq("status", "declined");

      const { data: allParts } = await supabase
        .from("conversation_participants")
        .select("conversation_id, user_id, profiles:user_id(id, username, display_name, avatar_url)")
        .in("conversation_id", ids);

      rows = (convos || []).map((convo: any) => {
        const otherPart = (allParts || []).find(
          (p: any) => p.conversation_id === convo.id && p.user_id !== user.id
        );
        const otherProfile = Array.isArray(otherPart?.profiles)
          ? otherPart.profiles[0]
          : otherPart?.profiles;
        return {
          id: convo.id,
          status: convo.status || "pending",
          requested_by: convo.requested_by,
          other: otherProfile || null,
        };
      });
    }

    const unreadMap = await unreadCountsByConversation(
      supabase,
      user.id,
      rows.map((row) => row.id)
    );
    rows = rows.map((row) => ({ ...row, unreadCount: unreadMap[row.id] || 0 }));

    setConversations(rows);

    if (conversationParam) {
      const existingConvo = rows.find((row) => row.id === conversationParam);
      if (existingConvo) {
        setActiveId(existingConvo.id);
        setTab(
          existingConvo.status === "pending" && existingConvo.requested_by !== user.id
            ? "requests"
            : "inbox"
        );
        setTargetProfile(null);
      }
    } else if (toUserId && toUserId !== user.id) {
      const existing = rows.find((row) => row.other?.id === toUserId);
      if (existing) {
        setActiveId(existing.id);
        setTab(existing.status === "pending" && existing.requested_by !== user.id ? "requests" : "inbox");
        setTargetProfile(null);
      } else {
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, username, display_name, avatar_url")
          .eq("id", toUserId)
          .maybeSingle();
        setTargetProfile(profile);
        setActiveId(null);
      }
    }

    setLoading(false);
  }

  async function loadMessages(conversationId: string) {
    const { data } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    setMessages(data || []);
    const { data: { user: currentUser } } = await supabase.auth.getUser();
    const marked = await markConversationRead(supabase, conversationId, currentUser?.id);
    const refreshed = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    const loaded = refreshed.data || data || [];
    setMessages(loaded);
    await refreshDmReactions(loaded);
    if (marked) {
      setConversations((current) =>
        current.map((row) => (row.id === conversationId ? { ...row, unreadCount: 0 } : row))
      );
    } else {
      setError("Unread counts and blue ticks need supabase-updates-7.sql run in Supabase.");
    }
  }

  async function reactToDm(messageId: string, emoji: ChatReactionEmoji) {
    if (!user) return;
    const prior = dmReactions[messageId] || emptyReactionSummary();
    setDmReactions((current) => ({
      ...current,
      [messageId]: toggleReactionSummary(current[messageId] || emptyReactionSummary(), emoji),
    }));
    const mutationError = await toggleDmReaction(supabase, user.id, messageId, emoji);
    if (mutationError === "missing") {
      setDmReactions((current) => ({ ...current, [messageId]: prior }));
      setError("Reactions need supabase-updates-22.sql and supabase-updates-23.sql run in Supabase.");
      return;
    }
    if (mutationError) {
      setDmReactions((current) => ({ ...current, [messageId]: prior }));
      setError(mutationError);
      return;
    }
    await refreshDmReactions();
  }

  function sendTyping() {
    if (!user || !activeId) return;
    const now = Date.now();
    if (now - lastTypedAt.current < 700) return;
    lastTypedAt.current = now;
    void typingChannel.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { conversationId: activeId, userId: user.id, name: myName },
    });
  }

  async function sendRequest() {
    if (!user || !targetProfile || !requestDraft.trim()) return;
    setSending(true);
    setError("");

    const { data: conversationId, error: startError } = await supabase.rpc("start_direct_message", {
      p_other_user: targetProfile.id,
      p_body: requestDraft.trim(),
    });

    setSending(false);
    if (startError || !conversationId) {
      setError(
        startError?.message?.includes("start_direct_message")
          ? "Could not send the request. Run supabase-updates-4.sql in Supabase, then try again."
          : startError?.message || "Could not send the request. Run supabase-updates-4.sql in Supabase."
      );
      return;
    }

    const { data: senderProfile } = await supabase
      .from("profiles")
      .select("display_name, username")
      .eq("id", user.id)
      .maybeSingle();
    await notifyDmRequest(supabase, targetProfile.id, user.id, senderProfile, conversationId);

    setRequestDraft("");
    setTargetProfile(null);
    router.replace("/messages");
    await loadAll();
    setActiveId(conversationId);
  }

  async function saveMessageEdit(messageId: string) {
    if (!editDraft.trim() || !user) return;
    const mutationError = await editDirectMessage(supabase, messageId, editDraft, user.id);
    if (mutationError) {
      setError(
        mutationError.includes("edited_at")
          ? "Editing needs supabase-updates-15.sql run in Supabase."
          : mutationError.includes("edit_direct_message")
            ? "Editing needs supabase-updates-16.sql run in Supabase."
            : mutationError
      );
      return;
    }
    setEditingMessageId(null);
    setEditDraft("");
    if (active) await loadMessages(active.id);
  }

  async function removeMessage(messageId: string) {
    if (!user) return;
    const mutationError = await deleteDirectMessage(supabase, messageId, user.id);
    setConfirmDeleteMessageId(null);
    if (mutationError) {
      setError(
        mutationError.includes("delete_direct_message")
          ? "Deleting needs supabase-updates-16.sql run in Supabase."
          : mutationError
      );
      return;
    }
    if (editingMessageId === messageId) {
      setEditingMessageId(null);
      setEditDraft("");
    }
    if (active) await loadMessages(active.id);
  }

  async function submitDmReport(reason: string, description: string) {
    if (!reportMessage || !active) return "Nothing to report.";
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reason,
        description,
        reportedUsername: reportUsername(active.other),
        reportedUserId: reportMessage.sender_id,
        conversationId: active.id,
        messageId: reportMessage.id,
        kind: "dm",
      }),
    });
    const data = await res.json();
    if (!res.ok) return data.error || "Could not send that report.";
    return null;
  }

  async function sendMessage() {
    if (!user || !active || !draft.trim()) return;
    if (active.status === "pending" && active.requested_by !== user.id) {
      setError("Accept this request before you reply.");
      return;
    }
    setSending(true);
    const { error: msgError } = await supabase.rpc("send_direct_message", {
      p_conversation_id: active.id,
      p_body: draft.trim(),
    });
    setSending(false);
    if (msgError) {
      setError(
        msgError.message.includes("send_direct_message")
          ? "Could not send the message. Run supabase-updates-4.sql in Supabase, then try again."
          : msgError.message
      );
    } else {
      setDraft("");
      await loadMessages(active.id);
    }
  }

  async function respondToRequest(accept: boolean) {
    if (!active) return;
    const { error: updateError } = await supabase
      .from("conversations")
      .update({ status: accept ? "accepted" : "declined", updated_at: new Date().toISOString() })
      .eq("id", active.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    if (!accept) {
      setActiveId(null);
      setMessages([]);
    }
    await loadAll();
  }

  const inbox = useMemo(
    () => conversations.filter((c) => c.status === "accepted" || c.requested_by === user?.id),
    [conversations, user]
  );
  const requests = useMemo(
    () => conversations.filter((c) => c.status === "pending" && c.requested_by !== user?.id),
    [conversations, user]
  );
  const visible = tab === "inbox" ? inbox : requests;

  if (loading) {
    return <BrandLoading label="Loading messages..." />;
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-6 lg:py-10 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className={`mb-4 sm:mb-6 ${showThread ? "hidden lg:block" : ""}`}>
        <h1 className="text-2xl sm:text-3xl font-bold mb-1 sm:mb-2">Messages</h1>
        <p className="text-sm sm:text-base text-[var(--text-secondary)]">
          Direct messages start as requests. The other person has to accept before a chat is open.
        </p>
      </div>
      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

      <div className="grid lg:grid-cols-[minmax(0,280px)_1fr] gap-3 sm:gap-4 min-h-0 lg:min-h-[min(680px,calc(100dvh-12rem))]">
        <div className={`cinema-card p-3 ${showThread ? "hidden lg:block" : ""}`}>
          <div className="flex gap-2 mb-3">
            <button
              onClick={() => setTab("inbox")}
              className={`flex-1 text-sm py-2 rounded ${tab === "inbox" ? "btn-gold" : "btn-outline-gold"}`}
            >
              Inbox
            </button>
            <button
              onClick={() => setTab("requests")}
              className={`flex-1 text-sm py-2 rounded ${tab === "requests" ? "btn-gold" : "btn-outline-gold"}`}
            >
              Requests {requests.length > 0 ? `(${requests.length})` : ""}
            </button>
          </div>
          <div className="space-y-2">
            {visible.length === 0 && (
              <p className="text-sm text-[var(--text-muted)] p-3">
                {tab === "requests" ? "No message requests." : "No conversations yet."}
              </p>
            )}
            {visible.map((convo) => (
              <button
                key={convo.id}
                onClick={() => {
                  setActiveId(convo.id);
                  setTargetProfile(null);
                }}
                className={`w-full flex items-center gap-3 p-3 rounded text-left min-h-[4.5rem] ${
                  activeId === convo.id ? "bg-[var(--bg-elevated)]" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Avatar
                  url={convo.other?.avatar_url}
                  name={displayName(convo.other)}
                  size={36}
                  presenceUserId={convo.other?.id}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate flex items-center gap-1.5">
                    <span className="truncate">{displayName(convo.other)}</span>
                    {(convo.unreadCount || 0) > 0 && (
                      <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" aria-label="Unread messages" />
                    )}
                  </p>
                  {typingByConversation[convo.id] ? (
                    <TypingLabel name={typingByConversation[convo.id]} />
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      {convo.status === "pending"
                        ? convo.requested_by === user?.id
                          ? "Request sent"
                          : "Wants to message you"
                        : "Chat"}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div
          className={`cinema-card p-3 sm:p-4 flex flex-col min-h-[min(640px,calc(100dvh-10rem))] lg:min-h-[min(640px,calc(100dvh-12rem))] ${
            showThread ? "" : "hidden lg:flex"
          }`}
        >
          {targetProfile ? (
            <div className="flex-1 flex flex-col min-h-0">
              <button
                type="button"
                onClick={closeThread}
                className="lg:hidden mb-3 text-sm text-gold hover:underline text-left touch-manipulation"
              >
                ← Conversations
              </button>
              <div className="flex items-center gap-3 mb-4">
                <Avatar url={targetProfile.avatar_url} name={displayName(targetProfile)} size={40} />
                <div>
                  <p className="font-medium">{displayName(targetProfile)}</p>
                  <p className="text-xs text-[var(--text-muted)]">This will be sent as a message request.</p>
                </div>
              </div>
              <textarea
                className="cinema-input min-h-[120px] mb-3"
                placeholder="Write a message request..."
                value={requestDraft}
                onChange={(e) => setRequestDraft(e.target.value)}
              />
              <button onClick={sendRequest} disabled={sending || !requestDraft.trim()} className="btn-gold self-start">
                {sending ? "Sending..." : "Send request"}
              </button>
            </div>
          ) : active ? (
            <>
              <button
                type="button"
                onClick={closeThread}
                className="lg:hidden mb-3 text-sm text-gold hover:underline text-left touch-manipulation shrink-0"
              >
                ← Conversations
              </button>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 pb-3 border-b border-[var(--border)] shrink-0">
                <Link href={profileHref(active.other || { id: "" })} className="flex items-center gap-3 min-w-0">
                  <Avatar
                    url={active.other?.avatar_url}
                    name={displayName(active.other)}
                    size={40}
                    presenceUserId={active.other?.id}
                  />
                  <div>
                    <p className="font-medium">{displayName(active.other)}</p>
                    {active.status === "pending" && (
                      <p className="text-xs text-[var(--text-muted)]">
                        {active.requested_by === user?.id ? "Waiting for them to accept" : "Message request"}
                      </p>
                    )}
                  </div>
                </Link>
                {active.status === "pending" && active.requested_by !== user?.id && (
                  <div className="flex gap-2 w-full sm:w-auto">
                    <button onClick={() => respondToRequest(true)} className="btn-gold text-sm flex-1 sm:flex-none">
                      Accept
                    </button>
                    <button onClick={() => respondToRequest(false)} className="btn-outline-gold text-sm flex-1 sm:flex-none">
                      Decline
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain space-y-3 mb-4 min-h-[12rem] lg:min-h-[320px]">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`relative max-w-[min(88%,20rem)] sm:max-w-[80%] px-3 py-2 rounded-lg text-sm ${
                      msg.sender_id === user?.id
                        ? "ml-auto bg-[var(--gold)] text-[#0a0c12]"
                        : "bg-[var(--bg-elevated)] pr-7"
                    }`}
                  >
                    {editingMessageId === msg.id ? (
                      <div className="space-y-2">
                        <input
                          className="cinema-input text-sm text-[var(--text-primary)]"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void saveMessageEdit(msg.id);
                            }
                          }}
                        />
                        <div className="flex gap-2">
                          <button type="button" onClick={() => void saveMessageEdit(msg.id)} className="text-xs underline">
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMessageId(null);
                              setEditDraft("");
                            }}
                            className="text-xs underline opacity-80"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {msg.body}
                        {msg.edited_at && (
                          <span className="text-[10px] opacity-70 ml-1">(edited)</span>
                        )}
                      </>
                    )}
                    {canEditChatMessage(msg.created_at, msg.sender_id, user?.id) && editingMessageId !== msg.id && (
                      <div className="flex gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMessageId(msg.id);
                            setEditDraft(msg.body || "");
                          }}
                          className="hover-action-text text-[10px] opacity-80"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMessageId(msg.id)}
                          className="hover-action-text text-[10px] opacity-80"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                    <MessageTicks
                      mine={msg.sender_id === user?.id}
                      createdAt={msg.created_at}
                      deliveredAt={msg.delivered_at}
                      readAt={msg.read_at}
                    />
                    {msg.sender_id !== user?.id && editingMessageId !== msg.id && (
                      <>
                        <ChatReactions
                          summary={dmReactions[msg.id] || emptyReactionSummary()}
                          onPick={(emoji) => void reactToDm(msg.id, emoji)}
                        />
                        <button
                          type="button"
                          onClick={() => setReportMessage(msg)}
                          className="hover-action-text absolute bottom-1.5 right-2 text-[10px] text-[#ff2a2a]"
                        >
                          Report
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>

              {active.status === "accepted" || active.requested_by === user?.id ? (
                <div>
                  {typingByConversation[active.id] && (
                    <div className="mb-2">
                      <TypingLabel name={typingByConversation[active.id]} />
                    </div>
                  )}
                  <div className="flex gap-2 shrink-0">
                    <input
                      className="cinema-input min-w-0 flex-1 text-base sm:text-sm"
                      placeholder={active.status === "pending" ? "Add another message to your request..." : "Write a message..."}
                      value={draft}
                      onChange={(e) => {
                        setDraft(e.target.value);
                        sendTyping();
                      }}
                      onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                    />
                    <button onClick={sendMessage} disabled={sending} className="btn-gold shrink-0 px-4">
                      Send
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">Accept this request to reply.</p>
              )}
            </>
          ) : (
            <div className="flex-1 hidden lg:flex items-center justify-center text-[var(--text-muted)] text-sm text-center px-4">
              Choose a conversation, or open someone’s profile and tap Message.
            </div>
          )}
        </div>
      </div>

      {confirmDeleteMessageId && (
        <ConfirmDialog
          title="Delete this message?"
          confirmLabel="Delete"
          onCancel={() => setConfirmDeleteMessageId(null)}
          onConfirm={() => void removeMessage(confirmDeleteMessageId)}
        />
      )}
      {reportMessage && active && (
        <ReportModal
          username={reportUsername(active.other)}
          onClose={() => setReportMessage(null)}
          onSubmit={submitDmReport}
        />
      )}
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<BrandLoading />}>
      <MessagesContent />
    </Suspense>
  );
}
