"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Avatar from "@/components/Avatar";
import ConfirmDialog from "@/components/ConfirmDialog";
import ReportModal from "@/components/ReportModal";
import EditCommunityModal from "@/components/EditCommunityModal";
import { displayName, profileHref, reportUsername } from "@/lib/profile";
import { canEditChatMessage } from "@/lib/chatEdit";
import { deleteCommunityChatMessage, editCommunityChatMessage } from "@/lib/messageMutations";
import { notifyCommunityMembers } from "@/lib/communityNotify";
import { findMentionedUserIds, mentionSnippet, type MentionMember } from "@/lib/communityMentions";
import { notifyUsers } from "@/lib/notifications";
import TypingLabel from "@/components/TypingLabel";
import JoinCommunityModal from "@/components/JoinCommunityModal";
import {
  type CommunityNotificationPref,
  shouldNotifyCommunityMentions,
  updateCommunityMemberNotificationPref,
} from "@/lib/communityNotificationPref";
import ChatReactions from "@/components/ChatReactions";
import BrandLoading from "@/components/BrandLoading";
import { FLIXXED_LOGO_SRC } from "@/lib/brand";
import {
  buildReactionMap,
  emptyReactionSummary,
  toggleReactionSummary,
  type ChatReactionEmoji,
  type ChatReactionSummary,
} from "@/lib/chatReactions";
import {
  fetchCommunityPostReactions,
  toggleCommunityPostReaction,
} from "@/lib/chatReactionMutations";

function PhotoIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
}

function ClipIcon() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
    </svg>
  );
}

function ProfileChip({
  profile,
  userId,
  size,
}: {
  profile: any;
  userId?: string;
  size: number;
}) {
  const href = profileHref({ id: profile?.id || userId || "", username: profile?.username });
  return (
    <Link href={href} className="flex items-center gap-2 min-w-0 hover:text-gold">
      <Avatar
        url={profile?.avatar_url}
        name={displayName(profile)}
        size={size}
        presenceUserId={profile?.id || userId}
      />
      <span className="truncate">{profile?.display_name || profile?.username || "User"}</span>
    </Link>
  );
}

function formatStamp(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatJoined(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function accessError(message: string) {
  if (
    message.includes("permission denied") ||
    message.includes("community_members") ||
    message.includes("community_posts") ||
    message.includes("community_admin_requests") ||
    message.includes("leave_community") ||
    message.includes("parent_id") ||
    message.includes("attachment_")
  ) {
    return "Community features need supabase-updates-10.sql and supabase-updates-11.sql run in Supabase.";
  }
  return message;
}

export default function CommunityClient() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const communityId = params.id as string;
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const shouldAutoScrollChatRef = useRef(true);
  const previousChatCountRef = useRef(0);
  const forceScrollChatRef = useRef(true);
  const previousChatTabRef = useRef<"chat" | "posts" | "members" | null>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);
  const postFileRef = useRef<HTMLInputElement>(null);
  const postPhotoRef = useRef<HTMLInputElement>(null);

  const scrollChatToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const chatContainer = chatContainerRef.current;
    if (!chatContainer) return;
    chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior });
  }, []);

  const keepComposeInputVisible = useCallback(() => {
    window.requestAnimationFrame(() => {
      chatInputRef.current?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
    });
  }, []);

  const [community, setCommunity] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [adminRequests, setAdminRequests] = useState<Record<string, string>>({});
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isMember, setIsMember] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRequested, setAdminRequested] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"chat" | "posts" | "members">("chat");
  const [newMessage, setNewMessage] = useState("");
  const [newPost, setNewPost] = useState("");
  const [chatFile, setChatFile] = useState<File | null>(null);
  const [postFile, setPostFile] = useState<File | null>(null);
  const [chatPreview, setChatPreview] = useState<string | null>(null);
  const [postPreview, setPostPreview] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<any>(null);
  const [actionError, setActionError] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmAdminRequest, setConfirmAdminRequest] = useState(false);
  const [adminDecision, setAdminDecision] = useState<{ userId: string; approve: boolean } | null>(null);
  const [confirmDeletePost, setConfirmDeletePost] = useState<string | null>(null);
  const [confirmDeleteChat, setConfirmDeleteChat] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<any>(null);
  const [showEditCommunity, setShowEditCommunity] = useState(false);
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editChatDraft, setEditChatDraft] = useState("");
  const [postReactions, setPostReactions] = useState<Record<string, ChatReactionSummary>>({});
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showNotifPrefModal, setShowNotifPrefModal] = useState(false);
  const [myNotificationPref, setMyNotificationPref] = useState<CommunityNotificationPref>("all");
  const [myChatName, setMyChatName] = useState("Someone");
  const [typingName, setTypingName] = useState<string | null>(null);
  const communityTypingChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const communityTypingClearRef = useRef<number | null>(null);
  const lastCommunityTypedAtRef = useRef(0);

  useEffect(() => {
    loadCommunity();
  }, [communityId]);

  useEffect(() => {
    if (!communityId || !currentUser?.id || !isMember) {
      setTypingName(null);
      return;
    }

    const channel = supabase
      .channel(`community-typing:${communityId}`, {
        config: { broadcast: { self: false } },
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (!payload?.userId || payload.userId === currentUser.id) return;
        setTypingName(typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : "Someone");
        if (communityTypingClearRef.current) {
          window.clearTimeout(communityTypingClearRef.current);
        }
        communityTypingClearRef.current = window.setTimeout(() => {
          setTypingName(null);
        }, 1800);
      })
      .subscribe();

    communityTypingChannelRef.current = channel;

    return () => {
      if (communityTypingClearRef.current) {
        window.clearTimeout(communityTypingClearRef.current);
        communityTypingClearRef.current = null;
      }
      communityTypingChannelRef.current = null;
      setTypingName(null);
      void supabase.removeChannel(channel);
    };
  }, [communityId, currentUser?.id, isMember]);

  function sendCommunityTyping() {
    if (!currentUser?.id || !isMember) return;
    const now = Date.now();
    if (now - lastCommunityTypedAtRef.current < 700) return;
    lastCommunityTypedAtRef.current = now;
    void communityTypingChannelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { communityId, userId: currentUser.id, name: myChatName },
    });
  }

  useEffect(() => {
    if (!communityId || !isMember) return;
    const timer = window.setInterval(() => {
      void loadPosts();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [communityId, isMember]);

  useEffect(() => {
    if (!chatFile || !chatFile.type.startsWith("image/")) {
      setChatPreview(null);
      return;
    }
    const url = URL.createObjectURL(chatFile);
    setChatPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [chatFile]);

  useEffect(() => {
    if (!postFile || !postFile.type.startsWith("image/")) {
      setPostPreview(null);
      return;
    }
    const url = URL.createObjectURL(postFile);
    setPostPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [postFile]);

  function takeChatImage(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setActionError("Live chat can only attach photos.");
      return;
    }
    setActionError("");
    setChatFile(file);
  }

  function handleChatPaste(event: ClipboardEvent<HTMLInputElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          takeChatImage(file);
        }
        return;
      }
    }
  }

  async function loadPosts(memberOverride?: boolean) {
    if (!(memberOverride ?? isMember)) {
      setPosts([]);
      setPostReactions({});
      return;
    }
    const { data: postData, error } = await supabase
      .from("community_posts")
      .select("*, profiles:user_id(id, username, display_name, avatar_url)")
      .eq("community_id", communityId)
      .order("created_at", { ascending: true });
    if (error) {
      setActionError(accessError(error.message));
      return;
    }
    const nextPosts = postData || [];
    setPosts(nextPosts);
    const postIds = nextPosts.map((p) => p.id);
    if (postIds.length === 0) return;
    const { rows, missing } = await fetchCommunityPostReactions(supabase, postIds);
    if (!missing) {
      const { data: { user } } = await supabase.auth.getUser();
      setPostReactions(buildReactionMap(rows, postIds, "community_post_id", user?.id));
    }
  }

  async function reactToCommunityPost(postId: string, emoji: ChatReactionEmoji) {
    if (!currentUser) return;
    const prior = postReactions[postId] || emptyReactionSummary();
    setPostReactions((current) => ({
      ...current,
      [postId]: toggleReactionSummary(current[postId] || emptyReactionSummary(), emoji),
    }));
    const mutationError = await toggleCommunityPostReaction(supabase, currentUser.id, postId, emoji);
    if (mutationError === "missing") {
      setPostReactions((current) => ({ ...current, [postId]: prior }));
      setActionError("Reactions need supabase-updates-22.sql and supabase-updates-23.sql run in Supabase.");
      return;
    }
    if (mutationError) {
      setPostReactions((current) => ({ ...current, [postId]: prior }));
      setActionError(mutationError);
      return;
    }
    await loadPosts();
  }

  async function loadCommunity() {
    setLoading(true);
    setActionError("");
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUser(user);
    if (user) {
      const { data: me } = await supabase
        .from("profiles")
        .select("display_name, username")
        .eq("id", user.id)
        .maybeSingle();
      setMyChatName(displayName(me));
    } else {
      setMyChatName("Someone");
    }

    const { data: comm } = await supabase
      .from("communities")
      .select("*")
      .eq("id", communityId)
      .single();

    if (!comm) {
      setLoading(false);
      return;
    }
    setCommunity(comm);

    const { data: mems, error: membersError } = await supabase
      .from("community_members")
      .select("*, profiles:user_id(id, username, display_name, avatar_url)")
      .eq("community_id", communityId);

    if (membersError) setActionError(accessError(membersError.message));

    const allMembers = mems || [];
    const activeMembers = allMembers.filter((m: any) => m.status === "active");
    if (comm.created_by && !activeMembers.some((m: any) => m.user_id === comm.created_by)) {
      const { data: creator } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .eq("id", comm.created_by)
        .maybeSingle();
      activeMembers.unshift({
        user_id: comm.created_by,
        role: "owner",
        status: "active",
        joined_at: comm.created_at,
        profiles: creator,
      });
    }
    setMembers(activeMembers);

    let memberCanView = false;
    if (user) {
      const myMembership = allMembers.find((m: any) => m.user_id === user.id);
      const creator = user.id === comm.created_by;
      memberCanView = creator || myMembership?.status === "active";
      setIsMember(memberCanView);
      setIsPending(myMembership?.status === "pending");
      setIsAdmin(creator || myMembership?.role === "owner" || myMembership?.role === "mod");
      setMyNotificationPref(
        (myMembership?.notification_pref as CommunityNotificationPref | undefined) || "all"
      );

      if (!memberCanView) {
        setPosts([]);
        setPostReactions({});
        setTab("members");
      }

      const { data: request } = await supabase
        .from("community_admin_requests")
        .select("status")
        .eq("community_id", communityId)
        .eq("user_id", user.id)
        .maybeSingle();
      setAdminRequested(request?.status === "pending");
    }

    const { data: requests } = await supabase
      .from("community_admin_requests")
      .select("user_id, status")
      .eq("community_id", communityId);
    const requestMap: Record<string, string> = {};
    (requests || []).forEach((row: any) => {
      requestMap[row.user_id] = row.status;
    });
    setAdminRequests(requestMap);

    await loadPosts(memberCanView);
    setLoading(false);
  }

  async function uploadAttachment(file: File, imagesOnly: boolean) {
    if (!currentUser) throw new Error("You must be signed in.");
    if (imagesOnly && !file.type.startsWith("image/")) {
      throw new Error("Live chat can only attach photos.");
    }
    const ext = file.name.split(".").pop() || "bin";
    const path = `${currentUser.id}/community-${communityId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("Avatars").upload(path, file, { upsert: true });
    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from("Avatars").getPublicUrl(path);
    return {
      attachment_url: data.publicUrl,
      attachment_name: file.name,
      attachment_kind: file.type.startsWith("image/") ? "image" : "file",
    };
  }

  async function joinCommunity(notificationPref: CommunityNotificationPref = "all") {
    if (!currentUser || !community) return;
    if (!community.is_public) {
      setActionError("Private communities can only be joined with a 6-digit invite code.");
      return;
    }
    setActionError("");
    const memberPayload: Record<string, unknown> = {
      community_id: communityId,
      user_id: currentUser.id,
      role: "member",
      status: "active",
      notification_pref: notificationPref,
    };
    let { error } = await supabase.from("community_members").insert(memberPayload);
    if (error && error.message.includes("notification_pref")) {
      const { notification_pref: _ignored, ...fallbackPayload } = memberPayload;
      const retry = await supabase.from("community_members").insert(fallbackPayload);
      error = retry.error;
    }
    if (error) {
      setActionError(accessError(error.message));
      return;
    }
    setShowJoinModal(false);
    if (!community.is_public) setIsPending(true);
    await loadCommunity();
  }

  async function saveNotificationPref(notificationPref: CommunityNotificationPref) {
    if (!currentUser || !isMember) return;
    setActionError("");
    const err = await updateCommunityMemberNotificationPref(
      supabase,
      communityId,
      currentUser.id,
      notificationPref
    );
    if (err) {
      setActionError(err);
      return;
    }
    setMyNotificationPref(notificationPref);
    setShowNotifPrefModal(false);
  }

  async function leaveCommunity() {
    if (!currentUser) return;
    setActionError("");
    const { error } = await supabase.rpc("leave_community", { p_community_id: communityId });
    if (error) {
      const fallback = await supabase
        .from("community_members")
        .delete()
        .eq("community_id", communityId)
        .eq("user_id", currentUser.id);
      if (fallback.error) {
        setActionError(accessError(error.message));
        setConfirmLeave(false);
        return;
      }
    }
    setConfirmLeave(false);
    router.push("/communities");
  }

  async function sendChat() {
    if ((!newMessage.trim() && !chatFile) || !currentUser || !isMember || sending) return;
    const chatContainer = chatContainerRef.current;
    if (chatContainer) {
      const distanceFromBottom =
        chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
      shouldAutoScrollChatRef.current = distanceFromBottom < 160;
    } else {
      shouldAutoScrollChatRef.current = true;
    }
    setSending(true);
    setActionError("");
    try {
      const attachment = chatFile ? await uploadAttachment(chatFile, true) : {};
      const payload: any = {
        community_id: communityId,
        user_id: currentUser.id,
        title: "chat",
        body: newMessage.trim() || (chatFile ? "Photo" : ""),
        parent_id: replyTo?.id || null,
        ...attachment,
      };
      let { error } = await supabase.from("community_posts").insert(payload);
      if (error && (error.message.includes("parent_id") || error.message.includes("attachment_"))) {
        const fallback = await supabase.from("community_posts").insert({
          community_id: communityId,
          user_id: currentUser.id,
          title: "chat",
          body: payload.body,
        });
        error = fallback.error;
        if (!error && (chatFile || replyTo)) {
          setActionError("Chat photos and replies need supabase-updates-11.sql run in Supabase.");
        }
      }
      if (error) {
        setActionError(accessError(error.message));
        setSending(false);
        return;
      }

      const chatEvent = replyTo ? "chat_reply" : "chat";
      const actorName = myChatName || "Someone";
      const messageBody = payload.body;

      const mentionMembers: MentionMember[] = members.map((m: any) => ({
        user_id: m.user_id,
        username: m.profiles?.username ?? null,
        display_name: m.profiles?.display_name ?? null,
      }));
      const mentionIds = findMentionedUserIds(messageBody, mentionMembers, currentUser.id).filter((userId) => {
        const member = members.find((m: any) => m.user_id === userId);
        return shouldNotifyCommunityMentions(member?.notification_pref);
      });

      if (mentionIds.length > 0) {
        const preview = mentionSnippet(messageBody);
        await notifyUsers(
          supabase,
          mentionIds.map((userId) => ({
            user_id: userId,
            actor_id: currentUser.id,
            community_id: communityId,
            type: "community_mention",
            body: `${actorName} mentioned you in ${community?.name || "a community"}: “${preview}”`,
            link: `/communities/${communityId}`,
          }))
        );
      }

      await notifyCommunityMembers(supabase, {
        communityId,
        actorId: currentUser.id,
        event: chatEvent,
        replyTargetUserId: replyTo?.user_id,
        excludeUserIds: mentionIds,
        body: replyTo
          ? `${actorName} replied in ${community?.name || "a community"} live chat`
          : `${actorName} sent a message in ${community?.name || "a community"} live chat`,
        link: `/communities/${communityId}`,
      });

      setNewMessage("");
      setTypingName(null);
      setChatFile(null);
      setReplyTo(null);
      await loadPosts();
      if (shouldAutoScrollChatRef.current) {
        window.requestAnimationFrame(() => scrollChatToBottom("auto"));
      }
    } catch (err: any) {
      setActionError(err.message || "Could not send that message.");
    }
    setSending(false);
  }

  async function createPost() {
    if ((!newPost.trim() && !postFile) || !currentUser || !isAdmin || sending) return;
    setSending(true);
    setActionError("");
    try {
      const attachment = postFile ? await uploadAttachment(postFile, false) : {};
      const payload: any = {
        community_id: communityId,
        user_id: currentUser.id,
        title: "post",
        body: newPost.trim() || (postFile ? " " : ""),
        ...attachment,
      };
      let { error } = await supabase.from("community_posts").insert(payload);
      if (error && error.message.includes("attachment_")) {
        const fallback = await supabase.from("community_posts").insert({
          community_id: communityId,
          user_id: currentUser.id,
          title: "post",
          body: payload.body,
        });
        error = fallback.error;
        if (!error && postFile) {
          setActionError("Post attachments need supabase-updates-11.sql run in Supabase.");
        }
      }
      if (error) {
        setActionError(accessError(error.message));
        setSending(false);
        return;
      }
      const actorName =
        currentUser.user_metadata?.full_name ||
        currentUser.user_metadata?.username ||
        "Someone";
      await notifyCommunityMembers(supabase, {
        communityId,
        actorId: currentUser.id,
        event: "post",
        body: `${actorName} posted in ${community?.name || "a community"}`,
        link: `/communities/${communityId}`,
      });

      setNewPost("");
      setPostFile(null);
      await loadPosts();
    } catch (err: any) {
      setActionError(err.message || "Could not create that post.");
    }
    setSending(false);
  }

  async function deletePost(postId: string) {
    if (!currentUser || !isAdmin) return;
    const { error } = await supabase
      .from("community_posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", currentUser.id);
    setConfirmDeletePost(null);
    if (error) {
      setActionError(accessError(error.message));
      return;
    }
    await loadPosts();
  }

  async function makeAdmin(userId: string) {
    if (!isAdmin) return;
    await supabase
      .from("community_members")
      .update({ role: "mod" })
      .eq("community_id", communityId)
      .eq("user_id", userId);
    await supabase
      .from("community_admin_requests")
      .update({ status: "approved" })
      .eq("community_id", communityId)
      .eq("user_id", userId);
    setAdminDecision(null);
    loadCommunity();
  }

  async function denyAdmin(userId: string) {
    if (!isAdmin) return;
    await supabase
      .from("community_admin_requests")
      .update({ status: "denied" })
      .eq("community_id", communityId)
      .eq("user_id", userId);
    setAdminDecision(null);
    loadCommunity();
  }

  async function requestAdmin() {
    if (!currentUser || !isMember || isAdmin) return;
    const { error } = await supabase.from("community_admin_requests").upsert({
      community_id: communityId,
      user_id: currentUser.id,
      status: "pending",
    }, { onConflict: "community_id,user_id" });
    setConfirmAdminRequest(false);
    if (error) {
      setActionError(accessError(error.message));
      return;
    }

    const adminIds = new Set(
      members.filter((m) => m.role === "owner" || m.role === "mod").map((m) => m.user_id)
    );
    if (community.created_by) adminIds.add(community.created_by);
    adminIds.delete(currentUser.id);
    if (adminIds.size > 0) {
      await supabase.from("notifications").insert(
        [...adminIds].map((adminId) => ({
          user_id: adminId,
          actor_id: currentUser.id,
          community_id: communityId,
          type: "admin_request",
          body: `${currentUser.user_metadata?.full_name || "A member"} requested to be an admin of ${community.name}`,
          link: `/communities/${communityId}`,
        }))
      );
    }
    setAdminRequested(true);
    setAdminRequests((current) => ({ ...current, [currentUser.id]: "pending" }));
  }

  async function submitReport(reason: string, description: string) {
    if (!reportTarget) return "Nothing to report.";
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reason,
        description,
        reportedUsername: reportUsername(reportTarget.profiles),
        reportedUserId: reportTarget.user_id,
        communityId,
        postId: reportTarget.id,
        kind: reportTarget.title === "chat" ? "chat" : "post",
      }),
    });
    const data = await res.json();
    if (!res.ok) return data.error || "Could not send that report.";
    return null;
  }

  function roleLabel(role: string) {
    if (role === "owner" || role === "mod") return "Admin";
    return "Member";
  }

  async function saveChatEdit(postId: string) {
    if (!editChatDraft.trim() || !currentUser) return;
    const mutationError = await editCommunityChatMessage(
      supabase,
      postId,
      editChatDraft,
      currentUser.id
    );
    if (mutationError) {
      setActionError(
        mutationError.includes("edited_at")
          ? "Editing needs supabase-updates-15.sql run in Supabase."
          : mutationError.includes("delete_community") || mutationError.includes("edit_community")
            ? "Editing needs supabase-updates-16.sql run in Supabase."
            : mutationError
      );
      return;
    }
    setEditingChatId(null);
    setEditChatDraft("");
    await loadPosts();
  }

  async function deleteChatMessage(postId: string) {
    if (!currentUser) return;
    const mutationError = await deleteCommunityChatMessage(supabase, postId, currentUser.id);
    setConfirmDeleteChat(null);
    if (mutationError) {
      setActionError(
        mutationError.includes("delete_community_chat_message")
          ? "Deleting needs supabase-updates-16.sql run in Supabase."
          : mutationError
      );
      return;
    }
    if (editingChatId === postId) {
      setEditingChatId(null);
      setEditChatDraft("");
    }
    await loadPosts();
  }

  async function removeMember(userId: string) {
    if (!isAdmin) return;
    await supabase
      .from("community_members")
      .delete()
      .eq("community_id", communityId)
      .eq("user_id", userId);
    loadCommunity();
  }

  const chatPosts = useMemo(
    () => posts.filter((p) => p.title === "chat"),
    [posts]
  );
  const lastChatMessageId = chatPosts[chatPosts.length - 1]?.id ?? null;

  const regularPosts = useMemo(
    () => posts.filter((p) => p.title !== "chat").slice().reverse(),
    [posts]
  );
  const chatById = useMemo(() => {
    const map: Record<string, any> = {};
    chatPosts.forEach((msg) => {
      map[msg.id] = msg;
    });
    return map;
  }, [chatPosts]);

  useLayoutEffect(() => {
    previousChatCountRef.current = 0;
    previousChatTabRef.current = null;
    forceScrollChatRef.current = true;
    shouldAutoScrollChatRef.current = true;
  }, [communityId]);

  useLayoutEffect(() => {
    if (loading || tab !== "chat" || !isMember) return;

    const openedChat = previousChatTabRef.current !== "chat";
    previousChatTabRef.current = tab;

    const hasNewMessages = chatPosts.length > previousChatCountRef.current;
    previousChatCountRef.current = chatPosts.length;

    const shouldScroll =
      forceScrollChatRef.current ||
      openedChat ||
      (hasNewMessages && shouldAutoScrollChatRef.current);

    if (!shouldScroll) return;

    if (forceScrollChatRef.current || openedChat) {
      shouldAutoScrollChatRef.current = true;
    }

    const snapToLatest = () => {
      scrollChatToBottom("auto");
      if (forceScrollChatRef.current) {
        forceScrollChatRef.current = false;
      }
    };

    snapToLatest();
    const raf = window.requestAnimationFrame(snapToLatest);
    const timers = [0, 120, 320].map((ms) => window.setTimeout(snapToLatest, ms));

    const chatContainer = chatContainerRef.current;
    const observer = chatContainer
      ? new MutationObserver(() => {
          if (shouldAutoScrollChatRef.current || forceScrollChatRef.current) {
            snapToLatest();
          }
        })
      : null;

    if (chatContainer && observer) {
      observer.observe(chatContainer, { childList: true, subtree: true });
    }

    const images = chatContainer?.querySelectorAll("img") ?? [];
    images.forEach((img) => {
      if (!img.complete) {
        img.addEventListener("load", snapToLatest, { once: true });
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
      timers.forEach((timer) => window.clearTimeout(timer));
      observer?.disconnect();
    };
  }, [
    loading,
    tab,
    isMember,
    communityId,
    chatPosts.length,
    lastChatMessageId,
    scrollChatToBottom,
  ]);

  if (loading) {
    return <BrandLoading label="Loading community..." />;
  }

  if (!community) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold mb-2">Community not found</h1>
        <Link href="/communities" className="text-gold hover:underline">Back to communities</Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto w-full px-2 sm:px-4 py-3 sm:py-6 lg:py-10 pb-[max(1rem,env(safe-area-inset-bottom))] overflow-x-hidden">
      <div
        className={`cinema-card p-3 sm:p-6 mb-3 sm:mb-6 relative${isMember && currentUser ? " pb-12 sm:pb-14" : ""}`}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0">
          <div
            className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-[var(--blue-mid)] border border-[var(--border-gold)] flex items-center justify-center text-xl sm:text-2xl text-gold flex-shrink-0 overflow-hidden"
            style={community.avatar_url ? undefined : { background: "linear-gradient(135deg, #1a2740 0%, #2a3f5f 100%)" }}
          >
            {community.avatar_url ? (
              <img src={community.avatar_url} alt="" className="w-full h-full object-cover" />
            ) : (
              community.name?.[0]?.toUpperCase() || "C"
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-xl sm:text-2xl font-bold break-words">{community.name}</h1>
              <span className={`text-xs px-2 py-0.5 rounded ${community.is_public ? "bg-[var(--blue-mid)]" : "bg-[var(--gold-glow)] text-gold"}`}>
                {community.is_public ? "Public" : "Private"}
              </span>
            </div>
            {community.title_name && (
              <p className="text-sm text-gold mb-1">
                About {community.title_name}
                {community.tmdb_id && community.media_type && (
                  <>
                    {" · "}
                    <Link href={`/title/${community.media_type}/${community.tmdb_id}`} className="underline">
                      View title
                    </Link>
                  </>
                )}
              </p>
            )}
            <p className="text-[var(--text-secondary)] text-sm mb-3">{community.description}</p>
            {isMember && community.invite_code && (
              <p className="text-xs text-[var(--text-muted)] mb-2">
                Invite code · <span className="text-gold font-mono tracking-widest">{community.invite_code}</span>
              </p>
            )}
            <div className="flex items-center gap-4 text-sm flex-wrap">
              <button onClick={() => setTab("members")} className="text-[var(--text-muted)] hover:text-gold">
                {members.length} {members.length === 1 ? "member" : "members"}
              </button>
              {!isMember && !isPending && currentUser && community.is_public && (
                <button onClick={() => setShowJoinModal(true)} className="btn-gold text-sm">
                  Join
                </button>
              )}
              {!isMember && !isPending && currentUser && !community.is_public && (
                <span className="text-xs text-[var(--text-muted)]">
                  Use an invite code on the Communities page to join this private group.
                </span>
              )}
              {isPending && <span className="text-xs text-[var(--text-muted)]">Join request pending</span>}
              {isMember && <span className="text-xs text-gold">You are a member{isAdmin ? " · Admin" : ""}</span>}
              {isMember && (
                <button type="button" onClick={() => setConfirmLeave(true)} className="hover-action-text text-xs text-red-400">
                  Leave
                </button>
              )}
            </div>
            {actionError && <p className="text-red-400 text-sm mt-3">{actionError}</p>}
          </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowEditCommunity(true)}
              className="btn-outline-gold text-sm shrink-0 w-full sm:w-auto sm:self-start"
            >
              Edit community
            </button>
          )}
        </div>
        {isMember && currentUser && (
          <button
            type="button"
            onClick={() => setShowNotifPrefModal(true)}
            className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 p-2 rounded-lg text-[var(--text-muted)] hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Notification preferences"
            title="Notification preferences"
          >
            <svg className="w-[1.125rem] h-[1.125rem]" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        )}
      </div>

      <div className={`grid grid-cols-3 gap-1 sm:flex sm:gap-2 mb-3 sm:mb-6 border-b border-[var(--border)]`}>
        {(["chat", "posts", "members"] as const).filter((t) => isMember || t === "members").map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-1 sm:px-4 py-2.5 text-xs sm:text-sm capitalize border-b-2 -mb-px transition-colors whitespace-nowrap touch-manipulation text-center ${
              tab === t ? "border-[var(--gold)] text-gold" : "border-transparent text-[var(--text-secondary)]"
            }`}
          >
            {t === "chat" ? "Live Chat" : t === "posts" ? "Posts" : "Members"}
          </button>
        ))}
      </div>

      {tab === "chat" && isMember && (
        <div>
          <div
            ref={chatContainerRef}
            onScroll={(event) => {
              const element = event.currentTarget;
              shouldAutoScrollChatRef.current =
                element.scrollHeight - element.scrollTop - element.clientHeight < 100;
            }}
            className="community-chat-scroll cinema-card p-2 sm:p-4 mb-2 sm:mb-4 min-h-[180px] sm:min-h-[480px] max-h-[calc(100dvh-19rem)] sm:max-h-[min(720px,calc(100dvh-14rem))] overflow-y-auto overflow-x-hidden overscroll-y-contain w-full flex flex-col"
          >
            <div className="mt-auto flex flex-col space-y-2 sm:space-y-3 w-full min-h-0">
            {chatPosts.length === 0 ? (
              <div className="relative text-center py-10 px-4">
                <img
                  src={FLIXXED_LOGO_SRC}
                  alt=""
                  className="mx-auto mb-4 h-10 w-auto opacity-25"
                  aria-hidden
                />
                <p className="text-[var(--text-muted)] text-sm">No messages yet. Start the conversation!</p>
              </div>
            ) : (
              chatPosts.map((msg) => {
                const parent = msg.parent_id ? chatById[msg.parent_id] : null;
                return (
                  <div key={msg.id} className={`flex w-full min-w-0 gap-2 sm:gap-3 ${msg.parent_id ? "ml-2 sm:ml-8" : ""}`}>
                    <Link href={profileHref({ id: msg.profiles?.id || msg.user_id, username: msg.profiles?.username })}>
                      <Avatar url={msg.profiles?.avatar_url} name={displayName(msg.profiles)} size={32} />
                    </Link>
                    <div className="min-w-0 flex-1 flex flex-col items-start">
                      {(() => {
                        const canReact =
                          msg.user_id !== currentUser?.id && currentUser && editingChatId !== msg.id;
                        const body = (
                          <>
                            <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 w-full">
                              <p className="text-xs text-[var(--text-muted)]">
                                <Link
                                  href={profileHref({
                                    id: msg.profiles?.id || msg.user_id,
                                    username: msg.profiles?.username,
                                  })}
                                  className="hover:text-gold"
                                >
                                  {msg.profiles?.display_name || msg.profiles?.username || "User"}
                                </Link>
                                {msg.created_at ? ` · ${formatStamp(msg.created_at)}` : ""}
                              </p>
                              {canReact && (
                                <ChatReactions
                                  placement="inline"
                                  summary={postReactions[msg.id] || emptyReactionSummary()}
                                  onPick={(emoji) => void reactToCommunityPost(msg.id, emoji)}
                                  disabled={!isMember}
                                />
                              )}
                            </div>
                            {parent && (
                              <p className="community-chat-body text-xs text-[var(--text-muted)] mb-1 w-full">
                                Replying to {parent.profiles?.display_name || parent.profiles?.username || "User"}:{" "}
                                {parent.body}
                              </p>
                            )}
                            {editingChatId === msg.id ? (
                              <div className="space-y-2 mt-1 w-full max-w-full min-w-0">
                                <textarea
                                  className="community-chat-body cinema-input text-sm w-full min-w-0 resize-y min-h-[4.5rem] max-h-48"
                                  value={editChatDraft}
                                  rows={3}
                                  onChange={(e) => setEditChatDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                      e.preventDefault();
                                      void saveChatEdit(msg.id);
                                    }
                                  }}
                                />
                                <div className="flex gap-2">
                                  <button type="button" onClick={() => void saveChatEdit(msg.id)} className="text-xs text-gold">
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingChatId(null);
                                      setEditChatDraft("");
                                    }}
                                    className="text-xs text-[var(--text-muted)]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              msg.body &&
                              msg.body !== "Photo" && (
                                <p className="community-chat-body text-sm w-full">
                                  {msg.body}
                                  {msg.edited_at && (
                                    <span className="text-[10px] text-[var(--text-muted)] ml-1">(edited)</span>
                                  )}
                                </p>
                              )
                            )}
                            {msg.attachment_url && msg.attachment_kind === "image" && (
                              <img
                                src={msg.attachment_url}
                                alt=""
                                className="mt-2 max-h-48 sm:max-h-56 rounded-lg max-w-full w-auto object-contain"
                              />
                            )}
                            {isMember && (
                              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                                {canEditChatMessage(msg.created_at, msg.user_id, currentUser?.id) &&
                                  editingChatId !== msg.id && (
                                    <>
                                      {!msg.attachment_url && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingChatId(msg.id);
                                            setEditChatDraft(msg.body || "");
                                          }}
                                          className="hover-action-text text-xs text-gold"
                                        >
                                          Edit
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteChat(msg.id)}
                                        className="hover-action-text text-xs text-red-400"
                                      >
                                        Delete
                                      </button>
                                    </>
                                  )}
                                <button type="button" onClick={() => setReplyTo(msg)} className="hover-action-text text-xs text-gold">
                                  Reply
                                </button>
                                {msg.user_id !== currentUser?.id && (
                                  <button
                                    type="button"
                                    onClick={() => setReportTarget(msg)}
                                    className="hover-action-text text-xs text-[#ff2a2a]"
                                  >
                                    Report
                                  </button>
                                )}
                              </div>
                            )}
                            {canReact && (
                              <ChatReactions
                                placement="chips"
                                summary={postReactions[msg.id] || emptyReactionSummary()}
                                onPick={(emoji) => void reactToCommunityPost(msg.id, emoji)}
                                disabled={!isMember}
                              />
                            )}
                          </>
                        );

                        return body;
                      })()}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} className="h-px w-full shrink-0" aria-hidden />
            </div>
          </div>
          {isMember ? (
            <div>
              {typingName && (
                <div className="mb-2 px-1">
                  <TypingLabel name={typingName} />
                </div>
              )}
              {replyTo && (
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
                  <span>Replying to {replyTo.profiles?.display_name || replyTo.profiles?.username || "User"}</span>
                  <button onClick={() => setReplyTo(null)} className="text-gold hover:underline">Cancel</button>
                </div>
              )}
              {chatPreview && (
                <div className="flex items-center gap-2 mb-2">
                  <img src={chatPreview} alt="" className="w-16 h-16 object-cover rounded-lg" />
                  <button onClick={() => setChatFile(null)} className="text-xs text-red-400 hover:underline">Remove</button>
                </div>
              )}
              <div
                role="group"
                aria-label="Compose message"
                className="community-chat-compose relative z-10 grid grid-cols-[minmax(0,1fr)_44px_64px] gap-1.5 py-2 sm:flex sm:gap-2 sm:py-1"
              >
                {/* Absorb Safari/iCloud Keychain login heuristics (not shown, not focusable). */}
                <input
                  type="password"
                  tabIndex={-1}
                  autoComplete="new-password"
                  readOnly
                  value=""
                  aria-hidden
                  className="sr-only pointer-events-none fixed -left-[9999px] w-px h-px opacity-0"
                />
                <input
                  ref={chatInputRef}
                  id="community-live-chat-message"
                  type="text"
                  enterKeyHint="send"
                  autoComplete="off"
                  autoCorrect="on"
                  spellCheck
                  readOnly
                  data-1p-ignore
                  data-lpignore="true"
                  aria-label="Community chat message"
                  aria-autocomplete="none"
                  className="cinema-input flex-1 min-w-0 text-base sm:text-sm"
                  placeholder="Type a message… @username to mention"
                  value={newMessage}
                  onChange={(e) => {
                    setNewMessage(e.target.value);
                    sendCommunityTyping();
                  }}
                  onFocus={(e) => {
                    e.currentTarget.readOnly = false;
                    keepComposeInputVisible();
                  }}
                  onBlur={(e) => {
                    e.currentTarget.readOnly = true;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void sendChat();
                    }
                  }}
                  onPaste={handleChatPaste}
                />
                <button
                  type="button"
                  onClick={() => chatFileRef.current?.click()}
                  className="btn-outline-gold text-sm px-2 shrink-0 touch-manipulation min-h-[2.75rem] sm:min-h-0"
                  aria-label="Add photo"
                  title="Add photo"
                >
                  <PhotoIcon />
                </button>
                <button
                  type="button"
                  onClick={() => void sendChat()}
                  disabled={sending}
                  className="btn-gold shrink-0 px-2 sm:px-4 touch-manipulation min-h-[2.75rem] sm:min-h-0"
                >
                  Send
                </button>
              </div>
              <input
                ref={chatFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => takeChatImage(e.target.files?.[0] || null)}
              />
            </div>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">Join the community to chat</p>
          )}
        </div>
      )}

      {tab === "posts" && isMember && (
        <div>
          {isAdmin && (
            <div className="cinema-card p-4 mb-4">
              <textarea
                className="cinema-input min-h-[80px] mb-3"
                placeholder="Write a post (admins only)..."
                value={newPost}
                onChange={(e) => setNewPost(e.target.value)}
              />
              {postFile && (
                <div className="flex items-center gap-2 mb-3">
                  {postPreview ? (
                    <img src={postPreview} alt="" className="w-16 h-16 object-cover rounded-lg" />
                  ) : (
                    <span className="w-10 h-10 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center text-gold">
                      <ClipIcon />
                    </span>
                  )}
                  <button onClick={() => setPostFile(null)} className="text-xs text-red-400 hover:underline">Remove</button>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => postPhotoRef.current?.click()}
                  className="btn-outline-gold text-sm px-3 touch-manipulation min-h-[2.75rem] sm:min-h-0"
                  aria-label="Add photo"
                  title="Add photo"
                >
                  <PhotoIcon />
                </button>
                <button
                  onClick={() => postFileRef.current?.click()}
                  className="btn-outline-gold text-sm px-3 touch-manipulation min-h-[2.75rem] sm:min-h-0"
                  aria-label="Add file"
                  title="Add file"
                >
                  <ClipIcon />
                </button>
                <button
                  onClick={() => void createPost()}
                  disabled={sending}
                  className="btn-gold text-sm flex-1 sm:flex-none touch-manipulation min-h-[2.75rem] sm:min-h-0"
                >
                  Post
                </button>
              </div>
              <input
                ref={postPhotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setPostFile(e.target.files?.[0] || null)}
              />
              <input
                ref={postFileRef}
                type="file"
                className="hidden"
                onChange={(e) => setPostFile(e.target.files?.[0] || null)}
              />
            </div>
          )}
          <div className="space-y-4">
            {regularPosts.length === 0 ? (
              <p className="text-[var(--text-muted)] text-sm text-center py-10">No posts yet.</p>
            ) : (
              regularPosts.map((post) => (
                <div key={post.id} className="cinema-card p-3 sm:p-4 w-full min-w-0 overflow-hidden">
                  {post.user_id !== currentUser?.id && currentUser ? (
                    <ChatReactions
                      placement="community"
                      summary={postReactions[post.id] || emptyReactionSummary()}
                      onPick={(emoji) => void reactToCommunityPost(post.id, emoji)}
                      disabled={!isMember}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <ProfileChip profile={post.profiles} userId={post.user_id} size={32} />
                        <span className="text-xs text-[var(--text-muted)]">{formatStamp(post.created_at)}</span>
                      </div>
                      {post.body?.trim() && post.body.trim() !== post.attachment_name && (
                        <p className="text-sm whitespace-pre-wrap break-words overflow-wrap-anywhere max-w-full">{post.body}</p>
                      )}
                      {post.attachment_url && post.attachment_kind === "image" && (
                        <img src={post.attachment_url} alt="" className="mt-3 max-h-56 sm:max-h-72 rounded-lg w-full max-w-full object-contain" />
                      )}
                      {post.attachment_url && post.attachment_kind !== "image" && (
                        <a
                          href={post.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[var(--bg-elevated)] text-gold hover:border-[var(--gold)]"
                          aria-label="Download file"
                        >
                          <ClipIcon />
                        </a>
                      )}
                      <div className="flex gap-3 mt-3">
                        {isAdmin && post.user_id === currentUser?.id && (
                          <button onClick={() => setConfirmDeletePost(post.id)} className="text-xs text-red-400 hover:underline">
                            Delete
                          </button>
                        )}
                        <button type="button" onClick={() => setReportTarget(post)} className="hover-action-text text-xs text-[#ff2a2a]">
                          Report
                        </button>
                      </div>
                    </ChatReactions>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 mb-2">
                        <ProfileChip profile={post.profiles} userId={post.user_id} size={32} />
                        <span className="text-xs text-[var(--text-muted)]">{formatStamp(post.created_at)}</span>
                      </div>
                      {post.body?.trim() && post.body.trim() !== post.attachment_name && (
                        <p className="text-sm whitespace-pre-wrap break-words overflow-wrap-anywhere max-w-full">{post.body}</p>
                      )}
                      {post.attachment_url && post.attachment_kind === "image" && (
                        <img src={post.attachment_url} alt="" className="mt-3 max-h-56 sm:max-h-72 rounded-lg w-full max-w-full object-contain" />
                      )}
                      {post.attachment_url && post.attachment_kind !== "image" && (
                        <a
                          href={post.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[var(--bg-elevated)] text-gold hover:border-[var(--gold)]"
                          aria-label="Download file"
                        >
                          <ClipIcon />
                        </a>
                      )}
                      <div className="flex gap-3 mt-3">
                        {isAdmin && post.user_id === currentUser?.id && (
                          <button onClick={() => setConfirmDeletePost(post.id)} className="text-xs text-red-400 hover:underline">
                            Delete
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "members" && (
        <div className="space-y-3">
          {members.map((m) => (
            <div key={m.user_id} className="cinema-card p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <Link href={profileHref({ id: m.profiles?.id || m.user_id, username: m.profiles?.username })} className="flex items-center gap-3 min-w-0">
                <Avatar url={m.profiles?.avatar_url} name={displayName(m.profiles)} size={40} />
                <div className="min-w-0">
                  <p className="font-medium text-sm">{m.profiles?.display_name || m.profiles?.username}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {roleLabel(m.role)}
                    {m.joined_at ? ` · Joined ${formatJoined(m.joined_at)}` : ""}
                    {adminRequests[m.user_id] === "pending" ? " · requested admin" : ""}
                  </p>
                </div>
              </Link>
              {m.user_id === currentUser?.id && isMember && !isAdmin && (
                <button
                  onClick={() => setConfirmAdminRequest(true)}
                  disabled={adminRequested}
                  className="text-xs text-gold hover:underline disabled:text-[var(--text-muted)]"
                >
                  {adminRequested ? "requested admin" : "Request admin"}
                </button>
              )}
              {isAdmin && m.user_id !== currentUser?.id && m.role !== "owner" && (
                <div className="flex gap-2">
                  {m.role === "member" && adminRequests[m.user_id] === "pending" && (
                    <button onClick={() => setAdminDecision({ userId: m.user_id, approve: false })} className="text-xs text-[var(--text-muted)] hover:underline">
                      Deny admin
                    </button>
                  )}
                  {m.role === "member" && (
                    <button onClick={() => setAdminDecision({ userId: m.user_id, approve: true })} className="text-xs text-gold hover:underline">
                      Make admin
                    </button>
                  )}
                  <button onClick={() => void removeMember(m.user_id)} className="text-xs text-red-400 hover:underline">
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showJoinModal && community && (
        <JoinCommunityModal
          communityName={community.name}
          onCancel={() => setShowJoinModal(false)}
          onConfirm={(pref) => joinCommunity(pref)}
        />
      )}

      {showNotifPrefModal && community && (
        <JoinCommunityModal
          communityName={community.name}
          initialPref={myNotificationPref}
          title="Notification preferences"
          subtitle={`Choose what you want to see in your notification bell for ${community.name}.`}
          confirmLabel="Save"
          onCancel={() => setShowNotifPrefModal(false)}
          onConfirm={(pref) => saveNotificationPref(pref)}
        />
      )}

      {confirmLeave && (
        <ConfirmDialog
          title="Are you sure you want to leave?"
          confirmLabel="Leave"
          onCancel={() => setConfirmLeave(false)}
          onConfirm={() => void leaveCommunity()}
        />
      )}
      {confirmAdminRequest && (
        <ConfirmDialog
          title="Are you sure you want to request admin?"
          confirmLabel="Request admin"
          onCancel={() => setConfirmAdminRequest(false)}
          onConfirm={() => void requestAdmin()}
        />
      )}
      {adminDecision && (
        <ConfirmDialog
          title={adminDecision.approve
            ? "Are you sure you want to give this person admin?"
            : "Are you sure you want to deny this person admin?"}
          confirmLabel={adminDecision.approve ? "Give admin" : "Deny"}
          onCancel={() => setAdminDecision(null)}
          onConfirm={() => {
            if (adminDecision.approve) void makeAdmin(adminDecision.userId);
            else void denyAdmin(adminDecision.userId);
          }}
        />
      )}
      {confirmDeletePost && (
        <ConfirmDialog
          title="Are you sure you want to delete this post?"
          confirmLabel="Delete"
          onCancel={() => setConfirmDeletePost(null)}
          onConfirm={() => void deletePost(confirmDeletePost)}
        />
      )}
      {confirmDeleteChat && (
        <ConfirmDialog
          title="Delete this message?"
          confirmLabel="Delete"
          onCancel={() => setConfirmDeleteChat(null)}
          onConfirm={() => void deleteChatMessage(confirmDeleteChat)}
        />
      )}
      {reportTarget && (
        <ReportModal
          username={reportUsername(reportTarget.profiles)}
          onClose={() => setReportTarget(null)}
          onSubmit={submitReport}
        />
      )}
      {showEditCommunity && currentUser && community && (
        <EditCommunityModal
          community={community}
          userId={currentUser.id}
          onClose={() => setShowEditCommunity(false)}
          onSaved={(updated) => {
            setCommunity(updated);
            setActionError("");
          }}
        />
      )}
    </div>
  );
}
