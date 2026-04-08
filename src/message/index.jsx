import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import LeftSide from "./component/messageList";
import RightSide from "./component/chat";
import Sidebar from "../admin/Sidebar";
import {
  createChatSocket,
  deleteAdminConversation,
  fetchAdminConversations,
  markConversationAsRead,
} from "./chatService";
import { buildConversationFromMessage, normalizeConversation, sortConversations } from "./chatUtils";
import { getStoredUser } from "../utils/auth";

const preserveConversationIdentity = (existingConversation, nextConversation) => {
  if (!nextConversation) {
    return existingConversation || null;
  }

  if (!existingConversation) {
    return nextConversation;
  }

  const resolvedConversationId =
    nextConversation.conversationId ||
    nextConversation.chatId ||
    existingConversation.conversationId ||
    existingConversation.chatId ||
    "";
  const resolvedMessages =
    Array.isArray(nextConversation.messages) && nextConversation.messages.length > 0
      ? nextConversation.messages
      : existingConversation.messages || [];

  return {
    ...existingConversation,
    ...nextConversation,
    user: {
      ...(existingConversation.user || {}),
      ...(nextConversation.user || {}),
      _id:
        nextConversation.user?._id ||
        nextConversation.user?.id ||
        existingConversation.user?._id ||
        existingConversation.user?.id ||
        "",
    },
    conversationId: resolvedConversationId,
    conversation_id: resolvedConversationId,
    chatId: resolvedConversationId,
    chat_id: resolvedConversationId,
    messages: resolvedMessages,
    lastMessageAt:
      nextConversation.lastMessageAt || existingConversation.lastMessageAt || "",
  };
};

const MainLayout = () => {
  const [conversations, setConversations] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [incomingMessage, setIncomingMessage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingUserId, setDeletingUserId] = useState("");
  const [pendingDeleteConversation, setPendingDeleteConversation] = useState(null);
  const location = useLocation();
  const currentUser = getStoredUser();
  const currentUserId = currentUser?.id || currentUser?._id || currentUser?.user_id || "";
  const seenConversationKeysRef = useRef({});
  const pendingSelectedUserRef = useRef(location.state?.selectedUser || null);
  const selectedUserIdRef = useRef("");

  useEffect(() => {
    selectedUserIdRef.current = selectedUserId;
  }, [selectedUserId]);

  const resolveUnreadCount = useCallback(
    (existingConversation, incomingConversation, latestMessageRole, isSelected) => {
      if (isSelected) {
        return 0;
      }

      const incomingUnreadCount = Number(incomingConversation?.unreadCount || 0);
      if (incomingUnreadCount > 0) {
        return incomingUnreadCount;
      }

      if (latestMessageRole === "user") {
        return Math.max(1, Number(existingConversation?.unreadCount || 0) + 1);
      }

      return Number(existingConversation?.unreadCount || 0);
    },
    [],
  );

  const upsertConversation = useCallback((conversation, forceUnreadCount) => {
    if (!conversation?.user?._id) {
      return;
    }

    setConversations((currentConversations) => {
      const existingConversation = currentConversations.find(
        (entry) => entry.user._id === conversation.user._id,
      );
      const remainingConversations = currentConversations.filter(
        (entry) => entry.user._id !== conversation.user._id,
      );
      const mergedConversation = preserveConversationIdentity(
        existingConversation,
        conversation,
      );

      return sortConversations([
        {
          ...mergedConversation,
          unreadCount:
            typeof forceUnreadCount === "number"
              ? forceUnreadCount
              : conversation.unreadCount ?? existingConversation?.unreadCount ?? 0,
        },
        ...remainingConversations,
      ]);
    });
  }, []);

  const handleSelectUser = useCallback(async (entry) => {
    const selectedEntry = entry?.user ? entry : null;
    const nextUserId =
      selectedEntry?.user?._id ||
      selectedEntry?.user?.id ||
      entry?._id ||
      entry?.id ||
      "";
    const nextConversationId =
      selectedEntry?.conversationId ||
      selectedEntry?.chatId ||
      "";

    if (!nextUserId) {
      return;
    }

    setSelectedUserId(nextUserId);
    console.debug("[chat] admin selected conversation", {
      nextUserId,
      nextConversationId,
      entry,
    });
    seenConversationKeysRef.current[nextUserId] =
      seenConversationKeysRef.current[nextUserId] || `${nextUserId}-selected`;

    setConversations((currentConversations) =>
      currentConversations.map((conversation) =>
        conversation.user._id === nextUserId
          ? { ...conversation, unreadCount: 0 }
          : conversation,
      ),
    );

  }, []);

  const handleConversationActivity = useCallback((user, latestMessage) => {
    if (!user?._id || !latestMessage?.message) {
      return;
    }

    const nextConversation = buildConversationFromMessage(latestMessage, user);

    setConversations((currentConversations) => {
      const existingConversation = currentConversations.find(
        (conversation) => conversation.user._id === user._id,
      );
      const shouldCountUnread =
        latestMessage.senderRole === "user" && selectedUserId !== user._id;

      seenConversationKeysRef.current[user._id] =
        selectedUserId === user._id
          ? nextConversation.latestMessageKey
          : seenConversationKeysRef.current[user._id];

      const remainingConversations = currentConversations.filter(
        (conversation) => conversation.user._id !== user._id,
      );
      const mergedConversation = preserveConversationIdentity(
        existingConversation,
        nextConversation,
      );

      return sortConversations([
        {
          ...mergedConversation,
          unreadCount: shouldCountUnread
            ? resolveUnreadCount(
                existingConversation,
                nextConversation,
                latestMessage.senderRole,
                false,
              )
            : 0,
        },
        ...remainingConversations,
      ]);
    });
  }, [resolveUnreadCount, selectedUserId]);

  const handleRequestDeleteConversation = useCallback((conversation) => {
    if (!conversation?.user?._id) {
      return;
    }

    setPendingDeleteConversation(conversation);
  }, []);

  const handleDeleteConversation = useCallback(async () => {
    const conversation = pendingDeleteConversation;
    const userId = conversation?.user?._id || "";
    const conversationId =
      conversation?.conversationId ||
      conversation?.chatId ||
      "";

    if (!userId) {
      return;
    }

    try {
      setDeletingUserId(String(userId));
      setError("");

      await deleteAdminConversation({
        conversationId,
        userId,
      });

      setConversations((currentConversations) =>
        currentConversations.filter(
          (entry) => entry.user._id !== String(userId),
        ),
      );
      setSelectedUserId((currentSelectedUserId) =>
        String(currentSelectedUserId) === String(userId) ? "" : currentSelectedUserId,
      );
      setPendingDeleteConversation(null);
    } catch (deleteError) {
      setError(
        deleteError.response?.data?.message ||
          "Unable to delete this conversation right now.",
      );
    } finally {
      setDeletingUserId("");
    }
  }, [pendingDeleteConversation]);

  const syncConversations = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      }

      const combinedConversations = await fetchAdminConversations();

      setConversations((currentConversations) => {
        const currentConversationMap = new Map(
          currentConversations.map((conversation) => [conversation.user._id, conversation]),
        );

        return sortConversations(
          combinedConversations.map((conversation) => {
            const existingConversation = currentConversationMap.get(conversation.user._id);
            const previousSeenKey = seenConversationKeysRef.current[conversation.user._id];
            const isSelected = selectedUserId === conversation.user._id;
            const receivedNewUserMessage =
              previousSeenKey &&
              previousSeenKey !== conversation.latestMessageKey &&
              conversation.lastMessageRole === "user";

            if (isSelected) {
              seenConversationKeysRef.current[conversation.user._id] =
                conversation.latestMessageKey;
            }

            return {
              ...preserveConversationIdentity(existingConversation, conversation),
              unreadCount: isSelected
                ? 0
                : receivedNewUserMessage
                  ? resolveUnreadCount(
                      existingConversation,
                      conversation,
                      conversation.lastMessageRole,
                      false,
                    )
                  : Number(
                      conversation.unreadCount || existingConversation?.unreadCount || 0,
                    ),
            };
          }),
        );
      });

      setSelectedUserId((currentSelectedUserId) => {
        const pendingSelectedUserId =
          pendingSelectedUserRef.current?._id ||
          pendingSelectedUserRef.current?.id ||
          "";

        if (
          pendingSelectedUserId &&
          combinedConversations.some(
            (conversation) => conversation.user._id === pendingSelectedUserId,
          )
        ) {
          pendingSelectedUserRef.current = null;
          return pendingSelectedUserId;
        }

        if (
          currentSelectedUserId &&
          combinedConversations.some(
            (conversation) => conversation.user._id === currentSelectedUserId,
          )
        ) {
          return currentSelectedUserId;
        }

        return combinedConversations[0]?.user?._id || "";
      });

      combinedConversations.forEach((conversation) => {
        if (!seenConversationKeysRef.current[conversation.user._id]) {
          seenConversationKeysRef.current[conversation.user._id] =
            conversation.latestMessageKey;
        }
      });

      setError("");
    } catch (fetchError) {
      setError(
        fetchError.response?.data?.message ||
          "Unable to load conversations right now.",
      );
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }, [resolveUnreadCount, selectedUserId]);

  useEffect(() => {
    syncConversations();
    const intervalId = window.setInterval(() => syncConversations(false), 10000);

    return () => window.clearInterval(intervalId);
  }, [syncConversations]);

  useEffect(() => {
    if (!currentUserId) {
      return undefined;
    }

    return createChatSocket({
      role: "admin",
      userId: currentUserId,
      onMessage: (message, derivedConversation) => {
        const nextConversation = derivedConversation || buildConversationFromMessage(message);
        const conversationUserId = nextConversation?.user?._id;
        const currentSelectedUserId = selectedUserIdRef.current;

        if (!conversationUserId) {
          return;
        }

        setIncomingMessage(message);
        setSelectedUserId((currentSelectedUserId) => currentSelectedUserId || conversationUserId);

        setConversations((currentConversations) => {
          const existingConversation = currentConversations.find(
            (conversation) => conversation.user._id === conversationUserId,
          );
          const shouldCountUnread =
            message.senderRole === "user" &&
            currentSelectedUserId !== conversationUserId;

          if (currentSelectedUserId === conversationUserId) {
            seenConversationKeysRef.current[conversationUserId] =
              nextConversation.latestMessageKey;
          }

          const remainingConversations = currentConversations.filter(
            (conversation) => conversation.user._id !== conversationUserId,
          );
          const mergedConversation = preserveConversationIdentity(
            existingConversation,
            nextConversation,
          );

          return sortConversations([
            {
              ...mergedConversation,
              unreadCount: shouldCountUnread
                ? resolveUnreadCount(
                    existingConversation,
                    nextConversation,
                    message.senderRole,
                    false,
                  )
                : 0,
            },
            ...remainingConversations,
          ]);
        });

        if (
          currentSelectedUserId === conversationUserId &&
          message.senderRole === "user"
        ) {
          markConversationAsRead(
            nextConversation?.conversationId ||
              nextConversation?.chatId ||
              conversationUserId,
            {
              conversationId:
                nextConversation?.conversationId || nextConversation?.chatId || "",
              userId: conversationUserId,
            },
          );
        }
      },
      onConversation: (conversation) => {
        upsertConversation(
          conversation,
          selectedUserIdRef.current === conversation.user._id ? 0 : undefined,
        );
      },
    });
  }, [currentUserId, resolveUnreadCount, upsertConversation]);

  const selectedConversation = useMemo(
    () =>
      conversations.find((conversation) => conversation.user._id === selectedUserId) ||
      null,
    [conversations, selectedUserId],
  );

  useEffect(() => {
    const routeSelectedUser = location.state?.selectedUser;
    const routeSelectedUserId = routeSelectedUser?._id || routeSelectedUser?.id || "";

    if (!routeSelectedUserId) {
      return;
    }

    pendingSelectedUserRef.current = routeSelectedUser;
    setConversations((currentConversations) => {
      const alreadyExists = currentConversations.some(
        (conversation) => conversation.user._id === routeSelectedUserId,
      );

      if (alreadyExists) {
        return currentConversations;
      }

      return sortConversations([
        normalizeConversation({
          user: routeSelectedUser,
          lastMessage: "",
          updatedAt: "",
          unreadCount: 0,
        }),
        ...currentConversations,
      ]);
    });
    setSelectedUserId(routeSelectedUserId);
  }, [location.state]);

  return (
    <div className="flex h-screen bg-gray-100">
      <Sidebar />
      <div className="flex min-w-0 flex-1 bg-gray-100">
        <LeftSide
          conversations={conversations}
          loading={loading}
          error={error}
          onSelectUser={handleSelectUser}
          onDeleteConversation={handleRequestDeleteConversation}
          deletingUserId={deletingUserId}
          selectedUserId={selectedUserId}
        />
        <RightSide
          selectedConversation={selectedConversation}
          incomingMessage={incomingMessage}
          onConversationActivity={handleConversationActivity}
        />
      </div>

      {pendingDeleteConversation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-gray-900">Delete Chat?</h3>
            <p className="mt-2 text-sm text-gray-600">
              Delete the chat with{" "}
              <span className="font-semibold text-gray-900">
                {pendingDeleteConversation.user?.name || "this user"}
              </span>
              ? This action cannot be undone.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingDeleteConversation(null)}
                className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
                disabled={Boolean(deletingUserId)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConversation}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-red-300"
                disabled={Boolean(deletingUserId)}
              >
                {deletingUserId ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MainLayout;
