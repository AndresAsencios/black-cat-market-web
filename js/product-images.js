import { categoryService } from './services/categories-service.js';
import { userService } from './services/user-service.js';
import { templateBuilder } from './template-builder.js';
import { catalogProducts } from './product-catalog.js';
import { syncFavorites } from './favorites.js';

export { photos } from './product-catalog.js';

export async function showImageDetailForm(product, imageUrl, related = true) {
    const signedIn = userService.isLoggedIn();
    const maxQuantity = product.stock == null ? 20 : Math.min(20, Number(product.stock));
    const neighbors = related
        ? catalogProducts()
              .filter(item => item.categoryId === product.categoryId && item.productId !== product.productId)
              .slice(0, 3)
        : [];
    const dialog = await templateBuilder.openDialog('image-detail', {
        ...product,
        imageUrl,
        signedIn,
        maxQuantity,
        category: categoryService.names.get(product.categoryId),
        related: neighbors,
        hasRelated: neighbors.length > 0,
    });
    syncFavorites();
    return dialog;
}
