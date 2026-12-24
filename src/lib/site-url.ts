// Public base URL used in metadata, Open Graph previews and sitemap.
// Set NEXT_PUBLIC_SITE_URL to your custom domain when you connect one
// (e.g. https://www.amalikitukutu.com). Defaults to the live Vercel deployment.
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://amalikitukutu.vercel.app").replace(/\/+$/, "");
