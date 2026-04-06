import api from "./api";
import { getStoredUser } from "./auth";

// ## Normalize favorite records from different backend response shapes.
const normalizeFavorite = (favorite = {}) => {
  const favoriteItem = favorite.favorite || favorite.item || favorite;
  const nestedCar =
    favoriteItem.car ||
    favoriteItem.listing ||
    favoriteItem.vehicle ||
    favoriteItem.details ||
    {};

  const category = String(
    favoriteItem.category || favoriteItem.type || favoriteItem.favoriteType || "",
  ).toLowerCase();

  const rawPrice =
    favoriteItem.price ||
    nestedCar.price ||
    favoriteItem.rentPrice ||
    favoriteItem.buyPrice ||
    0;

  const parsedPrice =
    typeof rawPrice === "object" && rawPrice?.$numberDecimal
      ? Number(rawPrice.$numberDecimal)
      : Number(rawPrice) || 0;

  const images = favoriteItem.images || nestedCar.images || [];
  const firstImage = Array.isArray(images) && images.length > 0 ? images[0] : null;
  const imageUrl =
    favoriteItem.image ||
    favoriteItem.imageUrl ||
    firstImage?.url ||
    firstImage ||
    nestedCar.image ||
    nestedCar.imageUrl ||
    "";

  const resolvedId =
    favoriteItem.carId ||
    favoriteItem.listing_id ||
    favoriteItem.id ||
    favoriteItem._id ||
    nestedCar.listing_id ||
    nestedCar.id ||
    nestedCar._id ||
    "";

  return {
    id: resolvedId,
    favoriteId: favoriteItem.favoriteId || favoriteItem._id || resolvedId,
    category: category === "rent" ? "rent" : "buy",
    title:
      favoriteItem.title ||
      [favoriteItem.year || nestedCar.year, favoriteItem.make || nestedCar.make, favoriteItem.model || nestedCar.model]
        .filter(Boolean)
        .join(" ") ||
      favoriteItem.name ||
      nestedCar.name ||
      "Car",
    price: parsedPrice,
    location: favoriteItem.location || nestedCar.location || "",
    image: imageUrl,
    raw: favoriteItem,
  };
};

const getFavoritesStorageKey = () => {
  const storedUser = getStoredUser();
  const userId = storedUser?.id || storedUser?.user_id || "guest";
  return `favorites:${userId}`;
};

const readLocalFavorites = () => {
  try {
    const rawValue = localStorage.getItem(getFavoritesStorageKey());
    const parsedValue = rawValue ? JSON.parse(rawValue) : [];
    return Array.isArray(parsedValue) ? parsedValue.map(normalizeFavorite) : [];
  } catch (error) {
    return [];
  }
};

const writeLocalFavorites = (favorites) => {
  localStorage.setItem(getFavoritesStorageKey(), JSON.stringify(favorites));
};

const shouldUseLocalFallback = (error) => {
  const statusCode = error.response?.status;
  return !statusCode || ![401, 403].includes(statusCode);
};

export const fetchMyFavorites = async () => {
  try {
    const response = await api.get("/api/favorites/my");
    const payload =
      response.data?.favorites ||
      response.data?.data ||
      response.data;

    const normalizedFavorites = Array.isArray(payload)
      ? payload.map(normalizeFavorite)
      : [];

    writeLocalFavorites(normalizedFavorites);
    return normalizedFavorites;
  } catch (error) {
    // ## Keep the frontend favorites experience working even if the backend
    // ## favorites endpoints are missing or return an unsupported payload.
    if (shouldUseLocalFallback(error)) {
      return readLocalFavorites();
    }

    throw error;
  }
};

// ## Use one toggle endpoint so both add and remove send { carId, category }.
export const toggleFavorite = async ({ carId, category, meta = {} }) => {
  try {
    const response = await api.post("/api/favorites/toggle", {
      carId,
      category,
    });

    return response.data;
  } catch (error) {
    // ## Fall back to per-user local favorites for all non-auth failures so
    // ## the heart toggle still works from buy/rent pages and Favorites.
    if (shouldUseLocalFallback(error)) {
      const currentFavorites = readLocalFavorites();
      const alreadyFavorited = currentFavorites.some(
        (favorite) =>
          String(favorite.id) === String(carId) &&
          String(favorite.category) === String(category).toLowerCase(),
      );

      const nextFavorites = alreadyFavorited
        ? currentFavorites.filter(
            (favorite) =>
              !(
                String(favorite.id) === String(carId) &&
                String(favorite.category) === String(category).toLowerCase()
              ),
          )
        : [
            ...currentFavorites,
            normalizeFavorite({
              carId,
              category,
              ...meta,
            }),
          ];

      writeLocalFavorites(nextFavorites);

      return {
        success: true,
        source: "local",
        favorited: !alreadyFavorited,
      };
    }

    throw error;
  }
};

export const isFavoritedInList = (favorites = [], carId, category) =>
  favorites.some(
    (favorite) =>
      String(favorite.id) === String(carId) &&
      String(favorite.category) === String(category).toLowerCase(),
  );
