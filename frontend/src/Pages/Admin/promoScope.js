/*
 * "Applies to" helpers for promo codes and affiliate codes: all products, specific products, categories
 * or brands, plus "skip products on discount" (checked at checkout, so it follows discounts as they start and end).
 */

export const emptyScope = { appliesTo: "all", productIds: [], categoryIds: [], brandIds: [], excludeDiscounted: false };

export const scopeFromCode = (code) => ({
  appliesTo: code?.appliesTo || "all",
  productIds: code?.productIds || [],
  categoryIds: code?.categoryIds || [],
  brandIds: code?.brandIds || [],
  excludeDiscounted: Boolean(code?.excludeDiscounted),
});

/** The scope part of a save request. */
export const scopePayload = (scope) => ({
  appliesTo: scope.appliesTo || "all",
  productIds: scope.appliesTo === "products" ? scope.productIds : [],
  categoryIds: scope.appliesTo === "categories" ? scope.categoryIds : [],
  brandIds: scope.appliesTo === "brands" ? scope.brandIds || [] : [],
  excludeDiscounted: Boolean(scope.excludeDiscounted),
});

/** Returns an error message, or null when the scope can be saved. */
export const scopeError = (scope) => {
  if (scope.appliesTo === "products" && !scope.productIds.length) return "Choose at least one product, or make the code apply to all products.";
  if (scope.appliesTo === "categories" && !scope.categoryIds.length) return "Choose at least one category, or make the code apply to all products.";
  if (scope.appliesTo === "brands" && !(scope.brandIds || []).length) return "Choose at least one brand, or make the code apply to all products.";
  return null;
};

export const productName = (products, id) => products.find((p) => p.product_Id === id)?.name || `Product #${id}`;
export const categoryName = (categories, id) => categories.find((c) => c.category_Id === id)?.category_Name || `Category #${id}`;
export const brandName = (brands, id) => brands.find((b) => b.brand_Id === id)?.brand_Name || `Brand #${id}`;

/** Short text for code lists, e.g. "2 products: Whey, Creatine · not on discount". */
export function scopeSummary(code, products = [], categories = [], brands = []) {
  const { appliesTo, productIds, categoryIds, brandIds, excludeDiscounted } = scopeFromCode(code);
  const list = (names) => (names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", "));
  let text = "All products";
  if (appliesTo === "products") {
    const names = productIds.map((id) => productName(products, id));
    text = `${names.length} product${names.length === 1 ? "" : "s"}: ${list(names)}`;
  } else if (appliesTo === "categories") {
    text = `Categories: ${list(categoryIds.map((id) => categoryName(categories, id)))}`;
  } else if (appliesTo === "brands") {
    text = `Brands: ${list(brandIds.map((id) => brandName(brands, id)))}`;
  }
  return excludeDiscounted ? `${text} · not on discount` : text;
}
