"""AI Assistant — Context-aware GPT-4o assistant with live ERP data."""
import os
import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from datetime import datetime, timezone
from typing import List, Optional

from database import get_db
from models import (
    ChatSession, ChatMessage, StyleMaster, Order, ProductionTracking,
    InventoryRawMaterial, InventoryWIP, InventoryFinishedGoods, SalesOrder,
    User
)
from core.deps import get_current_user

router = APIRouter(prefix="/ai", tags=["ai-assistant"])

SYSTEM_PROMPT = """You are an expert AI assistant for Line Apparel's ERP + PLM system.
You have access to real-time data from the system including:
- Style masters (garments in development/production)
- Production orders and WIP stage tracking (8 stages: Trim Submission → TOP Approval)
- Inventory: raw materials, WIP, finished goods
- Sales orders (B2B orders linked to styles)
- Activity history

Your job is to answer operational questions accurately and concisely.
Format responses clearly with bullet points where appropriate.
If data shows delays or risks, explain WHY based on the actual stage data.
Always reference specific Style Numbers, Order IDs, or dates when relevant.
If asked about a feature you don't have data for, guide the user on how to find/add it in the system.
Keep responses focused and production-friendly — no fluff."""


async def _build_context(db: AsyncSession, org_id: int, query: str) -> str:
    """Gather relevant live data to pass as context to the AI."""
    ctx_parts = []

    # Recent styles (last 10)
    styles_res = await db.execute(
        select(StyleMaster).where(StyleMaster.org_id == org_id).order_by(StyleMaster.updated_at.desc()).limit(10)
    )
    styles = styles_res.scalars().all()
    if styles:
        ctx_parts.append("RECENT STYLES:\n" + "\n".join(
            f"- {s.style_no} | {s.style_name} | Customer: {s.customer or 'N/A'} | Season: {s.season or 'N/A'} | Status: {s.status}"
            for s in styles
        ))

    # Active orders with tracking
    orders_res = await db.execute(
        select(Order)
        .where(Order.org_id == org_id, Order.status.not_in(["cancelled"]))
        .options(selectinload(Order.tracking))
        .order_by(Order.updated_at.desc()).limit(10)
    )
    orders = orders_res.scalars().all()
    if orders:
        order_lines = []
        from datetime import date
        today = date.today()
        for o in orders:
            stages_done = sum(1 for s in o.tracking if s.status == "completed")
            delayed = sum(1 for s in o.tracking if s.status == "delayed")
            days_left = (o.planned_ship_date - today).days if o.planned_ship_date else None
            risk = "DELAYED" if (days_left is not None and days_left < 0) or delayed >= 2 else "AT RISK" if delayed == 1 or (days_left is not None and days_left < 14) else "ON TRACK"
            order_lines.append(f"- {o.order_id} | Style: {o.style_no} | Customer: {o.customer} | Qty: {o.quantity} | Ship: {o.planned_ship_date} | Stages: {stages_done}/{len(o.tracking)} done | Status: {risk}")
        ctx_parts.append("PRODUCTION ORDERS:\n" + "\n".join(order_lines))

    # Pending approvals (production stages not completed)
    pending_res = await db.execute(
        select(ProductionTracking)
        .where(ProductionTracking.org_id == org_id, ProductionTracking.status.in_(["pending", "submitted"]))
        .order_by(ProductionTracking.planned_date.asc().nulls_last()).limit(10)
    )
    pending = pending_res.scalars().all()
    if pending:
        ctx_parts.append("PENDING APPROVALS:\n" + "\n".join(
            f"- Order #{p.order_id} | Stage: {p.stage_name} | Status: {p.status} | Planned: {p.planned_date or 'Not set'}"
            for p in pending
        ))

    # Inventory summary
    rm_res = await db.execute(select(InventoryRawMaterial).where(InventoryRawMaterial.org_id == org_id).limit(10))
    rms = rm_res.scalars().all()
    if rms:
        ctx_parts.append("RAW MATERIALS INVENTORY:\n" + "\n".join(
            f"- {r.item_name} ({r.item_type}) | Style: {r.style_no} | On Hand: {float(r.on_hand_qty)} {r.unit}" +
            (f" ⚠ LOW STOCK" if r.min_qty and float(r.on_hand_qty) < float(r.min_qty) else "")
            for r in rms
        ))

    wip_res = await db.execute(select(InventoryWIP).where(InventoryWIP.org_id == org_id).limit(10))
    wips = wip_res.scalars().all()
    if wips:
        ctx_parts.append("WIP INVENTORY:\n" + "\n".join(
            f"- Style: {w.style_no} | Stage: {w.stage} | Qty: {w.quantity}" for w in wips
        ))

    fg_res = await db.execute(select(InventoryFinishedGoods).where(InventoryFinishedGoods.org_id == org_id).limit(10))
    fgs = fg_res.scalars().all()
    if fgs:
        ctx_parts.append("FINISHED GOODS:\n" + "\n".join(
            f"- Style: {f.style_no} | Qty: {f.quantity} | Shipped: {f.shipped_qty} | Available: {f.quantity - f.shipped_qty}" for f in fgs
        ))

    # Sales orders
    so_res = await db.execute(select(SalesOrder).where(SalesOrder.org_id == org_id).order_by(SalesOrder.created_at.desc()).limit(10))
    sos = so_res.scalars().all()
    if sos:
        ctx_parts.append("SALES ORDERS:\n" + "\n".join(
            f"- {s.so_number} | Customer: {s.customer} | Style: {s.style_no} | Qty: {s.quantity} | Status: {s.status} | Delivery: {s.delivery_date or 'TBD'}"
            for s in sos
        ))

    return "\n\n".join(ctx_parts) if ctx_parts else "No data found in the system yet."


@router.post("/chat")
async def chat(
    data: dict,  # {message, session_id (optional)}
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Send a message to the AI assistant with live ERP context."""
    user_message = data.get("message", "").strip()
    if not user_message:
        raise HTTPException(400, "Message is required")

    org_id = current_user.org_id
    session_id = data.get("session_id") or str(uuid.uuid4())

    # Get or create chat session
    session_res = await db.execute(select(ChatSession).where(ChatSession.session_id == session_id))
    session = session_res.scalar_one_or_none()
    if not session:
        session = ChatSession(org_id=org_id, user_id=current_user.id, session_id=session_id)
        db.add(session)
        await db.flush()

    # Fetch previous messages for this session (last 10 turns)
    prev_res = await db.execute(
        select(ChatMessage).where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.desc()).limit(20)
    )
    prev_messages = list(reversed(prev_res.scalars().all()))

    # Build live context
    context = await _build_context(db, org_id, user_message)

    # Build message history for multi-turn
    history = [{"role": m.role, "content": m.content} for m in prev_messages]

    # Call AI
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        api_key = os.environ.get("EMERGENT_LLM_KEY", "")
        chat_client = LlmChat(
            api_key=api_key,
            session_id=f"{session_id}_llm",
            system_message=f"{SYSTEM_PROMPT}\n\nCURRENT SYSTEM DATA (as of {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}):\n\n{context}"
        ).with_model("openai", "gpt-4o")

        # Replay history into the LLM session
        for msg in history[-8:]:  # last 4 turns
            if msg["role"] == "user":
                await chat_client.send_message(UserMessage(text=msg["content"]))
            # assistant messages are handled by the LLM session history

        response = await chat_client.send_message(UserMessage(text=user_message))
    except Exception as e:
        response = f"AI assistant is temporarily unavailable: {str(e)}"

    # Persist messages
    db.add(ChatMessage(session_id=session_id, org_id=org_id, user_id=current_user.id, role="user", content=user_message))
    db.add(ChatMessage(session_id=session_id, org_id=org_id, user_id=current_user.id, role="assistant", content=response))
    await db.flush()

    return {"reply": response, "session_id": session_id}


@router.get("/chat/history/{session_id}", response_model=List[dict])
async def get_chat_history(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(ChatMessage).where(ChatMessage.session_id == session_id, ChatMessage.org_id == current_user.org_id)
        .order_by(ChatMessage.created_at)
    )
    return [{"role": m.role, "content": m.content, "created_at": m.created_at} for m in result.scalars().all()]


@router.get("/chat/sessions", response_model=List[dict])
async def list_sessions(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(ChatSession).where(ChatSession.org_id == current_user.org_id, ChatSession.user_id == current_user.id)
        .order_by(ChatSession.created_at.desc()).limit(10)
    )
    return [{"session_id": s.session_id, "created_at": s.created_at} for s in result.scalars().all()]


@router.delete("/chat/sessions/{session_id}")
async def delete_session(session_id: str, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(ChatSession).where(ChatSession.session_id == session_id, ChatSession.org_id == current_user.org_id))
    session = result.scalar_one_or_none()
    if session:
        await db.delete(session)
    return {"message": "Deleted"}
