import os
import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from database import get_db
from models import File as FileModel, User
from schemas import FileOut
from core.deps import get_current_user, require_roles, log_activity

router = APIRouter(tags=["files"])

UPLOAD_DIR = Path("/app/backend/uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@router.get("/styles/{style_id}/files", response_model=List[FileOut])
async def list_files(style_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(FileModel).where(FileModel.style_id == style_id).order_by(FileModel.created_at.desc()))
    return result.scalars().all()


@router.post("/styles/{style_id}/files", response_model=FileOut)
async def upload_file(
    style_id: int,
    file: UploadFile = File(...),
    entity_type: str = Form("style"),
    entity_id: Optional[int] = Form(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    content = await file.read()
    file_uuid = str(uuid.uuid4())
    safe_name = file.filename.replace(" ", "_") if file.filename else "upload"
    relative_path = f"{style_id}/{file_uuid}_{safe_name}"
    full_path = UPLOAD_DIR / relative_path
    full_path.parent.mkdir(parents=True, exist_ok=True)
    with open(full_path, "wb") as f:
        f.write(content)

    db_file = FileModel(
        style_id=style_id,
        name=f"{file_uuid}_{safe_name}",
        original_name=file.filename or safe_name,
        path=str(relative_path),
        size=len(content),
        mime_type=file.content_type,
        entity_type=entity_type,
        entity_id=entity_id,
        uploaded_by=current_user.id,
    )
    db.add(db_file)
    await db.flush()
    await db.refresh(db_file)
    await log_activity(db, current_user.id, "CREATE", "file", db_file.id, style_id, new_values={"name": db_file.original_name})
    return db_file


@router.get("/files/download/{file_id}")
async def download_file(file_id: int, db: AsyncSession = Depends(get_db), _: User = Depends(get_current_user)):
    result = await db.execute(select(FileModel).where(FileModel.id == file_id))
    db_file = result.scalar_one_or_none()
    if not db_file:
        raise HTTPException(404, "File not found")
    full_path = UPLOAD_DIR / db_file.path
    if not full_path.exists():
        raise HTTPException(404, "File not found on disk")
    return FileResponse(str(full_path), filename=db_file.original_name, media_type=db_file.mime_type or "application/octet-stream")


@router.delete("/files/{file_id}")
async def delete_file(file_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(FileModel).where(FileModel.id == file_id))
    db_file = result.scalar_one_or_none()
    if not db_file:
        raise HTTPException(404, "File not found")
    # Remove from disk
    full_path = UPLOAD_DIR / db_file.path
    if full_path.exists():
        full_path.unlink()
    await log_activity(db, current_user.id, "DELETE", "file", db_file.id, db_file.style_id)
    await db.delete(db_file)
    return {"message": "Deleted"}
