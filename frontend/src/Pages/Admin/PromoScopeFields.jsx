import { useEffect, useMemo, useState } from "react";
import { FiX } from "react-icons/fi";
import { api } from "../../services/api";
import { searchText } from "../../utils/searchText";
import { Badge, SearchInput, Segmented, Toggle } from "./AdminKit";
import { brandName, categoryName, productName, scopeFromCode, scopeSummary } from "./promoScope";

/*
 * "Applies to" for promo codes and affiliate codes: all products, specific products, categories or brands,
 * plus "skip products on discount".
 */

// Brands for the picker and the code lists: loaded once per page, shared by every form and badge.
let brandsRequest = null;
function useBrands() {
  const [brands, setBrands] = useState([]);
  useEffect(() => {
    let alive = true;
    brandsRequest ||= api.getAdminBrands().then(
      (rows) => (Array.isArray(rows) ? rows : []),
      () => {
        brandsRequest = null; // try again next time
        return [];
      },
    );
    brandsRequest.then((rows) => alive && setBrands(rows));
    return () => {
      alive = false;
    };
  }, []);
  return brands;
}

export function ScopeBadge({ code, products, categories, className = "" }) {
  const brands = useBrands();
  if ((!code?.appliesTo || code.appliesTo === "all") && !code?.excludeDiscounted) return null;
  return (
    <Badge tone="yellow" className={`max-w-[260px] truncate ${className}`}>
      {scopeSummary(code, products, categories, brands)}
    </Badge>
  );
}

const toggleId = (ids, id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

function Chips({ ids, nameOf, onRemove }) {
  if (!ids.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <span key={id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#141409] py-1 pl-3 pr-1.5 text-xs font-bold text-white">
          <span className="truncate">{nameOf(id)}</span>
          <button type="button" onClick={() => onRemove(id)} aria-label={`Remove ${nameOf(id)}`} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full hover:bg-white/20">
            <FiX size={12} />
          </button>
        </span>
      ))}
    </div>
  );
}

function CheckRow({ checked, onChange, children, depth = 0 }) {
  return (
    <label
      className="flex min-h-[40px] cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-gray-800 hover:bg-black/[0.03]"
      style={{ paddingLeft: 12 + depth * 20 }}
    >
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 shrink-0 accent-[#141409]" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </label>
  );
}

/**
 * value: { appliesTo, productIds, categoryIds }; onChange receives the next value.
 * products: rows from api.getProducts(); categories: rows from api.getAdminCategories().
 */
export default function PromoScopeFields({ value, onChange, products = [], categories = [] }) {
  const [search, setSearch] = useState("");
  const brands = useBrands();
  const scope = scopeFromCode(value);
  const set = (patch) => onChange({ ...scope, ...patch });

  const matchingProducts = useMemo(() => {
    const term = searchText(search.trim());
    const rows = term ? products.filter((p) => searchText(p.name).includes(term) || String(p.product_Id) === term) : products;
    return rows.slice(0, 200);
  }, [products, search]);

  // Parents first, each followed by its subcategories.
  const categoryTree = useMemo(() => {
    const known = new Set(categories.map((c) => c.category_Id));
    const byOrder = (a, b) => (a.display_Order || 0) - (b.display_Order || 0) || (a.category_Name || "").localeCompare(b.category_Name || "");
    const rows = [];
    const visit = (parentId, depth) => {
      categories
        .filter((c) => (parentId == null ? !c.parent_Category_Id || !known.has(c.parent_Category_Id) : c.parent_Category_Id === parentId))
        .sort(byOrder)
        .forEach((c) => {
          rows.push({ ...c, depth });
          if (depth < 6) visit(c.category_Id, depth + 1);
        });
    };
    visit(null, 0);
    return rows;
  }, [categories]);

  const sortedBrands = useMemo(
    () => [...brands].sort((a, b) => (a.brand_Name || "").localeCompare(b.brand_Name || "", undefined, { sensitivity: "base" })),
    [brands],
  );

  return (
    <div className="space-y-3">
      <Segmented
        value={scope.appliesTo}
        onChange={(appliesTo) => {
          setSearch("");
          set({ appliesTo });
        }}
        options={[
          { value: "all", label: "All products" },
          { value: "products", label: "Products" },
          { value: "categories", label: "Categories" },
          { value: "brands", label: "Brands" },
        ]}
      />

      {scope.appliesTo === "all" && (
        <p className="text-sm text-gray-500">
          {scope.excludeDiscounted ? "The discount applies to everything in the cart that isn't already on discount." : "The discount applies to everything in the cart."}
        </p>
      )}

      {scope.appliesTo === "products" && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">Only these products get the discount. Other items in the cart stay full price.</p>
          <Chips ids={scope.productIds} nameOf={(id) => productName(products, id)} onRemove={(id) => set({ productIds: toggleId(scope.productIds, id) })} />
          <SearchInput value={search} onChange={setSearch} placeholder="Search products…" label="Search products" />
          <div className="max-h-60 overflow-y-auto rounded-xl ring-1 ring-black/[0.08]">
            {matchingProducts.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-gray-500">No products found.</p>
            ) : (
              matchingProducts.map((p) => (
                <CheckRow key={p.product_Id} checked={scope.productIds.includes(p.product_Id)} onChange={() => set({ productIds: toggleId(scope.productIds, p.product_Id) })}>
                  {p.name}
                </CheckRow>
              ))
            )}
          </div>
          <p className="text-xs text-gray-500">{scope.productIds.length} selected</p>
        </div>
      )}

      {scope.appliesTo === "categories" && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">Products in these categories (and their subcategories) get the discount. Other items stay full price.</p>
          <Chips ids={scope.categoryIds} nameOf={(id) => categoryName(categories, id)} onRemove={(id) => set({ categoryIds: toggleId(scope.categoryIds, id) })} />
          <div className="max-h-60 overflow-y-auto rounded-xl ring-1 ring-black/[0.08]">
            {categoryTree.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-gray-500">No categories yet.</p>
            ) : (
              categoryTree.map((c) => (
                <CheckRow key={c.category_Id} depth={c.depth} checked={scope.categoryIds.includes(c.category_Id)} onChange={() => set({ categoryIds: toggleId(scope.categoryIds, c.category_Id) })}>
                  {c.category_Name}
                </CheckRow>
              ))
            )}
          </div>
        </div>
      )}

      {scope.appliesTo === "brands" && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">Every product of these brands gets the discount, including ones added later. Other items stay full price.</p>
          <Chips ids={scope.brandIds} nameOf={(id) => brandName(brands, id)} onRemove={(id) => set({ brandIds: toggleId(scope.brandIds, id) })} />
          <div className="max-h-60 overflow-y-auto rounded-xl ring-1 ring-black/[0.08]">
            {sortedBrands.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-gray-500">No brands yet.</p>
            ) : (
              sortedBrands.map((b) => (
                <CheckRow key={b.brand_Id} checked={scope.brandIds.includes(b.brand_Id)} onChange={() => set({ brandIds: toggleId(scope.brandIds, b.brand_Id) })}>
                  {b.brand_Name}
                </CheckRow>
              ))
            )}
          </div>
          <p className="text-xs text-gray-500">{scope.brandIds.length} selected</p>
        </div>
      )}

      <Toggle
        checked={scope.excludeDiscounted}
        onChange={(excludeDiscounted) => set({ excludeDiscounted })}
        label="Skip products on discount"
        description="Products already on sale stay at their sale price and don't get this code too. Checked at checkout, so a product joins again when its discount ends."
        className="-mx-3"
      />
    </div>
  );
}
