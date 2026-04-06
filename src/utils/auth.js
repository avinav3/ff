const ACCESS_TOKEN_KEY = "accessToken";
const USER_KEY = "user";

const safeJsonParse = (value) => {
  if (!value) return null;

  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
};

export const getAccessToken = () => localStorage.getItem(ACCESS_TOKEN_KEY) || "";

const normalizeStoredUser = (user = {}) => {
  const resolvedId = user.id || user._id || user.user_id || "";

  return {
    ...user,
    id: resolvedId,
    user_id: user.user_id || resolvedId,
    name: user.name || "",
    email: user.email || "",
    role: user.role || "",
    lastLogin: user.lastLogin || "",
    profileImage:
      user.profileImage ||
      user.profileImageUrl ||
      user.avatar ||
      user.avatarUrl ||
      user.image ||
      user.imageUrl ||
      "",
  };
};

export const getStoredUser = () => {
  const parsedUser = safeJsonParse(localStorage.getItem(USER_KEY));

  if (parsedUser) {
    return normalizeStoredUser(parsedUser);
  }

  const id = localStorage.getItem("id") || localStorage.getItem("user_id") || "";
  const name = localStorage.getItem("name") || localStorage.getItem("adminName") || "";
  const email = localStorage.getItem("email") || "";
  const lastLogin = localStorage.getItem("lastLogin") || "";
  const role =
    localStorage.getItem("role") ||
    localStorage.getItem("userRole") ||
    (localStorage.getItem("adminId") ? "admin" : "");

  if (!id && !name && !email && !role) {
    return null;
  }

  return normalizeStoredUser({ id, user_id: id, name, email, role, lastLogin });
};

export const setAuthSession = ({ accessToken, user }) => {
  if (accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    localStorage.setItem("token", accessToken);
    localStorage.setItem("authToken", accessToken);
  }

  if (!user) {
    return;
  }

  const normalizedUser = normalizeStoredUser(user);

  localStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));

  if (normalizedUser.id) {
    const resolvedId = normalizedUser.id;
    localStorage.setItem("id", resolvedId);
    localStorage.setItem("user_id", resolvedId);
  }

  if (normalizedUser.name) {
    localStorage.setItem("name", normalizedUser.name);
  }

  if (normalizedUser.email) {
    localStorage.setItem("email", normalizedUser.email);
  }

  if (normalizedUser.lastLogin) {
    localStorage.setItem("lastLogin", normalizedUser.lastLogin);
  }

  if (normalizedUser.role) {
    localStorage.setItem("role", normalizedUser.role);
    localStorage.setItem("userRole", normalizedUser.role);
  }

  if (String(normalizedUser.role || "").toLowerCase() === "admin") {
    if (normalizedUser.name) {
      localStorage.setItem("adminName", normalizedUser.name);
    }

    if (normalizedUser.id) {
      localStorage.setItem("adminId", normalizedUser.id);
    }
  } else {
    localStorage.removeItem("adminId");
    localStorage.removeItem("adminName");
  }
};

export const clearAuthSession = () => {
  [
    ACCESS_TOKEN_KEY,
    "token",
    "authToken",
    USER_KEY,
    "id",
    "user_id",
    "name",
    "email",
    "role",
    "userRole",
    "lastLogin",
    "adminId",
    "adminName",
  ].forEach((key) => localStorage.removeItem(key));
};

export const isAuthenticated = () => Boolean(getStoredUser());

export const isAdmin = () =>
  String(getStoredUser()?.role || "").toLowerCase() === "admin";
