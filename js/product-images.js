import axios from 'axios';
import { categoryService } from './services/categories-service.js';
import { userService } from './services/user-service.js';
import { templateBuilder } from './template-builder.js';

export const photos = axios
    .get('./images/products/photos.json', { timeout: 5000 })
    .then(({ data }) => new Set(data.filter(name => /^[\w-]+\.jpg$/i.test(name))))
    .catch(() => new Set());

export function showImageDetailForm(product, imageUrl) {
    const signedIn = userService.isLoggedIn();
    return templateBuilder.openDialog('image-detail', {
        ...product,
        imageUrl,
        signedIn,
        category: categoryService.names.get(product.categoryId),
    });
}
