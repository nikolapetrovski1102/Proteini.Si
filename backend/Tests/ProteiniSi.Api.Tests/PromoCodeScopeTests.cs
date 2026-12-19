using ProteiniSi.Contracts.Exceptions;
using ProteiniSi.Contracts.Providers;
using ProteiniSi.Dtos;
using ProteiniSi.Models;
using ProteiniSi.Services;
using ProteiniSi.Services.Helpers;
using Xunit;

namespace ProteiniSi.Api.Tests;

/// <summary>Promo codes limited to some products or categories only discount those items.</summary>
public class PromoCodeScopeTests
{
    private static PromoCodeEligibility Code(string appliesTo, string type = "percentage", decimal value = 10, decimal? max = null, decimal min = 0) => new()
    {
        PromoCodeId = 5, Code = "WHEY10", DiscountType = type, DiscountValue = value, MaximumDiscountAmount = max,
        MinimumOrderAmount = min, IsActive = true, AppliesTo = appliesTo
    };

    private static PromotionValidationDto Cart(decimal subtotal, params (int ProductId, decimal Price, int Quantity)[] items) => new()
    {
        Code = "whey10",
        Subtotal = subtotal,
        Items = items.Select(i => new PromotionCartLineDto { ProductId = i.ProductId, Price = i.Price, Quantity = i.Quantity }).ToList()
    };

    [Fact]
    public async Task AllProductsCodeDiscountsTheWholeCart()
    {
        var service = new PromotionService(new FakeProvider(Code(PromoScope.All)));
        var result = await service.ValidateAsync(Cart(3000, (1, 1000, 1), (2, 2000, 1)));
        Assert.Equal(300m, result.DiscountAmount);
    }

    [Fact]
    public async Task ScopedCodeOnlyDiscountsMatchingItems()
    {
        var provider = new FakeProvider(Code(PromoScope.Categories), eligible: [2]);
        var result = await new PromotionService(provider).ValidateAsync(Cart(5000, (1, 1000, 1), (2, 2000, 2)));

        Assert.Equal(400m, result.DiscountAmount);          // 10% of the 4000 the code applies to
        Assert.Equal(PromoScope.Categories, result.AppliesTo);
        Assert.Equal([1, 2], provider.AskedFor);
    }

    [Fact]
    public async Task FixedDiscountIsCappedAtTheMatchingItems()
    {
        var provider = new FakeProvider(Code(PromoScope.Products, "fixed", 500), eligible: [1]);
        var result = await new PromotionService(provider).ValidateAsync(Cart(2300, (1, 300, 1), (2, 2000, 1)));
        Assert.Equal(300m, result.DiscountAmount);
    }

    [Fact]
    public async Task MinimumOrderCountsTheWholeCart()
    {
        // 1000 of matching items, 3000 order: the 2500 minimum is met by the whole order.
        var provider = new FakeProvider(Code(PromoScope.Products, min: 2500), eligible: [1]);
        var result = await new PromotionService(provider).ValidateAsync(Cart(3000, (1, 1000, 1), (2, 2000, 1)));
        Assert.Equal(100m, result.DiscountAmount);
    }

    [Fact]
    public async Task ScopedCodeWithNoMatchingItemsIsRejected()
    {
        var withOthers = new PromotionService(new FakeProvider(Code(PromoScope.Products), eligible: []));
        var error = await Assert.ThrowsAsync<BadRequestException>(() => withOthers.ValidateAsync(Cart(2000, (2, 2000, 1))));
        Assert.Equal(PromotionMath.NoEligibleItems, error.Message);

        // An older checkout that doesn't send the cart lines can't use a scoped code.
        var noItems = new PromotionService(new FakeProvider(Code(PromoScope.Products), eligible: [2]));
        await Assert.ThrowsAsync<BadRequestException>(() => noItems.ValidateAsync(new PromotionValidationDto { Code = "WHEY10", Subtotal = 2000 }));
    }

    [Theory]
    [InlineData(null, null, null, "all", true)]
    [InlineData("ALL", new[] { 3 }, null, "all", true)]
    [InlineData("products", new int[0], null, null, false)]
    [InlineData("products", new[] { 4, 0, 4, 2 }, null, "products", true)]
    [InlineData("categories", null, new[] { 9 }, "categories", true)]
    [InlineData("categories", new[] { 1 }, null, null, false)]
    [InlineData("brands", new[] { 1 }, null, null, false)]
    [InlineData("brands", null, null, "brands", true, new[] { 5, 0, 5 })]
    [InlineData("sizes", new[] { 1 }, null, null, false)]
    public void CodeFormScopeIsValidated(string? appliesTo, int[]? productIds, int[]? categoryIds, string? expected, bool valid, int[]? brandIds = null)
    {
        var dto = new PromotionCodeUpsertDto
        {
            Code = "x", DiscountValue = 10, AppliesTo = appliesTo,
            ProductIds = productIds?.ToList(), CategoryIds = categoryIds?.ToList(), BrandIds = brandIds?.ToList()
        };

        if (!valid)
        {
            Assert.Throws<BadRequestException>(() => PromotionService.ToValues(dto));
            return;
        }

        var scope = PromotionService.ToValues(dto).Scope;
        Assert.Equal(expected, scope.AppliesTo);
        if (expected == PromoScope.Products) Assert.Equal([2, 4], scope.ProductIds);
        if (expected == PromoScope.Categories) Assert.Equal([9], scope.CategoryIds);
        if (expected == PromoScope.Brands) Assert.Equal([5], scope.BrandIds);
        if (expected == PromoScope.All) Assert.Empty(scope.ProductIds);
    }

    [Fact]
    public void SkipDiscountedIsKeptWithEveryScope()
    {
        var all = PromotionService.ToValues(new PromotionCodeUpsertDto { Code = "x", DiscountValue = 10, ExcludeDiscounted = true }).Scope;
        Assert.Equal(PromoScope.All, all.AppliesTo);
        Assert.True(all.ExcludeDiscounted);
        Assert.False(PromoCodeScope.Everything.ExcludeDiscounted);

        var brands = PromotionService.ToValues(new PromotionCodeUpsertDto
        {
            Code = "x", DiscountValue = 10, AppliesTo = "brands", BrandIds = [3], ExcludeDiscounted = true
        }).Scope;
        Assert.True(brands.ExcludeDiscounted);
    }

    [Fact]
    public async Task AllProductsCodeThatSkipsDiscountsLeavesDiscountedLinesAtFullPrice()
    {
        // Two flavours of the same product: variant 11 is on discount, variant 12 isn't.
        var code = Code(PromoScope.All);
        code.ExcludeDiscounted = true;
        var provider = new FakeProvider(code);
        provider.Discounted.Add(new PromoLineKey(1, 11));
        var cart = new PromotionValidationDto
        {
            Code = "WHEY10",
            Subtotal = 3000,
            Items =
            [
                new PromotionCartLineDto { ProductId = 1, VariantId = 11, Price = 1000, Quantity = 1 },
                new PromotionCartLineDto { ProductId = 1, VariantId = 12, Price = 2000, Quantity = 1 }
            ]
        };

        var result = await new PromotionService(provider).ValidateAsync(cart);

        Assert.Equal(200m, result.DiscountAmount);           // 10% of the full-price flavour only
        Assert.Equal([new PromoLineKey(1, 11), new PromoLineKey(1, 12)], provider.AskedForLines);
    }

    [Fact]
    public async Task CodeThatSkipsDiscountsIsRejectedWhenEverythingIsDiscounted()
    {
        var code = Code(PromoScope.All);
        code.ExcludeDiscounted = true;
        var provider = new FakeProvider(code);
        provider.Discounted.Add(new PromoLineKey(2, null));
        var error = await Assert.ThrowsAsync<BadRequestException>(() => new PromotionService(provider).ValidateAsync(Cart(2000, (2, 2000, 1))));
        Assert.Equal(PromotionMath.NoEligibleItems, error.Message);
    }

    [Fact]
    public async Task PreviewOfAnAllProductsCodeThatSkipsDiscountsListsItsProducts()
    {
        var code = Code(PromoScope.All);
        code.ExcludeDiscounted = true;
        var preview = await new PromotionService(new FakeProvider(code, eligible: [4, 2])).GetPreviewAsync("WHEY10");
        Assert.Equal(PromoScope.All, preview!.AppliesTo);
        Assert.True(preview.ExcludeDiscounted);
        Assert.Equal([2, 4], preview.ProductIds);
    }

    [Fact]
    public async Task PreviewShowsAUsableCodeEvenBelowTheMinimum()
    {
        var preview = await new PromotionService(new FakeProvider(Code(PromoScope.All, min: 2500))).GetPreviewAsync(" whey10 ");
        Assert.NotNull(preview);
        Assert.Equal("WHEY10", preview.Code);
        Assert.Equal(2500m, preview.MinimumOrderAmount);
        Assert.Empty(preview.ProductIds);
    }

    [Fact]
    public async Task PreviewListsTheProductsOfAScopedCode()
    {
        var preview = await new PromotionService(new FakeProvider(Code(PromoScope.Categories), eligible: [7, 3])).GetPreviewAsync("WHEY10");
        Assert.Equal([3, 7], preview!.ProductIds);
        Assert.Null(await new PromotionService(new FakeProvider(Code(PromoScope.Products), eligible: [])).GetPreviewAsync("WHEY10"));
    }

    [Fact]
    public async Task PreviewHidesUnusableCodes()
    {
        var inactive = Code(PromoScope.All);
        inactive.IsActive = false;
        Assert.Null(await new PromotionService(new FakeProvider(inactive)).GetPreviewAsync("WHEY10"));

        var expired = Code(PromoScope.All);
        expired.ValidUntil = DateTime.Now.AddDays(-1);
        Assert.Null(await new PromotionService(new FakeProvider(expired)).GetPreviewAsync("WHEY10"));

        var usedUp = Code(PromoScope.All);
        usedUp.UsageLimit = 5;
        usedUp.TimesUsed = 5;
        Assert.Null(await new PromotionService(new FakeProvider(usedUp)).GetPreviewAsync("WHEY10"));

        Assert.Null(await new PromotionService(new FakeProvider(null)).GetPreviewAsync("NOPE"));
    }

    [Fact]
    public void AdminListParsesTheTargetIds()
    {
        var code = new PromoCode { AppliesTo = PromoScope.Products, ProductIdList = "12,3, 7,x,3" };
        Assert.Equal([3, 7, 12], code.ProductIds);
        Assert.Empty(code.CategoryIds);
    }

    private sealed class FakeProvider(PromoCodeEligibility? code, int[]? eligible = null) : IPromotionProvider
    {
        public List<int> AskedFor { get; } = [];

        public Task<PromoCodeEligibility?> GetCodeForValidationAsync(string code1, string? customerEmail) => Task.FromResult(code);

        public List<PromoLineKey> AskedForLines { get; } = [];

        /// <summary>Lines not to discount (e.g. a variant on discount), on top of the eligible products.</summary>
        public HashSet<PromoLineKey> Discounted { get; } = [];

        public Task<HashSet<PromoLineKey>> GetEligibleLinesAsync(int promoCodeId, IEnumerable<PromoLineKey> lines)
        {
            var list = lines.ToList();
            AskedForLines.AddRange(list);
            AskedFor.AddRange(list.Select(line => line.ProductId));
            return Task.FromResult(list
                .Where(line => eligible == null || eligible.Contains(line.ProductId))
                .Where(line => !Discounted.Contains(line))
                .ToHashSet());
        }

        public Task<List<int>> GetTargetProductIdsAsync(int promoCodeId) => Task.FromResult((eligible ?? []).ToList());
        public Task<List<ActiveFreeGift>> GetActiveFreeGiftsAsync(decimal subtotal) => throw new NotSupportedException();
        public Task<List<PromoCode>> GetCodesAsync() => throw new NotSupportedException();
        public Task<(PromotionWriteResult Result, int? PromoCodeId)> CreateCodeAsync(PromoCodeValues values) => throw new NotSupportedException();
        public Task<PromotionWriteResult> UpdateCodeAsync(int id, PromoCodeValues values) => throw new NotSupportedException();
        public Task<PromotionDeleteResult> DeleteCodeAsync(int id) => throw new NotSupportedException();
        public Task<List<FreeGift>> GetFreeGiftsAsync() => throw new NotSupportedException();
        public Task<(PromotionWriteResult Result, int? FreeGiftId)> CreateFreeGiftAsync(FreeGiftValues values) => throw new NotSupportedException();
        public Task<PromotionWriteResult> UpdateFreeGiftAsync(int id, FreeGiftValues values) => throw new NotSupportedException();
        public Task<PromotionDeleteResult> DeleteFreeGiftAsync(int id) => throw new NotSupportedException();
        public Task<List<PromoCodeUsageRow>> GetUsageReportAsync(DateTime? from, DateTime? to) => throw new NotSupportedException();
    }
}
