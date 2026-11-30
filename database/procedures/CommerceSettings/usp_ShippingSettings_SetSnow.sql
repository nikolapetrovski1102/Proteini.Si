SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Turns the falling-snow effect on the shop on or off (migration 0036).
CREATE OR ALTER PROCEDURE dbo.usp_ShippingSettings_SetSnow
    @SnowEnabled BIT,
    @UpdatedBy NVARCHAR(4000) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.ShippingSettings
    SET SnowEnabled = @SnowEnabled,
        UpdatedAt = SYSUTCDATETIME(),
        UpdatedBy = @UpdatedBy
    WHERE ShippingSettingsId = 1;
END
GO
