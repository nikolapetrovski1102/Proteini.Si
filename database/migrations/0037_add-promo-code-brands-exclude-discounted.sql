-- Promo codes (including affiliate codes) can also:
--   * apply to brands: PromoCodes.AppliesTo 'brands' + PromoCodeTargets rows with TargetType 'brand';
--   * skip products on discount: PromoCodes.ExcludeDiscounted = 1. Checked live, so a product that goes
--     on discount drops out of the code and comes back when the discount ends. Works with every scope.
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('dbo.PromoCodes', 'ExcludeDiscounted') IS NULL
    ALTER TABLE dbo.PromoCodes ADD
        ExcludeDiscounted BIT NOT NULL CONSTRAINT DF_PromoCodes_ExcludeDiscounted DEFAULT (0);
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_PromoCodes_AppliesTo')
    ALTER TABLE dbo.PromoCodes DROP CONSTRAINT CK_PromoCodes_AppliesTo;
GO
ALTER TABLE dbo.PromoCodes ADD CONSTRAINT CK_PromoCodes_AppliesTo
    CHECK (AppliesTo IN (N'all', N'products', N'categories', N'brands'));
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_PromoCodeTargets_TargetType')
    ALTER TABLE dbo.PromoCodeTargets DROP CONSTRAINT CK_PromoCodeTargets_TargetType;
GO
ALTER TABLE dbo.PromoCodeTargets ADD CONSTRAINT CK_PromoCodeTargets_TargetType
    CHECK (TargetType IN (N'product', N'category', N'brand'));
GO
