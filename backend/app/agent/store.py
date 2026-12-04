"""
What the agent's tools are allowed to read.

A store is built for one user and has no parameter that names another. That is
the whole access rule: the model chooses tool arguments, and nothing it can put
in an argument selects whose data comes back.
"""
from typing import Protocol

from sqlalchemy import select, text

from app.db.engine import SessionLocal
from app.db.models import CellEmbedding, MoneyEntry, YjsDocument, YjsUpdate


class NotebookStore(Protocol):
    async def doc_updates(self, doc_id: str) -> list[bytes]:
        """Snapshot then pending deltas for one of the user's docs; [] if none."""
        ...

    async def search(self, query: str, limit: int) -> list[dict]:
        """Nearest cells across the user's docs: cell_id, doc_id, content, score."""
        ...

    async def money_entries(self, date_from: str, date_to: str) -> list[dict]:
        """Parsed money lines in an inclusive date range."""
        ...


class SqlNotebookStore:
    # Sessions are opened per call: the request's own session is closed by the
    # time a streamed response is still running tools.
    def __init__(self, user_id: str) -> None:
        self._user_id = user_id

    async def doc_updates(self, doc_id: str) -> list[bytes]:
        async with SessionLocal() as db:
            snapshot = (await db.execute(
                select(YjsDocument.state).where(
                    YjsDocument.doc_id == doc_id,
                    YjsDocument.user_id == self._user_id,
                )
            )).scalar_one_or_none()
            deltas = (await db.execute(
                select(YjsUpdate.update)
                .where(YjsUpdate.doc_id == doc_id, YjsUpdate.user_id == self._user_id)
                .order_by(YjsUpdate.id)
            )).scalars().all()
        parts = [bytes(snapshot)] if snapshot is not None else []
        return parts + [bytes(d) for d in deltas]

    async def search(self, query: str, limit: int) -> list[dict]:
        from app.embeddings import embed_async  # loads the embedding model

        vector = await embed_async(query)
        async with SessionLocal() as db:
            rows = (await db.execute(
                select(
                    CellEmbedding.id,
                    CellEmbedding.doc_id,
                    CellEmbedding.content,
                    (1 - CellEmbedding.embedding.cosine_distance(vector)).label("score"),
                )
                .where(CellEmbedding.user_id == self._user_id)
                .order_by(text("score DESC"))
                .limit(limit)
            )).all()
        return [
            {"cell_id": r.id, "doc_id": r.doc_id, "content": r.content, "score": float(r.score)}
            for r in rows
        ]

    async def money_entries(self, date_from: str, date_to: str) -> list[dict]:
        async with SessionLocal() as db:
            rows = (await db.execute(
                select(MoneyEntry)
                .where(
                    MoneyEntry.user_id == self._user_id,
                    MoneyEntry.date >= date_from,
                    MoneyEntry.date <= date_to,
                    MoneyEntry.status == "ok",
                    MoneyEntry.amount.is_not(None),
                )
                .order_by(MoneyEntry.date)
            )).scalars().all()
        return [
            {
                "date": r.date,
                "amount": int(r.amount),
                "category": r.category,
                "counterparty": r.counterparty,
                "text": r.raw_text,
            }
            for r in rows
        ]
