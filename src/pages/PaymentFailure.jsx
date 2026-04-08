import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { getStoredKhaltiContext } from "../utils/khalti";

export default function PaymentFailure() {
  const paymentContext = getStoredKhaltiContext();
  const retryPath = paymentContext?.listingId
    ? `/payment/${paymentContext.listingId}`
    : "/";

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-100 to-gray-200 px-4 py-12">
      <div className="mx-auto max-w-2xl rounded-2xl bg-white p-8 text-center shadow-2xl">
        <div className="mb-6 flex justify-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-red-100">
            <AlertTriangle className="h-10 w-10 text-red-600" />
          </div>
        </div>

        <h1 className="text-3xl font-bold text-gray-900">
          Payment Was Not Completed
        </h1>
        <p className="mt-4 text-base text-gray-600">
          Your Khalti payment was cancelled, expired, or failed before completion.
          You can try again or go back safely.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to={retryPath}
            className="rounded-xl bg-black px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-gray-800"
          >
            Retry Payment
          </Link>
          <Link
            to="/"
            className="rounded-xl border border-gray-300 px-5 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
