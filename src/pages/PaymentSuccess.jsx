import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import api from "../utils/api";
import {
  clearStoredKhaltiContext,
  getKhaltiRedirectPayload,
  getKhaltiUserFacingError,
  getStoredKhaltiContext,
  KHALTI_VERIFY_ENDPOINTS,
} from "../utils/khalti";

const getPaymentState = (responseData = {}) => {
  const normalizedStatus = String(
    responseData.status ||
      responseData.payment_status ||
      responseData.state ||
      "",
  ).toUpperCase();

  if (normalizedStatus === "COMPLETED") {
    return "success";
  }

  if (["PENDING", "INITIATED"].includes(normalizedStatus)) {
    return "pending";
  }

  return "failed";
};

const getCallbackPaymentState = (searchParams) => {
  const paymentStatus = String(searchParams.get("paymentStatus") || "").toUpperCase();
  const khaltiStatus = String(
    searchParams.get("khaltiStatus") || searchParams.get("status") || "",
  ).toUpperCase();

  if (paymentStatus === "PAID" || khaltiStatus === "COMPLETED") {
    return "success";
  }

  if (["PENDING", "INITIATED"].includes(khaltiStatus)) {
    return "pending";
  }

  if (
    ["USER CANCELED", "FAILED", "EXPIRED", "CANCELLED"].includes(khaltiStatus) ||
    paymentStatus === "FAILED"
  ) {
    return "failed";
  }

  return null;
};

export default function PaymentSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [verificationState, setVerificationState] = useState("pending");
  const [message, setMessage] = useState("Verifying your Khalti payment...");

  const redirectPayload = useMemo(
    () => getKhaltiRedirectPayload(searchParams),
    [searchParams],
  );
  const paymentContext = useMemo(() => getStoredKhaltiContext(), []);
  const callbackState = useMemo(
    () => getCallbackPaymentState(searchParams),
    [searchParams],
  );

  useEffect(() => {
    let mounted = true;

    const verifyPayment = async () => {
      if (callbackState === "success") {
        if (mounted) {
          setVerificationState("success");
          setMessage(
            "Your booking has been completed successfully. Redirecting you to the home page...",
          );
          clearStoredKhaltiContext();
          setLoading(false);
        }
        return;
      }

      if (callbackState === "failed") {
        if (mounted) {
          setVerificationState("failed");
          setMessage("Your payment was not completed successfully.");
          setLoading(false);
        }
        return;
      }

      if (!redirectPayload.pidx) {
        if (mounted) {
          setVerificationState("failed");
          setMessage("We could not find the Khalti payment details to verify.");
          setLoading(false);
        }
        return;
      }

      try {
        let response = null;
        let lastError = null;

        for (const endpoint of KHALTI_VERIFY_ENDPOINTS) {
          try {
            response = await api.post(endpoint, {
              pidx: redirectPayload.pidx,
              orderId:
                redirectPayload.purchase_order_id ||
                paymentContext?.orderId ||
                "",
              bookingId:
                paymentContext?.bookingId ||
                paymentContext?.listingId ||
                "",
              purchase_order_id:
                redirectPayload.purchase_order_id ||
                paymentContext?.orderId ||
                "",
            });
            break;
          } catch (error) {
            lastError = error;

            if (error.response?.status !== 404) {
              throw error;
            }
          }
        }

        if (!response) {
          throw lastError || new Error("Unable to reach the Khalti verify API.");
        }

        const finalState = getPaymentState(response.data);

        if (!mounted) {
          return;
        }

        setVerificationState(finalState);

        if (finalState === "success") {
          setMessage(
            response.data?.message ||
              "Your Khalti payment has been verified successfully.",
          );
          clearStoredKhaltiContext();
        } else if (finalState === "pending") {
          setMessage(
            response.data?.message ||
              "Your payment is still pending. Please check again shortly.",
          );
        } else {
          setMessage(
            response.data?.message ||
              "Payment could not be confirmed from the server.",
          );
        }
      } catch (error) {
        if (mounted) {
          if (callbackState === "success") {
            setVerificationState("success");
            setMessage(
              "Your booking has been completed successfully. Redirecting you to the home page...",
            );
            clearStoredKhaltiContext();
          } else {
            setVerificationState("failed");
            setMessage(
              getKhaltiUserFacingError(
                error,
                "We could not verify your Khalti payment right now.",
              ),
            );
          }
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    verifyPayment();

    return () => {
      mounted = false;
    };
  }, [
    callbackState,
    paymentContext?.bookingId,
    paymentContext?.listingId,
    paymentContext?.orderId,
    redirectPayload,
  ]);

  useEffect(() => {
    if (verificationState !== "success") {
      return undefined;
    }

    const redirectTimer = window.setTimeout(() => {
      navigate("/");
    }, 3500);

    return () => {
      window.clearTimeout(redirectTimer);
    };
  }, [navigate, verificationState]);

  const retryPath = paymentContext?.listingId
    ? `/payment/${paymentContext.listingId}`
    : "/";

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-100 to-gray-200 px-4 py-12">
      <div className="mx-auto max-w-2xl rounded-2xl bg-white p-8 text-center shadow-2xl">
        <div className="mb-6 flex justify-center">
          {loading ? (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100">
              <Clock3 className="h-10 w-10 text-amber-600" />
            </div>
          ) : verificationState === "success" ? (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
              <CheckCircle2 className="h-10 w-10 text-green-600" />
            </div>
          ) : verificationState === "pending" ? (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100">
              <Clock3 className="h-10 w-10 text-amber-600" />
            </div>
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-100">
              <XCircle className="h-10 w-10 text-red-600" />
            </div>
          )}
        </div>

        <h1 className="text-3xl font-bold text-gray-900">
          {loading
            ? "Verifying Payment"
            : verificationState === "success"
              ? "Booking Successful"
              : verificationState === "pending"
                ? "Payment Pending"
                : "Payment Verification Failed"}
        </h1>

        <p className="mt-4 text-base text-gray-600">{message}</p>

        {redirectPayload.pidx && (
          <div className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4 text-left">
            <p className="text-sm text-gray-500">Payment Identifier</p>
            <p className="font-medium text-gray-900">{redirectPayload.pidx}</p>
            <p className="mt-3 text-sm text-gray-500">Amount</p>
            <p className="font-medium text-gray-900">
              NPR {redirectPayload.total_amount || redirectPayload.amount}
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {verificationState === "success" ? (
            <>
              <button
                onClick={() => navigate("/")}
                className="rounded-xl bg-black px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-gray-800"
              >
                Go to Home
              </button>
              <Link
                to="/"
                className="rounded-xl border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
              >
                Back to Home
              </Link>
            </>
          ) : (
            <>
              <Link
                to={retryPath}
                className="rounded-xl bg-black px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-gray-800"
              >
                Retry Payment
              </Link>
              <Link
                to="/payment-failure"
                className="rounded-xl border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
              >
                View Failure Page
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
