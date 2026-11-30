SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- Replaces a banner's desktop and phone images (MobileImageUrl NULL = desktop image on phones too).
CREATE OR ALTER PROCEDURE dbo.usp_HomeSlider_SetImages
    @Id INT,
    @ImageUrl NVARCHAR(4000),
    @MobileImageUrl NVARCHAR(4000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    UPDATE dbo.HomeSliders
    SET ImageUrl = @ImageUrl,
        MobileImageUrl = @MobileImageUrl,
        UpdatedAt = GETDATE()
    WHERE Id = @Id;

    SELECT @@ROWCOUNT AS RowsAffected;
END
GO
