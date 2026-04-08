import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { getStoredUser } from "../../utils/auth";
import {
  fetchConversationMessages,
  markConversationAsRead,
  sendAdminChatMessage,
} from "../chatService";
import {
  filterMessagesForUser,
  formatMessageTime,
  mergeMessages,
  normalizeMessage,
  resolveConversationUserIdFromMessage,
} from "../chatUtils";

const RightSide = ({
  selectedConversation,
  incomingMessage,
  onConversationActivity,
}) => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const currentUser = getStoredUser();
  const currentUserId = useMemo(
    () => currentUser?.id || currentUser?._id || currentUser?.user_id || "",
    [currentUser?.id, currentUser?._id, currentUser?.user_id],
  );
  const selectedUserId = selectedConversation?.user?._id || "";
  const selectedUserName = selectedConversation?.user?.name || "Customer";
  const selectedConversationId =
    selectedConversation?.conversationId ||
    selectedConversation?.chatId ||
    "";
  const hasSelectedConversation = Boolean(selectedConversation && selectedUserId);
  const selectedUser = useMemo(
    () =>
      selectedUserId
        ? {
            _id: selectedUserId,
            id: selectedUserId,
            name: selectedUserName,
          }
        : null,
    [selectedUserId, selectedUserName],
  );
  const messagesEndRef = useRef(null);
  const lastNotifiedMessageKeyRef = useRef("");
  const lastReadTargetRef = useRef("");
  const activeRequestRef = useRef(0);
  const activeThreadKeyRef = useRef("");

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const markSelectedConversationRead = useCallback(async () => {
    const readTarget = selectedConversationId || selectedUserId;

    if (!readTarget || lastReadTargetRef.current === readTarget) {
      return;
    }

    lastReadTargetRef.current = readTarget;

    await markConversationAsRead(readTarget, {
      conversationId: selectedConversationId,
      userId: selectedUserId,
    });
  }, [selectedConversationId, selectedUserId]);

  useEffect(() => {
    const nextThreadKey = `${selectedUserId}:${selectedConversationId || "user"}`;
    const isThreadChanged = activeThreadKeyRef.current !== nextThreadKey;

    if (!hasSelectedConversation) {
      activeRequestRef.current += 1;
      activeThreadKeyRef.current = "";
      setLoading(false);
      setMessages([]);
      setInput("");
      setError("");
      lastNotifiedMessageKeyRef.current = "";
      lastReadTargetRef.current = "";
      return undefined;
    }

    if (isThreadChanged) {
      activeThreadKeyRef.current = nextThreadKey;
      setMessages([]);
      setInput("");
      setError("");
      lastNotifiedMessageKeyRef.current = "";
      lastReadTargetRef.current = "";
    }

    let isMounted = true;

    // Keep each fetch tied to the currently selected user so an older request
    // cannot overwrite the chat after the admin switches to another user.
    const loadMessages = async (showLoader = true) => {
      const requestId = activeRequestRef.current + 1;
      activeRequestRef.current = requestId;

      try {
        setLoading(showLoader);
        setError("");

        const nextMessages = await fetchConversationMessages({
          conversationId: selectedConversationId,
          userId: selectedUserId,
        });

        if (!isMounted || activeRequestRef.current !== requestId) {
          return;
        }

        // Keep the admin thread isolated to the active user so one customer's
        // payload can never render inside another customer's chat window.
        const filteredMessages = filterMessagesForUser(nextMessages, selectedUserId);
        setMessages(filteredMessages);
        setError("");

        if (filteredMessages.length > 0) {
          const latestMessage = filteredMessages[filteredMessages.length - 1];
          if (!latestMessage) {
            return;
          }

          console.debug("[chat] admin selected chat messages", {
            selectedUserId,
            selectedConversationId,
            count: filteredMessages.length,
          });

          if (lastNotifiedMessageKeyRef.current !== latestMessage._key) {
            lastNotifiedMessageKeyRef.current = latestMessage._key;
            onConversationActivity?.(
              {
                _id: selectedUserId,
                id: selectedUserId,
                name: selectedUserName,
              },
              latestMessage,
            );
          }

          await markSelectedConversationRead();
        }
      } catch (loadError) {
        if (!isMounted || activeRequestRef.current !== requestId) {
          return;
        }

        setMessages([]);
        setError(
          loadError.response?.data?.message ||
            "Unable to load messages for this conversation.",
        );
      } finally {
        if (isMounted && activeRequestRef.current === requestId) {
          setLoading(false);
        }
      }
    };

    loadMessages();
    const intervalId = window.setInterval(() => {
      if (!selectedUserId) {
        return;
      }

      loadMessages(false);
    }, 10000);

    return () => {
      isMounted = false;
      activeRequestRef.current += 1;
      window.clearInterval(intervalId);
    };
  }, [
    markSelectedConversationRead,
    onConversationActivity,
    hasSelectedConversation,
    selectedConversationId,
    selectedUserId,
    selectedUserName,
  ]);

  useEffect(() => {
    if (!incomingMessage || !selectedUserId) {
      return;
    }

    const conversationUserId = resolveConversationUserIdFromMessage(incomingMessage);

    if (conversationUserId !== String(selectedUserId)) {
      return;
    }

    console.debug("[chat] admin incoming message rendered", {
      selectedUserId,
      conversationUserId,
      messageKey: incomingMessage._key,
    });

    setMessages((currentMessages) => mergeMessages([...currentMessages, incomingMessage]));
    lastNotifiedMessageKeyRef.current = incomingMessage._key;

    if (incomingMessage.senderRole === "user") {
      lastReadTargetRef.current = "";
      markConversationAsRead(selectedConversationId || selectedUserId, {
        conversationId: selectedConversationId,
        userId: selectedUserId,
      });
    }
  }, [incomingMessage, selectedConversationId, selectedUserId]);

  const sendMessage = async () => {
    const messageText = input.trim();
    if (!messageText || !selectedUserId || !currentUserId || sending) {
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticMessage = normalizeMessage({
      _id: tempId,
      tempId,
      senderId: currentUserId,
      receiverId: selectedUserId,
      senderRole: "admin",
      message: messageText,
      createdAt: new Date().toISOString(),
    });

    setMessages((currentMessages) => mergeMessages([...currentMessages, optimisticMessage]));
    setInput("");
    setSending(true);
    setError("");
    onConversationActivity?.(selectedUser, optimisticMessage);

    try {
      const confirmedMessage = await sendAdminChatMessage({
        userId: selectedUserId,
        message: messageText,
        chatId: selectedConversationId,
        conversationId: selectedConversationId,
      });

      setMessages((currentMessages) => {
        const withoutOptimistic = currentMessages.filter(
          (message) => message._key !== optimisticMessage._key,
        );
        return mergeMessages([...withoutOptimistic, confirmedMessage]);
      });
      onConversationActivity?.(selectedUser, confirmedMessage);
    } catch (sendError) {
      setMessages((currentMessages) =>
        currentMessages.filter((message) => message._key !== optimisticMessage._key),
      );
      setError(
        sendError.response?.data?.message ||
          "Unable to send your reply right now.",
      );
      setInput(messageText);
    } finally {
      setSending(false);
    }
  };

  if (!selectedConversation) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center bg-gray-50 px-6 text-center text-gray-500">
        Select a conversation to start chatting
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-gray-50">
      <div className="border-b border-gray-200 bg-white px-6 py-4">
        <h2 className="font-semibold text-gray-900">{selectedUserName}</h2>
        <p className="mt-1 text-sm text-gray-500">
          Reply to the customer in real time
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {loading && messages.length === 0 && (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading messages...
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {messages.length === 0 && !loading && (
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            No messages yet in this conversation.
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message._key}
            className={`mb-2 flex ${
              message.senderRole === "admin" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-md rounded-2xl px-4 py-3 shadow-sm ${
                message.senderRole === "admin"
                  ? "bg-blue-600 text-white"
                  : "bg-white text-gray-900"
              }`}
            >
              <p className="text-sm leading-relaxed">{message.message}</p>
              <p
                className={`mt-1 text-[11px] ${
                  message.senderRole === "admin"
                    ? "text-blue-100"
                    : "text-gray-400"
                }`}
              >
                {formatMessageTime(message.createdAt)}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-gray-200 bg-white p-4">
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Type your reply..."
          className="w-full rounded-2xl border border-gray-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              sendMessage();
            }
          }}
        />
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={sendMessage}
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            {sending && <Loader2 className="h-4 w-4 animate-spin" />}
            {!sending && <Send className="h-4 w-4" />}
            {sending ? "Sending..." : "Send Reply"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RightSide;
