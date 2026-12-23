import { createClient } from "@/lib/supabase/server";

const REPORT_EMAIL = "mttarb@outlook.com";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: "You must be signed in to send a report." }, { status: 401 });
  }

  const body = await request.json();
  const reason = String(body.reason || "").trim();
  const description = String(body.description || "").trim();
  const reportedUsername = String(body.reportedUsername || "").trim();
  const kindRaw = String(body.kind || "chat");
  const kind =
    kindRaw === "post" || kindRaw === "dm" || kindRaw === "review" ? kindRaw : "chat";
  const communityId = body.communityId || null;
  const postId = body.postId || null;
  const reportedUserId = body.reportedUserId || null;
  const reviewId = body.reviewId || null;
  const messageId = body.messageId || null;
  const conversationId = body.conversationId || null;

  if (!reason || !description || !reportedUsername) {
    return Response.json({ error: "Add a reason, a description, and the username." }, { status: 400 });
  }

  const insertPayload: Record<string, unknown> = {
    reporter_id: user.id,
    reported_user_id: reportedUserId,
    community_id: communityId,
    post_id: postId,
    kind,
    reason,
    description,
    reported_username: reportedUsername,
  };
  if (reviewId) insertPayload.review_id = reviewId;
  if (messageId) insertPayload.message_id = messageId;
  if (conversationId) insertPayload.conversation_id = conversationId;

  const { error: insertError } = await supabase.from("community_reports").insert(insertPayload);

  if (insertError) {
    const missing = insertError.message.includes("community_reports");
    if (!missing) {
      return Response.json({ error: insertError.message }, { status: 400 });
    }
  }

  const mail = await fetch(`https://formsubmit.co/ajax/${REPORT_EMAIL}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      _subject: "report",
      _template: "table",
      reason,
      description,
      reported_username: reportedUsername,
      kind,
      community_id: communityId,
      post_id: postId,
      review_id: reviewId,
      message_id: messageId,
      conversation_id: conversationId,
      reporter_id: user.id,
    }),
  });

  if (!mail.ok) {
    return Response.json({
      error: insertError
        ? "Reports need supabase-updates-11.sql and supabase-updates-16.sql run in Supabase."
        : "The report was saved, but the email could not be sent.",
    }, { status: 502 });
  }

  return Response.json({ ok: true });
}
