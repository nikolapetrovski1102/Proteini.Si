SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Every product a limited promo code applies to, so the shop can show the code's price on product
-- cards and the /offer page can list them. A code that skips products on discount keeps a product
-- while at least one of its options is at full price.
-- Returns nothing for an "all products" code that doesn't skip discounts (the caller treats that as every product).
CREATE OR ALTER PROCEDURE dbo.usp_PromoCode_GetTargetProducts
    @PromoCodeId INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @AppliesTo NVARCHAR(20), @ExcludeDiscounted BIT;
    SELECT @AppliesTo = AppliesTo, @ExcludeDiscounted = ExcludeDiscounted
    FROM dbo.PromoCodes WHERE PromoCodeId = @PromoCodeId;

    IF @AppliesTo IS NULL OR (@AppliesTo = N'all' AND @ExcludeDiscounted = 0)
    BEGIN
        SELECT CAST(NULL AS INT) AS ProductId WHERE 1 = 0;
        RETURN;
    END

    DECLARE @Today DATE = CAST(GETDATE() AS date);

    SELECT DISTINCT s.ProductId
    FROM dbo.fn_PromoCode_ScopeProducts(@PromoCodeId) s
    INNER JOIN dbo.Products p ON p.Product_Id = s.ProductId
    WHERE @ExcludeDiscounted = 0
       -- No sale running on the product.
       OR CASE WHEN p.ProductsOnSale = 1 AND (p.SaleEndDate IS NULL OR p.SaleEndDate >= @Today) THEN 1 ELSE 0 END = 0
       -- Sold without variants and its own price isn't lowered.
       OR (ISNULL(p.HasVariants, 0) = 0
           AND CASE WHEN p.SalePrice > 0 AND p.SalePrice < p.Price THEN 1 ELSE 0 END = 0)
       -- At least one active option at full price.
       OR (ISNULL(p.HasVariants, 0) = 1 AND EXISTS (
               SELECT 1 FROM dbo.ProductVariants pv
               WHERE pv.Product_Id = p.Product_Id AND pv.IsActive = 1
                 AND CASE WHEN pv.Compare_Price > 0 AND pv.Compare_Price < pv.Price THEN 1 ELSE 0 END = 0));
END
GO
