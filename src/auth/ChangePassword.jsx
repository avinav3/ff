import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import api from "../utils/api";
import { getAccessToken, getStoredUser, setAuthSession } from "../utils/auth";

function ChangePassword() {
  const [formData, setFormData] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [userInfo, setUserInfo] = useState({
    id: "",
    name: "",
    email: "",
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPasswords, setShowPasswords] = useState({
    oldPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const navigate = useNavigate();

  useEffect(() => {
    const storedUser = getStoredUser();
    const storedId = storedUser?.id || storedUser?.user_id || "";

    if (!storedUser || !storedId) {
      navigate("/login", { replace: true });
      return;
    }

    setUserInfo({
      id: storedId,
      name: storedUser.name || "",
      email: storedUser.email || "",
    });

    const syncAccessToken = async () => {
      if (getAccessToken()) {
        return;
      }

      try {
        const refreshResponse = await api.post("/auth/refresh");
        const nextAccessToken =
          refreshResponse.data?.accessToken ||
          refreshResponse.data?.token ||
          refreshResponse.data?.data?.accessToken ||
          "";

        if (nextAccessToken) {
          setAuthSession({
            accessToken: nextAccessToken,
            user: storedUser,
          });
        }
      } catch (error) {
        setServerError("Your session expired. Please log in again.");
        navigate("/login", { replace: true });
      }
    };

    syncAccessToken();
  }, [navigate]);

  const onChange = (event) => {
    const { name, value } = event.target;

    setFormData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
    setErrors((prevErrors) => ({
      ...prevErrors,
      [name]: "",
    }));
    setServerError("");
    setSuccessMessage("");
  };

  const togglePasswordVisibility = (fieldName) => {
    setShowPasswords((prevData) => ({
      ...prevData,
      [fieldName]: !prevData[fieldName],
    }));
  };

  const validateForm = () => {
    const nextErrors = {};

    if (!formData.oldPassword) {
      nextErrors.oldPassword = "Old password is required";
    }

    if (!formData.newPassword) {
      nextErrors.newPassword = "New password is required";
    } else if (formData.newPassword.length < 6) {
      nextErrors.newPassword = "New password must be at least 6 characters";
    } else if (formData.newPassword === formData.oldPassword) {
      nextErrors.newPassword = "New password must be different from old password";
    }

    if (!formData.confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your new password";
    } else if (formData.confirmPassword !== formData.newPassword) {
      nextErrors.confirmPassword = "Passwords do not match";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submitValue = async (event) => {
    event.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    setServerError("");
    setSuccessMessage("");

    const data = {
      id: userInfo.id,
      opass: formData.oldPassword,
      npass: formData.newPassword,
      cpass: formData.confirmPassword,
    };

    try {
      const response = await api.post(`/change-password`, data);

      if (response.data.flag === "1") {
        setSuccessMessage(response.data.message || "Password changed successfully.");
        setFormData({
          oldPassword: "",
          newPassword: "",
          confirmPassword: "",
        });
        setTimeout(() => {
          navigate("/Dashboard", { replace: true });
        }, 1200);
        return;
      }

      setServerError(response.data.message || "Unable to change password.");
    } catch (error) {
      const statusCode = error.response?.status;
      const backendMessage =
        error.response?.data?.message || error.response?.data?.error;

      if (statusCode === 401) {
        setServerError(
          backendMessage || "Your session expired. Please log in again.",
        );
        setTimeout(() => {
          navigate("/login", { replace: true });
        }, 1500);
      } else {
        setServerError(backendMessage || "Something went wrong. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderPasswordField = (fieldName, placeholder, label) => (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      <div className="relative">
        <input
          type={showPasswords[fieldName] ? "text" : "password"}
          name={fieldName}
          placeholder={placeholder}
          value={formData[fieldName]}
          onChange={onChange}
          className={`w-full px-3 py-2 border ${
            errors[fieldName] ? "border-red-500" : "border-gray-300"
          } rounded-md focus:outline-none focus:ring-2 focus:ring-black`}
        />
        <button
          type="button"
          onClick={() => togglePasswordVisibility(fieldName)}
          className="absolute inset-y-0 right-0 pr-3 flex items-center"
        >
          {showPasswords[fieldName] ? (
            <EyeOff className="h-5 w-5 text-black" />
          ) : (
            <Eye className="h-5 w-5 text-black" />
          )}
        </button>
      </div>
      {errors[fieldName] && (
        <small className="text-red-500">{errors[fieldName]}</small>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 px-4">
      <div className="w-full max-w-md bg-white shadow-2xl rounded-lg">
        <form onSubmit={submitValue} className="space-y-6 p-8">
          <h1 className="text-3xl font-bold text-center text-gray-800 mb-2">
            Change Password
          </h1>
          <p className="text-sm text-center text-gray-500">
            Update your account password securely.
          </p>

          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Logged In User
              </p>
            </div>
            <input
              type="text"
              value={userInfo.name}
              disabled
              className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-700"
            />
            <input
              type="text"
              value={userInfo.id}
              disabled
              className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-700"
            />
            <input
              type="text"
              value={userInfo.email}
              disabled
              className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-700"
            />
          </div>

          {serverError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
              {serverError}
            </div>
          )}

          {successMessage && (
            <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              {successMessage}
            </div>
          )}

          {renderPasswordField(
            "oldPassword",
            "Enter Old Password",
            "Old Password",
          )}
          {renderPasswordField(
            "newPassword",
            "Enter New Password",
            "New Password",
          )}
          {renderPasswordField(
            "confirmPassword",
            "Enter Confirm Password",
            "Confirm Password",
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-black text-white py-2 rounded-md hover:bg-gray-800 transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "Updating..." : "Change Password"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default ChangePassword;
