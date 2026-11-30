using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.OutputCaching;
using ProteiniSi.Api.Caching;
using ProteiniSi.Contracts.Services;
using ProteiniSi.Dtos;

namespace ProteiniSi.Api.Controllers;

[Route("api/admin/homeslider")]
[ApiController]
[Authorize(Policy = "SuperAdmin")]
public class AdminHomeSliderController(IHomeSliderService service, IOutputCacheStore cache) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet]
    [OutputCache(Tags = [CacheTags.HomeSliders])]
    public async Task<IActionResult> GetHomeSliders() => Ok(await service.GetActiveAsync());

    [HttpGet("all")]
    public async Task<IActionResult> GetAllHomeSliders() => Ok(await service.GetAllAsync());

    [HttpPost("upload")]
    public async Task<IActionResult> UploadHomeSlider([FromForm] CreateHomeSliderDto model)
    {
        var created = await service.CreateAsync(model);
        await EvictAsync();
        return Ok(new
        {
            status = true,
            sliderId = created.SliderId,
            imagePath = created.ImagePath,
            mobileImagePath = created.MobileImagePath,
            displayOrder = created.DisplayOrder
        });
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateHomeSlider(int id, [FromBody] UpdateHomeSliderDto model)
    {
        await service.UpdateAsync(id, model);
        await EvictAsync();
        return Ok(new { status = true, message = "Home slider updated successfully" });
    }

    [HttpPut("{id}/images")]
    public async Task<IActionResult> ReplaceImages(int id, [FromForm] ReplaceHomeSliderImagesDto model)
    {
        var images = await service.ReplaceImagesAsync(id, model);
        await EvictAsync();
        return Ok(new { status = true, imagePath = images.ImagePath, mobileImagePath = images.MobileImagePath });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteHomeSlider(int id)
    {
        await service.DeleteAsync(id);
        await EvictAsync();
        return Ok(new { status = true, message = "Home slider deleted successfully" });
    }

    [HttpPatch("reorder")]
    public async Task<IActionResult> ReorderSliders([FromBody] List<ReorderItemDto> reorderList)
    {
        await service.ReorderAsync(reorderList);
        await EvictAsync();
        return Ok(new { status = true, message = "Sliders reordered successfully" });
    }

    // The public banner list is output-cached; drop it so admin changes show at once.
    private Task EvictAsync() => cache.EvictByTagAsync(CacheTags.HomeSliders, default).AsTask();
}
