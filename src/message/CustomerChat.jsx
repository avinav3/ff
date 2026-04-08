import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MessageCircle, Send, X } from "lucide-react";
import { getStoredUser } from "../utils/auth";
import {
  createChatSocket,
  fetchUserConversationMessages,
  sendChatMessage,
} from "./chatService";
import {
  filterMessagesForUser,
  formatMessageTime,
  mergeMessages,
  normalizeMessage,
  resolveConversationUserIdFromMessage,
} from "./chatUtils";

const CustomerChat = () => {
  const [open, setOpen] = useState(false);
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
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!open || !currentUserId) {
      return undefined;
    }

    let isMounted = true;

    const loadMessages = async (showLoader = true) => {
      try {
        if (showLoader) {
          setLoading(true);
        }

        const nextMessages = await fetchUserConversationMessages(currentUserId);
        if (!isMounted) {
          return;
        }

        // Keep the customer chat scoped to the logged-in user even when the
        // backend returns mixed or differently shaped message payloads.
        setMessages(filterMessagesForUser(nextMessages, currentUserId));
        setError("");
      } catch (loadError) {
        if (!isMounted) {
          return;
        }

        setError(
          loadError.response?.data?.message ||
            "Unable to load your conversation right now.",
        );
      } finally {
        if (isMounted && showLoader) {
          setLoading(false);
        }
      }
    };

    loadMessages();

    const cleanupSocket = createChatSocket({
      role: "user",
      userId: currentUserId,
      activeConversationId: currentUserId,
      onMessage: (message) => {
        if (
          message.senderRole === "user" &&
          String(message.senderId || "") === String(currentUserId)
        ) {
          return;
        }

        if (
          resolveConversationUserIdFromMessage(message) !== String(currentUserId)
        ) {
          return;
        }

        setMessages((currentMessages) => mergeMessages([...currentMessages, message]));
      },
    });

    const interval = window.setInterval(() => loadMessages(false), 10000);

    return () => {
      isMounted = false;
      cleanupSocket?.();
      window.clearInterval(interval);
    };
  }, [open, currentUserId]);

  const sendMessage = async () => {
    const messageText = input.trim();
    if (!messageText || !currentUserId || sending) {
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticMessage = normalizeMessage({
      _id: tempId,
      tempId,
      senderId: currentUserId,
      receiverId: "admin",
      senderRole: "user",
      message: messageText,
      createdAt: new Date().toISOString(),
    });

    setMessages((currentMessages) => mergeMessages([...currentMessages, optimisticMessage]));
    setInput("");
    setSending(true);
    setError("");

    try {
      const confirmedMessage = await sendChatMessage({
        senderId: currentUserId,
        sender_id: currentUserId,
        senderRole: "user",
        role: "user",
        message: messageText,
        userId: currentUserId,
        user_id: currentUserId,
      });

      setMessages((currentMessages) => {
        const withoutOptimistic = currentMessages.filter(
          (message) => message._key !== optimisticMessage._key,
        );
        return mergeMessages([...withoutOptimistic, confirmedMessage]);
      });
    } catch (sendError) {
      setMessages((currentMessages) =>
        currentMessages.filter((message) => message._key !== optimisticMessage._key),
      );
      setInput(messageText);
      setError(
        sendError.response?.data?.message ||
          "Unable to send your message right now.",
      );
    } finally {
      setSending(false);
    }
  };

  if (!currentUserId) {
    return null;
  }

  return (
    <div>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 font-semibold text-white shadow-lg transition-colors hover:bg-blue-700"
        >
          <MessageCircle className="h-5 w-5" />
          Chat with Admin
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-50 flex h-[34rem] w-[22rem] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b bg-blue-600 p-4 text-white">
            <div>
              <span className="font-semibold">Admin Support</span>
              <p className="text-xs text-blue-100">
                We typically reply in a few moments
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-blue-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto bg-gray-50 p-4">
            {loading && messages.length === 0 && (
              <div className="flex items-center justify-center gap-2 py-8 text-center text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading conversation...
              </div>
            )}

            {error && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {error}
              </div>
            )}

            {messages.length === 0 && !loading && (
              <div className="py-8 text-center text-sm text-gray-500">
                No messages yet. Send one to get started!
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message._key}
                className={`mb-3 flex ${
                  message.senderRole === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                    message.senderRole === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-white text-gray-900"
                  }`}
                >
                  <p>{message.message}</p>
                  <p
                    className={`mt-1 text-[11px] ${
                      message.senderRole === "user"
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

          <div className="border-t bg-white p-3">
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Type message..."
              className="w-full rounded-full border border-gray-300 px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-400"
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={sendMessage}
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {sending && <Loader2 className="h-4 w-4 animate-spin" />}
                {!sending && <Send className="h-4 w-4" />}
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerChat;
