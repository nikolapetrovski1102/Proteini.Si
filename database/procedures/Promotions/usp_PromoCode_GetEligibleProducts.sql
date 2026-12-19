SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Which cart lines a promo code applies to. Returns one row per eligible line:
--   * (ProductId, NULL) for a product in @ProductIds bought without a variant;
--   * (ProductId, VariantId) for a variant in @VariantIds.
-- A line is eligible when its product is in the code's scope and, for a code that skips products
-- on discount, its own price isn't discounted right now.
CREATE OR ALTER PROCEDURE dbo.usp_PromoCode_GetEligibleProducts
    @PromoCodeId INT,
    @ProductIds dbo.IntList READONLY,
    @VariantIds dbo.IntList READONLY
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @ExcludeDiscounted BIT = (SELECT ExcludeDiscounted FROM dbo.PromoCodes WHERE PromoCodeId = @PromoCodeId);
    DECLARE @Today DATE = CAST(GETDATE() AS date);

    DECLARE @Scope TABLE (ProductId INT NOT NULL PRIMARY KEY);
    INSERT INTO @Scope (ProductId)
    SELECT DISTINCT s.ProductId
    FROM dbo.fn_PromoCode_ScopeProducts(@PromoCodeId) s
    WHERE s.ProductId IN (SELECT Id FROM @ProductIds)
       OR s.ProductId IN (SELECT pv.Product_Id FROM dbo.ProductVariants pv INNER JOIN @VariantIds v ON v.Id = pv.Variant_Id);

    SELECT p.Product_Id AS ProductId, CAST(NULL AS INT) AS VariantId
    FROM dbo.Products p
    INNER JOIN @ProductIds ids ON ids.Id = p.Product_Id
    INNER JOIN @Scope s ON s.ProductId = p.Product_Id
    WHERE ISNULL(@ExcludeDiscounted, 0) = 0
       OR CASE WHEN p.ProductsOnSale = 1
                    AND (p.SaleEndDate IS NULL OR p.SaleEndDate >= @Today)
                    AND p.SalePrice > 0 AND p.SalePrice < p.Price THEN 1 ELSE 0 END = 0

    UNION ALL

    SELECT pv.Product_Id, pv.Variant_Id
    FROM dbo.ProductVariants pv
    INNER JOIN @VariantIds ids ON ids.Id = pv.Variant_Id
    INNER JOIN @Scope s ON s.ProductId = pv.Product_Id
    INNER JOIN dbo.Products p ON p.Product_Id = pv.Product_Id
    WHERE ISNULL(@ExcludeDiscounted, 0) = 0
       OR CASE WHEN p.ProductsOnSale = 1
                    AND (p.SaleEndDate IS NULL OR p.SaleEndDate >= @Today)
                    AND pv.Compare_Price > 0 AND pv.Compare_Price < pv.Price THEN 1 ELSE 0 END = 0;
END
GO
