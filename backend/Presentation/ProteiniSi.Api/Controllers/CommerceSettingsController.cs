using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.OutputCaching;
using ProteiniSi.Api.Caching;
using ProteiniSi.Contracts.Services;
using ProteiniSi.Dtos;

namespace ProteiniSi.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Policy = "SuperAdmin")]
public class CommerceSettingsController(ICommerceSettingsService service, IOutputCacheStore cache) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet("shipping")]
    // Tagged so a save shows up at once instead of after the 10-minute default output cache.
    [OutputCache(Tags = [CacheTags.CommerceSettings])]
    public async Task<IActionResult> GetShipping() =>
        Ok(new { status = true, data = await service.GetShippingAsync() });

    [HttpPut("shipping")]
    public async Task<IActionResult> UpdateShipping([FromBody] UpdateShippingSettingsDto dto)
    {
        await service.UpdateShippingAsync(dto, User.FindFirst("email")?.Value);
        await cache.EvictByTagAsync(CacheTags.CommerceSettings, default);
        return Ok(new { status = true });
    }

    [HttpPut("snow")]
    public async Task<IActionResult> SetSnow([FromBody] SetSnowDto dto)
    {
        await service.SetSnowAsync(dto.Enabled, User.FindFirst("email")?.Value);
        await cache.EvictByTagAsync(CacheTags.CommerceSettings, default);
        return Ok(new { status = true });
    }
}
