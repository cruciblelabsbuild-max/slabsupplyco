export const validProductImage=(value:string)=>/^\/cards\/(?:selection|launch)\/[a-zA-Z0-9-]+\.webp(?:\?v=\d+)?$/.test(value)||/^\/cards\/uploads\/[a-f0-9-]{36}\.webp$/.test(value);
