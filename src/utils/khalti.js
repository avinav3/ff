export const KHALTI_INITIATE_ENDPOINTS = [
  "/api/payment/khalti/initiate",
  "/api/payments/khalti/initiate",
  "/payment/khalti/initiate",
  "/payments/khalti/initiate",
];

export const KHALTI_VERIFY_ENDPOINTS = [
  "/api/payment/khalti/verify",
  "/api/payments/khalti/verify",
  "/payment/khalti/verify",
  "/payments/khalti/verify",
  "/api/payment/khalti/lookup",
  "/api/payments/khalti/lookup",
];

export const getStoredKhaltiContext = () => {
  try {
    const rawValue = sessionStorage.getItem("khaltiPaymentContext");
    return rawValue ? JSON.parse(rawValue) : null;
  } catch (_error) {
    return null;
  }
};

export const setStoredKhaltiContext = (value) => {
  sessionStorage.setItem("khaltiPaymentContext", JSON.stringify(value));
};

export const clearStoredKhaltiContext = () => {
  sessionStorage.removeItem("khaltiPaymentContext");
};

export const getKhaltiRedirectPayload = (searchParams) => ({
  pidx: searchParams.get("pidx") || "",
  status: searchParams.get("status") || "",
  transaction_id:
    searchParams.get("transaction_id") ||
    searchParams.get("txnId") ||
    searchParams.get("tidx") ||
    "",
  tidx: searchParams.get("tidx") || "",
  amount: searchParams.get("amount") || "",
  total_amount: searchParams.get("total_amount") || "",
  mobile: searchParams.get("mobile") || "",
  purchase_order_id: searchParams.get("purchase_order_id") || "",
  purchase_order_name: searchParams.get("purchase_order_name") || "",
});

export const getKhaltiUserFacingError = (error, fallbackMessage) => {
  const statusCode = error?.response?.status;
  const rawMessage =
    error?.response?.data?.detail ||
    error?.response?.data?.message ||
    error?.message ||
    "";

  if (statusCode === 401) {
    return "Khalti payment is not configured correctly on the server.";
  }

  if (statusCode === 404) {
    return "The Khalti payment service is not available right now.";
  }

  return rawMessage || fallbackMessage;
};
