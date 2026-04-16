import { useState, useEffect } from "react";
import client from "@/api/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, MessageSquare, CornerDownRight } from "lucide-react";

function Comment({ comment, canEdit, onReply, onDelete, currentUserId }) {
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState("");

  const handleReply = async () => {
    if (!replyText.trim()) return;
    await onReply(comment.id, replyText);
    setReplyText("");
    setShowReply(false);
  };

  return (
    <div className="space-y-2" data-testid={`comment-${comment.id}`}>
      <div className="bg-white border border-zinc-200 rounded-sm p-4">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-zinc-950 rounded-sm flex items-center justify-center text-white text-xs font-bold shrink-0">
              {comment.author?.name?.[0]?.toUpperCase() || "?"}
            </div>
            <div>
              <span className="text-sm font-medium text-zinc-900">{comment.author?.name || "Unknown"}</span>
              <span className="text-xs text-zinc-400 ml-2 capitalize">{comment.author?.role}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-zinc-400">{new Date(comment.created_at).toLocaleDateString()}</span>
            {(comment.created_by === currentUserId || canEdit) && (
              <button onClick={() => onDelete(comment.id)} className="text-zinc-300 hover:text-red-500 text-xs">
                Delete
              </button>
            )}
          </div>
        </div>
        <p className="text-sm text-zinc-700 leading-relaxed">{comment.content}</p>
        <button onClick={() => setShowReply(!showReply)} className="text-xs text-zinc-400 hover:text-zinc-700 mt-2 flex items-center gap-1">
          <CornerDownRight size={11} />Reply
        </button>
      </div>

      {showReply && (
        <div className="ml-6 flex gap-2">
          <Textarea value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="Write a reply..." rows={2} className="flex-1 rounded-sm text-sm border-zinc-200 resize-none" />
          <button onClick={handleReply} className="text-zinc-500 hover:text-zinc-900 self-end pb-1" data-testid="submit-reply-btn">
            <Send size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Replies */}
      {comment.replies?.length > 0 && (
        <div className="ml-6 space-y-2">
          {comment.replies.map(reply => (
            <div key={reply.id} className="bg-zinc-50 border border-zinc-100 rounded-sm p-3" data-testid={`reply-${reply.id}`}>
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-5 h-5 bg-zinc-300 rounded-sm flex items-center justify-center text-white text-xs font-bold shrink-0">
                  {reply.author?.name?.[0]?.toUpperCase() || "?"}
                </div>
                <span className="text-xs font-medium text-zinc-700">{reply.author?.name}</span>
                <span className="text-xs text-zinc-400">{new Date(reply.created_at).toLocaleDateString()}</span>
                {(reply.created_by === currentUserId || canEdit) && (
                  <button onClick={() => onDelete(reply.id)} className="text-zinc-300 hover:text-red-500 text-xs ml-auto">Delete</button>
                )}
              </div>
              <p className="text-sm text-zinc-600">{reply.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CommentsTab({ styleId, canEdit }) {
  const { user } = useAuth();
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    client.get(`/styles/${styleId}/comments`).then(r => setComments(r.data)).catch(() => {});
  }, [styleId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSubmitting(true);
    try {
      const res = await client.post(`/styles/${styleId}/comments`, { content: newComment, entity_type: "style" });
      setComments(c => [res.data, ...c]);
      setNewComment("");
    } catch (e) { console.error(e); }
    setSubmitting(false);
  };

  const handleReply = async (parentId, content) => {
    const res = await client.post(`/styles/${styleId}/comments`, { content, entity_type: "style", parent_id: parentId });
    setComments(c => c.map(comment =>
      comment.id === parentId
        ? { ...comment, replies: [...(comment.replies || []), res.data] }
        : comment
    ));
  };

  const handleDelete = async (commentId) => {
    if (!window.confirm("Delete this comment?")) return;
    await client.delete(`/comments/${commentId}`);
    // Remove from top-level or from replies
    setComments(c => c.filter(x => x.id !== commentId).map(x => ({
      ...x,
      replies: (x.replies || []).filter(r => r.id !== commentId)
    })));
  };

  return (
    <div className="p-6" data-testid="comments-tab">
      <div className="flex items-center gap-2 mb-5">
        <MessageSquare size={16} className="text-zinc-400" strokeWidth={1.5} />
        <h3 className="font-semibold text-zinc-900 font-heading">Discussion ({comments.length})</h3>
      </div>

      {/* New comment */}
      <form onSubmit={handleSubmit} className="mb-6">
        <div className="flex gap-3">
          <div className="w-7 h-7 bg-zinc-950 rounded-sm flex items-center justify-center text-white text-xs font-bold shrink-0 mt-0.5">
            {user?.name?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1 space-y-2">
            <Textarea
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              placeholder="Add a comment or note..."
              rows={3}
              className="rounded-sm text-sm border-zinc-200 resize-none"
              data-testid="comment-input"
            />
            <Button type="submit" disabled={submitting || !newComment.trim()} size="sm" className="h-8 bg-zinc-950 hover:bg-zinc-800 text-white rounded-sm text-xs gap-1.5" data-testid="submit-comment-btn">
              <Send size={11} strokeWidth={2} />{submitting ? "Posting..." : "Post Comment"}
            </Button>
          </div>
        </div>
      </form>

      {/* Comments list */}
      <div className="space-y-4">
        {comments.length === 0 ? (
          <div className="text-center py-10 text-zinc-400 text-sm" data-testid="empty-comments">
            No comments yet. Start the discussion.
          </div>
        ) : comments.map(comment => (
          <Comment
            key={comment.id}
            comment={comment}
            canEdit={canEdit}
            onReply={handleReply}
            onDelete={handleDelete}
            currentUserId={user?.id}
          />
        ))}
      </div>
    </div>
  );
}
