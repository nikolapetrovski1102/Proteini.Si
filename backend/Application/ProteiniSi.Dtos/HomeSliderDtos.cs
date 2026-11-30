using Microsoft.AspNetCore.Http;

namespace ProteiniSi.Dtos;

public class CreateHomeSliderDto
{
    public IFormFile Image { get; set; } = null!;
    public IFormFile? MobileImage { get; set; }
    public string? ClickUrl { get; set; }
    public string? Title { get; set; }
}

public class UpdateHomeSliderDto
{
    public string? ClickUrl { get; set; }
    public string? Title { get; set; }
    public bool IsActive { get; set; }
}

// Replaces a banner's images. Each file is optional; RemoveMobileImage drops the phone image so the
// desktop one is used on phones too.
public class ReplaceHomeSliderImagesDto
{
    public IFormFile? Image { get; set; }
    public IFormFile? MobileImage { get; set; }
    public bool RemoveMobileImage { get; set; }
}

public record HomeSliderImagesDto(string ImagePath, string? MobileImagePath);

public record CreatedHomeSliderDto(int SliderId, string ImagePath, string? MobileImagePath, int DisplayOrder);
