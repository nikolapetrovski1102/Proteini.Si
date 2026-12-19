import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FiChevronDown } from "react-icons/fi";
import { api } from "../../services/api";
import { useLanguage } from "../translation/LanguageContext";
import { useQuickPurchase } from "../Hooks/useQuickPurchase";
import HomeProductCard from "../HomePages/HomeProductCard";
import ReferralOfferCard from "../Components/ReferralOfferCard";
import { normalizeReferralCode, saveReferralCode } from "../../utils/referral";
import { filterText } from "../../utils/filterLabels";
import { applySeoMetadata } from "../../utils/seo";
import { notify } from "../Components/Feedback/siteFeedback";
import { offerCoversAll } from "../../utils/referralPricing";

const PAGE_SIZE = 40;

/*
 * /offer/<CODE>: an affiliate's own page. Remembers the code (like any affiliate link) and lists only the
 * products the code applies to, each card already showing the price with the code. A code for every product
 * lists the whole shop.
 */
export default function AffiliateOfferPage() {
  const { code: rawCode } = useParams();
  const code = normalizeReferralCode(rawCode);
  const navigate = useNavigate();
  const { translate, language } = useLanguage();
  const { quickPurchase, prefetchQuickPurchase, quickPurchaseSheet } = useQuickPurchase();
  const isAuthenticated = api.isAuthenticated();

  const [offer, setOffer] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | invalid | error
  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [favorites, setFavorites] = useState({});

  const query = (preview) => ({
    ...(!offerCoversAll(preview) ? { productIds: preview?.productIds || [] } : {}),
    sortBy: "priority",
    sortOrder: "ASC",
    pageSize: PAGE_SIZE,
  });

  const loadFavorites = async (rows) => {
    if (!isAuthenticated || rows.length === 0) return;
    try {
      const ids = await api.getFavoriteIds();
      setFavorites((prev) => {
        const next = { ...prev };
        rows.forEach((row) => {
          next[row.product_Id] = ids.has(Number(row.product_Id));
        });
        return next;
      });
    } catch {
      /* favourites are optional here */
    }
  };

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setProducts([]);
    setPage(1);
    if (!code) {
      setStatus("invalid");
      return undefined;
    }

    (async () => {
      let preview;
      try {
        preview = await api.getPromotionPreview(code);
      } catch (error) {
        if (!cancelled) setStatus(error?.status === 404 ? "invalid" : "error");
        return;
      }
      if (cancelled) return;
      saveReferralCode(preview.code || code);
      setOffer(preview);
      try {
        const data = await api.getFilteredProducts({ ...query(preview), page: 1 });
        if (cancelled) return;
        setProducts(data.products || []);
        setTotal(data.totalCount || 0);
        setStatus("ready");
        loadFavorites(data.products || []);
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  useEffect(() => {
    const title = `${translate("affiliateOfferTitle")} · ${code || ""} | Proteini.si`;
    return applySeoMetadata({
      title,
      description: translate("affiliateOfferTitle"),
      url: `https://proteini.mk/offer/${code || ""}`,
    });
  }, [code, language, translate]);

  const loadMore = async () => {
    const next = page + 1;
    setLoadingMore(true);
    try {
      const data = await api.getFilteredProducts({ ...query(offer), page: next });
      const rows = data.products || [];
      setProducts((prev) => {
        const key = (row) => `${row.product_Id}-${row.variant_Id || "base"}`;
        const seen = new Set(prev.map(key));
        return [...prev, ...rows.filter((row) => !seen.has(key(row)))];
      });
      setPage(next);
      loadFavorites(rows);
    } catch {
      notify(translate("failedToLoadProducts"), { tone: "error" });
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleFavorite = async (productId, e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      notify(translate("favoritesLoginRequired"));
      navigate("/login");
      return;
    }
    try {
      const response = await api.toggleFavorite(productId);
      if (response.success) setFavorites((prev) => ({ ...prev, [productId]: !prev[productId] }));
    } catch {
      notify(translate("favoritesUpdateFailed"), { tone: "error" });
    }
  };

  const saleEndLocale = language === "al" ? "sq-AL" : language === "en" ? "en-GB" : "mk-MK";

  return (
    <div className="mx-auto w-full max-w-[1400px] px-[25px] py-[60px] max-md:px-[15px] max-md:py-[32px]">
      {status === "invalid" || status === "error" ? (
        <div className="mx-auto max-w-[520px] py-16 text-center">
          <h1 className="font-display text-[28px] font-semibold uppercase leading-tight text-gray-900">
            {translate(status === "invalid" ? "affiliateOfferInvalid" : "failedToLoadProducts")}
          </h1>
          <Link
            to="/all-products"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#141409] px-6 py-3.5 text-[14px] font-bold text-white transition-colors hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDC700]"
          >
            {translate("allProducts")}
          </Link>
        </div>
      ) : (
        <>
          <h1 className="font-display text-[32px] font-semibold uppercase leading-tight text-gray-900 max-md:text-[24px]">
            {translate("affiliateOfferTitle")}
          </h1>
          {offer && <ReferralOfferCard offer={offer} className="mt-5" />}

          {status === "loading" ? (
            <div className="my-[18px] grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4" aria-busy="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.06]">
                  <div className="aspect-square w-full bg-gradient-to-b from-[#f8f7f4] to-[#efede7]" />
                  <div className="space-y-2 p-3 sm:p-4">
                    <div className="h-2.5 w-1/3 rounded-full bg-gray-100" />
                    <div className="h-4 w-5/6 rounded-full bg-gray-100" />
                    <div className="h-5 w-1/3 rounded-full bg-gray-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <p className="py-12 text-center text-gray-500">{filterText("noProducts")}</p>
          ) : (
            <>
              <div className="my-[18px] grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
                {products.map((product) => (
                  <HomeProductCard
                    key={`${product.product_Id}-${product.variant_Id || "base"}`}
                    product={product}
                    fluid
                    showSaleEnd
                    showStock
                    translate={translate}
                    language={language}
                    saleEndLocale={saleEndLocale}
                    onQuickPurchase={() => quickPurchase(product)}
                    onQuickPurchaseIntent={() => prefetchQuickPurchase(product)}
                    onToggleFavorite={toggleFavorite}
                    isFavorite={favorites[product.product_Id] || false}
                  />
                ))}
              </div>

              {products.length < total && (
                <div className="mx-auto mt-10 flex w-full max-w-[320px] flex-col items-center">
                  <p className="text-[13px] text-gray-500">
                    {filterText("showingOf").replace("{n}", products.length).replace("{total}", total)}
                  </p>
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="group mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#141409] px-6 py-3.5 text-[14px] font-bold text-white transition-colors duration-200 hover:bg-black disabled:pointer-events-none disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDC700]"
                  >
                    {loadingMore ? filterText("loadingShort") : filterText("showMore")}
                    {!loadingMore && <FiChevronDown className="h-4 w-4 text-[#FDC700]" aria-hidden />}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {quickPurchaseSheet}
    </div>
  );
}
