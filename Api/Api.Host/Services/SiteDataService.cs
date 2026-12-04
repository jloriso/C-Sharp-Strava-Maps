namespace Api.Host.Services;

public sealed class SiteDataService(SiteDataResponse siteData) : ISiteDataService
{
    public SiteDataResponse GetSiteData() => siteData;
}
