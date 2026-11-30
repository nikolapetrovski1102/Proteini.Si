-- 2026-11-26 "Make it snow": a switch in admin that shows falling snow over the shop.
-- ShippingSettings is the single row of shop-wide settings, so the flag lives there.
-- Additive and idempotent; older API builds keep working (they never read the column).
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH('dbo.ShippingSettings', 'SnowEnabled') IS NULL
    ALTER TABLE dbo.ShippingSettings ADD SnowEnabled BIT NOT NULL
        CONSTRAINT DF_ShippingSettings_SnowEnabled DEFAULT (0);
GO
