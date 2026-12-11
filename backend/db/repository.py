import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from backend.db.database import Database


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Repository:
    """Data access layer for conversations, agent-scoped messages, and uploads."""

    def __init__(self, db: Database):
        self.db = db

    def list_conversations(self) -> List[Dict[str, Any]]:
        query = """
        SELECT
            c.id,
            c.title,
            c.active_agent_id,
            c.created_at,
            c.updated_at,
            COUNT(m.id) AS message_count
        FROM conversations c
        LEFT JOIN messages m ON m.conversation_id = c.id
        GROUP BY c.id
        ORDER BY c.updated_at DESC
        """
        with self.db.connection() as conn:
            rows = conn.execute(query).fetchall()
            return [dict(row) for row in rows]

    def create_conversation(
        self,
        title: str = "New thread",
        active_agent_id: str = "general",
        conversation_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        conv_id = conversation_id or str(uuid.uuid4())
        now = utc_now_iso()
        with self.db.connection() as conn:
            conn.execute(
                """
                INSERT INTO conversations (id, title, active_agent_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (conv_id, title.strip() or "New thread", active_agent_id, now, now),
            )
        return {
            "id": conv_id,
            "title": title.strip() or "New thread",
            "active_agent_id": active_agent_id,
            "created_at": now,
            "updated_at": now,
            "message_count": 0,
        }

    def get_conversation(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        with self.db.connection() as conn:
            row = conn.execute(
                "SELECT * FROM conversations WHERE id = ?",
                (conversation_id,),
            ).fetchone()
            return dict(row) if row else None

    def update_conversation(
        self,
        conversation_id: str,
        title: Optional[str] = None,
        active_agent_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        existing = self.get_conversation(conversation_id)
        if not existing:
            return None

        new_title = title.strip() if title is not None and title.strip() else existing["title"]
        new_agent = active_agent_id if active_agent_id is not None else existing["active_agent_id"]
        now = utc_now_iso()

        with self.db.connection() as conn:
            conn.execute(
                """
                UPDATE conversations
                SET title = ?, active_agent_id = ?, updated_at = ?
                WHERE id = ?
                """,
                (new_title, new_agent, now, conversation_id),
            )
        return self.get_conversation(conversation_id)

    def touch_conversation(self, conversation_id: str, active_agent_id: Optional[str] = None) -> None:
        now = utc_now_iso()
        with self.db.connection() as conn:
            if active_agent_id:
                conn.execute(
                    "UPDATE conversations SET updated_at = ?, active_agent_id = ? WHERE id = ?",
                    (now, active_agent_id, conversation_id),
                )
            else:
                conn.execute(
                    "UPDATE conversations SET updated_at = ? WHERE id = ?",
                    (now, conversation_id),
                )

    def delete_conversation(self, conversation_id: str) -> bool:
        with self.db.connection() as conn:
            cursor = conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
            return cursor.rowcount > 0

    def add_message(
        self,
        conversation_id: str,
        agent_id: str,
        role: str,
        content: str,
        image_ids: Optional[List[str]] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        msg_id = str(uuid.uuid4())
        now = utc_now_iso()
        img_list = image_ids or []
        meta_dict = metadata or {}

        with self.db.connection() as conn:
            conn.execute(
                """
                INSERT INTO messages (
                    id, conversation_id, agent_id, role, content,
                    image_ids_json, metadata_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    msg_id,
                    conversation_id,
                    agent_id,
                    role,
                    content,
                    json.dumps(img_list),
                    json.dumps(meta_dict),
                    now,
                ),
            )
        self.touch_conversation(conversation_id, active_agent_id=agent_id)
        return {
            "id": msg_id,
            "conversation_id": conversation_id,
            "agent_id": agent_id,
            "role": role,
            "content": content,
            "image_ids": img_list,
            "metadata": meta_dict,
            "created_at": now,
        }

    def get_messages(
        self,
        conversation_id: str,
        agent_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        with self.db.connection() as conn:
            if agent_id:
                rows = conn.execute(
                    """
                    SELECT * FROM messages
                    WHERE conversation_id = ? AND agent_id = ?
                    ORDER BY created_at ASC, id ASC
                    """,
                    (conversation_id, agent_id),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM messages
                    WHERE conversation_id = ?
                    ORDER BY created_at ASC, id ASC
                    """,
                    (conversation_id,),
                ).fetchall()

        result = []
        for row in rows:
            item = dict(row)
            item["image_ids"] = json.loads(item.pop("image_ids_json") or "[]")
            item["metadata"] = json.loads(item.pop("metadata_json") or "{}")
            result.append(item)
        return result

    def get_agent_counts(self, conversation_id: str) -> Dict[str, int]:
        with self.db.connection() as conn:
            rows = conn.execute(
                """
                SELECT agent_id, COUNT(*) AS cnt
                FROM messages
                WHERE conversation_id = ?
                GROUP BY agent_id
                """,
                (conversation_id,),
            ).fetchall()
            return {row["agent_id"]: row["cnt"] for row in rows}

    def save_uploaded_image(
        self,
        image_id: str,
        filename: str,
        mime_type: str,
        size_bytes: int,
        file_path: str,
    ) -> Dict[str, Any]:
        now = utc_now_iso()
        with self.db.connection() as conn:
            conn.execute(
                """
                INSERT INTO uploaded_images (id, filename, mime_type, size_bytes, file_path, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (image_id, filename, mime_type, size_bytes, file_path, now),
            )
        return {
            "id": image_id,
            "filename": filename,
            "mime_type": mime_type,
            "size_bytes": size_bytes,
            "file_path": file_path,
            "created_at": now,
        }

    def get_uploaded_images(self, image_ids: List[str]) -> List[Dict[str, Any]]:
        if not image_ids:
            return []
        placeholders = ",".join("?" for _ in image_ids)
        with self.db.connection() as conn:
            rows = conn.execute(
                f"SELECT * FROM uploaded_images WHERE id IN ({placeholders})",
                tuple(image_ids),
            ).fetchall()
            by_id = {row["id"]: dict(row) for row in rows}
            return [by_id[img_id] for img_id in image_ids if img_id in by_id]
