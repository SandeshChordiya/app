from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from database import get_db
from models import Comment, User
from schemas import CommentCreate, CommentOut
from core.deps import get_current_user, log_activity

router = APIRouter(tags=["comments"])


@router.get("/styles/{style_id}/comments", response_model=List[CommentOut])
async def get_comments(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    # Top-level comments only (no parent)
    result = await db.execute(
        select(Comment)
        .where(Comment.style_id == style_id, Comment.parent_id.is_(None))
        .order_by(Comment.created_at.desc())
    )
    comments = result.scalars().all()
    out = []
    for comment in comments:
        # Load author
        ur = await db.execute(select(User).where(User.id == comment.created_by))
        comment.author = ur.scalar_one_or_none()
        # Load replies
        rr = await db.execute(select(Comment).where(Comment.parent_id == comment.id).order_by(Comment.created_at))
        replies = rr.scalars().all()
        for reply in replies:
            rur = await db.execute(select(User).where(User.id == reply.created_by))
            reply.author = rur.scalar_one_or_none()
            reply.replies = []
        comment.replies = replies
        out.append(comment)
    return out


@router.post("/styles/{style_id}/comments", response_model=CommentOut)
async def create_comment(
    style_id: int, data: CommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comment = Comment(style_id=style_id, created_by=current_user.id, **data.model_dump())
    db.add(comment)
    await db.flush()
    await db.refresh(comment)
    await log_activity(db, current_user.id, "CREATE", "comment", comment.id, style_id)
    comment.author = current_user
    comment.replies = []
    return comment


@router.put("/comments/{comment_id}", response_model=CommentOut)
async def update_comment(
    comment_id: int, data: CommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Comment).where(Comment.id == comment_id))
    comment = result.scalar_one_or_none()
    if not comment:
        raise HTTPException(404, "Comment not found")
    if comment.created_by != current_user.id and current_user.role != "admin":
        raise HTTPException(403, "Cannot edit another user's comment")
    comment.content = data.content
    await db.flush()
    await db.refresh(comment)
    comment.author = current_user
    comment.replies = []
    return comment


@router.delete("/comments/{comment_id}")
async def delete_comment(
    comment_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Comment).where(Comment.id == comment_id))
    comment = result.scalar_one_or_none()
    if not comment:
        raise HTTPException(404, "Comment not found")
    if comment.created_by != current_user.id and current_user.role != "admin":
        raise HTTPException(403, "Cannot delete another user's comment")
    await db.delete(comment)
    return {"message": "Deleted"}
