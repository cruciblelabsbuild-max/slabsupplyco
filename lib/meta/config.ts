// A pixel ID is public configuration, not a credential. Set after Meta creates the dataset.
export const metaPixelId=process.env.NEXT_PUBLIC_META_PIXEL_ID||'2237922313734815';
export function metaEnabled(){return process.env.VERCEL_ENV==='production'&&process.env.META_PIXEL_ENABLED!=='false'&&/^\d{8,25}$/.test(metaPixelId);}
