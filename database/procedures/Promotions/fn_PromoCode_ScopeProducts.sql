SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Every product inside a promo code's scope, before the "skip products on discount" rule:
-- all products, the chosen products, the chosen categories (with their subcategories) or the chosen brands.
CREATE OR ALTER FUNCTION dbo.fn_PromoCode_ScopeProducts (@PromoCodeId INT)
RETURNS TABLE
AS
RETURN
    WITH Code AS (
        SELECT pc.PromoCodeId, pc.AppliesTo FROM dbo.PromoCodes pc WHERE pc.PromoCodeId = @PromoCodeId
    ),
    Tree AS (
        SELECT c.Category_Id, 0 AS Depth
        FROM dbo.ProductCategories c
        INNER JOIN dbo.PromoCodeTargets t
            ON t.PromoCodeId = @PromoCodeId AND t.TargetType = N'category' AND t.TargetId = c.Category_Id
        UNION ALL
        SELECT child.Category_Id, Tree.Depth + 1
        FROM dbo.ProductCategories child
        INNER JOIN Tree ON child.Parent_Category_Id = Tree.Category_Id
        WHERE Tree.Depth < 10
    )
    SELECT p.Product_Id AS ProductId
    FROM dbo.Products p
    INNER JOIN Code ON 1 = 1
    WHERE Code.AppliesTo = N'all'
       OR (Code.AppliesTo = N'products' AND EXISTS (
               SELECT 1 FROM dbo.PromoCodeTargets t
               WHERE t.PromoCodeId = @PromoCodeId AND t.TargetType = N'product' AND t.TargetId = p.Product_Id))
       OR (Code.AppliesTo = N'brands' AND EXISTS (
               SELECT 1 FROM dbo.PromoCodeTargets t
               WHERE t.PromoCodeId = @PromoCodeId AND t.TargetType = N'brand' AND t.TargetId = p.Brand_Id))
       OR (Code.AppliesTo = N'categories' AND EXISTS (
               SELECT 1 FROM dbo.ProductCategoryMapping m
               INNER JOIN Tree ON Tree.Category_Id = m.Category_Id
               WHERE m.Product_Id = p.Product_Id));
GO
