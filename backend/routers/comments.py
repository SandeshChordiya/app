from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from typing import List

from database import get_db
from models import Comment, User
from schemas import CommentCreate, CommentOut
from core.deps import get_current_user, log_activity

router = APIRouter(tags=["comments"])


def _build_comment_out(comment: Comment, author: User, replies: list) -> dict:
    return {
        "id": comment.id,
        "style_id": comment.style_id,
        "entity_type": comment.entity_type,
        "entity_id": comment.entity_id,
        "parent_id": comment.parent_id,
        "content": comment.content,
        "created_by": comment.created_by,
        "created_at": comment.created_at,
        "updated_at": comment.updated_at,
        "author": {"id": author.id, "email": author.email, "name": author.name, "role": author.role, "is_active": author.is_active, "created_at": author.created_at} if author else None,
        "replies": replies,
    }


@router.get("/styles/{style_id}/comments", response_model=List[CommentOut])
async def get_comments(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    # Top-level comments only
    result = await db.execute(
        select(Comment)
        .where(Comment.style_id == style_id, Comment.parent_id.is_(None))
        .options(selectinload(Comment.author), selectinload(Comment.replies).selectinload(Comment.author))
        .order_by(Comment.created_at.desc())
    )
    comments = result.scalars().all()
    out = []
    for comment in comments:
        reply_dicts = []
        for reply in (comment.replies or []):
            reply_dicts.append(_build_comment_out(reply, reply.author, []))
        out.append(_build_comment_out(comment, comment.author, reply_dicts))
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
    return _build_comment_out(comment, current_user, [])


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
    return _build_comment_out(comment, current_user, [])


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
