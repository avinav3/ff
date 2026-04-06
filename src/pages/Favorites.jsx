import { useEffect, useMemo, useState } from "react";
import { Heart, MapPin, CarFront, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import API_BASE_URL from "../config/apiConfig";
import { fetchMyFavorites, toggleFavorite } from "../utils/favorites";

const toImageUrl = (imagePath = "") => {
  if (!imagePath) return "";
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  return `${API_BASE_URL}${imagePath.startsWith("/") ? imagePath : `/${imagePath}`}`;
};

const FavoriteSection = ({ title, items, onRemove, isRemoving }) => (
  <section className="space-y-4">
    <div className="flex items-center justify-between">
      <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
      <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-600">
        {items.length} saved
      </span>
    </div>

    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      {items.map((favorite) => (
        <article
          key={`${favorite.category}-${favorite.id}`}
          className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-lg transition-transform duration-300 hover:-translate-y-1"
        >
          <div className="relative h-56 overflow-hidden bg-gray-100">
            {favorite.image ? (
              <img
                src={toImageUrl(favorite.image)}
                alt={favorite.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center">
                <CarFront className="h-14 w-14 text-gray-300" />
              </div>
            )}
            <span
              className={`absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                favorite.category === "rent"
                  ? "bg-sky-100 text-sky-700"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {favorite.category}
            </span>
          </div>

          <div className="space-y-4 p-5">
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-gray-900 line-clamp-2">
                {favorite.title}
              </h3>
              <p className="text-lg font-semibold text-gray-800">
                ${favorite.price.toLocaleString()}
              </p>
              {favorite.location && (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <MapPin className="h-4 w-4" />
                  <span>{favorite.location}</span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Link
                to={favorite.category === "rent" ? `/rent-car/${favorite.id}` : `/buy-car/${favorite.id}`}
                className="flex-1 rounded-xl bg-black px-4 py-2.5 text-center font-medium text-white transition-colors hover:bg-gray-800"
              >
                View Details
              </Link>
              <button
                type="button"
                onClick={() => onRemove(favorite)}
                disabled={isRemoving}
                className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  </section>
);

export default function Favorites() {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isRemoving, setIsRemoving] = useState(false);

  useEffect(() => {
    let mounted = true;

    // ## Load the current user's favorites once for the page.
    const loadFavorites = async () => {
      try {
        const items = await fetchMyFavorites();
        if (mounted) {
          setFavorites(items);
        }
      } catch (fetchError) {
        if (mounted) {
          setError(
            fetchError.response?.data?.message ||
              "Unable to load your favorites right now.",
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadFavorites();

    return () => {
      mounted = false;
    };
  }, []);

  const groupedFavorites = useMemo(
    () => ({
      buy: favorites.filter((favorite) => favorite.category === "buy"),
      rent: favorites.filter((favorite) => favorite.category === "rent"),
    }),
    [favorites],
  );

  const handleRemove = async (favorite) => {
    setIsRemoving(true);

    try {
      await toggleFavorite({
        carId: favorite.id,
        category: favorite.category,
      });

      setFavorites((currentFavorites) =>
        currentFavorites.filter(
          (item) =>
            !(
              String(item.id) === String(favorite.id) &&
              item.category === favorite.category
            ),
        ),
      );
      toast.success("Removed from favorites.");
    } catch (removeError) {
      toast.error(
        removeError.response?.data?.message || "Unable to update favorites.",
      );
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="mx-auto max-w-6xl space-y-10">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100">
            <Heart className="h-8 w-8 text-rose-600" />
          </div>
          <h1 className="text-4xl font-bold text-gray-900">My Favorites</h1>
          <p className="text-base text-gray-500">
            Keep track of the cars you love across both buy and rent.
          </p>
        </div>

        {loading ? (
          <div className="rounded-3xl border border-gray-200 bg-white p-12 text-center shadow-lg">
            <p className="text-lg font-medium text-gray-600">
              Loading your favorites...
            </p>
          </div>
        ) : error ? (
          <div className="rounded-3xl border border-red-200 bg-red-50 p-8 text-center shadow-lg">
            <p className="text-lg font-medium text-red-600">{error}</p>
          </div>
        ) : favorites.length === 0 ? (
          <div className="rounded-3xl border border-gray-200 bg-white p-12 text-center shadow-lg">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-gray-100">
              <Heart className="h-10 w-10 text-gray-300" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">
              No favorites yet
            </h2>
            <p className="mt-3 text-gray-500">
              Start exploring cars and tap the heart icon to save your top buy
              and rent picks here.
            </p>
            <Link
              to="/CarExplore"
              className="mt-6 inline-flex rounded-xl bg-black px-5 py-3 font-medium text-white transition-colors hover:bg-gray-800"
            >
              Explore Cars
            </Link>
          </div>
        ) : (
          <div className="space-y-10">
            {groupedFavorites.buy.length > 0 && (
              <FavoriteSection
                title="Buy Favorites"
                items={groupedFavorites.buy}
                onRemove={handleRemove}
                isRemoving={isRemoving}
              />
            )}

            {groupedFavorites.rent.length > 0 && (
              <FavoriteSection
                title="Rent Favorites"
                items={groupedFavorites.rent}
                onRemove={handleRemove}
                isRemoving={isRemoving}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
