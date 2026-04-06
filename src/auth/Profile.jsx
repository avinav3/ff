import React, { useEffect, useState } from "react";
import api from "../utils/api";
import { getStoredUser, setAuthSession } from "../utils/auth";
import API_BASE_URL from "../config/apiConfig";

// ## Update this route if your backend uses a different profile-image upload path.
const PROFILE_IMAGE_UPLOAD_ENDPOINT = "/upload-profile-image";
const PROFILE_UPDATE_ENDPOINT = "/update-profile";
const PROFILE_IMAGE_FIELD_CANDIDATES = ["image", "profileImage", "avatar", "file"];

// ## Resolve profile image values from different backend field names.
const getProfileImageValue = (userData = {}) =>
  userData.profileImage ||
  userData.profileImageUrl ||
  userData.avatar ||
  userData.avatarUrl ||
  userData.image ||
  userData.imageUrl ||
  "";

// ## Convert relative upload paths to absolute URLs for the browser.
const toAbsoluteImageUrl = (imagePath = "") => {
  if (!imagePath) return "";
  if (/^https?:\/\//i.test(imagePath) || imagePath.startsWith("data:")) {
    return imagePath;
  }

  return `${API_BASE_URL}${imagePath.startsWith("/") ? imagePath : `/${imagePath}`}`;
};

// ## Try common backend file field names one by one instead of sending multiple files in one request.
const uploadProfileImageWithFallbacks = async ({
  endpoint,
  userId,
  file,
  extraFields = {},
}) => {
  let lastError = null;

  for (const fieldName of PROFILE_IMAGE_FIELD_CANDIDATES) {
    try {
      const formData = new FormData();
      formData.append("id", userId);

      Object.entries(extraFields).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, value);
        }
      });

      formData.append(fieldName, file);

      const response = await api.post(endpoint, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      return response;
    } catch (error) {
      lastError = error;

      const message =
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        "";

      if (!/unexpected field/i.test(message)) {
        throw error;
      }
    }
  }

  throw lastError;
};

function Profile() {
    const [mydata, setData] = useState({
        name: '',
        email: '',
        mobile: '',
        createdAt: '',
		lastLogin: '',
        profileImage: '',
    });
    const [id, setId] = useState('');
    const [selectedFile, setSelectedFile] = useState(null);
    const [previewImage, setPreviewImage] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [errorMessage, setErrorMessage] = useState('');
    useEffect(() => {
        const storedUser = getStoredUser();
        const storedId = storedUser?.id || storedUser?.user_id || '';
        if (storedId) {
            setId(storedId);

            api.get(`/get-profile`, {
                params: { id: storedId }
            })
            .then((response) => {
                const userData = response.data;
                if (userData) {
                    const resolvedImage = toAbsoluteImageUrl(getProfileImageValue(userData));
                    setData({
                        name: userData.name || '',
                        email: userData.email || '',
                        mobile: userData.mobile || '',
						createdAt: formatDate(userData.createdAt),
						lastLogin: formatDate(userData.lastLogin),
                        profileImage: resolvedImage,
                    });
                    setPreviewImage(resolvedImage);

                    setAuthSession({
                      accessToken: localStorage.getItem("accessToken"),
                      user: {
                        ...storedUser,
                        ...userData,
                        id: storedId,
                        profileImage: resolvedImage,
                      },
                    });
                }
            })
            .catch((error) => {
                console.error('Error fetching profile data', error);
            });
        }
    }, []);

    useEffect(() => {
      if (!selectedFile) {
        return undefined;
      }

      const objectUrl = URL.createObjectURL(selectedFile);
      setPreviewImage(objectUrl);

      return () => {
        URL.revokeObjectURL(objectUrl);
      };
    }, [selectedFile]);

    const formatDate = (dateString) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toLocaleString();  // You can format it as per your requirements
    };

    const onChange = (event) => {
        setData((prevData) => ({
            ...prevData,
            [event.target.name]: event.target.value
        }));
        setSuccessMessage('');
        setErrorMessage('');
    };

    // ## Keep file selection separate from text profile fields.
    const handleFileChange = (event) => {
      const file = event.target.files?.[0];
      setSelectedFile(file || null);
      setSuccessMessage('');
      setErrorMessage('');
    };

    const submitValue = async (event) => {
        event.preventDefault();
        setIsSubmitting(true);
        setSuccessMessage('');
        setErrorMessage('');

        const data = {
            id: id,
            name: mydata.name,
            email: mydata.email,
            mobile: mydata.mobile,
        };

        try {
          const response = await api.post(PROFILE_UPDATE_ENDPOINT, data);

            if (response.data.flag === "1") {
                let nextProfileImage = mydata.profileImage;
                let uploadFailedMessage = "";

                if (selectedFile) {
                  try {
                    const uploadResponse = await uploadProfileImageWithFallbacks({
                      endpoint: PROFILE_IMAGE_UPLOAD_ENDPOINT,
                      userId: id,
                      file: selectedFile,
                    });

                    nextProfileImage = toAbsoluteImageUrl(
                      getProfileImageValue(uploadResponse.data) ||
                        getProfileImageValue(uploadResponse.data?.user) ||
                        mydata.profileImage,
                    );
                  } catch (uploadError) {
                    console.error("Profile image upload failed:", uploadError);
                    if (uploadError.response?.status === 404) {
                      try {
                        // ## Fallback: some backends handle image upload on the main profile update route.
                        const fallbackUploadResponse =
                          await uploadProfileImageWithFallbacks({
                            endpoint: PROFILE_UPDATE_ENDPOINT,
                            userId: id,
                            file: selectedFile,
                            extraFields: {
                              name: mydata.name,
                              email: mydata.email,
                              mobile: mydata.mobile,
                            },
                          });

                        nextProfileImage = toAbsoluteImageUrl(
                          getProfileImageValue(fallbackUploadResponse.data) ||
                            getProfileImageValue(fallbackUploadResponse.data?.user) ||
                            mydata.profileImage,
                        );
                      } catch (fallbackError) {
                        console.error("Fallback profile image upload failed:", fallbackError);
                        const fallbackMessage =
                          fallbackError.response?.data?.message ||
                          fallbackError.response?.data?.error ||
                          fallbackError.message;

                        uploadFailedMessage = `Profile details updated, but image upload failed. Checked both ${PROFILE_IMAGE_UPLOAD_ENDPOINT} and ${PROFILE_UPDATE_ENDPOINT}${
                          fallbackMessage ? `: ${fallbackMessage}` : "."
                        }`;
                      }
                    } else {
                      const backendMessage =
                        uploadError.response?.data?.message ||
                        uploadError.response?.data?.error ||
                        uploadError.message;

                      uploadFailedMessage = `Profile details updated, but image upload failed${
                        backendMessage ? `: ${backendMessage}` : "."
                      }`;
                    }
                  }
                }

                const updatedUser = {
                  ...(getStoredUser() || {}),
                  id,
                  user_id: id,
                  name: mydata.name,
                  email: mydata.email,
                  mobile: mydata.mobile,
                  profileImage: nextProfileImage,
                };

                setAuthSession({
                  accessToken: localStorage.getItem("accessToken"),
                  user: updatedUser,
                });

                setData((prevData) => ({
                  ...prevData,
                  profileImage: nextProfileImage,
                }));
                setPreviewImage(nextProfileImage);
                setSelectedFile(null);
                setSuccessMessage(response.data.message || "Profile updated successfully.");
                if (uploadFailedMessage) {
                  setErrorMessage(uploadFailedMessage);
                }
            } else {
                setErrorMessage(response.data.message || "Unable to update profile.");
            }
        } catch (error) {
            console.error('There was an error!', error);
            setErrorMessage(
              error.response?.data?.message || "Something went wrong while updating your profile.",
            );
        } finally {
          setIsSubmitting(false);
        }
    };

    const displayedImage = previewImage || mydata.profileImage;
    const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
      mydata.name || "User",
    )}&background=111827&color=ffffff&size=160`;

    return (
        <>
    <div className="min-h-screen flex items-center justify-center bg-gray-50 from-gray-100 to-gray-200 px-4">
      <div className="w-full max-w-md bg-white shadow-2xl rounded-lg">
        <form onSubmit={submitValue} className="space-y-6 p-8">
          <h1 className="text-3xl font-bold text-center text-gray-800 mb-6">Profile</h1>
          <div className="flex flex-col items-center gap-3">
            <img
              src={displayedImage || defaultAvatar}
              alt={mydata.name || "Profile"}
              onError={(event) => {
                event.currentTarget.src = defaultAvatar;
              }}
              className="w-24 h-24 rounded-full object-cover border-4 border-gray-200 shadow-sm"
            />
            <div className="w-full">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Profile Image
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-sm focus:outline-none focus:ring-2 focus:ring-black"
              />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm text-gray-600">Created on: {mydata.createdAt}</p>
            <p className="text-sm text-gray-600">Last Login: {mydata.lastLogin}</p>
          </div>
          {successMessage && (
            <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              {successMessage}
            </div>
          )}
          {errorMessage && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errorMessage}
            </div>
          )}
          <input 
            type="text" 
            name="id" 
            placeholder="Enter ID" 
            value={id} 
            disabled 
            className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-100"
          />
          <input 
            type="text" 
            name="name" 
            placeholder="Enter Name" 
            onChange={onChange} 
            value={mydata.name} 
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-black"
          />
          <input 
            type="text" 
            name="email" 
            placeholder="Enter Email ID" 
            onChange={onChange} 
            value={mydata.email} 
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-black"
          />
          <input 
            type="number" 
            name="mobile" 
            placeholder="Enter Mobile No" 
            onChange={onChange} 
            value={mydata.mobile} 
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-black"
          />
          <button 
            type="submit" 
            disabled={isSubmitting}
            className="w-full bg-black text-white py-2 rounded-md hover:bg-gray-800 transition-colors disabled:opacity-70 disabled:cursor-not-allowed">
            {isSubmitting ? "Saving..." : "Update Profile"}
          </button>
        </form>
      </div>
    </div>
        </>
    );
}

export default Profile;
