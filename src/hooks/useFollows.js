// Follow alerts (2027-01-01). A player follows a field or an Atlas Major
// organizer; when it lists new events, Cloud Functions (functions/
// followAlerts.js, sendFollowAlerts) write users/{uid}/notifications and
// send one email per batch. This file is the player's side: the follow docs
// and the notifications list. Both hooks live in AppShell, so the bell's
// unread dot is right on every screen.

import { useEffect, useMemo, useState } from "react";
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../lib/firebase";

export const NOTIFICATIONS_LIMIT = 40;

export const followDocId = (type, refId) => `${type}-${refId}`;

export function useFollows(uid) {
  const [follows, setFollows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setFollows([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    return onSnapshot(
      collection(db, "users", uid, "follows"),
      (snap) => {
        setFollows(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("useFollows error:", err);
        setLoading(false);
      }
    );
  }, [uid]);

  const byId = useMemo(() => new Map(follows.map((f) => [f.id, f])), [follows]);
  const followOf = (type, refId) => byId.get(followDocId(type, refId)) || null;

  // name is only a label for the Notifications screen and the unsubscribe
  // page; alerts always use the host's current name.
  async function setFollowing(type, refId, on, name = "") {
    if (!uid || !refId) return;
    const ref = doc(db, "users", uid, "follows", followDocId(type, refId));
    if (!on) {
      await deleteDoc(ref);
      return;
    }
    await setDoc(ref, {
      type,
      refId,
      key: `${type}:${refId}`,
      name: String(name || "").slice(0, 120),
      email: true,
      createdAt: serverTimestamp(),
    });
  }

  async function setFollowEmail(followId, on) {
    if (!uid || !followId) return;
    await updateDoc(doc(db, "users", uid, "follows", followId), { email: !!on });
  }

  return { follows, followsLoading: loading, followOf, setFollowing, setFollowEmail };
}

const toMs = (v) => (v?.toMillis ? v.toMillis() : v instanceof Date ? v.getTime() : 0);

export function useNotifications(uid) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setItems([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    return onSnapshot(
      query(collection(db, "users", uid, "notifications"), orderBy("createdAt", "desc"), limit(NOTIFICATIONS_LIMIT)),
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data(), createdMs: toMs(d.data().createdAt) })));
        setLoading(false);
      },
      (err) => {
        console.error("useNotifications error:", err);
        setLoading(false);
      }
    );
  }, [uid]);

  const unreadCount = items.filter((n) => n.read !== true).length;

  async function markRead(id) {
    if (!uid || !id) return;
    await updateDoc(doc(db, "users", uid, "notifications", id), { read: true, readAt: serverTimestamp() });
  }

  async function markAllRead() {
    if (!uid) return;
    const unread = items.filter((n) => n.read !== true);
    for (let i = 0; i < unread.length; i += 400) {
      const b = writeBatch(db);
      unread.slice(i, i + 400).forEach((n) => b.update(doc(db, "users", uid, "notifications", n.id), { read: true, readAt: serverTimestamp() }));
      await b.commit();
    }
  }

  async function dismiss(id) {
    if (!uid || !id) return;
    await deleteDoc(doc(db, "users", uid, "notifications", id));
  }

  return { notifications: items, notificationsLoading: loading, unreadCount, markRead, markAllRead, dismiss };
}
