import React from "react";
import { MessageSquare, MoreVertical, Trash2 } from "lucide-react";
import { formatConversationTime } from "../chatUtils";

const LeftSide = ({
  conversations,
  loading,
  error,
  onSelectUser,
  onDeleteConversation,
  deletingUserId,
  selectedUserId,
}) => {
  return (
    <div className="flex h-full w-full max-w-sm flex-col border-r border-gray-200 bg-white">
      <div className="border-b border-gray-200 bg-white px-5 py-4">
        <h2 className="text-lg font-semibold text-gray-900">Customer Chats</h2>
        <p className="mt-1 text-sm text-gray-500">
          Incoming support requests and ongoing conversations
        </p>
      </div>

      {loading && conversations.length === 0 && (
        <div className="p-5 text-sm text-gray-500">Loading conversations...</div>
      )}

      {error && conversations.length === 0 && (
        <div className="m-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {conversations.length === 0 && !loading && !error && (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-gray-500">
          <MessageSquare className="mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm font-medium">No conversations yet</p>
          <p className="mt-1 text-xs text-gray-400">
            User messages will appear here automatically.
          </p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {conversations.map((conversation) => {
          const isSelected = selectedUserId === conversation.user._id;
          const hasUnread = conversation.unreadCount > 0;

          return (
            <div
              key={conversation._key}
              className={`relative flex w-full items-start gap-3 border-b border-gray-100 px-4 py-4 text-left transition-all ${
                isSelected
                  ? "bg-blue-50 shadow-[inset_3px_0_0_0_rgb(37_99_235)]"
                  : hasUnread
                    ? "bg-blue-50/60 hover:bg-blue-50"
                    : "hover:bg-gray-50"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectUser(conversation)}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <div
                  className={`relative flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white ${
                    hasUnread ? "bg-blue-600" : "bg-gray-900"
                  }`}
                >
                  {(conversation.user.name || "U").slice(0, 2).toUpperCase()}
                  {hasUnread && !isSelected && (
                    <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-blue-600" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <p
                        className={`truncate text-sm ${
                          hasUnread ? "font-bold text-gray-900" : "font-semibold text-gray-900"
                        }`}
                      >
                        {conversation.user.name}
                      </p>
                    </div>
                    <span
                      className={`flex-shrink-0 text-xs ${
                        hasUnread ? "font-semibold text-blue-700" : "text-gray-400"
                      }`}
                    >
                      {formatConversationTime(conversation.lastMessageAt)}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-2">
                    <p
                      className={`truncate text-sm ${
                        hasUnread ? "font-semibold text-gray-900" : "text-gray-500"
                      }`}
                    >
                      {conversation.lastMessageRole === "admin" ? "You: " : ""}
                      {conversation.lastMessage || "No messages yet"}
                    </p>
                    {hasUnread && (
                      <span className="ml-auto inline-flex min-w-6 items-center justify-center rounded-full bg-blue-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              {isSelected && (
                <button
                  type="button"
                  onClick={() => onDeleteConversation?.(conversation)}
                  className="mt-0.5 inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-white/80 hover:text-gray-700"
                  aria-label="Delete chat"
                  disabled={String(deletingUserId) === String(conversation.user._id)}
                >
                  {String(deletingUserId) === String(conversation.user._id) ? (
                    <Trash2 className="h-4 w-4" />
                  ) : (
                    <MoreVertical className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default LeftSide;
